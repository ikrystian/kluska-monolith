import { weekKeyOf, weekStartDate, workoutTimestamp } from './muscles';
import type {
  EffortScale,
  ProfileWorkoutEntry,
  ProfileWorkoutSession,
  ProfileWorkoutSet,
  RirReading,
  RirResolver,
} from './types';

export const HARD_RIR = 3;
export const MIN_RATED = 5;
export const RATED_SHARE = 0.25;
export const BUCKETS = 4; // 0, 1, 2, 3 and 4+

export function rirOf(s: ProfileWorkoutSet | null | undefined): number | null {
  if (!s) return null;
  if (s.rpe != null && Number.isFinite(s.rpe)) {
    return Math.max(0, Math.min(10, 10 - s.rpe));
  }
  if (s.isFailure) return 0;
  return null;
}

export function toScale(kind: EffortScale, rir: number | null): number | null {
  if (rir == null) return null;
  return Math.round((kind === 'rpe' ? 10 - rir : rir) * 10) / 10;
}

export const scaleName = (kind: EffortScale): string => (kind === 'rpe' ? 'RPE' : 'RIR');

function eachDoneSet(
  workouts: ProfileWorkoutSession[],
  fn: (s: ProfileWorkoutSet, w: ProfileWorkoutSession, e: ProfileWorkoutEntry) => void
) {
  for (const w of workouts) {
    for (const e of w.entries) {
      if (e.isCardio) continue;
      for (const s of e.sets) {
        if (!s.isWarmup) fn(s, w, e);
      }
    }
  }
}

const inWindow = (w: ProfileWorkoutSession, days: number, now: number) =>
  !days || workoutTimestamp(w) > now - days * 86400000;

function normRir(r: RirReading | number | null): RirReading | null {
  if (r == null) return null;
  if (typeof r === 'number') return { rir: r, estimated: false };
  return r;
}

export interface EffortSummary {
  done: number;
  rated: number;
  est: number;
  covered: number;
  hard: number;
  avg: number | null;
  hardPct: number | null;
}

export function effortSummary(
  workouts: ProfileWorkoutSession[],
  days: number,
  resolve: RirResolver = rirOf,
  now = Date.now()
): EffortSummary {
  let done = 0;
  let rated = 0;
  let est = 0;
  let sum = 0;
  let hard = 0;

  eachDoneSet(workouts, (s, w, e) => {
    if (!inWindow(w, days, now)) return;
    done += 1;
    const r = normRir(resolve(s, w, e));
    if (r == null) return;
    if (r.estimated) est += 1;
    else rated += 1;
    sum += r.rir;
    if (r.rir <= HARD_RIR) hard += 1;
  });

  const covered = rated + est;
  return {
    done,
    rated,
    est,
    covered,
    hard,
    avg: covered >= MIN_RATED ? sum / covered : null,
    hardPct: covered >= MIN_RATED ? hard / covered : null,
  };
}

export function readsRatingsOnly(
  workouts: ProfileWorkoutSession[],
  days: number,
  now = Date.now()
): boolean {
  let done = 0;
  let scored = 0;
  eachDoneSet(workouts, (s, w) => {
    if (!inWindow(w, days, now)) return;
    done += 1;
    if (s.rpe != null) scored += 1;
  });
  return scored >= MIN_RATED && scored >= done * RATED_SHARE;
}

export interface EffortWeekPoint {
  t: number;
  rir: number;
  n: number;
  est: number;
  sets: number;
}

export function effortWeeks(
  workouts: ProfileWorkoutSession[],
  days: number,
  resolve: RirResolver = rirOf,
  now = Date.now()
): EffortWeekPoint[] {
  const wk = new Map<
    string,
    { k: string; t: number; sum: number; n: number; est: number; sets: number }
  >();
  eachDoneSet(workouts, (s, w, entry) => {
    if (!inWindow(w, days, now)) return;
    const k = weekKeyOf(w.d);
    let b = wk.get(k);
    if (!b) {
      b = { k, t: weekStartDate(w.d).getTime(), sum: 0, n: 0, est: 0, sets: 0 };
      wk.set(k, b);
    }
    b.sets += 1;
    const r = normRir(resolve(s, w, entry));
    if (r != null) {
      b.sum += r.rir;
      b.n += 1;
      if (r.estimated) b.est += 1;
    }
  });
  return [...wk.values()]
    .filter((e) => e.n >= 2)
    .sort((a, b) => a.t - b.t)
    .map((e) => ({ t: e.t, rir: e.sum / e.n, n: e.n, est: e.est, sets: e.sets }));
}

export interface EffortHistogramBin {
  rir: number;
  tail: boolean;
  n: number;
  pct: number;
}

export function effortHistogram(
  workouts: ProfileWorkoutSession[],
  days: number,
  resolve: RirResolver = rirOf,
  now = Date.now()
): EffortHistogramBin[] {
  const bins = new Array<number>(BUCKETS + 1).fill(0);
  let rated = 0;
  eachDoneSet(workouts, (s, w, e) => {
    if (!inWindow(w, days, now)) return;
    const r = normRir(resolve(s, w, e));
    if (r == null) return;
    rated += 1;
    bins[Math.min(BUCKETS, Math.max(0, Math.floor(r.rir)))] += 1;
  });
  return bins.map((n, i) => ({
    rir: i,
    tail: i === BUCKETS,
    n,
    pct: rated ? n / rated : 0,
  }));
}

export function isHardSet(s: ProfileWorkoutSet): boolean {
  const r = rirOf(s);
  return r != null && r <= HARD_RIR;
}
