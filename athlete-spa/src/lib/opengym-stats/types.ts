export const MUSCLES = [
  'trapezius',
  'front-delts',
  'side-delts',
  'rear-delts',
  'chest',
  'lats',
  'upper-back',
  'serratus',
  'biceps',
  'triceps',
  'forearm',
  'abs',
  'obliques',
  'lower-back',
  'gluteal',
  'quadriceps',
  'hamstring',
  'adductors',
  'hip-flexors',
  'calves',
  'tibialis',
] as const;

export type MuscleSlug = (typeof MUSCLES)[number];

export interface ProfileWorkoutSet {
  w?: number;
  r?: number;
  min?: number;
  rpe?: number;
  isWarmup?: boolean;
  isFailure?: boolean;
}

export interface ProfileWorkoutEntry {
  id: string;
  name: string;
  original_name?: string;
  translations?: {
    en?: { name?: string };
    pl?: { name?: string };
    de?: { name?: string };
  };
  type?: 'weight' | 'duration' | 'reps';
  isBodyweight?: boolean;
  isCardio?: boolean;
  assisted?: boolean;
  muscleWeights: Record<string, number>;
  primaries: string[];
  sets: ProfileWorkoutSet[];
}

export interface ProfileWorkoutSession {
  at: string;
  d: string;
  entries: ProfileWorkoutEntry[];
}

export type EffortScale = 'rir' | 'rpe';

export interface RirReading {
  rir: number;
  estimated: boolean;
}

export type RirResolver = (
  set: ProfileWorkoutSet,
  workout: ProfileWorkoutSession,
  entry: ProfileWorkoutEntry
) => RirReading | number | null;
