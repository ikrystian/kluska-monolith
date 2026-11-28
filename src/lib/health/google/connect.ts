import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '@/lib/env';
import { connectToDatabase } from '@/lib/mongodb';
import { keyedHash, open, seal, tokenAad } from '@/lib/secret-box';
import { HealthConnection } from '@/models/HealthConnection';
import { HealthGrantLedger } from '@/models/HealthGrantLedger';
import { HealthProfile } from '@/models/HealthProfile';
import { getHealthConfig } from '../config';
import { recordConsentEvent } from '../consent';
import { healthLog, healthLogError } from '../log';
import { purgeSourceRows } from '../store';
import { GOOGLE_DATA_TYPES, GOOGLE_DATA_TYPE_KEYS, GOOGLE_HEALTH_PROVIDER, type HealthScopeKey } from '../types';
import { forgetAccessToken, revokeToken } from './auth';

/**
 * Linking a Google Health account to an app account.
 *
 * The flow is built so that the session token never travels in a URL and so
 * that a link started by one person cannot capture another person's data:
 *
 *  1. the app asks for a **ticket** with its Bearer session — a five-minute,
 *     single-use token that only says "user X may start linking";
 *  2. the browser opens `/connect?ticket=…`, which burns the ticket, drops a
 *     **nonce** cookie and goes to Google;
 *  3. the callback checks the nonce against the cookie (same browser), stores
 *     the grant as **pending** and hands the app a one-time **code**;
 *  4. the app confirms the code with its own Bearer session. Only the account
 *     that asked for the ticket can do that, so if someone tricks a victim
 *     into finishing a flow they started, the victim's app is signed in as
 *     the victim and the confirmation fails; the attacker never sees the code.
 */

const TICKET_AUDIENCE = 'oauth-connect-ticket';
const TICKET_MAX_AGE_S = 5 * 60;

/** How long the app has to confirm a grant the callback stored. */
const PENDING_MAX_AGE_MS = 10 * 60_000;

export const NONCE_COOKIE = 'gh_oauth_nonce';
/** Matches the lifetime of the signed OAuth state. */
const NONCE_MAX_AGE_S = 15 * 60;
const COOKIE_PATH = '/api/google-health';

const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

// ---------------------------------------------------------------------------
// Ticket
// ---------------------------------------------------------------------------

/** Issues the single-use ticket that lets `userId` open the connect page. A new ticket voids the previous one. */
export async function mintConnectTicket(userId: string): Promise<{ ticket: string; expiresInS: number }> {
  await connectToDatabase();
  const jti = crypto.randomUUID();
  await HealthProfile.updateOne(
    { userId },
    { $set: { connectTicketJti: jti, connectTicketExpiresAt: new Date(Date.now() + TICKET_MAX_AGE_S * 1000) } },
    { upsert: true }
  );
  // The audience keeps the ticket from being accepted as an API session (see verifyAthleteToken).
  const ticket = jwt.sign({ sub: userId, jti }, env.NEXTAUTH_SECRET, {
    audience: TICKET_AUDIENCE,
    expiresIn: TICKET_MAX_AGE_S,
  });
  return { ticket, expiresInS: TICKET_MAX_AGE_S };
}

/** Burns a ticket. Returns the user it was issued to, or `null` when it is forged, expired or already used. */
export async function consumeConnectTicket(raw: string | null): Promise<string | null> {
  if (!raw) return null;
  let payload: { sub?: unknown; jti?: unknown };
  try {
    payload = jwt.verify(raw, env.NEXTAUTH_SECRET, { audience: TICKET_AUDIENCE }) as typeof payload;
  } catch {
    return null;
  }
  if (typeof payload.sub !== 'string' || typeof payload.jti !== 'string') return null;

  await connectToDatabase();
  const burned = await HealthProfile.findOneAndUpdate(
    { userId: payload.sub, connectTicketJti: payload.jti, connectTicketExpiresAt: { $gt: new Date() } },
    { $unset: { connectTicketJti: 1, connectTicketExpiresAt: 1 } }
  )
    .select('_id')
    .lean();
  return burned ? payload.sub : null;
}

// ---------------------------------------------------------------------------
// Nonce cookie
// ---------------------------------------------------------------------------

export function newNonce(): string {
  return crypto.randomBytes(24).toString('base64url');
}

function isSecureRequest(request: Request): boolean {
  const forwarded = request.headers.get('x-forwarded-proto');
  if (forwarded) return forwarded.split(',')[0].trim() === 'https';
  return new URL(request.url).protocol === 'https:';
}

