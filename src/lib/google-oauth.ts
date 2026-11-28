import 'server-only';
import crypto from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';
import jwt from 'jsonwebtoken';
import { NextResponse } from 'next/server';
import { env } from '@/lib/env';
import { isAllowedReturnOrigin } from '@/lib/allowed-origins';

export type GoogleAuthOriginRoute = 'login' | 'register';
type Platform = 'capacitor' | 'web';

export interface GoogleAuthState {
  platform: Platform;
  returnTo?: string;
  guestUserId?: string;
  from: GoogleAuthOriginRoute;
}

export interface GoogleExchangePayload {
  sub: string;
  isNewAccount: boolean;
  upgradedGuest: boolean;
}

const STATE_AUDIENCE = 'google-auth-state';
const STATE_MAX_AGE = 15 * 60; // 15 minutes to finish Google consent
const EXCHANGE_AUDIENCE = 'google-auth-exchange';
const EXCHANGE_MAX_AGE = 120; // 2 minutes for the app to redeem the code over HTTPS

const APP_DEEP_LINK = 'leniwakluska.com://app';
const CALLBACK_SPA_ROUTE = '/auth/google';
const UPLOAD_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), 'upload-data');
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const AVATAR_EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

/**
 * Downloads the user's Google profile picture into `upload-data/` so it is
 * served from our own origin with CORS headers and doesn't rely on external
 * Google CDN links. Falls back to the remote URL if downloading fails.
 */
export async function importGoogleAvatar(pictureUrl: string | undefined): Promise<string | undefined> {
  const raw = pictureUrl?.trim();
  if (!raw) return undefined;

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== 'https:') return undefined;

  // Google userinfo URLs default to `=s96-c`; request a sharper 400px image first.
  const hiRes = raw.replace(/=s\d+-c$/, '=s400-c');
  const candidates = hiRes !== raw ? [hiRes, raw] : [raw];

  for (const candidate of candidates) {
    try {
      const response = await fetch(candidate, { signal: AbortSignal.timeout(5000) });
      if (!response.ok) continue;

      const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      const ext = AVATAR_EXT_BY_TYPE[contentType];
      if (!ext) continue;

      const contentLength = Number(response.headers.get('content-length') || 0);
      if (contentLength > MAX_AVATAR_BYTES) continue;

      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.length === 0 || buffer.length > MAX_AVATAR_BYTES) continue;

      await mkdir(UPLOAD_DIR, { recursive: true });
      const filename = `${crypto.randomUUID()}.${ext}`;
      await writeFile(path.join(/* turbopackIgnore: true */ UPLOAD_DIR, filename), buffer);
      return `/upload-data/${filename}`;
    } catch {
      // Try next candidate or fall back to remote URL below.
    }
  }

  return raw;
}

export function getGoogleOAuthConfig(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret };
}

export function getGoogleRedirectUri(): string {
  const explicit = process.env.GOOGLE_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  const base = (process.env.NEXTAUTH_URL || process.env.APP_URL || 'http://localhost:3001').replace(/\/$/, '');
  return `${base}/api/auth/google/callback`;
}

function sanitizeReturnTo(raw: string | null): string | undefined {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
    if (!isAllowedReturnOrigin(url.origin)) return undefined;
    return `${url.origin}${url.pathname}`;
  } catch {
    return undefined;
  }
}

export function stateFromGoogleParams(
  searchParams: URLSearchParams,
  guestUserId?: string
): GoogleAuthState {
  const platform: Platform = searchParams.get('platform') === 'capacitor' ? 'capacitor' : 'web';
  const returnTo = platform === 'web' ? sanitizeReturnTo(searchParams.get('returnTo')) : undefined;
  const from: GoogleAuthOriginRoute = searchParams.get('from') === 'register' ? 'register' : 'login';
  return {
    platform,
    ...(returnTo ? { returnTo } : {}),
    ...(guestUserId ? { guestUserId } : {}),
    from,
  };
}

