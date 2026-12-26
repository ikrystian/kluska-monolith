import mongoose, { Schema, Model, Document } from 'mongoose';
import { cacheKeys, invalidateOnWrite } from '../lib/server-cache';
import { IExercise } from './Exercise';

// Define the nested structures
export interface IWorkoutSet {
  number: number;
  type: string; // SetType enum
  reps: number;
  weight: number;
  weightUnit?: 'kg' | 'rpe';
  rpe?: number;
  restTimeSeconds: number;
  duration?: number;
  completed: boolean;
  note?: string;
}

export interface IExerciseSeries {
  exerciseId: string; // Keep ID for reference
  exercise: IExercise; // Embed full exercise snapshot
  tempo: string;
  tip?: string;
  /** Neighbouring exercises with the same id were done as a superset. */
  supersetId?: string;
  sets: IWorkoutSet[];
}

/**
 * What an interval-timer session did (athlete app, "Interwały"). The timer's
 * shape is stored as a snapshot, so the entry reads the same after the timer
 * is edited or deleted, and "repeat" runs exactly what was done.
 */
export interface IIntervalLogData {
  /** `preset:<key>` or `id:<intervalTimers id>` — groups sessions of one timer. */
  timerKey?: string;
  timerId?: string;
  presetKey?: string;
  /** Snapshot of the timer (IntervalTimer fields without owner / ids). */
  config: Record<string, any>;
  /** Planned length of the whole timer, seconds. */
  plannedSec: number;
  /** Time actually run (pauses excluded), seconds. */
  elapsedSec: number;
  workSec: number;
  restSec: number;
  pausedSec?: number;
  /** Work segments finished / in the whole timer. */
  workDone: number;
  workTotal: number;
  /** Every segment ran to the end (nothing skipped, not stopped early). */
  completed: boolean;
  skipped?: number;
  /** One character per segment of the timeline (warm-up … cool-down): `1` ran to its end, `0` not. */
  doneMask?: string;
  effort?: 'easy' | 'ok' | 'hard';
}

