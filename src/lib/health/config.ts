/**
 * Configuration of the health sync, read from the environment.
 *
 * Lazy and forgiving on purpose: nothing is read at import time and a missing
 * or malformed value switches part of the feature off instead of failing the
 * boot. `process.env` is read on every call (it is cheap), so a test or a
 * script can change a variable and see the effect at once.
 */
import { hasHealthKeyring } from '@/lib/secret-box';

/** Version of the consent text the user accepts. Bump it whenever that text changes. */
export const HEALTH_CONSENT_VERSION = '2026-11';

export interface HealthConfig {
  /** `HEALTH_ENABLED`. While `false` every health route answers `not_available`. */
  enabled: boolean;
  consentVersion: string;
  /** The hourly sync and the daily clean-up run in this process. Always `false` while the feature is off. */
  schedulerEnabled: boolean;
  google: {
    /** OAuth client id, client secret and the token encryption key are all present. */
    configured: boolean;
    clientId?: string;
    clientSecret?: string;
    redirectUri: string;
    authUrl: string;
    tokenUrl: string;
    revokeUrl: string;
    apiBaseUrl: string;
    /** Cap on Google accounts that may ever connect (lifetime limit of an unverified app). */
    maxConnections: number;
  };
}

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const GOOGLE_API_BASE_URL = 'https://health.googleapis.com/v4';

/** Stays under Google's 100 lifetime users of an unverified app, with room for test accounts. */
const DEFAULT_MAX_CONNECTIONS = 90;
const CALLBACK_PATH = '/api/google-health/callback';

function text(name: string): string | undefined {
  return process.env[name]?.trim() || undefined;
}

/** `1`/`true` and `0`/`false`; anything else counts as not set. */
function flag(name: string): boolean | undefined {
  const value = text(name)?.toLowerCase();
  if (value === '1' || value === 'true') return true;
  if (value === '0' || value === 'false') return false;
  return undefined;
}

function trimSlashes(value: string): string {
  return value.replace(/\/+$/, '');
}

/** An http(s) base URL without trailing slashes; `undefined` for anything else. */
function baseUrl(name: string): string | undefined {
  const value = text(name);
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? trimSlashes(value) : undefined;
  } catch {
    return undefined;
  }
}

function maxConnections(): number {
  const value = text('GOOGLE_HEALTH_MAX_CONNECTIONS');
  if (!value || !/^\d+$/.test(value)) return DEFAULT_MAX_CONNECTIONS;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : DEFAULT_MAX_CONNECTIONS;
}

export function getHealthConfig(): HealthConfig {
  const production = process.env.NODE_ENV === 'production';
  const enabled = flag('HEALTH_ENABLED') === true;

  // Deliberately no fallback to the sign-in client (GOOGLE_CLIENT_ID): the
  // restricted health scopes belong to their own OAuth client and Cloud project.
  const clientId = text('GOOGLE_HEALTH_CLIENT_ID');
  const clientSecret = text('GOOGLE_HEALTH_CLIENT_SECRET');

  // The address overrides exist for scripts/fake-google-health.ts. Production
  // ignores them: there they could only send tokens to the wrong host.
  const oauthBase = production ? undefined : baseUrl('GOOGLE_HEALTH_OAUTH_BASE_URL');
  const apiBase = production ? undefined : baseUrl('GOOGLE_HEALTH_API_BASE_URL');

  const appUrl = trimSlashes(text('NEXTAUTH_URL') ?? text('APP_URL') ?? 'http://localhost:3001');

  return {
    enabled,
    consentVersion: HEALTH_CONSENT_VERSION,
    // Same convention as the welcome-message scheduler: off outside production
    // unless asked for, because a local server usually points at the shared
    // database and must not take over the real sync queue.
    schedulerEnabled: enabled && (flag('HEALTH_SYNC_SCHEDULER') ?? production),
    google: {
      // Without the keyring a refresh token could not be stored, so the Google path stays closed.
      configured: Boolean(clientId && clientSecret) && hasHealthKeyring(),
      clientId,
      clientSecret,
      redirectUri: text('GOOGLE_HEALTH_REDIRECT_URI') ?? `${appUrl}${CALLBACK_PATH}`,
      authUrl: oauthBase ? `${oauthBase}/o/oauth2/v2/auth` : GOOGLE_AUTH_URL,
      tokenUrl: oauthBase ? `${oauthBase}/token` : GOOGLE_TOKEN_URL,
      revokeUrl: oauthBase ? `${oauthBase}/revoke` : GOOGLE_REVOKE_URL,
      apiBaseUrl: apiBase ?? GOOGLE_API_BASE_URL,
      maxConnections: maxConnections(),
    },
  };
}
