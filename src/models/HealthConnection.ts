import mongoose, { Schema, Model, Document, Types } from 'mongoose';
import {
  CONNECTION_STATUSES,
  HEALTH_SOURCES,
  INGEST_SECTIONS,
  type ConnectionStatus,
  type GoogleDataType,
  type HealthScopeKey,
  type HealthSource,
  type IngestSection,
} from '../lib/health/types';

/** One phone uploading Health Connect data (at most `MAX_HEALTH_CONNECT_DEVICES` per user). */
export interface HealthConnectionDevice {
  /** HMAC of the app's install id, never the id itself; also the `deviceKey` of the rows it wrote. */
  deviceKey: string;
  model?: string;
  sdkInt?: number;
  /** `android.permission.health.READ_*` strings the phone last reported as granted. */
  grantedPermissions: string[];
  enabledAt?: Date;
  lastUploadAt?: Date;
  /** When the phone read the data of its last applied upload (its own clock): an older read arriving late is ignored. */
  lastReadAt?: Date;
  /** Last day (`YYYY-MM-DD`) each ingest section is complete through. */
  completeThrough?: Partial<Record<IngestSection, string>>;
}

/** Sync cursor of one Google data type. */
export interface HealthConnectionTypeState {
  lastOkAt?: Date;
  /** Oldest day (`YYYY-MM-DD`) the history backfill has reached. */
  backfilledThrough?: string;
  lastErrorCode?: string;
}

/** A type appears here only after its first run; update with dotted paths (`types.steps.lastOkAt`). */
export type HealthConnectionTypes = Partial<Record<GoogleDataType, HealthConnectionTypeState>>;

/** A connection as a plain object (what `.lean()` returns). */
export interface HealthConnectionRow {
  /** An ObjectId, not a string: rows carry `String(_id)` as their `connectionId`. */
  _id: Types.ObjectId;
  /** `String(User._id)`. */
  userId: string;
  provider: HealthSource;
  status: ConnectionStatus;
  /** Sealed Google refresh token (`lib/secret-box`). `select: false`: ask for it explicitly. */
  refreshTokenEnc?: string;
  grantedScopes: HealthScopeKey[];
  /**
   * HMAC of the Google health user id. Leave the field out when there is no
   * account: never store null or '' here, '' is a string and would make every
   * such connection collide on the unique index below.
   */
  accountHash?: string;
  /**
   * A Google grant that came back from the OAuth callback but has not been
   * confirmed from the app yet. It sits beside the live fields, so re-linking
   * an account that is already syncing does not interrupt it; `/confirm`
   * moves it into `refreshTokenEnc` / `grantedScopes` / `accountHash`.
   * The code hash and the sealed token are `select: false`.
   */
  pendingCodeHash?: string;
  pendingExpiresAt?: Date;
  pendingRefreshTokenEnc?: string;
  pendingGrantedScopes?: HealthScopeKey[];
  pendingAccountHash?: string;
  /** Health Connect only. */
  devices: HealthConnectionDevice[];
  nextSyncAt?: Date;
  /** A sync run holds the connection until this moment; `leaseOwner` names the run. */
  leaseUntil?: Date;
  leaseOwner?: string;
  lastSyncAt?: Date;
  lastSuccessAt?: Date;
  lastDeepSyncAt?: Date;
  /** Consecutive failed runs; drives the back-off. */
  failures: number;
  lastErrorCode?: string;
  /** Absent on lean documents until the first type has run. */
  types?: HealthConnectionTypes;
  manualSyncAt?: Date;
  /** Fixed-window counter of ingest calls. */
  rate?: { windowStart?: Date; count?: number };
  /** Since when the connection has been `reauth_required` (retention clock). */
  reauthSince?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * One health source of one user: the Google Health OAuth grant or the set of
 * phones uploading Health Connect data, plus the sync state. Its `_id` (as a
 * string) is the `connectionId` of every row the connection wrote.
 *
 * Deliberately absent from the /api/db modelMap: the collection holds an
 * encrypted refresh token and is reachable only through /api/health/* (and
 * the /api/google-health/* OAuth routes).
 */
export interface IHealthConnection extends Document, HealthConnectionRow {
  createdAt: Date;
  updatedAt: Date;
}

const HealthConnectionDeviceSchema = new Schema<HealthConnectionDevice>(
  {
    deviceKey: { type: String, required: true },
    model: { type: String },
    sdkInt: { type: Number },
    grantedPermissions: { type: [String], default: [] },
    enabledAt: { type: Date },
    lastUploadAt: { type: Date },
    lastReadAt: { type: Date },
    completeThrough: Object.fromEntries(INGEST_SECTIONS.map(section => [section, { type: String }])),
  },
  { _id: false }
);

const HealthConnectionSchema = new Schema<IHealthConnection>(
  {
    userId: { type: String, required: true },
    provider: { type: String, enum: HEALTH_SOURCES, required: true },
    status: { type: String, enum: CONNECTION_STATUSES, required: true },
    refreshTokenEnc: { type: String, select: false },
    grantedScopes: { type: [String], default: [] },
    accountHash: { type: String },
    pendingCodeHash: { type: String, select: false },
    pendingExpiresAt: { type: Date },
    pendingRefreshTokenEnc: { type: String, select: false },
    pendingGrantedScopes: { type: [String], default: undefined },
    pendingAccountHash: { type: String },
    devices: { type: [HealthConnectionDeviceSchema], default: [] },
    nextSyncAt: { type: Date },
    leaseUntil: { type: Date },
    leaseOwner: { type: String },
    lastSyncAt: { type: Date },
    lastSuccessAt: { type: Date },
    lastDeepSyncAt: { type: Date },
    failures: { type: Number, default: 0 },
    lastErrorCode: { type: String },
    types: { type: Schema.Types.Mixed, default: () => ({}) },
    manualSyncAt: { type: Date },
    rate: {
      windowStart: { type: Date },
      count: { type: Number },
    },
    reauthSince: { type: Date },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret: Record<string, any>) => {
        // On top of `select: false`: the secrets never serialise.
        delete ret.refreshTokenEnc;
        delete ret.pendingCodeHash;
        delete ret.pendingRefreshTokenEnc;
        return ret;
      },
    },
  }
);

HealthConnectionSchema.index({ userId: 1, provider: 1 }, { unique: true });
// The scheduler's "which connections are due" scan.
HealthConnectionSchema.index({ provider: 1, status: 1, nextSyncAt: 1 });
// One Google account feeds one user. Partial, so connections without an account
// (Health Connect) are not indexed at all.
HealthConnectionSchema.index(
  { provider: 1, accountHash: 1 },
  { unique: true, partialFilterExpression: { accountHash: { $type: 'string' } } }
);
// Sweep of `pending` connections that were never confirmed.
HealthConnectionSchema.index({ status: 1, pendingExpiresAt: 1 });

export const HealthConnection: Model<IHealthConnection> =
  mongoose.models.HealthConnection || mongoose.model<IHealthConnection>('HealthConnection', HealthConnectionSchema);
