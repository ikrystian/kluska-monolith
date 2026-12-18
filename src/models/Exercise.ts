import mongoose, { Schema, Model, Document } from 'mongoose';
import { cacheKeys, invalidateOnWrite } from '../lib/server-cache';

export interface IMuscleGroup {
  name: string;
  imageUrl?: string;
}

export interface ISetupItem {
  group: string;
  value: string;
}

export interface IExerciseTranslation {
  name?: string;
  description?: string;
  instructions?: string[];
}

export interface IExerciseTranslations {
  en?: IExerciseTranslation;
  pl?: IExerciseTranslation;
  de?: IExerciseTranslation;
}

export interface IExerciseMuscleMap {
  bodyPart?: string;
  primaries?: string[];
  secondaries?: string[];
  weights?: Record<string, number>;
}

export interface IExercise extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  // New fields
  mainMuscleGroups: IMuscleGroup[];
  secondaryMuscleGroups: IMuscleGroup[];
  setup: ISetupItem[];
  instructions?: string;
  mediaUrl?: string;
  // Legacy fields
  muscleGroup?: string;
  description?: string;
  image?: string;
  imageHint?: string;
  ownerId?: string;
  /** 1–100: jak często ćwiczenie jest wybierane — po tym sortuje biblioteka (scripts/assign-exercise-popularity.ts). */
  popularity?: number;
  /**
   * ID ćwiczenia głównego, gdy to ćwiczenie jest jego wariantem (np. arnoldki
   * klęcząc → arnoldki z hantlami siedząc). Okno wyboru ćwiczenia pokazuje
   * warianty pod ćwiczeniem głównym (scripts/group-exercise-variants.ts).
   */
  variantOf?: string;
  /** Tylko opublikowane ćwiczenia widzą użytkownicy w API (poza własnymi); oznacza je admin w /admin/exercises. */
  published?: boolean;
  /** Admin sprawdził ćwiczenie i niczego w nim nie brakuje; oznacza w /admin/exercises. Nie wpływa na widoczność. */
  completed?: boolean;
  type: 'weight' | 'duration' | 'reps';
  // openGym catalogue metadata & multilingual packs
  openGymId?: string;
  original_name?: string;
  original_description?: string;
  bodyPart?: string;
  equipment?: string;
  machineKind?: string;
  target?: string;
  secondaryMuscles?: string[];
  category?: string;
  hold?: boolean;
  assisted?: boolean;
  track?: 'distance';
  needs?: string[];
  femaleVariant?: string;
  maleVariant?: string;
  textSource?: string;
  muscleMap?: IExerciseMuscleMap;
  translations?: IExerciseTranslations;
  createdAt: Date;
  updatedAt: Date;
}

const MuscleGroupSchema = new Schema<IMuscleGroup>({
  name: { type: String, required: true },
  imageUrl: { type: String }
});

const SetupItemSchema = new Schema<ISetupItem>({
  group: { type: String, required: true },
  value: { type: String, required: true }
});

const ExerciseTranslationSchema = new Schema<IExerciseTranslation>(
  {
    name: { type: String },
    description: { type: String },
    instructions: [{ type: String }],
  },
  { _id: false }
);

const ExerciseTranslationsSchema = new Schema<IExerciseTranslations>(
  {
    en: { type: ExerciseTranslationSchema },
    pl: { type: ExerciseTranslationSchema },
    de: { type: ExerciseTranslationSchema },
  },
  { _id: false }
);

const ExerciseMuscleMapSchema = new Schema<IExerciseMuscleMap>(
  {
    bodyPart: { type: String },
    primaries: [{ type: String }],
    secondaries: [{ type: String }],
    weights: { type: Schema.Types.Mixed },
  },
  { _id: false }
);

const ExerciseSchema = new Schema<IExercise>(
  {
    name: { type: String, required: true },
    // New fields
    mainMuscleGroups: [MuscleGroupSchema],
    secondaryMuscleGroups: [MuscleGroupSchema],
    setup: [SetupItemSchema],
    instructions: { type: String },
    mediaUrl: { type: String },
    // Legacy fields
    muscleGroup: { type: String },
    description: { type: String },
    image: { type: String },
    imageHint: { type: String },
    ownerId: { type: String },
    popularity: { type: Number, min: 0, max: 100 },
    variantOf: { type: String },
    published: { type: Boolean, default: false },
    completed: { type: Boolean, default: false },
    type: {
      type: String,
      enum: ['weight', 'duration', 'reps'],
      required: true,
      default: 'weight'
    },
    // openGym catalogue metadata & multilingual packs
    openGymId: { type: String },
    original_name: { type: String },
    original_description: { type: String },
    bodyPart: { type: String },
    equipment: { type: String },
    machineKind: { type: String },
    target: { type: String },
    secondaryMuscles: [{ type: String }],
    category: { type: String },
    hold: { type: Boolean },
    assisted: { type: Boolean },
    track: { type: String, enum: ['distance'] },
    needs: [{ type: String }],
    femaleVariant: { type: String },
    maleVariant: { type: String },
    textSource: { type: String },
    muscleMap: { type: ExerciseMuscleMapSchema },
    translations: { type: ExerciseTranslationsSchema },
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
ExerciseSchema.index({ muscleGroup: 1 });
ExerciseSchema.index({ ownerId: 1 });
ExerciseSchema.index({ type: 1 });
ExerciseSchema.index({ name: 'text' });
// Domyślna kolejność biblioteki: najpopularniejsze najpierw.
ExerciseSchema.index({ popularity: -1, name: 1, _id: 1 });
ExerciseSchema.index({ variantOf: 1 });
ExerciseSchema.index({ published: 1 });
ExerciseSchema.index({ completed: 1 });
ExerciseSchema.index({ openGymId: 1 }, { sparse: true });

// Usunięte ćwiczenie główne: jego warianty wracają na listę jako samodzielne ćwiczenia.
ExerciseSchema.post('findOneAndDelete', async function (doc: IExercise | null) {
  if (!doc) return;
  await this.model.updateMany({ variantOf: String(doc._id) }, { $unset: { variantOf: '' } });
});

// Cached reads of this collection (lib/server-cache) are dropped on every write.
invalidateOnWrite(ExerciseSchema, cacheKeys.collection('exercises'), cacheKeys.exerciseWorkoutUsage);

export const Exercise: Model<IExercise> =
  mongoose.models.Exercise || mongoose.model<IExercise>('Exercise', ExerciseSchema);

