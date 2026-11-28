import mongoose, { Schema, Model, Document } from 'mongoose';
import {
  GOOGLE_DEVICE_KEY,
  HEALTH_SOURCES,
  SLEEP_STAGES,
  type HealthSleepRow,
  type SleepKind,
} from '../lib/health/types';

// `SleepKind` has no value list in lib/health/types; the Record keeps this one
// from drifting (a missing or extra kind is a type error).
const SLEEP_KIND_SET: Record<SleepKind, true> = { stages: true, classic: true, unknown: true };
const SLEEP_KINDS = Object.keys(SLEEP_KIND_SET);

/**
 * One sleep session of one source. Only minutes per phase are stored; the
 * phase timeline, the most sensitive part of the data, is deliberately not.
 *
 * Deliberately absent from the /api/db modelMap: the collection is reachable
 * only through /api/health/*.
 */
export interface IHealthSleepSession extends Document, HealthSleepRow {
  createdAt: Date;
  updatedAt: Date;
}

const HealthSleepSessionSchema = new Schema<IHealthSleepSession>(
  {
    ownerId: { type: String, required: true },
    source: { type: String, enum: HEALTH_SOURCES, required: true },
    // Not `required`: Mongoose treats '' (every Google row) as missing.
    deviceKey: { type: String, default: GOOGLE_DEVICE_KEY },
    connectionId: { type: String, required: true },
    sourceId: { type: String, required: true },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    // Civil day of waking up.
    date: { type: String, required: true },
    isMainSleep: { type: Boolean },
    kind: { type: String, enum: SLEEP_KINDS, required: true },
    minutesAsleep: { type: Number, required: true },
    minutesInBed: { type: Number },
    minutesAwake: { type: Number },
    stageMinutes: Object.fromEntries(SLEEP_STAGES.map(stage => [stage, { type: Number }])),
    sourceUpdatedAt: { type: Date },
  },
  { timestamps: true }
);

HealthSleepSessionSchema.index({ ownerId: 1, source: 1, deviceKey: 1, sourceId: 1 }, { unique: true });
HealthSleepSessionSchema.index({ ownerId: 1, endAt: -1 });
// Removing a connection's rows, and the sweep of rows whose connection is gone.
HealthSleepSessionSchema.index({ connectionId: 1 });

export const HealthSleepSession: Model<IHealthSleepSession> =
  mongoose.models.HealthSleepSession ||
  mongoose.model<IHealthSleepSession>('HealthSleepSession', HealthSleepSessionSchema);
