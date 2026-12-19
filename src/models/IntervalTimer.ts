import mongoose, { Schema, Model, Document } from 'mongoose';

/**
 * An interval timer of the athlete app ("Interwały" on the training screen):
 *
 *   warm-up → [ steps × rounds ] × sets (with a rest between sets) → cool-down
 *
 * One round is a list of steps (work or rest, each with its own length and an
 * optional label such as "Pompki"), so Tabata, EMOM, pyramids and circuits are
 * all the same shape.
 *
 * The ready-made timers live in the app (lib/intervals/presets.ts). A document
 * with `presetKey` is the athlete's modified copy of that preset and is shown
 * in its place; deleting it brings the original back.
 */
export const INTERVAL_STEP_KINDS = ['work', 'rest'] as const;
export type IntervalStepKind = (typeof INTERVAL_STEP_KINDS)[number];

export interface IIntervalStep {
  kind: IntervalStepKind;
  seconds: number;
  label?: string;
}

export interface IIntervalTimer extends Document {
  _id: mongoose.Types.ObjectId;
  ownerId: string;
  name: string;
  description?: string;
  /** Set when this timer replaces one of the app's presets. */
  presetKey?: string;
  warmupSec: number;
  steps: IIntervalStep[];
  rounds: number;
  sets: number;
  setRestSec: number;
  cooldownSec: number;
  /** Drop the trailing rest of a set's last round, so it runs straight into the set rest / cool-down. */
  skipLastRest: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const seconds = { type: Number, min: 0, max: 7200, default: 0 };

const IntervalStepSchema = new Schema<IIntervalStep>(
  {
    kind: { type: String, enum: INTERVAL_STEP_KINDS, required: true },
    seconds: { type: Number, min: 1, max: 7200, required: true },
    label: { type: String, maxlength: 60 },
  },
  { _id: false }
);

const IntervalTimerSchema = new Schema<IIntervalTimer>(
  {
    ownerId: { type: String, required: true },
    name: { type: String, required: true, maxlength: 80 },
    description: { type: String, maxlength: 500 },
    presetKey: { type: String, maxlength: 60 },
    warmupSec: seconds,
    steps: {
      type: [IntervalStepSchema],
      validate: {
        validator: (steps: IIntervalStep[]) => steps.length > 0 && steps.length <= 50,
        message: 'An interval timer needs 1–50 steps.',
      },
    },
    rounds: { type: Number, min: 1, max: 100, default: 1 },
    sets: { type: Number, min: 1, max: 20, default: 1 },
    setRestSec: seconds,
    cooldownSec: seconds,
    skipLastRest: { type: Boolean, default: true },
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

IntervalTimerSchema.index({ ownerId: 1, updatedAt: -1 });

export const IntervalTimer: Model<IIntervalTimer> =
  mongoose.models.IntervalTimer || mongoose.model<IIntervalTimer>('IntervalTimer', IntervalTimerSchema);
