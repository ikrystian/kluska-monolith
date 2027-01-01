import { useEffect } from 'react';
import type { SeriesFormValues, WorkoutForm } from './schema';

/** Getting to the next exercise and setting it up. */
const TRANSITION_SECONDS = 120;
const REP_SECONDS = 4;
/** A set with neither time nor reps filled in yet. */
const EMPTY_SET_SECONDS = 30;

/** Length of the workout from its sets and rests, rounded up to 5 minutes. */
export function estimateMinutes(series: SeriesFormValues[]): number {
  let seconds = 0;
  for (const { sets } of series) {
    seconds += TRANSITION_SECONDS;
    for (const set of sets ?? []) {
      const work = Number(set.duration) || Number(set.reps) * REP_SECONDS || EMPTY_SET_SECONDS;
      seconds += (Number(set.restTimeSeconds) || 0) + work;
    }
  }
  return Math.max(5, Math.ceil(seconds / 60 / 5) * 5);
}

/**
 * Keeps `durationMinutes` in step with the sets. An empty workout is left
 * alone: turning its 60 minutes into 5 on mount would mark the form as changed
 * and keep a stored draft from being restored. A finished log (`enabled` off)
 * keeps the length it really had.
 */
export function useAutoDuration(form: WorkoutForm, enabled = true) {
  const series = form.watch('exerciseSeries');
  const minutes = enabled && series?.length ? estimateMinutes(series) : null;

  useEffect(() => {
    if (minutes !== null && form.getValues('durationMinutes') !== minutes) {
      form.setValue('durationMinutes', minutes, { shouldValidate: true, shouldDirty: true });
    }
  }, [minutes, form]);
}
