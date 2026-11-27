import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { User } from '@/models/User';
import {
  createGoogleAuthState,
  getGoogleOAuthConfig,
  getGoogleRedirectUri,
  googleConnectFailure,
} from '@/lib/google-oauth';

/**
 * Starts the Google OAuth 2.0 Authorization Code flow for the athlete SPA /
 * Capacitor app. If the caller passes a guest Bearer `?token=`, we verify it
 * here and bind `guestUserId` into the signed `state` so the callback upgrades
 * that guest account in place instead of creating a new user.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  try {
    const config = getGoogleOAuthConfig();
    if (!config) {
      return googleConnectFailure(searchParams, 'config_error');
    }

    let guestUserId: string | undefined;
    const requestUser = await getRequestUser(request);
    if (requestUser?.isGuest) {
      await connectToDatabase();
      const guestUser = await User.findOne({ _id: requestUser.id, isGuest: true }).select('_id').lean();
      if (guestUser) {
        guestUserId = String(guestUser._id);
      }
    }

    const state = createGoogleAuthState(searchParams, guestUserId);

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', config.clientId);
    authUrl.searchParams.set('redirect_uri', getGoogleRedirectUri());
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', 'openid email profile');
    authUrl.searchParams.set('prompt', 'select_account');
    authUrl.searchParams.set('state', state);

    return NextResponse.redirect(authUrl.toString());
  } catch (error) {
    console.error('Error initiating Google OAuth:', error);
    return googleConnectFailure(searchParams, 'server_error');
  }
}
