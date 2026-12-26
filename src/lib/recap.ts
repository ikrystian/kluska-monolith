import { dayKey, daysBetween, shiftDayKey, weekStartKey } from './gamification/streaks';

/**
 * Podsumowanie tygodnia i miesiąca sportowca: granice okresów i sumy.
 * Czyste funkcje — bez bazy. Dni są kluczami `YYYY-MM-DD` w strefie aplikacji,
 * więc zmiana czasu niczego nie przesuwa.
 */

export type RecapPeriod = 'week' | 'month';

export const RECAP_MAX_OFFSET = 52;

export interface DayRange {
  /** Pierwszy i ostatni dzień, oba włącznie. */
  start: string;
  end: string;
}

export interface RecapRanges {
  range: DayRange;
  previous: DayRange;
  /** Okres jeszcze trwa — porównanie obejmuje tyle samo dni poprzedniego. */
  ongoing: boolean;
}

/** Pierwszy dzień miesiąca przesuniętego o `delta` względem miesiąca, w którym leży `key`. */
function monthStartKey(key: string, delta = 0): string {
  const [year, month] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 10);
}

/** Bieżący okres (`offset` 0) albo wcześniejszy, razem z tym, do czego go porównać. */
export function recapRanges(period: RecapPeriod, offset: number, now: Date): RecapRanges {
  const today = dayKey(now);
  const startOf = (back: number) =>
    period === 'week' ? shiftDayKey(weekStartKey(today), -7 * back) : monthStartKey(today, -back);

  const start = startOf(offset);
  const end = shiftDayKey(startOf(offset - 1), -1);
  const previousStart = startOf(offset + 1);
  const previousEnd = shiftDayKey(start, -1);
  const ongoing = offset === 0;
  // Marzec ma więcej dni niż luty: porównanie nie może wyjść poza poprzedni okres.
  const comparableEnd = shiftDayKey(previousStart, daysBetween(start, today));

  return {
    range: { start, end },
    previous: { start: previousStart, end: ongoing && comparableEnd < previousEnd ? comparableEnd : previousEnd },
    ongoing,
  };
}

interface RecapExercise {
  exerciseId?: string | null;
  exercise?: { name?: string | null; original_name?: string | null; type?: string | null; translations?: unknown } | null;
  sets?: { completed?: boolean | null; weight?: number | null; reps?: number | null }[] | null;
}

export interface RecapInput {
  workouts: { endTime?: Date | string | null; duration?: number | null; exercises?: RecapExercise[] | null }[];
  runs: { date: Date | string; distance?: number | null; duration?: number | null }[];
  rides: { date: Date | string; distance?: number | null; duration?: number | null }[];
  records: { achievedAt: Date | string }[];
}

export interface RecapTotals {
  /** Treningi siłowe i biegi razem; same biegi są w `runs`. */
  workouts: number;
  /** Czas treningów, biegów i jazd razem, w minutach. */
  minutes: number;
  /** Tonaż odhaczonych serii, w kg. */
  volume: number;
  sets: number;
  runs: number;
  runKm: number;
  rides: number;
  rideKm: number;
  records: number;
  activeDays: number;
}

const round1 = (value: number) => Math.round(value * 10) / 10;

const within = (date: Date | string | null | undefined, range: DayRange): string | null => {
  if (!date) return null;
  const key = dayKey(date);
  return key >= range.start && key <= range.end ? key : null;
};

export function recapTotals(input: RecapInput, range: DayRange): RecapTotals {
  const days = new Set<string>();
  const inRange = <T>(rows: T[], dateOf: (row: T) => Date | string | null | undefined) =>
    rows.filter(row => {
      const key = within(dateOf(row), range);
      if (key) days.add(key);
      return key !== null;
    });

  const workouts = inRange(input.workouts, row => row.endTime);
  const runs = inRange(input.runs, row => row.date);
  const rides = inRange(input.rides, row => row.date);
  const sum = <T>(rows: T[], value: (row: T) => number | null | undefined) =>
    rows.reduce((total, row) => total + (value(row) || 0), 0);

  let sets = 0;
  let volume = 0;
  for (const series of workouts.flatMap(workout => workout.exercises ?? [])) {
    sets += (series.sets ?? []).filter(set => set.completed).length;
    volume += seriesVolume(series);
  }

  return {
    workouts: workouts.length + runs.length,
    minutes: Math.round(sum(workouts, w => w.duration) + sum(runs, r => r.duration) + sum(rides, r => r.duration)),
    volume: Math.round(volume),
    sets,
    runs: runs.length,
    runKm: round1(sum(runs, r => r.distance)),
    rides: rides.length,
    rideKm: round1(sum(rides, r => r.distance)),
    records: input.records.filter(record => within(record.achievedAt, range)).length,
    activeDays: days.size,
  };
}

function seriesVolume(series: RecapExercise): number {
  if (series.exercise?.type !== 'weight') return 0;
  return (series.sets ?? []).reduce((sum, set) => sum + (set.completed ? (set.weight || 0) * (set.reps || 0) : 0), 0);
}

export interface RecapTopExercise {
  exerciseId: string;
  name: string;
  original_name?: string;
  translations?: unknown;
  volume: number;
}

/** Ćwiczenia z największym tonażem w okresie. */
export function recapTopExercises(input: RecapInput, range: DayRange, limit = 3): RecapTopExercise[] {
  const byId = new Map<string, RecapTopExercise>();
  for (const workout of input.workouts) {
    if (!within(workout.endTime, range)) continue;
    for (const series of workout.exercises ?? []) {
      const volume = seriesVolume(series);
      const name = series.exercise?.name;
      if (volume <= 0 || !name) continue;
      const id = series.exerciseId || name;
      const known = byId.get(id);
      if (known) known.volume += volume;
      else {
        byId.set(id, {
          exerciseId: id,
          name,
          original_name: series.exercise?.original_name ?? undefined,
          translations: series.exercise?.translations ?? undefined,
          volume,
        });
      }
    }
  }
  return [...byId.values()]
    .sort((a, b) => b.volume - a.volume)
    .slice(0, limit)
    .map(row => ({ ...row, volume: Math.round(row.volume) }));
}
