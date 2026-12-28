import { NextAuthOptions } from 'next-auth';
import { verifyImpersonationToken } from '@/lib/jwt';
import CredentialsProvider from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { connectToDatabase } from '@/lib/mongodb';
import { User } from '@/models/User';
import { env } from '@/lib/env';
import { clientIp } from '@/lib/request-meta';
import { createRateLimiter, TOO_MANY_ATTEMPTS } from '@/lib/rate-limit';

export const EMAIL_NOT_VERIFIED = 'EMAIL_NOT_VERIFIED';

const INVALID_CREDENTIALS = 'Nieprawidłowy e-mail lub hasło.';

const LOGIN_WINDOW_MS = 15 * 60_000;
// Failed logins only. Per account *and* address, so a stranger guessing
// someone's password can't lock the owner out of their own network.
const failedByAccount = createRateLimiter({ limit: 10, windowMs: LOGIN_WINDOW_MS });
const failedByIp = createRateLimiter({ limit: 50, windowMs: LOGIN_WINDOW_MS });

export class LoginBlockedError extends Error {
  constructor(readonly retryAfter: number) {
    super(TOO_MANY_ATTEMPTS);
  }
}

export interface VerifiedCredentialsUser {
  id: string;
  email: string;
  name: string;
  role: 'athlete' | 'trainer' | 'admin';
}

/**
 * Shared email/password check used by both the NextAuth credentials provider
 * (cookie-based sessions, web app) and the /api/auth/token endpoint (Bearer
 * tokens for the athlete SPA/Capacitor). Keeping one implementation avoids
 * the two auth paths drifting apart.
 */
export async function verifyCredentials(
  email: unknown,
  password: unknown,
  headers: Headers
): Promise<VerifiedCredentialsUser> {
  // The JSON route could otherwise pass a query object instead of an address.
  if (typeof email !== 'string' || typeof password !== 'string') throw new Error(INVALID_CREDENTIALS);

  const ip = clientIp(headers);
  const accountKey = `${ip ?? '-'}|${email.toLowerCase().trim()}`;
  const wait = Math.max(failedByAccount.retryAfter(accountKey), ip ? failedByIp.retryAfter(ip) : 0);
  if (wait > 0) throw new LoginBlockedError(wait);
  const countFailure = () => {
    failedByAccount.hit(accountKey);
    if (ip) failedByIp.hit(ip);
  };

  await connectToDatabase();

  // Addresses are saved in lower case; the exact spelling goes first for accounts older than that rule.
  const address = email.trim();
  const user =
    (await User.findOne({ email: address }).select('+password')) ??
    (await User.findOne({ email: address.toLowerCase() }).select('+password'));

  // One message for both cases, so the form doesn't reveal which e-mails have an account.
  if (!user) {
    countFailure();
    throw new Error(INVALID_CREDENTIALS);
  }

  const isPasswordValid = await bcrypt.compare(password, user.password);

  if (!isPasswordValid) {
    countFailure();
    throw new Error(INVALID_CREDENTIALS);
  }
  failedByAccount.reset(accountKey);

  // Checked only after the password so it doesn't reveal unverified accounts.
  if (user.emailVerified === false) {
    throw new Error(EMAIL_NOT_VERIFIED);
  }

  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
  };
}

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
        rememberMe: { label: 'Remember Me', type: 'checkbox' },
        impersonationToken: { label: 'Impersonation token', type: 'text' },
      },
      async authorize(credentials, req) {
        await connectToDatabase();

        // Impersonation: only with a signed, short-lived token from /api/auth/impersonate,
        // which is the one place that checks the caller is an admin.
        if (credentials?.impersonationToken) {
          const grant = verifyImpersonationToken(credentials.impersonationToken);
          if (!grant) {
            throw new Error('Impersonation token is invalid or expired');
          }

          const [targetUser, grantingAdmin] = await Promise.all([User.findById(grant.sub), User.findById(grant.by)]);
          // The admin must still be an admin when the token is redeemed.
          if (!targetUser || !grantingAdmin || grantingAdmin.role !== 'admin') {
            throw new Error('User not found');
          }

          return {
            id: targetUser._id.toString(),
            email: targetUser.email,
            name: targetUser.name,
            role: targetUser.role,
            rememberMe: false,
          };
        }

        // Regular login
        if (!credentials?.email || !credentials?.password) {
          throw new Error('Email and password are required');
        }

        const user = await verifyCredentials(
          credentials.email,
          credentials.password,
          new Headers((req?.headers ?? {}) as Record<string, string>)
        );

        return {
          ...user,
          rememberMe: credentials.rememberMe === 'true',
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.rememberMe = (user as any).rememberMe || false;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id;
        session.user.role = token.role;
      }
      return session;
    },
  },
  pages: {
    signIn: '/login',
  },
  session: {
    strategy: 'jwt',
    maxAge: 24 * 60 * 60, // 24 godziny (domyślnie)
  },
  jwt: {
    maxAge: 30 * 24 * 60 * 60, // 30 dni dla "Zapamiętaj mnie"
  },
  secret: env.NEXTAUTH_SECRET,
  events: {
    async signIn({ user, account, profile, isNewUser }) {
      // Logowanie dla debugowania
      // console.log('User signed in:', user.email);
    },
  },
};

