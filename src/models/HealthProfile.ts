import mongoose, { Schema, Model, Document } from 'mongoose';

/** A health profile as a plain object (what `.lean()` returns). */
export interface HealthProfileRow {
  /** `String(User._id)`. */
  userId: string;
  /** Version of the health-data consent text the user accepted, and when. */
  consent?: { version?: string; acceptedAt?: Date };
  /**
   * Consent to show the data to one specific trainer. Switched off by
   * `health-sharing-hook.ts` whenever the user's `trainerId` changes.
   */
  sharing?: { enabled?: boolean; trainerId?: string; grantedAt?: Date };
  /** IANA zone the client last reported; the server never derives days from it. */
  timeZone?: string;
  lastClientSeenAt?: Date;
  /** `jti` of the one-time Google connect ticket in flight, and when it expires. */
  connectTicketJti?: string;
  connectTicketExpiresAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Per-user state of the health sync: accepted consent and the trainer share.
 *
 * Deliberately absent from the /api/db modelMap: the collection is reachable
 * only through /api/health/*. `health-sharing-hook.ts` writes to it by its
 * collection name (`healthprofiles`), so keep the default name.
 */
export interface IHealthProfile extends Document, HealthProfileRow {
  createdAt: Date;
  updatedAt: Date;
}

const HealthProfileSchema = new Schema<IHealthProfile>(
  {
    userId: { type: String, required: true, unique: true },
    consent: {
      version: { type: String },
      acceptedAt: { type: Date },
    },
    sharing: {
      enabled: { type: Boolean, default: false },
      trainerId: { type: String },
      grantedAt: { type: Date },
    },
    timeZone: { type: String },
    lastClientSeenAt: { type: Date },
    connectTicketJti: { type: String },
    connectTicketExpiresAt: { type: Date },
  },
  { timestamps: true }
);

export const HealthProfile: Model<IHealthProfile> =
  mongoose.models.HealthProfile || mongoose.model<IHealthProfile>('HealthProfile', HealthProfileSchema);
