import mongoose, { Schema, Model, Document } from 'mongoose';
import { DAILY_FIELDS, GOOGLE_DEVICE_KEY, HEALTH_SOURCES, type HealthDailyRow } from '../lib/health/types';

/**
 * Day totals and daily readings of one source (and one phone) for one civil
 * day. A missing field means "no data"; 0 is a measured zero. Sources are
 * never merged on write: `lib/health/resolve.ts` picks what is shown.
 *
 * Deliberately absent from the /api/db modelMap: the collection is reachable
 * only through /api/health/*.
 */
export interface IHealthDailyMetric extends Document, HealthDailyRow {
  createdAt: Date;
  updatedAt: Date;
}

const HealthDailyMetricSchema = new Schema<IHealthDailyMetric>(
  {
    ownerId: { type: String, required: true },
    // `YYYY-MM-DD` exactly as the source reported it.
    date: { type: String, required: true },
    source: { type: String, enum: HEALTH_SOURCES, required: true },
    // Not `required`: Mongoose treats '' (every Google row) as missing.
    deviceKey: { type: String, default: GOOGLE_DEVICE_KEY },
    connectionId: { type: String, required: true },
    ...Object.fromEntries(DAILY_FIELDS.map(field => [field, { type: Number }])),
    syncedAt: { type: Date },
  },
  { timestamps: true }
);

HealthDailyMetricSchema.index({ ownerId: 1, date: 1, source: 1, deviceKey: 1 }, { unique: true });
// Removing a connection's rows, and the sweep of rows whose connection is gone.
HealthDailyMetricSchema.index({ connectionId: 1 });

export const HealthDailyMetric: Model<IHealthDailyMetric> =
  mongoose.models.HealthDailyMetric ||
  mongoose.model<IHealthDailyMetric>('HealthDailyMetric', HealthDailyMetricSchema);
