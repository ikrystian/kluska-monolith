/**
 * A workout lasts at most four hours. Past that the open app asks whether to
 * finish it (WorkoutTimeLimitPrompt); when nobody has the app open, the server
 * finishes it by itself (backend: lib/workout-time-limit, keep the two alike).
 */

const HOUR_MS = 60 * 60 * 1000;
export const WORKOUT_LIMIT_MS = 4 * HOUR_MS;
/** "Trenuję dalej" buys this much time before the next question. */
export const WORKOUT_EXTENSION_MS = HOUR_MS;

type Instant = string | number | Date;

/** When the workout runs out, or null when its start is unknown. */
export function workoutLimit(startTime?: Instant | null, autoFinishAt?: Instant | null): number | null {
  const start = startTime ? new Date(startTime).getTime() : NaN;
  if (Number.isNaN(start)) return null;
  const extended = autoFinishAt ? new Date(autoFinishAt).getTime() : NaN;
  return Math.max(start + WORKOUT_LIMIT_MS, Number.isNaN(extended) ? 0 : extended);
}

/** The end to save: now, but never past the limit, however late the athlete taps "Zapisz". */
export function workoutEnd(startTime: Instant, autoFinishAt: Instant | null | undefined, now: number): Date {
  return new Date(Math.min(now, workoutLimit(startTime, autoFinishAt) ?? now));
}
