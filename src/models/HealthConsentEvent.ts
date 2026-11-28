import mongoose, { Schema, Model, Document } from 'mongoose';
import {
  CONSENT_EVENT_TYPES,
  HEALTH_SOURCES,
  type ConsentEventType,
  type HealthSource,
} from '../lib/health/types';

/** A consent event as a plain object (what `.lean()` returns). */
export interface HealthConsentEventRow {
  /** `String(User._id)`. */
  userId: string;
  type: ConsentEventType;
  provider?: HealthSource;
  scopes?: string[];
  consentVersion?: string;
  trainerId?: string;
  /** Machine-readable cause, e.g. `trainer_changed`. */
  reason?: string;
  at: Date;
}

/**
 * Append-only trail of what the user agreed to and when it stopped: consent,
 * connecting and disconnecting a source, the trainer share. Never holds health
 * values. Removed together with the account.
 *
 * Deliberately absent from the /api/db modelMap: the collection is reachable
 * only through /api/health/*. `health-sharing-hook.ts` inserts into it by its
 * collection name (`healthconsentevents`), so keep the default name.
 */
export interface IHealthConsentEvent extends Document, HealthConsentEventRow {}

const HealthConsentEventSchema = new Schema<IHealthConsentEvent>(
  {
    userId: { type: String, required: true },
    type: { type: String, enum: CONSENT_EVENT_TYPES, required: true },
    provider: { type: String, enum: HEALTH_SOURCES },
    // No empty array on events that have nothing to do with scopes.
    scopes: { type: [String], default: undefined },
    consentVersion: { type: String },
    trainerId: { type: String },
    reason: { type: String },
    at: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

HealthConsentEventSchema.index({ userId: 1, at: -1 });

export const HealthConsentEvent: Model<IHealthConsentEvent> =
  mongoose.models.HealthConsentEvent ||
  mongoose.model<IHealthConsentEvent>('HealthConsentEvent', HealthConsentEventSchema);
