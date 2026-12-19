import 'server-only';
import { ConsentRecord, type ConsentMethod, type IClientInfo, type IConsentItem } from '@/models/ConsentRecord';
import { PRIVACY_POLICY_VERSION, TERMS_VERSION } from '@/lib/account';
import { requestMeta } from '@/lib/request-meta';

/**
 * Records the consent given at registration (GDPR art. 7(1)): which documents
 * in which version, when, by which method, from which IP / device.
 *
 * A failure here is logged and does not undo the registration — the account
 * still carries `termsAcceptedAt` / `termsVersion` as the minimal evidence.
 */

/** The documents accepted at registration: the terms and the privacy policy (one checkbox / the Google notice). */
export function registrationConsents(): IConsentItem[] {
  return [
    { kind: 'terms', version: TERMS_VERSION, granted: true },
    { kind: 'privacy_policy', version: PRIVACY_POLICY_VERSION, granted: true },
  ];
}

const CLIENT_FIELDS: Record<keyof IClientInfo, number | 'bool'> = {
  platform: 20,
  appVersion: 40,
  appBuild: 40,
  osName: 40,
  osVersion: 40,
  manufacturer: 80,
  model: 100,
  webViewVersion: 60,
  isVirtual: 'bool',
  language: 10,
  locale: 40,
  timezone: 60,
};

/** Keeps only the known fields of what the app reported, as short strings. */
export function sanitizeClientInfo(raw: unknown): IClientInfo | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const input = raw as Record<string, unknown>;
  const out: Record<string, string | boolean> = {};
  for (const [field, limit] of Object.entries(CLIENT_FIELDS)) {
    const value = input[field];
    if (limit === 'bool') {
      if (typeof value === 'boolean') out[field] = value;
    } else if (typeof value === 'string' && value.trim()) {
      out[field] = value.trim().slice(0, limit);
    } else if (typeof value === 'number' && Number.isFinite(value)) {
      out[field] = String(value).slice(0, limit);
    }
  }
  return Object.keys(out).length > 0 ? (out as IClientInfo) : undefined;
}

export async function recordRegistrationConsent(params: {
  userId: string;
  email: string;
  method: ConsentMethod;
  request: Request;
  client?: unknown;
  acceptedAt?: Date;
}): Promise<void> {
  try {
    const client = sanitizeClientInfo(params.client);
    await ConsentRecord.create({
      userId: params.userId,
      event: 'registration',
      method: params.method,
      email: params.email,
      consents: registrationConsents(),
      acceptedAt: params.acceptedAt ?? new Date(),
      request: requestMeta(params.request),
      ...(client ? { client } : {}),
    });
  } catch (error) {
    console.error('Failed to record registration consent:', error);
  }
}

/** How long after the Google callback the app's exchange still belongs to that registration. */
const GOOGLE_EXCHANGE_WINDOW_MS = 15 * 60 * 1000;

/**
 * Google: the consent is given in the browser (callback), the app learns the
 * result a moment later (exchange). The app's request and device are added to
 * the record made by the callback.
 */
export async function attachClientToRegistration(params: { userId: string; request: Request; client?: unknown }): Promise<void> {
  try {
    const client = sanitizeClientInfo(params.client);
    await ConsentRecord.findOneAndUpdate(
      {
        userId: params.userId,
        event: 'registration',
        method: { $in: ['google', 'guest_google'] },
        clientRequest: { $exists: false },
        acceptedAt: { $gte: new Date(Date.now() - GOOGLE_EXCHANGE_WINDOW_MS) },
      },
      { $set: { clientRequest: requestMeta(params.request), ...(client ? { client } : {}) } },
      { sort: { acceptedAt: -1 } }
    );
  } catch (error) {
    console.error('Failed to attach client info to registration consent:', error);
  }
}