/** `Set-Cookie` value binding the OAuth round trip to this browser. Lax: Google's redirect back is a top-level GET. */
export function nonceCookieHeader(request: Request, nonce: string | null): string {
  const parts = [
    `${NONCE_COOKIE}=${nonce ?? ''}`,
    `Path=${COOKIE_PATH}`,
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${nonce ? NONCE_MAX_AGE_S : 0}`,
  ];
  if (isSecureRequest(request)) parts.push('Secure');
  return parts.join('; ');
}

export function readNonceCookie(request: Request): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === NONCE_COOKIE) return rest.join('=') || null;
  }
  return null;
}

/** Constant-time comparison of the state's nonce with the cookie's. */
export function nonceMatches(expected: string | undefined, actual: string | null): boolean {
  if (!expected || !actual) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(actual);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------------
// The unverified-app allowance
// ---------------------------------------------------------------------------

/** Keyed hash of the Google health user id: the raw id is never stored. */
export function accountHashOf(healthUserId: string): string {
  return keyedHash(healthUserId, 'google-account');
}

/**
 * Google lets an unverified app be granted restricted scopes by 100 accounts
 * over the whole life of the Cloud project, and the counter cannot be reset.
 * Every completed consent screen uses a slot — also when linking then fails —
 * so each one is written to a ledger that is never deleted and holds no user id.
 */
export async function recordGrant(accountHash?: string): Promise<void> {
  try {
    if (accountHash) {
      // One slot per Google account, however often it reconnects.
      await HealthGrantLedger.updateOne(
        { accountHash },
        { $setOnInsert: { accountHash, at: new Date() } },
        { upsert: true }
      );
    } else {
      await HealthGrantLedger.create({ at: new Date() });
    }
  } catch (error) {
    healthLogError('google.ledger_failed', error);
  }
}

export async function googleGrantCount(): Promise<number> {
  const [known, anonymous] = await Promise.all([
    HealthGrantLedger.distinct('accountHash', { accountHash: { $type: 'string' } }),
    HealthGrantLedger.countDocuments({ accountHash: { $exists: false } }),
  ]);
  return known.length + anonymous;
}

/**
 * `true` when no new Google account may be linked. Someone who already has a
 * connection (re-linking after an expired grant, adding a missing scope)
 * holds a slot already and is let through.
 */
export async function isGoogleCapacityFull(userId?: string): Promise<boolean> {
  await connectToDatabase();
  if (userId && (await HealthConnection.exists({ userId, provider: GOOGLE_HEALTH_PROVIDER }))) return false;
  return (await googleGrantCount()) >= getHealthConfig().google.maxConnections;
}

// ---------------------------------------------------------------------------
// Pending grant → live connection
// ---------------------------------------------------------------------------

/** `true` when the Google account already feeds another app user. */
export async function isAccountLinkedElsewhere(accountHash: string, userId: string): Promise<boolean> {
  return Boolean(
    await HealthConnection.exists({ provider: GOOGLE_HEALTH_PROVIDER, accountHash, userId: { $ne: userId } })
  );
}

/**
 * Parks a grant next to whatever the user has now and returns the one-time
 * code for the app. A connection that is already syncing keeps doing so until
 * the code is confirmed.
 */
export async function storePendingGrant(
  userId: string,
  grant: { refreshToken: string; scopeKeys: HealthScopeKey[]; accountHash: string }
): Promise<string> {
  const code = crypto.randomBytes(32).toString('base64url');
  await HealthConnection.updateOne(
    { userId, provider: GOOGLE_HEALTH_PROVIDER },
    {
      $set: {
        pendingCodeHash: sha256(code),
        pendingExpiresAt: new Date(Date.now() + PENDING_MAX_AGE_MS),
        pendingRefreshTokenEnc: seal(grant.refreshToken, tokenAad(userId, GOOGLE_HEALTH_PROVIDER)),
        pendingGrantedScopes: grant.scopeKeys,
        pendingAccountHash: grant.accountHash,
      },
      // Nothing to show yet: a connection is born `pending` and goes live on confirmation.
      $setOnInsert: { status: 'pending' },
    },
    { upsert: true }
  );
  return code;
}

const PENDING_UNSET = {
  pendingCodeHash: 1,
  pendingExpiresAt: 1,
  pendingRefreshTokenEnc: 1,
  pendingGrantedScopes: 1,
  pendingAccountHash: 1,
} as const;

/** Revokes a sealed refresh token at Google unless some connection still relies on that Google account. */
async function revokeIfUnused(userId: string, sealed: string | undefined, accountHash: string | undefined): Promise<void> {
  if (!sealed) return;
  try {
    // Revoking clears every grant that Google account gave this project, so it
    // must not happen while any connection (this user's or another's) uses it.
    if (accountHash && (await HealthConnection.exists({ provider: GOOGLE_HEALTH_PROVIDER, accountHash }))) return;
    await revokeToken(open(sealed, tokenAad(userId, GOOGLE_HEALTH_PROVIDER)));
  } catch (error) {
    healthLogError('google.revoke_failed', error);
  }
}

export type ConfirmOutcome =
  | { ok: true; connectionId: string; scopeKeys: HealthScopeKey[] }
  | { ok: false; code: 'invalid_code' | 'already_linked' };

/**
 * Turns the pending grant into the user's live connection. `userId` comes from
 * the caller's Bearer session: the code alone is worth nothing.
 */
export async function confirmPendingGrant(userId: string, code: string): Promise<ConfirmOutcome> {
  await connectToDatabase();
  const now = new Date();
  const connection = await HealthConnection.findOne({
    userId,
    provider: GOOGLE_HEALTH_PROVIDER,
    pendingCodeHash: sha256(code),
    pendingExpiresAt: { $gt: now },
  })
    .select('+refreshTokenEnc +pendingRefreshTokenEnc')
    .lean();
  if (!connection?.pendingRefreshTokenEnc || !connection.pendingAccountHash) return { ok: false, code: 'invalid_code' };

  const accountHash = connection.pendingAccountHash;
  const scopeKeys = (connection.pendingGrantedScopes ?? []) as HealthScopeKey[];
  if (await isAccountLinkedElsewhere(accountHash, userId)) {
    await HealthConnection.updateOne({ _id: connection._id }, { $unset: PENDING_UNSET });
    return { ok: false, code: 'already_linked' };
  }

  const accountChanged = Boolean(connection.accountHash && connection.accountHash !== accountHash);
  // Types whose scope is granted now and was not before start their history from scratch.
  const hadScopes = new Set(accountChanged ? [] : connection.grantedScopes);
  const resetTypes = GOOGLE_DATA_TYPE_KEYS.filter(type => !hadScopes.has(GOOGLE_DATA_TYPES[type].scope));

  const unset: Record<string, 1> = {
    ...PENDING_UNSET,
    reauthSince: 1,
    lastErrorCode: 1,
    leaseUntil: 1,
    leaseOwner: 1,
  };
  for (const type of resetTypes) unset[`types.${type}`] = 1;
  if (accountChanged) Object.assign(unset, { lastSyncAt: 1, lastSuccessAt: 1, lastDeepSyncAt: 1 });

  let updated;
  try {
    updated = await HealthConnection.findOneAndUpdate(
      { _id: connection._id, pendingCodeHash: sha256(code) },
      {
        $set: {
          refreshTokenEnc: connection.pendingRefreshTokenEnc,
          grantedScopes: scopeKeys,
          accountHash,
          status: 'active',
          nextSyncAt: now,
          failures: 0,
        },
        $unset: unset,
      },
      { returnDocument: 'after' }
    )
      .select('_id')
      .lean();
  } catch (error) {
    // The unique index on the account caught a race with another user linking it.
    if ((error as { code?: number }).code === 11000) {
      await HealthConnection.updateOne({ _id: connection._id }, { $unset: PENDING_UNSET });
      return { ok: false, code: 'already_linked' };
    }
    throw error;
  }
  if (!updated) return { ok: false, code: 'invalid_code' };

  const connectionId = String(connection._id);
  forgetAccessToken(connectionId);

  if (accountChanged) {
    // Another Google account: what the old one synced does not belong beside it.
    const removed = await purgeSourceRows(userId, GOOGLE_HEALTH_PROVIDER);
    healthLog('google.account_switched', { connectionId, removed });
    await revokeIfUnused(userId, connection.refreshTokenEnc, connection.accountHash);
  }

  await recordConsentEvent({
    userId,
    type: 'connect',
    provider: GOOGLE_HEALTH_PROVIDER,
    scopes: scopeKeys,
    consentVersion: getHealthConfig().consentVersion,
  });
  return { ok: true, connectionId, scopeKeys };
}

/**
 * Drops grants nobody confirmed in time (daily maintenance, and the callback
 * when it has no app to hand the code to). A connection that never went live
 * is removed altogether.
 */
export async function discardPendingGrants(filter: { userId?: string; expiredBefore?: Date }): Promise<number> {
  await connectToDatabase();
  const query: Record<string, unknown> = { provider: GOOGLE_HEALTH_PROVIDER, pendingCodeHash: { $exists: true } };
  if (filter.userId) query.userId = filter.userId;
  if (filter.expiredBefore) query.pendingExpiresAt = { $lte: filter.expiredBefore };

  const stale = await HealthConnection.find(query).select('+pendingRefreshTokenEnc').lean();
  for (const connection of stale) {
    if (connection.status === 'pending') {
      await HealthConnection.deleteOne({ _id: connection._id, status: 'pending' });
    } else {
      await HealthConnection.updateOne({ _id: connection._id }, { $unset: PENDING_UNSET });
    }
    await revokeIfUnused(connection.userId, connection.pendingRefreshTokenEnc, connection.pendingAccountHash);
  }
  return stale.length;
}
