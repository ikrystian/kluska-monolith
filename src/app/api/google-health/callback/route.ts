import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/mongodb';
import { getHealthConfig } from '@/lib/health/config';
import { exchangeCode, getIdentity, GoogleOAuthError } from '@/lib/health/google/auth';
import { GoogleHealthApiError } from '@/lib/health/google/client';
import {
  accountHashOf,
  discardPendingGrants,
  isAccountLinkedElsewhere,
  nonceCookieHeader,
  nonceMatches,
  readNonceCookie,
  recordGrant,
  storePendingGrant,
} from '@/lib/health/google/connect';
import { healthLog, healthLogError } from '@/lib/health/log';
import { GOOGLE_HEALTH_PROVIDER, type HealthErrorCode } from '@/lib/health/types';
import { oauthPendingRedirect, oauthResultRedirect, readOAuthState, type OAuthState } from '@/lib/oauth-connect';

/**
 * Google sends the browser back here. Nothing goes live in this request: the
 * grant is parked as pending and the app gets a one-time code it has to
 * confirm with its own session (see lib/health/google/connect).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const state = readOAuthState(searchParams.get('state'), GOOGLE_HEALTH_PROVIDER);

  const finish = (response: NextResponse) => {
    // The nonce is single-use whatever the outcome.
    response.headers.append('Set-Cookie', nonceCookieHeader(request, null));
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('Referrer-Policy', 'no-referrer');
    return response;
  };
  const fail = (reason: HealthErrorCode, s: OAuthState | null = state) =>
    finish(oauthResultRedirect(s, GOOGLE_HEALTH_PROVIDER, reason));

  // Expired or forged state: we do not know who started this, so nothing is saved.
  if (!state) return fail('invalid_state', null);

  try {
    const config = getHealthConfig();
    if (!config.enabled) return fail('not_available');
    if (!config.google.configured) return fail('config_error');

    // Same browser that left through /connect?
    if (!nonceMatches(state.nonce, readNonceCookie(request))) return fail('invalid_state');

    // The user pressed "Cancel", or unticked everything on the consent screen.
    if (searchParams.get('error')) return fail('access_denied');
    const code = searchParams.get('code');
    if (!code) return fail('invalid_state');

    let grant;
    try {
      grant = await exchangeCode(code);
    } catch (error) {
      healthLogError('google.exchange_failed', error);
      return fail(error instanceof GoogleOAuthError && error.code === 'config_error' ? 'config_error' : 'token_exchange_failed');
    }

    await connectToDatabase();

    // From here on a Google account has passed the consent screen, which uses
    // up one slot of the unverified-app allowance whatever happens next.
    let healthUserId: string;
    try {
      ({ healthUserId } = await getIdentity(grant.accessToken));
    } catch (error) {
      await recordGrant();
      if (error instanceof GoogleHealthApiError) {
        // No Google Health profile on this account yet, or a legacy Fitbit login.
        if (error.code === 'no_health_profile') return fail('no_health_profile');
        if (error.code === 'forbidden') return fail('legacy_account');
        if (error.code === 'scope_missing') return fail('no_scopes');
      }
      healthLogError('google.identity_failed', error);
      return fail('upstream_unavailable');
    }

    const accountHash = accountHashOf(healthUserId);
    await recordGrant(accountHash);

    // No token is revoked on the failures below: revoking clears every grant
    // this Google account gave the project, including a working connection of
    // the app account it is already linked to.
    if (grant.scopeKeys.length === 0) return fail('no_scopes');
    if (!grant.refreshToken) return fail('no_refresh_token');
    if (await isAccountLinkedElsewhere(accountHash, state.sub)) return fail('already_linked');

    const pendingCode = await storePendingGrant(state.sub, {
      refreshToken: grant.refreshToken,
      scopeKeys: grant.scopeKeys,
      accountHash,
    });

    const redirect = oauthPendingRedirect(state, GOOGLE_HEALTH_PROVIDER, pendingCode);
    if (!redirect) {
      // No app to hand the code to (the legacy web panel cannot confirm it).
      await discardPendingGrants({ userId: state.sub });
      return fail('invalid_state');
    }
    healthLog('google.grant_pending', { scopes: grant.scopeKeys.length });
    return finish(redirect);
  } catch (error) {
    healthLogError('google.callback_failed', error);
    return fail('internal');
  }
}
