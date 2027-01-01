import mongoose, { Schema, Model, Document } from 'mongoose';

/**
 * Evidence of a user's consent (GDPR art. 7(1): the controller must be able
 * to demonstrate that the data subject consented): who accepted which
 * documents in which version, when, how, and from where.
 *
 * Append-only and server-written: never exposed through `/api/db`, read-only
 * in the admin panel. Written at registration (e-mail form, Google, a guest
 * account turned into a full one) by `lib/consent.ts`.
 */
export const CONSENT_EVENTS = ['registration'] as const;
export type ConsentEvent = (typeof CONSENT_EVENTS)[number];

/** `guest_email` / `guest_google` — a device guest account upgraded in place. */
export const CONSENT_METHODS = ['email', 'google', 'guest_email', 'guest_google'] as const;
export type ConsentMethod = (typeof CONSENT_METHODS)[number];

export const CONSENT_KINDS = ['terms', 'privacy_policy'] as const;
export type ConsentKind = (typeof CONSENT_KINDS)[number];

export interface IConsentItem {
  kind: ConsentKind;
  version: string;
  granted: boolean;
}

/** What the server saw on the request itself. */
export interface IRequestMeta {
  ip?: string;
  /** Raw `X-Forwarded-For` chain, kept as received. */
  forwardedFor?: string;
  userAgent?: string;
  acceptLanguage?: string;
  origin?: string;
  referer?: string;
  os?: { name?: string; version?: string };
  browser?: { name?: string; version?: string };
  deviceType?: string;
  deviceModel?: string;
}

/** What the app reported about itself (self-declared, whitelisted fields). */
export interface IClientInfo {
  platform?: string;
  appVersion?: string;
  appBuild?: string;
  osName?: string;
  osVersion?: string;
  manufacturer?: string;
  model?: string;
  webViewVersion?: string;
  isVirtual?: boolean;
  language?: string;
  locale?: string;
  timezone?: string;
}

export interface IConsentRecord extends Document {
  _id: mongoose.Types.ObjectId;
  userId: string;
  event: ConsentEvent;
  method: ConsentMethod;
  /** The address the account was registered with, as it was then. */
  email: string;
  consents: IConsentItem[];
  acceptedAt: Date;
  request: IRequestMeta;
  client?: IClientInfo;
  /** Google: the app's own exchange request (the consent itself happens in the browser). */
  clientRequest?: IRequestMeta;
  createdAt: Date;
  updatedAt: Date;
}

const str = (max: number) => ({ type: String, maxlength: max });

const RequestMetaSchema = new Schema<IRequestMeta>(
  {
    ip: str(64),
    forwardedFor: str(500),
    userAgent: str(1000),
    acceptLanguage: str(200),
    origin: str(300),
    referer: str(500),
    os: { name: str(60), version: str(40) },
    browser: { name: str(60), version: str(40) },
    deviceType: str(20),
    deviceModel: str(100),
  },
  { _id: false }
);

export const ClientInfoSchema = new Schema<IClientInfo>(
  {
    platform: str(20),
    appVersion: str(40),
    appBuild: str(40),
    osName: str(40),
    osVersion: str(40),
    manufacturer: str(80),
    model: str(100),
    webViewVersion: str(60),
    isVirtual: { type: Boolean },
    language: str(10),
    locale: str(40),
    timezone: str(60),
  },
  { _id: false }
);

const ConsentRecordSchema = new Schema<IConsentRecord>(
  {
    userId: { type: String, required: true, index: true },
    event: { type: String, enum: CONSENT_EVENTS, required: true },
    method: { type: String, enum: CONSENT_METHODS, required: true },
    email: { type: String, required: true, maxlength: 320 },
    consents: {
      type: [
        new Schema<IConsentItem>(
          {
            kind: { type: String, enum: CONSENT_KINDS, required: true },
            version: { type: String, required: true, maxlength: 40 },
            granted: { type: Boolean, required: true },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    acceptedAt: { type: Date, required: true },
    request: { type: RequestMetaSchema, required: true },
    client: { type: ClientInfoSchema },
    clientRequest: { type: RequestMetaSchema },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret: any) => {
        ret.id = ret._id.toString();
        delete ret.__v;
        return ret;
      },
    },
  }
);

ConsentRecordSchema.index({ userId: 1, acceptedAt: -1 });

export const ConsentRecord: Model<IConsentRecord> =
  mongoose.models.ConsentRecord || mongoose.model<IConsentRecord>('ConsentRecord', ConsentRecordSchema);