export function createGoogleAuthState(
  searchParams: URLSearchParams,
  guestUserId?: string
): string {
  const payload = stateFromGoogleParams(searchParams, guestUserId);
  return jwt.sign(payload, env.NEXTAUTH_SECRET, {
    audience: STATE_AUDIENCE,
    expiresIn: STATE_MAX_AGE,
  });
}

export function readGoogleAuthState(raw: string | null): GoogleAuthState | null {
  if (!raw) return null;
  try {
    const payload = jwt.verify(raw, env.NEXTAUTH_SECRET, { audience: STATE_AUDIENCE }) as GoogleAuthState;
    if (payload.platform !== 'capacitor' && payload.platform !== 'web') return null;
    return payload;
  } catch {
    return null;
  }
}

export function createGoogleExchangeCode(payload: GoogleExchangePayload): string {
  return jwt.sign(payload, env.NEXTAUTH_SECRET, {
    audience: EXCHANGE_AUDIENCE,
    expiresIn: EXCHANGE_MAX_AGE,
  });
}

export function readGoogleExchangeCode(code: string): GoogleExchangePayload | null {
  try {
    const payload = jwt.verify(code, env.NEXTAUTH_SECRET, {
      audience: EXCHANGE_AUDIENCE,
    }) as GoogleExchangePayload;
    if (!payload.sub) return null;
    return {
      sub: payload.sub,
      isNewAccount: Boolean(payload.isNewAccount),
      upgradedGuest: Boolean(payload.upgradedGuest),
    };
  } catch {
    return null;
  }
}

export function googleConnectFailure(searchParams: URLSearchParams, reason: string): NextResponse {
  return googleAuthResultRedirect(stateFromGoogleParams(searchParams), { error: reason });
}

export function googleAuthResultRedirect(
  state: GoogleAuthState | null,
  outcome: { code: string } | { error: string }
): NextResponse {
  const params = new URLSearchParams();
  if ('code' in outcome) {
    params.set('code', outcome.code);
  } else {
    params.set('error', outcome.error);
  }
  if (state?.from) {
    params.set('from', state.from);
  }

  if (state?.platform === 'capacitor') {
    return NextResponse.redirect(`${APP_DEEP_LINK}${CALLBACK_SPA_ROUTE}?${params}`, 302);
  }

  if (state?.returnTo) {
    return NextResponse.redirect(`${state.returnTo}#${CALLBACK_SPA_ROUTE}?${params}`, 302);
  }

  if (!state) {
    return expiredGoogleStatePage();
  }

  // Fallback for direct browser hits without returnTo (e.g. local test)
  const webAppUrl = (process.env.NEXTAUTH_URL || process.env.APP_URL || 'http://localhost:3001').replace(/\/$/, '');
  const errorSuffix = 'error' in outcome ? `?googleError=${encodeURIComponent(outcome.error)}` : '';
  return NextResponse.redirect(`${webAppUrl}/${state.from}${errorSuffix}`, 302);
}

function expiredGoogleStatePage(): NextResponse {
  const appLink = `${APP_DEEP_LINK}${CALLBACK_SPA_ROUTE}?error=expired`;
  const html = `<!DOCTYPE html>
<html lang="pl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Nie udało się zalogować przez Google</title>
</head>
<body style="font-family: system-ui, -apple-system, sans-serif; text-align: center; padding: 48px 20px; background: #0f172a; color: #f8fafc;">
  <h2 style="font-size: 22px; margin-bottom: 12px;">Sesja logowania wygasła</h2>
  <p style="color: #94a3b8; margin-bottom: 28px;">Logowanie przez Google trwało zbyt długo. Wróć do aplikacji i spróbuj ponownie.</p>
  <a href="${appLink}" style="display: inline-block; padding: 12px 24px; background: #FF6A29; color: #fff; border-radius: 999px; text-decoration: none; font-weight: 600;">Wróć do aplikacji</a>
</body>
</html>`;
  return new NextResponse(html, { status: 400, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
