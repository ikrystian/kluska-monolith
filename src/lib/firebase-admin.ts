import { cert, getApps, initializeApp, type App, type ServiceAccount } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';

let app: App | null = null;
let lastInitError: string | null = null;
let initSource: FirebaseConfigSource = 'none';
let configuredProjectId: string | undefined;

export type FirebaseConfigSource =
  | 'service-account-json'
  | 'env-vars'
  | 'adc'
  | 'none';

export interface FirebaseAdminStatus {
  configured: boolean;
  source: FirebaseConfigSource;
  projectId?: string;
  error?: string;
}

function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function normalizePrivateKey(raw: string): string {
  return stripWrappingQuotes(raw).replace(/\\n/g, '\n');
}

function looksLikePemPrivateKey(value: string): boolean {
  const normalized = stripWrappingQuotes(value);
  return normalized.includes('-----BEGIN ') && normalized.includes('PRIVATE KEY-----');
}

function parseServiceAccountJson(raw: string): ServiceAccount | null {
  const trimmed = stripWrappingQuotes(raw);
  if (!trimmed) return null;

  const candidates = [trimmed];
  if (!trimmed.startsWith('{') && !looksLikePemPrivateKey(trimmed)) {
    try {
      candidates.push(Buffer.from(trimmed, 'base64').toString('utf8').trim());
    } catch {
      // Not base64 — fall through and let JSON parsing fail if invalid.
    }
  }

  for (const candidate of candidates) {
    if (!candidate.startsWith('{')) continue;
    const parsed = JSON.parse(candidate) as Record<string, unknown>;
    const projectId = typeof parsed.project_id === 'string' ? parsed.project_id : typeof parsed.projectId === 'string' ? parsed.projectId : undefined;
    const clientEmail = typeof parsed.client_email === 'string' ? parsed.client_email : typeof parsed.clientEmail === 'string' ? parsed.clientEmail : undefined;
    const privateKeyRaw = typeof parsed.private_key === 'string' ? parsed.private_key : typeof parsed.privateKey === 'string' ? parsed.privateKey : undefined;

    if (!projectId || !clientEmail || !privateKeyRaw) {
      throw new Error('Service account JSON must contain project_id, client_email, and private_key');
    }

    return {
      projectId,
      clientEmail,
      privateKey: normalizePrivateKey(privateKeyRaw),
    };
  }

  return null;
}

/**
 * Lazily initializes the Firebase Admin app used to send native push (FCM)
 * messages. Picks up credentials from, in order:
 *  1. `FIREBASE_SERVICE_ACCOUNT_KEY` — full service account JSON (raw or base64).
 *  2. Separate env variables: `FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL`
 *     + `FIREBASE_PRIVATE_KEY` (or a raw PEM private key placed directly in
 *     `FIREBASE_SERVICE_ACCOUNT_KEY`).
 *  3. Ambient application-default credentials (`GOOGLE_APPLICATION_CREDENTIALS`).
 *
 * Returns null if none is configured so callers can report "not configured"
 * cleanly instead of throwing.
 */
