import type { Exercise } from '@/lib/types';
import { formatDate, formatNumber } from '@/i18n';

/** Mirrors `GET /api/athlete/recap` (backend's `src/lib/recap.ts`). */

export type RecapPeriod = 'week' | 'month';
export const RECAP_MAX_OFFSET = 52;

export interface RecapTotals {
  /** Strength workouts and runs together; runs alone are in `runs`. */
  workouts: number;
  minutes: number;
  volume: number;
  sets: number;
  runs: number;
  runKm: number;
  rides: number;
  rideKm: number;
  records: number;
  activeDays: number;
}

export interface Recap {
  period: RecapPeriod;
  offset: number;
  /** Still running: compared with the same number of days of the previous one. */
  ongoing: boolean;
  /** First and last day (`YYYY-MM-DD`), both included. */
  start: string;
  end: string;
  totals: RecapTotals;
  previousTotals: RecapTotals;
  topExercises: (Pick<Exercise, 'name' | 'original_name' | 'translations'> & { exerciseId: string; volume: number })[];
}

/** Noon keeps the calendar day in every time zone the phone may be in. */
const dayDate = (key: string) => new Date(`${key}T12:00:00`);

/** „21–27 gru 2026”, „28 gru – 3 sty 2027” or „grudzień 2026”. */
export function recapRangeLabel({ period, start, end }: Pick<Recap, 'period' | 'start' | 'end'>): string {
  const from = dayDate(start);
  const to = dayDate(end);
  if (period === 'month') return formatDate(from, 'LLLL yyyy');
  return start.slice(0, 7) === end.slice(0, 7)
    ? `${formatDate(from, 'd')}–${formatDate(to, 'd MMM yyyy')}`
    : `${formatDate(from, 'd MMM')} – ${formatDate(to, 'd MMM yyyy')}`;
}

export function recapDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest > 0 ? `${hours} h ${rest} min` : `${hours} h`;
}

/** Tonnes from 10 000 kg up, like on the dashboard. */
export function recapVolume(kg: number): { value: string; unit: string } {
  return kg >= 10000
    ? { value: formatNumber(kg / 1000, { maximumFractionDigits: 1 }), unit: 't' }
    : { value: formatNumber(Math.round(kg)), unit: 'kg' };
}

export const isEmptyRecap = (totals: RecapTotals) => totals.workouts + totals.runs + totals.rides + totals.records === 0;
