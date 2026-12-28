import { SetType } from '@/lib/types';
import type { ExerciseType } from '@/lib/set-type-config';

/** One set of the last workout with the exercise. */
export interface PastSet {
  weight: number;
  reps: number;
  type?: string;
  rpe?: number;
  completed?: boolean;
}

export type SuggestionReason = 'easy' | 'steady' | 'max' | 'break';

export interface SetSuggestion {
  /** Missing for sets done with body weight only. */
  weight?: number;
  reps: number;
  reason: SuggestionReason;
}

const DAY_MS = 86_400_000;
const LONG_BREAK_DAYS = 21;
const BREAK_FACTOR = 0.9;
const SMALLEST_STEP = 1.25;
/** Below this, 2.5 kg is too big a jump. */
const LIGHT_WEIGHT = 40;

/** Warm-ups and drop sets follow the working weight; they have no progression of their own. */
const isProgressSet = (type?: string) => type !== SetType.WarmUpSet && type !== SetType.DropSet;

/**
 * What to try in a set today, from the last time the exercise was done.
 *
 * Working sets are paired by their order among working sets, so an extra
 * warm-up today doesn't shift the comparison. `null` means there is nothing
 * sensible to suggest.
 */
export function suggestSet({
  exerciseType,
  setTypes,
  setIndex,
  previousSets,
  previousDate,
  now = new Date(),
}: {
  exerciseType: ExerciseType;
  /** Types of today's sets of this exercise, in order. */
  setTypes: (string | undefined)[];
  setIndex: number;
  previousSets: PastSet[];
  previousDate: Date;
  now?: Date;
}): SetSuggestion | null {
  if (exerciseType === 'duration' || !isProgressSet(setTypes[setIndex])) return null;

  const done = previousSets.filter(set => set.completed && isProgressSet(set.type) && set.reps > 0);
  if (done.length === 0) return null;
  const order = setTypes.slice(0, setIndex).filter(isProgressSet).length;
  const last = done[Math.min(order, done.length - 1)];

  const weighted = exerciseType === 'weight' && last.weight > 0;
  const result = (reason: SuggestionReason, reps: number, weight: number): SetSuggestion =>
    weighted ? { weight, reps, reason } : { reps, reason };

  const daysOff = (now.getTime() - previousDate.getTime()) / DAY_MS;
  if (daysOff > LONG_BREAK_DAYS) {
    const lighter = Math.round((last.weight * BREAK_FACTOR) / SMALLEST_STEP) * SMALLEST_STEP;
    return result('break', last.reps, Math.min(last.weight, Math.max(SMALLEST_STEP, lighter)));
  }

  // A set to failure is a 10 even when nobody rated it.
  const rpe = last.rpe || (last.type === SetType.FailureSet ? 10 : undefined);
  if (rpe !== undefined && rpe > 9.5) return result('max', last.reps, last.weight);
  if (rpe !== undefined && rpe <= 8) {
    return weighted
      ? result('easy', last.reps, last.weight + (last.weight < LIGHT_WEIGHT ? SMALLEST_STEP : 2 * SMALLEST_STEP))
      : result('easy', last.reps + 1, last.weight);
  }
  return result('steady', last.reps + 1, last.weight);
}
