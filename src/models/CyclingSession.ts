import mongoose, { Schema, Model, Document } from 'mongoose';
import type { IRunningTrackPoint } from './RunningSession';

/**
 * Where the ride happened. `indoor` = rower stacjonarny / trenażer (dane wpisane
 * ręcznie lub z urządzenia), `outdoor` = jazda w terenie (docelowo z GPS).
 */
export const CYCLING_ENVIRONMENTS = ['indoor', 'outdoor'] as const;
export type CyclingEnvironment = (typeof CYCLING_ENVIRONMENTS)[number];

/** How the data got in: typed by the athlete, or recorded by the in-app GPS tracker. */
export const CYCLING_SOURCES = ['manual', 'gps'] as const;
export type CyclingSource = (typeof CYCLING_SOURCES)[number];

/** GPS sample of an outdoor ride — the running track point plus the speed the device reports. */
export interface ICyclingTrackPoint extends IRunningTrackPoint {
  /** Instant speed in m/s, when the provider reports one. */
  speed?: number;
}

export interface ICyclingSession extends Document {
  _id: string;
  ownerId: string;
  date: Date;
  environment: CyclingEnvironment;
  source: CyclingSource;
  /** Optional custom name, e.g. "Interwały 4×4". */
  title?: string;
  duration: number; // in minutes
  /** km — a stationary bike may not show distance, so it is optional. */
  distance?: number;
  /** km/h, derived from distance and duration when both are known. */
  avgSpeed?: number;
  maxSpeed?: number; // km/h
  avgPower?: number; // W
  maxPower?: number; // W
  avgCadence?: number; // rpm
  avgHeartRate?: number; // bpm
  maxHeartRate?: number; // bpm
  calories?: number; // kcal
  /** Odczuwalny wysiłek (RPE) 1–10. */
  perceivedEffort?: number;
  /** Outdoor only: metres climbed. */
  elevationGain?: number;
  notes?: string;
  /** Outdoor GPS rides: encoded route. Absent for indoor/manual rides. */
  polyline?: string;
  /** Outdoor GPS rides: raw samples backing `polyline`. */
  points?: ICyclingTrackPoint[];
  /** Reserved for rewards, set by the server only (mirrors RunningSession). */
  rewardedAt?: Date;
  rewards?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

const CyclingTrackPointSchema = new Schema<ICyclingTrackPoint>(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    at: { type: Number, required: true },
    alt: { type: Number },
    speed: { type: Number },
  },
  { _id: false }
);

const CyclingSessionSchema = new Schema<ICyclingSession>(
  {
    ownerId: { type: String, required: true },
    date: { type: Date, required: true },
    environment: { type: String, enum: CYCLING_ENVIRONMENTS, required: true, default: 'indoor' },
    source: { type: String, enum: CYCLING_SOURCES, required: true, default: 'manual' },
    title: { type: String, trim: true, maxlength: 120 },
    duration: { type: Number, required: true, min: 0 },
    distance: { type: Number, min: 0 },
    avgSpeed: { type: Number, min: 0 },
    maxSpeed: { type: Number, min: 0 },
    avgPower: { type: Number, min: 0 },
    maxPower: { type: Number, min: 0 },
    avgCadence: { type: Number, min: 0 },
    avgHeartRate: { type: Number, min: 0 },
    maxHeartRate: { type: Number, min: 0 },
    calories: { type: Number, min: 0 },
    perceivedEffort: { type: Number, min: 1, max: 10 },
    elevationGain: { type: Number, min: 0 },
    notes: { type: String },
    polyline: { type: String },
    points: { type: [CyclingTrackPointSchema], default: undefined },
    rewardedAt: { type: Date },
    rewards: { type: Schema.Types.Mixed },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_, ret) => {
        ret.id = ret._id.toString();
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Average speed follows from distance and time; derive it so every client gets the same number.
CyclingSessionSchema.pre('validate', function () {
  if (this.avgSpeed == null && this.distance && this.duration > 0) {
    this.avgSpeed = Math.round((this.distance / (this.duration / 60)) * 10) / 10;
  }
});

CyclingSessionSchema.index({ ownerId: 1, date: -1 });

export const CyclingSession: Model<ICyclingSession> =
  mongoose.models.CyclingSession || mongoose.model<ICyclingSession>('CyclingSession', CyclingSessionSchema);
