import { NextRequest, NextResponse } from 'next/server';
import { getHealthConfig } from '@/lib/health/config';
import { buildAuthorizeUrl } from '@/lib/health/google/auth';
import { consumeConnectTicket, newNonce, nonceCookieHeader } from '@/lib/health/google/connect';
import { healthLogError } from '@/lib/health/log';
import { GOOGLE_HEALTH_PROVIDER } from '@/lib/health/types';
import { createOAuthState, oauthConnectFailure } from '@/lib/oauth-connect';

/**
 * Opened by the browser (a Custom Tab in the Android app, a full-page
 * navigation on the web) with the ticket from `/connect-ticket`. Burns the
 * ticket, ties the round trip to this browser with a nonce cookie and sends
 * it to Google's consent screen.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  try {
    const config = getHealthConfig();
    if (!config.enabled) return oauthConnectFailure(GOOGLE_HEALTH_PROVIDER, searchParams, 'not_available');
    if (!config.google.configured) return oauthConnectFailure(GOOGLE_HEALTH_PROVIDER, searchParams, 'config_error');

    const userId = await consumeConnectTicket(searchParams.get('ticket'));
    if (!userId) return oauthConnectFailure(GOOGLE_HEALTH_PROVIDER, searchParams, 'invalid_ticket');

    const nonce = newNonce();
    const state = createOAuthState(userId, GOOGLE_HEALTH_PROVIDER, searchParams, { nonce });
    const response = NextResponse.redirect(buildAuthorizeUrl({ state }), 302);
    response.headers.append('Set-Cookie', nonceCookieHeader(request, nonce));
    response.headers.set('Cache-Control', 'no-store');
    response.headers.set('Referrer-Policy', 'no-referrer');
    return response;
  } catch (error) {
    healthLogError('google.connect_failed', error);
    return oauthConnectFailure(GOOGLE_HEALTH_PROVIDER, searchParams, 'internal');
  }
}
