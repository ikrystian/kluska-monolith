import mongoose, { Schema, Model, Document } from 'mongoose';

export interface IWorkoutPlan extends Document {
  _id: string;
  name: string;
  level: string;
  description?: string;
  imageUrl?: string;
  trainerId: string;
  assignedAthleteIds: string[];
  stages: {
    name: string;
    weeks: {
      days: (string | object)[]; // Workout ID or 'Rest Day' or Workout object
    }[];
  }[];
  /** Cały plan jest challenge. Bez `default` — stare plany nie mają wartości i odczytują się po staremu. */
  isChallenge?: boolean;
  /** Plan publiczny trenera: jeden etap z jednym tygodniem, który każdy sportowiec może rozpocząć. */
  isPublic?: boolean;
  /** Kopia sportowca zrobiona z planu publicznego lub przypisanego przez trenera — id oryginału. */
  sourcePlanId?: string;
  /** ID trenera, gdy jest to osobista kopia planu przypisanego przez trenera. */
  assignedFromTrainerId?: string;
  /** Kiedy sportowiec rozpoczął kopię planu publicznego (od tego liczymy bieżący tydzień). */
  startedAt?: Date;
  /** Aktywna kopia planu publicznego (sportowiec prowadzi naraz jedną). */
  isActive?: boolean;
  /** Data przeniesienia planu do archiwum (ukończenie lub ręczne zakończenie). */
  completedAt?: Date;
  /** Kolejność dni wybrana przez sportowca: `dayOrder[i]` = indeks dnia oryginału na pozycji `i`. */
  dayOrder?: number[];
  isDraft: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WorkoutPlanSchema = new Schema<IWorkoutPlan>(
  {
    name: { type: String, required: true },
    level: { type: String, required: true },
    description: { type: String },
    imageUrl: { type: String },
    trainerId: { type: String, required: true },
    assignedAthleteIds: [{ type: String }],
    stages: [
      {
        name: { type: String, required: true },
        weeks: [
          {
            days: [{ type: Schema.Types.Mixed }], // Can be string ('Rest Day') or object (Workout)
          },
        ],
      },
    ],
    isChallenge: { type: Boolean },
    isPublic: { type: Boolean },
    sourcePlanId: { type: String },
    assignedFromTrainerId: { type: String },
    startedAt: { type: Date },
    isActive: { type: Boolean },
    completedAt: { type: Date },
    dayOrder: { type: [Number], default: undefined },
    isDraft: { type: Boolean, default: true },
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

// Indexes
WorkoutPlanSchema.index({ trainerId: 1 });
WorkoutPlanSchema.index({ assignedAthleteIds: 1 });
WorkoutPlanSchema.index({ isPublic: 1 }, { sparse: true });
WorkoutPlanSchema.index({ trainerId: 1, isActive: 1 });
WorkoutPlanSchema.index({ name: 'text', description: 'text' });

export const WorkoutPlan: Model<IWorkoutPlan> =
  mongoose.models.WorkoutPlan || mongoose.model<IWorkoutPlan>('WorkoutPlan', WorkoutPlanSchema);
