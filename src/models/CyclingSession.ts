import mongoose, { Schema, Model, Document } from 'mongoose';
import type { IRunningTrackPoint } from './RunningSession';

/**
 * Where the ride happened. `stationary` is an indoor bike / trainer, entered by hand;
 * `outdoor` is a ride on the road or trail — today entered by hand too, later
 * recorded with GPS (`source: 'gps'` + `polyline`/`points`, like RunningSession).
 */
export const CYCLING_RIDE_TYPES = ['stationary', 'outdoor'] as const;
export type CyclingRideType = (typeof CYCLING_RIDE_TYPES)[number];

/** How the ride got into the app. `gps` and `strava` are reserved for the outdoor tracker / imports. */
export const CYCLING_SOURCES = ['manual', 'gps', 'strava'] as const;
export type CyclingSource = (typeof CYCLING_SOURCES)[number];

export interface ICyclingSession extends Document {
  _id: string;
  ownerId: string;
  rideType: CyclingRideType;
  source: CyclingSource;
  date: Date;
  /** Moving time in minutes. */
  duration: number;
  /** Kilometres; optional — not every stationary bike shows one. */
  distance?: number;
  /** km/h, derived from distance/duration when both are known. */
  avgSpeed?: number;
  maxSpeed?: number;
  /** Watts. */
  avgPower?: number;
  maxPower?: number;
  /** rpm. */
  avgCadence?: number;
  avgHeartRate?: number;
  maxHeartRate?: number;
  calories?: number;
  /** Resistance level shown by the stationary bike (unitless, machine-specific). */
  resistance?: number;
  /** Metres climbed — outdoor rides. */
  elevationGain?: number;
  name?: string;
  notes?: string;
  /** Encoded route from the GPS tracker; absent for manual / stationary rides. */
  polyline?: string;
  /** Raw GPS samples backing `polyline` (same shape as running). */
  points?: IRunningTrackPoint[];
  createdAt: Date;
  updatedAt: Date;
}

const TrackPointSchema = new Schema<IRunningTrackPoint>(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    at: { type: Number, required: true },
    alt: { type: Number },
  },
  { _id: false }
);

const positive = { type: Number, min: 0 };

const CyclingSessionSchema = new Schema<ICyclingSession>(
  {
    ownerId: { type: String, required: true },
    rideType: { type: String, enum: CYCLING_RIDE_TYPES, required: true, default: 'stationary' },
    source: { type: String, enum: CYCLING_SOURCES, required: true, default: 'manual' },
    date: { type: Date, required: true },
    duration: { type: Number, required: true, min: 0 },
    distance: positive,
    avgSpeed: positive,
    maxSpeed: positive,
    avgPower: positive,
    maxPower: positive,
    avgCadence: positive,
    avgHeartRate: positive,
    maxHeartRate: positive,
    calories: positive,
    resistance: positive,
    elevationGain: positive,
    name: { type: String },
    notes: { type: String },
    polyline: { type: String },
    points: { type: [TrackPointSchema], default: undefined },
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

CyclingSessionSchema.index({ ownerId: 1, date: -1 });

// Speed is derived server-side so every client (and the admin panel) gets the same number.
CyclingSessionSchema.pre('save', function () {
  if (this.distance && this.duration > 0) {
    this.avgSpeed = Math.round((this.distance / (this.duration / 60)) * 100) / 100;
  }
});

export const CyclingSession: Model<ICyclingSession> =
  mongoose.models.CyclingSession || mongoose.model<ICyclingSession>('CyclingSession', CyclingSessionSchema);