export interface IWorkoutLog extends Document {
  _id: mongoose.Types.ObjectId;
  athleteId: string;
  workoutName: string;
  startTime: Date;
  endTime?: Date;
  duration?: number; // in minutes
  exercises: IExerciseSeries[];
  photoURL?: string;
  gymId?: string;
  gymName?: string;
  status: 'in-progress' | 'completed' | 'cancelled';
  feedback?: string;
  /** AI coach summary, generated once on demand and reused afterwards. */
  aiSummary?: string;
  /** Znacznik idempotencji: nagrody za ten trening zostały już przyznane. */
  rewardedAt?: Date;
  /** Podsumowanie nagród (`RewardSummary`) pokazywane po treningu. */
  rewards?: Record<string, any>;
  /** Rekordy życiowe pobite w tym treningu. */
  newRecords?: Record<string, any>[];
  /** Dzień planu, z którego zaczęto trening (do oznaczania dni challenge jako wykonanych). */
  planDay?: { planId: string; stage: number; week: number; day: number };
  /** `quick` — dzień planu oznaczony jako wykonany bez prowadzenia sesji. */
  entryType?: 'session' | 'quick';
  /** Szablon treningu, z którego zaczęto sesję. */
  sourceWorkoutId?: string;
  /** Sesja stopera interwałowego (wtedy `exercises` jest puste). */
  interval?: IIntervalLogData;
  /** Do kiedy trening może trwać, gdy sportowiec po 4 godzinach wybrał „Trenuję dalej”. */
  autoFinishAt?: Date;
  /** Kiedy aplikacja ostatnio pytała sportowca o zakończenie (lib/workout-time-limit). */
  appSeenAt?: Date;
  /** Zamknięty przez serwer, bo trwał za długo i nikt nie korzystał z aplikacji. */
  autoFinished?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WorkoutSetSchema = new Schema<IWorkoutSet>({
  number: { type: Number, required: true },
  type: { type: String, required: true },
  reps: { type: Number, default: 0 },
  weight: { type: Number, default: 0 },
  weightUnit: { type: String },
  rpe: { type: Number },
  restTimeSeconds: { type: Number, default: 60 },
  duration: { type: Number },
  completed: { type: Boolean, default: false },
  note: { type: String, maxlength: 200 },
});

// We need to define a schema for the embedded exercise snapshot
// We can reuse the schema definition from Exercise.ts or define a subset.
// Since we want a snapshot, let's define a flexible schema or import it.
// For simplicity and to avoid circular deps, let's define a schema that matches IExercise structure loosely or use Mixed.
// But better to be explicit.
const ExerciseSnapshotSchema = new Schema({
  _id: { type: String }, // Store as string or ObjectId
  name: { type: String, required: true },
  mainMuscleGroups: [{ name: String, imageUrl: String }],
  secondaryMuscleGroups: [{ name: String, imageUrl: String }],
  setup: [{ group: String, value: String }],
  instructions: String,
  description: String,
  mediaUrl: String,
  muscleGroup: String, // Legacy
  type: String,
  openGymId: String,
  original_name: String,
  bodyPart: String,
  equipment: String,
  assisted: Boolean,
  track: String,
  muscleMap: {
    bodyPart: String,
    primaries: [String],
    secondaries: [String],
    weights: Schema.Types.Mixed,
  },
  translations: Schema.Types.Mixed,
}, { _id: false }); // Don't create a separate _id for the snapshot if we store the original ID in _id field

const ExerciseSeriesSchema = new Schema<IExerciseSeries>({
  exerciseId: { type: String, required: true },
  exercise: { type: ExerciseSnapshotSchema, required: true },
  tempo: { type: String, default: "2-0-2-0" },
  tip: { type: String },
  supersetId: { type: String, maxlength: 40 },
  sets: [WorkoutSetSchema]
});

const WorkoutLogSchema = new Schema<IWorkoutLog>(
  {
    athleteId: { type: String, required: true },
    workoutName: { type: String, required: true },
    startTime: { type: Date, required: true },
    endTime: { type: Date },
    duration: { type: Number },
    exercises: [ExerciseSeriesSchema],
    photoURL: { type: String },
    gymId: { type: String },
    gymName: { type: String, maxlength: 120 },
    status: {
      type: String,
      enum: ['in-progress', 'completed', 'cancelled'],
      default: 'in-progress',
    },
    feedback: { type: String },
    aiSummary: { type: String },
    rewardedAt: { type: Date },
    rewards: { type: Schema.Types.Mixed },
    newRecords: { type: [Schema.Types.Mixed], default: undefined },
    planDay: {
      type: new Schema(
        {
          planId: { type: String, required: true },
          stage: { type: Number, required: true },
          week: { type: Number, required: true },
          day: { type: Number, required: true },
        },
        { _id: false }
      ),
    },
    entryType: { type: String, enum: ['session', 'quick'], default: 'session' },
    sourceWorkoutId: { type: String },
    autoFinishAt: { type: Date },
    appSeenAt: { type: Date },
    autoFinished: { type: Boolean },
    interval: {
      type: new Schema(
        {
          timerKey: { type: String, maxlength: 120 },
          timerId: { type: String, maxlength: 60 },
          presetKey: { type: String, maxlength: 60 },
          config: { type: Schema.Types.Mixed, required: true },
          plannedSec: { type: Number, min: 0, default: 0 },
          elapsedSec: { type: Number, min: 0, default: 0 },
          workSec: { type: Number, min: 0, default: 0 },
          restSec: { type: Number, min: 0, default: 0 },
          pausedSec: { type: Number, min: 0 },
          workDone: { type: Number, min: 0, default: 0 },
          workTotal: { type: Number, min: 0, default: 0 },
          completed: { type: Boolean, default: false },
          skipped: { type: Number, min: 0 },
          doneMask: { type: String, maxlength: 6000 },
          effort: { type: String, enum: ['easy', 'ok', 'hard'] },
        },
        { _id: false }
      ),
    },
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

// Indexes
WorkoutLogSchema.index({ athleteId: 1, endTime: -1 });
// "My in-progress workout" (checked on every screen) and "my completed workouts, newest first".
WorkoutLogSchema.index({ athleteId: 1, status: 1, endTime: -1 });
// "Which days of this plan did I finish".
WorkoutLogSchema.index({ athleteId: 1, 'planDay.planId': 1, status: 1 }, { sparse: true });
WorkoutLogSchema.index({ status: 1 });
WorkoutLogSchema.index({ startTime: -1 });
WorkoutLogSchema.index({ gymId: 1, status: 1, endTime: -1 });
WorkoutLogSchema.index({ 'exercises.exerciseId': 1, status: 1 });

invalidateOnWrite(WorkoutLogSchema, cacheKeys.exerciseWorkoutUsage);

export const WorkoutLog: Model<IWorkoutLog> =
  mongoose.models.WorkoutLog || mongoose.model<IWorkoutLog>('WorkoutLog', WorkoutLogSchema);

