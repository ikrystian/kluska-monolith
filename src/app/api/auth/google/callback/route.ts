import { NextRequest } from 'next/server';
import { connectToDatabase } from '@/lib/mongodb';
import { User, type IUser } from '@/models/User';
import { TERMS_VERSION, markEmailVerified, releaseUnconfirmedEmail, sendWelcomeEmail, unknownPassword } from '@/lib/account';
import { WELCOME_MESSAGE_DELAY_MS } from '@/lib/welcome-message';
import { recordRegistrationConsent } from '@/lib/consent';
import {
  createGoogleExchangeCode,
  getGoogleOAuthConfig,
  getGoogleRedirectUri,
  googleAuthResultRedirect,
  importGoogleAvatar,
  readGoogleAuthState,
} from '@/lib/google-oauth';

interface GoogleUserInfo {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

function resolveDisplayName(currentName: string | undefined, googleName: string | undefined, email: string): string {
  const existing = currentName?.trim();
  if (existing && existing !== 'GymBro') return existing;
  const fromGoogle = googleName?.trim();
  if (fromGoogle) return fromGoogle;
  return email.split('@')[0] || 'Sportowiec';
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code');
  const rawState = searchParams.get('state');
  const oauthError = searchParams.get('error');

  const state = readGoogleAuthState(rawState);
  const fail = (reason: string) => googleAuthResultRedirect(state, { error: reason });

  try {
    if (oauthError) {
      return fail(oauthError);
    }

    if (!state) {
      return fail('invalid_state');
    }

    if (!code) {
      return fail('missing_params');
    }

    const config = getGoogleOAuthConfig();
    if (!config) {
      return fail('config_error');
    }

    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: getGoogleRedirectUri(),
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error('Google token exchange failed:', errorText);
      return fail('token_exchange_failed');
    }

    const tokenData = (await tokenResponse.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return fail('token_exchange_failed');
    }

    const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });

    if (!profileResponse.ok) {
      return fail('profile_fetch_failed');
    }

    const profile = (await profileResponse.json()) as GoogleUserInfo;
    if (!profile.sub || !profile.email) {
      return fail('missing_profile');
    }

    if (profile.email_verified !== true) {
      return fail('email_not_verified');
    }

    const normalizedEmail = profile.email.toLowerCase().trim();

    await connectToDatabase();

    const [existingByGoogle, existingByEmail] = await Promise.all([
      User.findOne({ googleId: profile.sub }),
      User.findOne({ email: normalizedEmail }),
    ]);

    let user: IUser | null = null;
    let isNewAccount = false;
    let upgradedGuest = false;

    if (state.guestUserId) {
      // Upgrading a guest account: never silently abandon the guest's device
      // data if this Google account already belongs to another user.
      if (
        (existingByGoogle && existingByGoogle._id.toString() !== state.guestUserId) ||
        (existingByEmail && existingByEmail._id.toString() !== state.guestUserId)
      ) {
        return fail('account_already_exists');
      }

      const guestUser = await User.findOne({ _id: state.guestUserId, isGuest: true });
      if (guestUser) {
        guestUser.name = resolveDisplayName(guestUser.name, profile.name, normalizedEmail);
        guestUser.email = normalizedEmail;
        guestUser.googleId = profile.sub;
        guestUser.termsAcceptedAt = new Date();
        guestUser.termsVersion = TERMS_VERSION;
        if (!guestUser.avatarUrl && profile.picture) {
          guestUser.avatarUrl = await importGoogleAvatar(profile.picture);
        }
        markEmailVerified(guestUser);
        if (!guestUser.welcomeMessageSentAt && !guestUser.welcomeMessageDueAt) {
          guestUser.welcomeMessageDueAt = new Date(Date.now() + WELCOME_MESSAGE_DELAY_MS);
        }
        await guestUser.save();
        void sendWelcomeEmail(guestUser).catch((err) => console.error('Google welcome email failed:', err));
        user = guestUser;
        upgradedGuest = true;
      }
    }

    if (!user) {
      let existing = existingByGoogle ?? existingByEmail;
      // Nobody ever proved that this address is theirs, so whoever typed it in must not keep
      // a way into the account: the password they chose stops working, and a guest account
      // stays with the device it belongs to instead of becoming this person's.
      if (existing && !existing.googleId && existing.emailVerified === false) {
        if (existing.isGuest) {
          releaseUnconfirmedEmail(existing);
          await existing.save();
          existing = null;
        } else {
          existing.password = unknownPassword();
        }
      }
      if (existing) {
        if (existing.role === 'admin') {
          return fail('admin_not_allowed');
        }

        let dirty = false;
        const isFirstGoogleLogin = !existing.googleId;
        if (isFirstGoogleLogin) {
          existing.googleId = profile.sub;
          dirty = true;
        }
        if (existing.emailVerified === false || existing.isGuest) {
          markEmailVerified(existing);
          dirty = true;
        }
        if (isFirstGoogleLogin && !existing.avatarUrl && profile.picture) {
          existing.avatarUrl = await importGoogleAvatar(profile.picture);
          dirty = true;
        }
        if (dirty) {
          await existing.save();
        }
        user = existing;
      } else {
        try {
          const avatarUrl = await importGoogleAvatar(profile.picture);
          const created = new User({
            name: resolveDisplayName(undefined, profile.name, normalizedEmail),
            email: normalizedEmail,
            // Google users have no password; random value satisfies schema and
            // prevents credential login unless they set one via password reset.
            password: unknownPassword(),
            role: 'athlete',
            googleId: profile.sub,
            emailVerified: true,
            emailVerifiedAt: new Date(),
            termsAcceptedAt: new Date(),
            termsVersion: TERMS_VERSION,
            welcomeMessageDueAt: new Date(Date.now() + WELCOME_MESSAGE_DELAY_MS),
            ...(avatarUrl ? { avatarUrl } : {}),
          });
          await created.save();
          void sendWelcomeEmail(created).catch((err) => console.error('Google welcome email failed:', err));
          user = created;
          isNewAccount = true;
        } catch (error: unknown) {
          // Concurrent callback race on the same Google account or email.
          if (error && typeof error === 'object' && 'code' in error && error.code === 11000) {
            user = await User.findOne({ $or: [{ googleId: profile.sub }, { email: normalizedEmail }] });
          }
          if (!user) throw error;
          if (user.role === 'admin') {
            return fail('admin_not_allowed');
          }
        }
      }
    }

    // GDPR: a new account (or a guest turned into one) accepted the terms on the Google notice.
    if (isNewAccount || upgradedGuest) {
      await recordRegistrationConsent({
        userId: user._id.toString(),
        email: user.email,
        method: upgradedGuest ? 'guest_google' : 'google',
        request,
        acceptedAt: user.termsAcceptedAt ?? new Date(),
      });
    }

    const exchangeCode = createGoogleExchangeCode({
      sub: user._id.toString(),
      isNewAccount,
      upgradedGuest,
    });

    return googleAuthResultRedirect(state, { code: exchangeCode });
  } catch (error) {
    console.error('Error in Google OAuth callback:', error);
    return fail('server_error');
  }
}
