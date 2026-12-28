import mongoose, { Schema, Model, Document } from 'mongoose';

/**
 * One entry of the push-ups trainer (athlete app, "Pompki"):
 *
 * - `test`     — max push-ups in one set; places the athlete on a level of the plan,
 * - `training` — one day of the plan: planned sets vs. reps done, rest between sets,
 * - `free`     — a counted set outside the plan (does not move the plan),
 * - `start`    — the athlete picked a level by hand instead of taking the test (no reps).
 *
 * The plan itself lives in the app (lib/pushups/plan.ts). Every entry that moves
 * the plan stores where it leaves the athlete (`nextLevel`, `nextDay`,
 * `needsTest`), so the current position is just the latest such entry — no
 * server-side replay, and deleting the last entry steps the plan back.
 */
export const PUSHUP_SESSION_KINDS = ['test', 'training', 'free', 'start'] as const;
export type PushupSessionKind = (typeof PUSHUP_SESSION_KINDS)[number];

/** How the reps were counted: a touch of the screen (nose / chest), the proximity sensor, or typed in. */
export const PUSHUP_COUNT_MODES = ['tap', 'proximity', 'manual'] as const;
export type PushupCountMode = (typeof PUSHUP_COUNT_MODES)[number];

export const PUSHUP_FEEDBACK = ['easy', 'ok', 'hard'] as const;
export type PushupFeedback = (typeof PUSHUP_FEEDBACK)[number];

export interface IPushupSession extends Document {
  _id: mongoose.Types.ObjectId;
  ownerId: string;
  kind: PushupSessionKind;
  date: Date;
  /** Level (1-based) and day (1-based) the entry was done on; tests and free sets carry the level they started from. */
  level?: number;
  day?: number;
  /** Planned reps per set; the last set of a training day is "at least" this many. */
  plannedSets?: number[];
  /** Reps actually done per set. */
  sets: number[];
  /** Sum of `sets`, stored so lists and stats need no recount. */
  total: number;
  /** Biggest single set — for a test this is the result. */
  maxSet: number;
  /** Rest between sets, seconds. */
  restSeconds?: number;
  /** Whole session, seconds. */
  durationSec?: number;
  /** Training day: every planned set reached. */
  completed?: boolean;
  feedback?: PushupFeedback;
  countMode?: PushupCountMode;
  /** Where the plan stands after this entry (absent on `free`). */
  nextLevel?: number;
  nextDay?: number;
  /** The level is done; the next step is the test. */
  needsTest?: boolean;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const reps = { type: Number, min: 0, max: 1000 };

const PushupSessionSchema = new Schema<IPushupSession>(
  {
    ownerId: { type: String, required: true },
    kind: { type: String, enum: PUSHUP_SESSION_KINDS, required: true },
    date: { type: Date, required: true },
    level: { type: Number, min: 1, max: 100 },
    day: { type: Number, min: 1, max: 100 },
    plannedSets: { type: [reps], default: undefined },
    sets: { type: [reps], default: [] },
    total: { type: Number, min: 0, default: 0 },
    maxSet: { type: Number, min: 0, default: 0 },
    restSeconds: { type: Number, min: 0, max: 3600 },
    durationSec: { type: Number, min: 0 },
    completed: { type: Boolean },
    feedback: { type: String, enum: PUSHUP_FEEDBACK },
    countMode: { type: String, enum: PUSHUP_COUNT_MODES },
    nextLevel: { type: Number, min: 1, max: 100 },
    nextDay: { type: Number, min: 1, max: 100 },
    needsTest: { type: Boolean },
    notes: { type: String, maxlength: 2000 },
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

PushupSessionSchema.index({ ownerId: 1, date: -1 });

// Totals are derived here so every client (and the admin panel) agrees on them.
PushupSessionSchema.pre('save', function () {
  const sets = (this.sets ?? []).map(value => Math.max(0, Math.round(Number(value) || 0)));
  this.sets = sets;
  this.total = sets.reduce((sum, value) => sum + value, 0);
  this.maxSet = sets.reduce((max, value) => Math.max(max, value), 0);
});

export const PushupSession: Model<IPushupSession> =
  mongoose.models.PushupSession || mongoose.model<IPushupSession>('PushupSession', PushupSessionSchema);
