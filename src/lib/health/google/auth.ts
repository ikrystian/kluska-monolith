/**
 * OAuth side of the Google Health connection: the consent URL, the token
 * endpoint, and the access token a sync run works with.
 *
 * Only the refresh token is stored (sealed, on `HealthConnection`). An access
 * token lives for an hour and never leaves this process's memory: it is
 * fetched when needed, shared by everything that asks for it meanwhile, and
 * forgotten when the grant changes.
 *
 * When Google answers `invalid_grant` the grant is gone for good (revoked,
 * expired, unused for six months). The connection then moves to
 * `reauth_required`, once, and the user is told to link the account again.
 *
 * Nothing here logs a token, and no answer of the token endpoint reaches a
 * log or an error message beyond its HTTP status and OAuth error code.
 */
import { notifyUser } from '@/lib/friends';
import { connectToDatabase } from '@/lib/mongodb';
import { open, tokenAad } from '@/lib/secret-box';
import { HealthConnection } from '@/models/HealthConnection';
import { getHealthConfig } from '../config';
import { recordConsentEvent } from '../consent';
import { healthLog, healthLogError } from '../log';
import { GOOGLE_HEALTH_PROVIDER, GOOGLE_HEALTH_SCOPES, HEALTH_SCOPE_KEYS, type HealthScopeKey } from '../types';
import { createGoogleHealthClient, GoogleHealthApiError } from './client';

/** The grant no longer works and only the user can renew it, by linking the account again. */
export class GoogleReauthRequiredError extends Error {
  readonly code = 'reauth_required';

  constructor() {
    super('reauth_required');
    this.name = 'GoogleReauthRequiredError';
  }
}

/** The token endpoint could not be used: our configuration is incomplete, or Google refused or did not answer. */
export class GoogleOAuthError extends Error {
  readonly code: 'token_exchange_failed' | 'config_error';

  constructor(code: 'token_exchange_failed' | 'config_error') {
    super(code);
    this.name = 'GoogleOAuthError';
    this.code = code;
  }
}

const TOKEN_TIMEOUT_MS = 10_000;
const REVOKE_TIMEOUT_MS = 5_000;
/** A token this close to its end is not handed out: a sync run must be able to finish a request with it. */
const EXPIRY_SLACK_MS = 120_000;
/** What Google documents for an access token, used when an answer names no lifetime. */
const DEFAULT_EXPIRES_IN_S = 3599;
const OBJECT_ID_RE = /^[0-9a-f]{24}$/i;
/** An OAuth error code (`invalid_grant`); anything else in that field is not logged. */
const OAUTH_ERROR_RE = /^[a-z_]{1,40}$/;
const SETTINGS_LINK = '/athlete/settings';

type Json = Record<string, unknown>;

function asRecord(value: unknown): Json | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : undefined;
}

// ---------------------------------------------------------------------------
// Scopes and the consent URL
// ---------------------------------------------------------------------------

/**
 * Which of our three scopes a token answer's `scope` field grants, in the
 * order activity, sleep, metrics. Exact matches only: Google's granular
 * consent lets the user tick any subset, and the field may list scopes that
 * are not ours.
 */
export function scopeKeysFromScopeString(scope: string | undefined): HealthScopeKey[] {
  const granted = new Set(typeof scope === 'string' ? scope.split(/\s+/).filter(Boolean) : []);
  return HEALTH_SCOPE_KEYS.filter(key => granted.has(GOOGLE_HEALTH_SCOPES[key]));
}

/**
 * Address of Google's consent screen. `access_type=offline` with
 * `prompt=consent` is what makes Google hand out a refresh token every time;
 * `select_account` lets the user pick the Google account that owns the watch.
 * No `login_hint` (the app account's e-mail says nothing about that) and no
 * `include_granted_scopes` (the grant must hold the health scopes only).
 */
export function buildAuthorizeUrl(args: { state: string }): string {
  const { google } = getHealthConfig();
  if (!google.clientId) throw new GoogleOAuthError('config_error');
  const url = new URL(google.authUrl);
  url.search = new URLSearchParams({
    client_id: google.clientId,
    redirect_uri: google.redirectUri,
    response_type: 'code',
    scope: HEALTH_SCOPE_KEYS.map(key => GOOGLE_HEALTH_SCOPES[key]).join(' '),
    access_type: 'offline',
    prompt: 'select_account consent',
    state: args.state,
  }).toString();
  return url.toString();
}

