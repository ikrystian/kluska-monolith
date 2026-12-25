// Exercise-related types
import { MuscleGroupName, SetType } from './enums';

export interface MuscleGroup {
  name: MuscleGroupName;
  imageUrl?: string;
}

export interface ExerciseSetupItem {
  group: string;
  value: string;
}

export interface ExerciseTranslation {
  name?: string;
  description?: string;
  instructions?: string[];
}

export interface ExerciseTranslations {
  en?: ExerciseTranslation;
  pl?: ExerciseTranslation;
  de?: ExerciseTranslation;
}

export interface ExerciseMuscleMap {
  bodyPart?: string;
  primaries?: string[];
  secondaries?: string[];
  weights?: Record<string, number>;
}

export interface Exercise {
  id: string;
  name: string;
  mainMuscleGroups: MuscleGroup[];
  secondaryMuscleGroups: MuscleGroup[];
  setup?: ExerciseSetupItem[];
  instructions?: string;
  mediaUrl?: string;
  // Legacy fields kept for backward compatibility
  muscleGroup?: string;
  description?: string;
  image?: string;
  imageHint?: string;
  ownerId?: string;
  type?: 'weight' | 'duration' | 'reps';
  /** 1–100, wyżej = popularniejsze; biblioteka sortuje po tym malejąco. */
  popularity?: number;
  /** ID ćwiczenia głównego, gdy to ćwiczenie jest jego wariantem (patrz `lib/exercise-variants`). */
  variantOf?: string | null;
  /** Liczba wariantów ćwiczenia głównego — tylko z API z `groupVariants=1` / `variantCounts=1`. */
  variantCount?: number;
  /** Ile wariantów pasuje do wyszukiwania i filtrów — tylko z API z `groupVariants=1`. */
  matchingVariantCount?: number;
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
  muscleMap?: ExerciseMuscleMap;
  translations?: ExerciseTranslations;
}

export interface WorkoutSet {
  number: number;
  type: SetType;
  reps?: number;
  weight?: number;
  weightUnit?: 'kg' | 'rpe';
  rpe?: number;
  duration?: number;
  restTimeSeconds: number;
  completed?: boolean;
  /** Notatka do serii (menu serii, maks. 200 znaków). */
  note?: string;
}

export interface ExerciseSeries {
  exercise: Exercise;
  tempo: string;
  tip?: string;
  /** Neighbouring exercises with the same id are done as a superset. */
  supersetId?: string;
  sets: WorkoutSet[];
}