function getFirebaseApp(): App | null {
  if (app) return app;
  if (getApps().length > 0) {
    app = getApps()[0];
    if (initSource === 'none') initSource = 'adc';
    return app;
  }

  const serviceAccountKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY?.trim();
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKeyEnv = process.env.FIREBASE_PRIVATE_KEY?.trim();

  try {
    if (serviceAccountKey) {
      const parsed = parseServiceAccountJson(serviceAccountKey);
      if (parsed) {
        app = initializeApp({ credential: cert(parsed), projectId: parsed.projectId });
        initSource = 'service-account-json';
        configuredProjectId = parsed.projectId;
        lastInitError = null;
        return app;
      }
    }

    const rawPrivateKey = privateKeyEnv || (serviceAccountKey && looksLikePemPrivateKey(serviceAccountKey) ? serviceAccountKey : '');
    if (rawPrivateKey || projectId || clientEmail) {
      const missing: string[] = [];
      if (!projectId) missing.push('FIREBASE_PROJECT_ID');
      if (!clientEmail) missing.push('FIREBASE_CLIENT_EMAIL');
      if (!rawPrivateKey) missing.push('FIREBASE_PRIVATE_KEY');

      if (missing.length > 0) {
        lastInitError = `Brakujące zmienne Firebase Admin: ${missing.join(', ')}`;
        return null;
      }

      // The usual mix-up: the 39-char API key ("AIza…") from google-services.json
      // pasted here. Only the service account's `private_key` can sign FCM requests.
      if (!looksLikePemPrivateKey(rawPrivateKey)) {
        lastInitError =
          'FIREBASE_PRIVATE_KEY nie jest kluczem prywatnym konta serwisowego — wklej pole "private_key" ' +
          '(blok "-----BEGIN PRIVATE KEY-----") z pliku JSON konta usługi, a nie klucz API z google-services.json';
        return null;
      }

      app = initializeApp({
        credential: cert({
          projectId,
          clientEmail,
          privateKey: normalizePrivateKey(rawPrivateKey),
        }),
        projectId,
      });
      initSource = 'env-vars';
      configuredProjectId = projectId;
      lastInitError = null;
      return app;
    }

    if (serviceAccountKey) {
      lastInitError = 'FIREBASE_SERVICE_ACCOUNT_KEY nie zawiera poprawnego JSON-a konta serwisowego';
      return null;
    }

    if (process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()) {
      app = initializeApp();
      initSource = 'adc';
      lastInitError = null;
      return app;
    }

    lastInitError = 'Brak konfiguracji Firebase Admin w zmiennych środowiskowych';
  } catch (error: any) {
    lastInitError = error?.message || 'Nie udało się zainicjalizować Firebase Admin';
    console.error('Failed to initialize Firebase Admin:', error);
  }
  return null;
}

export function isFirebaseAdminConfigured(): boolean {
  return getFirebaseApp() !== null;
}

export function getFirebaseAdminStatus(): FirebaseAdminStatus {
  const firebaseApp = getFirebaseApp();
  return {
    configured: firebaseApp !== null,
    source: firebaseApp ? initSource : 'none',
    projectId: configuredProjectId || (firebaseApp?.options?.projectId as string | undefined) || process.env.FIREBASE_PROJECT_ID?.trim() || undefined,
    error: firebaseApp ? undefined : lastInitError ?? undefined,
  };
}

export interface NativePushPayload {
  title: string;
  body: string;
  /** Optional in-app route (e.g. "/athlete/chat") opened when the notification is tapped. */
  url?: string;
  /** Extra string key-value pairs forwarded in FCM `data`. */
  data?: Record<string, string>;
}

export interface NativePushSendResult {
  token: string;
  success: boolean;
  shouldDelete: boolean;
  error?: string;
}

export async function sendNativePush(token: string, payload: NativePushPayload): Promise<NativePushSendResult> {
  const firebaseApp = getFirebaseApp();
  if (!firebaseApp) {
    return {
      token,
      success: false,
      shouldDelete: false,
      error: lastInitError || 'Firebase Admin not configured',
    };
  }

  try {
    const dataPayload: Record<string, string> = {
      ...(payload.data ?? {}),
      ...(payload.url ? { url: payload.url } : {}),
    };
    await getMessaging(firebaseApp).send({
      token,
      notification: { title: payload.title, body: payload.body },
      data: Object.keys(dataPayload).length > 0 ? dataPayload : undefined,
      // High priority + the channel the app creates at startup => heads-up banner.
      android: {
        priority: 'high',
        notification: { channelId: 'default', sound: 'default' },
      },
      apns: {
        payload: { aps: { sound: 'default' } },
      },
    });
    return { token, success: true, shouldDelete: false };
  } catch (error: any) {
    // These codes mean the token is dead (app uninstalled, token rotated,
    // etc.) — the push service itself says so, so it's safe to drop it.
    const deadTokenCodes = [
      'messaging/registration-token-not-registered',
      'messaging/invalid-registration-token',
      'messaging/invalid-argument',
    ];
    return {
      token,
      success: false,
      shouldDelete: deadTokenCodes.includes(error?.code),
      error: error?.message || 'Unknown error',
    };
  }
}