// ---------------------------------------------------------------------------
// Token endpoint
// ---------------------------------------------------------------------------

interface TokenAnswer {
  accessToken: string;
  expiresInS: number;
  refreshToken?: string;
  /** The raw `scope` field, when the answer had one. */
  scope?: string;
}

const nonEmptyString = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

/**
 * One form POST to the token endpoint. `invalid_grant` on a refresh means the
 * grant is gone (`GoogleReauthRequiredError`); on a code exchange it only
 * means the code was bad, like every other failure (`token_exchange_failed`).
 */
async function requestToken(
  grantType: 'authorization_code' | 'refresh_token',
  params: Record<string, string>
): Promise<TokenAnswer> {
  const { google } = getHealthConfig();
  if (!google.clientId || !google.clientSecret) throw new GoogleOAuthError('config_error');

  let status: number;
  let body: Json | undefined;
  try {
    const response = await fetch(google.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: grantType,
        ...params,
        client_id: google.clientId,
        client_secret: google.clientSecret,
      }).toString(),
      // The client secret and the code must not follow a redirect to another host.
      redirect: 'error',
      signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
    });
    status = response.status;
    body = asRecord(await response.json().catch(() => undefined));
  } catch (error) {
    healthLogError('google.token_request_failed', error, { grant: grantType });
    throw new GoogleOAuthError('token_exchange_failed');
  }

  const accessToken = nonEmptyString(body?.access_token);
  if (status === 200 && body && accessToken) {
    const expiresIn = typeof body.expires_in === 'number' ? body.expires_in : Number(body.expires_in);
    return {
      accessToken,
      expiresInS: Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : DEFAULT_EXPIRES_IN_S,
      refreshToken: nonEmptyString(body.refresh_token),
      scope: nonEmptyString(body.scope),
    };
  }

  // Of the answer only its OAuth error code is kept; the description can quote the request.
  const oauthError = typeof body?.error === 'string' && OAUTH_ERROR_RE.test(body.error) ? body.error : undefined;
  healthLog('google.token_rejected', { grant: grantType, status, oauthError });
  if (grantType === 'refresh_token' && status === 400 && oauthError === 'invalid_grant') {
    throw new GoogleReauthRequiredError();
  }
  throw new GoogleOAuthError('token_exchange_failed');
}

/** Trades the code of the OAuth callback for tokens. `scopeKeys` is what the user really ticked. */
export async function exchangeCode(
  code: string
): Promise<{ accessToken: string; expiresInS: number; refreshToken?: string; scopeKeys: HealthScopeKey[] }> {
  const answer = await requestToken('authorization_code', {
    code,
    redirect_uri: getHealthConfig().google.redirectUri,
  });
  return {
    accessToken: answer.accessToken,
    expiresInS: answer.expiresInS,
    ...(answer.refreshToken ? { refreshToken: answer.refreshToken } : {}),
    scopeKeys: scopeKeysFromScopeString(answer.scope),
  };
}

/**
 * A new access token for a refresh token. Throws `GoogleReauthRequiredError`
 * when Google says `invalid_grant`, `GoogleOAuthError` for anything else.
 *
 * `scopeKeys` is present only when the answer named at least one of our
 * scopes. A live grant always holds one, so an answer without any is a format
 * we do not understand — not a reason to switch the user's data types off.
 */
export async function refreshAccessToken(
  refreshToken: string
): Promise<{ accessToken: string; expiresInS: number; scopeKeys?: HealthScopeKey[] }> {
  const answer = await requestToken('refresh_token', { refresh_token: refreshToken });
  const scopeKeys = scopeKeysFromScopeString(answer.scope);
  return {
    accessToken: answer.accessToken,
    expiresInS: answer.expiresInS,
    ...(scopeKeys.length > 0 ? { scopeKeys } : {}),
  };
}

/**
 * Withdraws a grant at Google (either of its tokens will do). Best effort and
 * never throws. Mind that it clears every grant the Google account gave this
 * Cloud project — callers check first that no other connection uses it.
 */
