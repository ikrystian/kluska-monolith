import mongoose, { Schema, Model, Document } from 'mongoose';
import {
  BODY_SAMPLE_KINDS,
  GOOGLE_DEVICE_KEY,
  HEALTH_SOURCES,
  type HealthBodySampleRow,
} from '../lib/health/types';

/**
 * One synced weight or body-fat reading. Kept here instead of being copied
 * into `bodymeasurements`, which trainers and admins can read; the client
 * merges the two for display.
 *
 * Deliberately absent from the /api/db modelMap: the collection is reachable
 * only through /api/health/*.
 */
export interface IHealthBodySample extends Document, HealthBodySampleRow {
  createdAt: Date;
  updatedAt: Date;
}

const HealthBodySampleSchema = new Schema<IHealthBodySample>(
  {
    ownerId: { type: String, required: true },
    source: { type: String, enum: HEALTH_SOURCES, required: true },
    // Not `required`: Mongoose treats '' (every Google row) as missing.
    deviceKey: { type: String, default: GOOGLE_DEVICE_KEY },
    connectionId: { type: String, required: true },
    kind: { type: String, enum: BODY_SAMPLE_KINDS, required: true },
    sourceId: { type: String, required: true },
    at: { type: Date, required: true },
    offsetMin: { type: Number },
    date: { type: String, required: true },
    // Kilograms for `weight`, percent for `body_fat`.
    value: { type: Number, required: true },
  },
  { timestamps: true }
);

HealthBodySampleSchema.index({ ownerId: 1, source: 1, deviceKey: 1, kind: 1, sourceId: 1 }, { unique: true });
HealthBodySampleSchema.index({ ownerId: 1, date: 1 });
// Removing a connection's rows, and the sweep of rows whose connection is gone.
HealthBodySampleSchema.index({ connectionId: 1 });

export const HealthBodySample: Model<IHealthBodySample> =
  mongoose.models.HealthBodySample || mongoose.model<IHealthBodySample>('HealthBodySample', HealthBodySampleSchema);
