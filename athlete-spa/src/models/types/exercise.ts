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
}

export interface ExerciseSeries {
  exercise: Exercise;
  tempo: string;
  tip?: string;
  sets: WorkoutSet[];
}