export async function revokeToken(token: string): Promise<boolean> {
  try {
    if (!token) return false;
    const response = await fetch(getHealthConfig().google.revokeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
      redirect: 'error',
      signal: AbortSignal.timeout(REVOKE_TIMEOUT_MS),
    });
    // The body is never read: an upstream message does not belong in our logs.
    await response.body?.cancel().catch(() => undefined);
    if (!response.ok) healthLog('google.revoke_rejected', { status: response.status });
    return response.ok;
  } catch (error) {
    healthLogError('google.revoke_failed', error);
    return false;
  }
}

/**
 * The Google Health user behind a fresh access token. Failures surface as
 * `GoogleHealthApiError`, so the callback can tell an account without a Google
 * Health profile (`no_health_profile`) from a legacy Fitbit login (`forbidden`).
 */
export async function getIdentity(accessToken: string): Promise<{ healthUserId: string }> {
  // A one-off client around the token just issued: there is nothing to refresh, a 401 is final.
  const client = createGoogleHealthClient({ getAccessToken: async () => accessToken });
  const healthUserId = asRecord(await client.get('/users/me/identity'))?.healthUserId;
  if (typeof healthUserId !== 'string' || healthUserId === '') throw new GoogleHealthApiError('unknown', 200);
  return { healthUserId };
}

// ---------------------------------------------------------------------------
// Access tokens of live connections
// ---------------------------------------------------------------------------

interface TokenState {
  tokens: Map<string, { token: string; expiresAt: number }>;
  /** The refresh under way per connection: everyone who asks meanwhile waits for the same one. */
  refreshing: Map<string, Promise<string>>;
  /** Bumped by `forgetAccessToken`; a refresh that started before the bump must not fill the cache. */
  generations: Map<string, number>;
}

// On `globalThis` so a dev hot reload keeps the tokens instead of refreshing all of them again.
const globalRef = globalThis as typeof globalThis & { __kluskaGoogleHealthTokens?: TokenState };
const state: TokenState = (globalRef.__kluskaGoogleHealthTokens ??= {
  tokens: new Map(),
  refreshing: new Map(),
  generations: new Map(),
});

const generationOf = (connectionId: string): number => state.generations.get(connectionId) ?? 0;

/**
 * Drops what this process remembers about a connection's access token. Call
 * it whenever the grant behind the connection changes or goes away (re-link,
 * disconnect): the cached token belongs to the old grant, possibly to another
 * Google account.
 */
export function forgetAccessToken(connectionId: string): void {
  state.tokens.delete(connectionId);
  state.refreshing.delete(connectionId);
  state.generations.set(connectionId, generationOf(connectionId) + 1);
}

/**
 * Moves a connection whose grant died to `reauth_required`: the dead refresh
 * token is removed, the connection leaves the sync queue and the retention
 * clock (`reauthSince`) starts. The update is conditional on `active`, so of
 * any number of callers exactly one records the consent event and sends the
 * notification. Those two are best effort and never throw; a failure of the
 * update itself does.
 */
export async function markReauthRequired(connectionId: string): Promise<void> {
  await expireGrant(connectionId);
}

/**
 * `sealedToken` narrows the update to the grant that was actually refused: if
 * the user linked the account again while the refresh was on its way, the new
 * grant is left alone.
 */
async function expireGrant(connectionId: string, sealedToken?: string): Promise<void> {
  forgetAccessToken(connectionId);
  if (!OBJECT_ID_RE.test(connectionId)) return;

  await connectToDatabase();
  const connection = await HealthConnection.findOneAndUpdate(
    {
      _id: connectionId,
      provider: GOOGLE_HEALTH_PROVIDER,
      status: 'active',
      ...(sealedToken ? { refreshTokenEnc: sealedToken } : {}),
    },
    {
      $set: { status: 'reauth_required', reauthSince: new Date() },
      $unset: { refreshTokenEnc: 1, nextSyncAt: 1, leaseUntil: 1, leaseOwner: 1 },
    },
    { returnDocument: 'after' }
  )
    .select('userId')
    .lean();
  // Already marked by someone else, linked again meanwhile, or gone: nothing to announce.
  if (!connection) return;

  healthLog('google.reauth_required', { connectionId });
  try {
    await recordConsentEvent({ userId: connection.userId, type: 'reauth_required', provider: GOOGLE_HEALTH_PROVIDER });
    // Kept off the push services, and the text names no health value.
    await notifyUser(
      connection.userId,
      'Połącz ponownie Google Health',
      'Dostęp do Google Health wygasł. Połącz konto ponownie w ustawieniach, żeby dalej synchronizować dane.',
      SETTINGS_LINK,
      { push: false }
    );
  } catch (error) {
    healthLogError('google.reauth_notice_failed', error, { connectionId });
  }
}

