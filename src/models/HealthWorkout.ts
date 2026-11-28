import mongoose, { Schema, Model, Document } from 'mongoose';
import { ACTIVITY_TYPES, GOOGLE_DEVICE_KEY, HEALTH_SOURCES, type HealthWorkoutRow } from '../lib/health/types';

/**
 * One exercise session of one source. Private to the athlete: unlike app and
 * Strava runs it never reaches the feed, the public profile, challenges or
 * gamification.
 *
 * Deliberately absent from the /api/db modelMap: the collection is reachable
 * only through /api/health/*.
 */
export interface IHealthWorkout extends Document, HealthWorkoutRow {
  createdAt: Date;
  updatedAt: Date;
}

const HealthWorkoutSchema = new Schema<IHealthWorkout>(
  {
    ownerId: { type: String, required: true },
    source: { type: String, enum: HEALTH_SOURCES, required: true },
    // Not `required`: Mongoose treats '' (every Google row) as missing.
    deviceKey: { type: String, default: GOOGLE_DEVICE_KEY },
    connectionId: { type: String, required: true },
    sourceId: { type: String, required: true },
    activityType: { type: String, enum: ACTIVITY_TYPES, required: true },
    // The source's own type name, kept for diagnostics.
    rawType: { type: String },
    title: { type: String },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    // Civil day of the start.
    date: { type: String, required: true },
    // Active time in seconds.
    durationS: { type: Number, required: true },
    distanceM: { type: Number },
    kcal: { type: Number },
    avgHr: { type: Number },
    steps: { type: Number },
    elevationGainM: { type: Number },
    sourceUpdatedAt: { type: Date },
  },
  { timestamps: true }
);

HealthWorkoutSchema.index({ ownerId: 1, source: 1, deviceKey: 1, sourceId: 1 }, { unique: true });
HealthWorkoutSchema.index({ ownerId: 1, startAt: -1 });
// Removing a connection's rows, and the sweep of rows whose connection is gone.
HealthWorkoutSchema.index({ connectionId: 1 });

export const HealthWorkout: Model<IHealthWorkout> =
  mongoose.models.HealthWorkout || mongoose.model<IHealthWorkout>('HealthWorkout', HealthWorkoutSchema);