const sameScopes = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every(key => b.includes(key));

/** Loads the connection, refreshes its token and remembers the result. */
async function refreshConnectionToken(connectionId: string): Promise<string> {
  const generation = generationOf(connectionId);
  if (!OBJECT_ID_RE.test(connectionId)) throw new GoogleReauthRequiredError();

  await connectToDatabase();
  const connection = await HealthConnection.findOne({ _id: connectionId, provider: GOOGLE_HEALTH_PROVIDER })
    .select('+refreshTokenEnc')
    .lean();
  const sealed = connection?.refreshTokenEnc;
  if (!connection || connection.status !== 'active' || !sealed) {
    state.tokens.delete(connectionId);
    throw new GoogleReauthRequiredError();
  }

  let refreshToken: string;
  try {
    refreshToken = open(sealed, tokenAad(connection.userId, GOOGLE_HEALTH_PROVIDER));
  } catch (error) {
    // A missing or rotated-away key is ours to fix. Asking every user to link
    // again because of it would be wrong, so the connection is left as it is.
    healthLogError('google.token_unreadable', error, { connectionId });
    throw new GoogleOAuthError('config_error');
  }

  let refreshed: Awaited<ReturnType<typeof refreshAccessToken>>;
  try {
    refreshed = await refreshAccessToken(refreshToken);
  } catch (error) {
    if (error instanceof GoogleReauthRequiredError) {
      // The caller has to hear about the dead grant even if writing it down fails.
      await expireGrant(connectionId, sealed).catch(failure =>
        healthLogError('google.reauth_mark_failed', failure, { connectionId })
      );
    }
    throw error;
  }

  const now = Date.now();
  if (generationOf(connectionId) === generation) {
    for (const [id, entry] of state.tokens) {
      if (entry.expiresAt <= now) state.tokens.delete(id);
    }
    state.tokens.set(connectionId, { token: refreshed.accessToken, expiresAt: now + refreshed.expiresInS * 1000 });
  }

  // The user can withdraw single permissions in their Google account; the
  // refresh answer is where that shows first.
  const { scopeKeys } = refreshed;
  if (scopeKeys && !sameScopes(scopeKeys, connection.grantedScopes ?? [])) {
    try {
      const updated = await HealthConnection.updateOne(
        { _id: connection._id, status: 'active', refreshTokenEnc: sealed },
        { $set: { grantedScopes: scopeKeys } }
      );
      if (updated.matchedCount > 0) {
        healthLog('google.scopes_changed', { connectionId, scopes: scopeKeys.length });
        await recordConsentEvent({
          userId: connection.userId,
          type: 'scopes_changed',
          provider: GOOGLE_HEALTH_PROVIDER,
          scopes: scopeKeys,
        });
      }
    } catch (error) {
      // Bookkeeping only: the token is good and the run goes on.
      healthLogError('google.scopes_update_failed', error, { connectionId });
    }
  }

  return refreshed.accessToken;
}

/**
 * Access token of a live Google Health connection.
 *
 * Served from memory while it has more than two minutes left; otherwise the
 * connection's refresh token is opened and traded for a new one. Concurrent
 * callers share one refresh. `force` skips the cache (the API answered 401 to
 * the cached token). The access token is never written to the database.
 *
 * Throws `GoogleReauthRequiredError` when the connection is gone, not active
 * or without a token, and when Google refuses the refresh token — in which
 * case the connection has been moved to `reauth_required` by the time the
 * error arrives. Throws `GoogleOAuthError` when the token endpoint or our
 * configuration is the problem; nothing about the connection changes then.
 */
export async function getGoogleHealthAccessToken(
  connectionId: string,
  opts: { force?: boolean } = {}
): Promise<string> {
  if (!opts.force) {
    const cached = state.tokens.get(connectionId);
    if (cached && cached.expiresAt - EXPIRY_SLACK_MS > Date.now()) return cached.token;
  }

  const running = state.refreshing.get(connectionId);
  if (running) return running;

  const run: Promise<string> = refreshConnectionToken(connectionId).finally(() => {
    if (state.refreshing.get(connectionId) === run) state.refreshing.delete(connectionId);
  });
  state.refreshing.set(connectionId, run);
  return run;
}
