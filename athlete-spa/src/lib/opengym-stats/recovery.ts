import { localeTag } from '@/i18n';
import { getExerciseName } from '@/lib/exercise-localization';
import { HARD_RIR, rirOf } from './effort';
import { MUSCLES, STRENGTH_FLOOR, workoutTimestamp, type MuscleSlug } from './muscles';
import type { ProfileWorkoutEntry, ProfileWorkoutSession, ProfileWorkoutSet, RirReading } from './types';

export const REP_CAP = 12;

export const FATIGUE_SETS_PER_UNIT = 8;
export const CARDIO_MINUTES_PER_SET = 30;
export const FATIGUE_MAX_SETS_PER_SESSION = 12;
export const FATIGUE_SCAN_MS = 30 * 24 * 60 * 60 * 1000;
export const FATIGUE_RIR_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
export const FATIGUE_ACUTE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const FATIGUE_CHRONIC_WINDOW_MS = 28 * 24 * 60 * 60 * 1000;
export const FATIGUE_RIR_FLOOR_WEIGHT = 0.3;
export const FATIGUE_RATIO_MIN = 0.5;
export const FATIGUE_RATIO_MAX = 2;
export const FATIGUE_NOVICE_WEEKLY_SETS = 4;
export const BODYWEIGHT_REF_LOAD = 75;

const FATIGUE_HL_24H = 24 * 60 * 60 * 1000;
const FATIGUE_HL_30H = 30 * 60 * 60 * 1000;
const FATIGUE_HL_48H = 48 * 60 * 60 * 1000;

const FATIGUE_HL_BY_MUSCLE: Record<MuscleSlug, number> = {
  trapezius: FATIGUE_HL_30H,
  'front-delts': FATIGUE_HL_24H,
  'side-delts': FATIGUE_HL_24H,
  'rear-delts': FATIGUE_HL_24H,
  chest: FATIGUE_HL_30H,
  lats: FATIGUE_HL_30H,
  'upper-back': FATIGUE_HL_30H,
  serratus: FATIGUE_HL_24H,
  biceps: FATIGUE_HL_24H,
  triceps: FATIGUE_HL_24H,
  forearm: FATIGUE_HL_24H,
  abs: FATIGUE_HL_24H,
  obliques: FATIGUE_HL_24H,
  'lower-back': FATIGUE_HL_48H,
  gluteal: FATIGUE_HL_48H,
  quadriceps: FATIGUE_HL_48H,
  hamstring: FATIGUE_HL_48H,
  adductors: FATIGUE_HL_48H,
  'hip-flexors': FATIGUE_HL_24H,
  calves: FATIGUE_HL_48H,
  tibialis: FATIGUE_HL_24H,
};

export function fatigueHalfLifeOf(slug: string): number {
  return FATIGUE_HL_BY_MUSCLE[slug as MuscleSlug] || FATIGUE_HL_30H;
}

export const STRENGTH_FULL_MS = 1209600000; // 14 days
export const STRENGTH_HALF_LIFE_MS = 2419200000; // 28 days

export const FATIGUE_READY_BELOW = 0.25;
export const FATIGUE_RECOVERING_BELOW = 0.5;

export type FatigueState = 'ready' | 'recovering' | 'fatigued';

export function fatigueStateOf(value: number): FatigueState {
  if (value < FATIGUE_READY_BELOW) return 'ready';
  if (value <= FATIGUE_RECOVERING_BELOW) return 'recovering';
  return 'fatigued';
}

export function halfLifeDecay(ageMs: number, halfLifeMs: number): number {
  return 0.5 ** (ageMs / halfLifeMs);
}

function emptyMuscleMap(value: number): Record<string, number> {
  return Object.fromEntries(MUSCLES.map((slug) => [slug, value]));
}

export function estimateEpley1RM(weight: number, reps: number): number | null {
  if (!Number.isFinite(weight) || !Number.isFinite(reps) || weight <= 0 || reps < 1 || reps > REP_CAP) {
    return null;
  }
  if (reps === 1) return Math.round(weight * 10) / 10;
  return Math.round(weight * (1 + reps / 30) * 10) / 10;
}

function loadKgFor(entry: ProfileWorkoutEntry, set: ProfileWorkoutSet, bodyweightKg?: number): number {
  const added = set.w && set.w > 0 ? set.w : 0;
  if (!entry.isBodyweight) return added;
  const bw = bodyweightKg && bodyweightKg > 0 ? bodyweightKg : BODYWEIGHT_REF_LOAD;
  return bw + added;
}

export function rirWeightFor(rir: number | null | undefined): number {
  if (rir == null) return 1;
  if (rir <= HARD_RIR) return 1;
  if (rir >= 6) return FATIGUE_RIR_FLOOR_WEIGHT;
  return 1 - ((1 - FATIGUE_RIR_FLOOR_WEIGHT) * (rir - HARD_RIR)) / (6 - HARD_RIR);
}

export function estimateSetRir(
  weightKg: number,
  reps: number | undefined,
  anchorKg: number | undefined
): RirReading | null {
  if (!(anchorKg && anchorKg > 0) || !(weightKg > 0) || !(reps && reps >= 1) || reps > REP_CAP) {
    return null;
  }
  const maxReps = 30 * (anchorKg / weightKg - 1);
  const rir = Math.min(10, Math.max(0, maxReps - reps));
  return { rir, estimated: true };
}

function sessionBests(workout: ProfileWorkoutSession, bodyweightKg?: number): Map<string, number> {
  const best = new Map<string, number>();
  for (const entry of workout.entries) {
    if (entry.assisted) continue;
    for (const set of entry.sets) {
      const reps = set.r;
      if (!(reps && reps >= 1)) continue;
      const logged = rirOf(set);
      const effective = logged != null ? reps + logged : reps;
      const est = estimateEpley1RM(loadKgFor(entry, set, bodyweightKg), effective);
      if (est !== null && (!best.has(entry.id) || est > best.get(entry.id)!)) {
        best.set(entry.id, est);
      }
    }
  }
  return best;
}

export function anchorsByWorkout(
  workouts: ProfileWorkoutSession[],
  bodyweightKg?: number
): Map<ProfileWorkoutSession, Map<string, number>> {
  const ordered = workouts
    .map((workout, index) => ({ workout, index, timestamp: workoutTimestamp(workout) }))
    .filter((item) => Number.isFinite(item.timestamp))
    .sort((a, b) => a.timestamp - b.timestamp || a.index - b.index);

  const bests = ordered.map((item) => sessionBests(item.workout, bodyweightKg));
  const out = new Map<ProfileWorkoutSession, Map<string, number>>();
  let lo = 0;

  ordered.forEach((item, i) => {
    const anchors = new Map<string, number>();
    while (lo < i && ordered[lo].timestamp <= item.timestamp - FATIGUE_RIR_WINDOW_MS) lo += 1;
    for (let j = lo; j <= i; j += 1) {
      if (ordered[j].timestamp <= item.timestamp - FATIGUE_RIR_WINDOW_MS) continue;
      for (const [exId, est] of bests[j]) {
        if (!anchors.has(exId) || est > anchors.get(exId)!) {
          anchors.set(exId, est);
        }
      }
    }
    out.set(item.workout, anchors);
  });
  return out;
}

export function resolveSetRir(
  set: ProfileWorkoutSet,
  entry: ProfileWorkoutEntry,
  anchors: Map<string, number> | undefined,
  bodyweightKg?: number
): RirReading | null {
  const logged = rirOf(set);
  if (logged != null) return { rir: logged, estimated: false };
  const anchor = anchors?.get(entry.id);
  if (!(anchor && anchor > 0)) return null;
  const loadKg = loadKgFor(entry, set, bodyweightKg);
  return estimateSetRir(loadKg, set.r, anchor);
}

const MUSCLES_BY_SLUG: Record<string, boolean> = Object.fromEntries(MUSCLES.map((s) => [s, true]));

function sessionEffSets(
  workout: ProfileWorkoutSession,
  anchors: Map<string, number> | undefined,
  bodyweightKg?: number
): Record<string, number> {
  const sums = emptyMuscleMap(0);
  for (const entry of workout.entries) {
    const weights = entry.muscleWeights || {};
    for (const set of entry.sets) {
      const resolved = resolveSetRir(set, entry, anchors, bodyweightKg);
      const count =
        resolved && !resolved.estimated && set.isWarmup
          ? FATIGUE_RIR_FLOOR_WEIGHT
          : set.isWarmup && (!resolved || resolved.estimated)
            ? FATIGUE_RIR_FLOOR_WEIGHT
            : rirWeightFor(resolved?.rir);
      const durationScale =
        entry.isCardio && typeof set.min === 'number' && Number.isFinite(set.min)
          ? Math.max(0, set.min) / CARDIO_MINUTES_PER_SET
          : 1;
      for (const [slug, weight] of Object.entries(weights)) {
        if (MUSCLES_BY_SLUG[slug] && weight > 0) {
          sums[slug] += count * durationScale * weight;
        }
      }
    }
  }
  for (const slug of MUSCLES) {
    sums[slug] = Math.min(sums[slug], FATIGUE_MAX_SETS_PER_SESSION);
  }
  return sums;
}

function fatigueValue(events: Array<{ timestamp: number; stimulus: number }>, now: number, slug: string): number {
  if (!events.length) return 0;
  const halfLife = fatigueHalfLifeOf(slug);
  events.sort((a, b) => a.timestamp - b.timestamp);

  let value = 0;
  let lastTimestamp = events[0].timestamp;
  for (const ev of events) {
    value *= halfLifeDecay(ev.timestamp - lastTimestamp, halfLife);
    value += ev.stimulus;
    lastTimestamp = ev.timestamp;
  }
  value *= halfLifeDecay(Math.max(0, now - lastTimestamp), halfLife);
  return 1 - Math.exp(-value);
}

export function fatigueOf(
  workouts: ProfileWorkoutSession[],
  now: number,
  bodyweightKg?: number
): Record<string, number> {
  const result = emptyMuscleMap(0);
  if (!Number.isFinite(now)) return result;

  const scanCutoff = now - FATIGUE_SCAN_MS;
  const poolCutoff = now - (FATIGUE_SCAN_MS + FATIGUE_RIR_WINDOW_MS);
  const pool = workouts
    .map((workout, index) => ({ workout, index, timestamp: workoutTimestamp(workout) }))
    .filter((item) => Number.isFinite(item.timestamp) && item.timestamp > poolCutoff)
    .sort((a, b) => a.timestamp - b.timestamp || a.index - b.index);

  const scored = pool.filter((item) => item.timestamp > scanCutoff);
  const byWorkout = anchorsByWorkout(
    pool.map((item) => item.workout),
    bodyweightKg
  );
  const effSets = pool.map((item) => sessionEffSets(item.workout, byWorkout.get(item.workout), bodyweightKg));
  const byMuscle: Record<string, Array<{ timestamp: number; stimulus: number }>> = Object.fromEntries(
    MUSCLES.map((slug) => [slug, []])
  );

  for (const item of scored) {
    const i = pool.indexOf(item);
    const acute = emptyMuscleMap(0);
    const chronic = emptyMuscleMap(0);
    for (let j = 0; j <= i; j += 1) {
      const age = item.timestamp - pool[j].timestamp;
      if (age < 0 || age > FATIGUE_CHRONIC_WINDOW_MS) continue;
      for (const slug of MUSCLES) {
        if (age <= FATIGUE_ACUTE_WINDOW_MS) acute[slug] += effSets[j][slug];
        chronic[slug] += effSets[j][slug];
      }
    }
    for (const slug of MUSCLES) {
      const stimulus = effSets[i][slug];
      if (!(stimulus > 0)) continue;
      const gain = Math.min(
        FATIGUE_RATIO_MAX,
        Math.max(
          FATIGUE_RATIO_MIN,
          (acute[slug] + FATIGUE_NOVICE_WEEKLY_SETS) / (chronic[slug] / 4 + FATIGUE_NOVICE_WEEKLY_SETS)
        )
      );
      byMuscle[slug].push({ timestamp: item.timestamp, stimulus: (stimulus / FATIGUE_SETS_PER_UNIT) * gain });
    }
  }

  for (const slug of MUSCLES) {
    result[slug] = fatigueValue(byMuscle[slug], now, slug);
  }
  return result;
}

export function fatigueRecoveryMs(
  value: number,
  slug: string
): { toRecoveringMs: number | null; toReadyMs: number | null } {
  if (!Number.isFinite(value) || value <= FATIGUE_READY_BELOW) {
    return { toRecoveringMs: null, toReadyMs: null };
  }
  const halfLife = fatigueHalfLifeOf(slug);
  if (!(halfLife > 0)) return { toRecoveringMs: null, toReadyMs: null };
  const v0 = -Math.log(1 - Math.min(value, 1 - 1e-9));
  const msFor = (target: number) => {
    if (value <= target) return null;
    return Math.max(0, halfLife * Math.log2(v0 / -Math.log(1 - target)));
  };
  return {
    toRecoveringMs: msFor(FATIGUE_RECOVERING_BELOW),
    toReadyMs: msFor(FATIGUE_READY_BELOW),
  };
}

export interface RecoveryEta {
  slug: MuscleSlug;
  ms: number;
  at: number;
  state: FatigueState;
}

export function recoveryEtas(fatigue: Record<string, number>, now: number): RecoveryEta[] {
  const out: RecoveryEta[] = [];
  for (const slug of MUSCLES) {
    const value = fatigue[slug] || 0;
    const { toReadyMs } = fatigueRecoveryMs(value, slug);
    if (toReadyMs == null || !(toReadyMs > 0)) continue;
    out.push({ slug, ms: toReadyMs, at: now + toReadyMs, state: fatigueStateOf(value) });
  }
  return out.sort((a, b) => a.ms - b.ms || a.slug.localeCompare(b.slug));
}

export function fmtRecoveryIn(ms: number | null): string | null {
  if (ms == null || !(ms >= 0)) return null;
  const minutes = Math.round(ms / 60000);
  const [n, unit]: [number, Intl.RelativeTimeFormatUnit] =
    minutes < 60
      ? [Math.max(1, minutes), 'minute']
      : minutes < 2880
        ? [Math.max(1, Math.round(minutes / 60)), 'hour']
        : [Math.max(1, Math.round(minutes / 1440)), 'day'];
  try {
    return new Intl.RelativeTimeFormat(localeTag(), { numeric: 'always' }).format(n, unit);
  } catch {
    return `${n} ${unit}`;
  }
}

export function fmtRecoveryShort(ms: number | null): string | null {
  if (ms == null || !(ms >= 0)) return null;
  const hours = ms / 3600000;
  const [n, unit]: [number, 'minute' | 'hour' | 'day'] =
    hours < 1
      ? [Math.max(1, Math.round(ms / 60000)), 'minute']
      : hours < 48
        ? [Math.max(1, Math.round(hours)), 'hour']
        : [Math.max(2, Math.round(hours / 24)), 'day'];
  try {
    return '~' + new Intl.NumberFormat(localeTag(), { style: 'unit', unit, unitDisplay: 'narrow' }).format(n);
  } catch {
    return `~${n} ${unit[0]}`;
  }
}

export function fmtReadyAt(at: number, now = Date.now()): string | null {
  if (!Number.isFinite(at)) return null;
  const q = 15 * 60000;
  const d = new Date(Math.round(at / q) * q);
  const sameDay = new Date(now).toDateString() === d.toDateString();
  try {
    const time = new Intl.DateTimeFormat(localeTag(), { hour: 'numeric', minute: '2-digit' }).format(d);
    if (sameDay) return time;
    return `${new Intl.DateTimeFormat(localeTag(), { weekday: 'short' }).format(d)} ${time}`;
  } catch {
    return d.toISOString().slice(11, 16);
  }
}

export function strengthOf(workouts: ProfileWorkoutSession[], now: number): Record<string, number> {
  const latest: Record<string, number> = Object.fromEntries(MUSCLES.map((slug) => [slug, -Infinity]));
  for (const workout of workouts) {
    const ts = workoutTimestamp(workout);
    if (!Number.isFinite(ts)) continue;
    for (const entry of workout.entries) {
      if (!entry.sets.some((s) => !s.isWarmup)) continue;
      for (const [slug, weight] of Object.entries(entry.muscleWeights || {})) {
        if (MUSCLES_BY_SLUG[slug] && weight > 0 && ts > latest[slug]) {
          latest[slug] = ts;
        }
      }
    }
  }

  const result = emptyMuscleMap(STRENGTH_FLOOR);
  if (!Number.isFinite(now)) return result;
  for (const slug of MUSCLES) {
    const lastTs = latest[slug];
    if (!Number.isFinite(lastTs)) continue;
    const age = now - lastTs;
    result[slug] =
      age <= STRENGTH_FULL_MS
        ? 1
        : Math.max(STRENGTH_FLOOR, halfLifeDecay(age - STRENGTH_FULL_MS, STRENGTH_HALF_LIFE_MS));
  }
  return result;
}

export function latestMuscleTraining(workouts: ProfileWorkoutSession[]): Record<string, number> {
  const latest: Record<string, number> = {};
  for (const workout of workouts) {
    const ts = workoutTimestamp(workout);
    if (!Number.isFinite(ts)) continue;
    for (const entry of workout.entries) {
      if (!entry.sets.some((s) => !s.isWarmup)) continue;
      for (const [slug, weight] of Object.entries(entry.muscleWeights || {})) {
        if (MUSCLES_BY_SLUG[slug] && weight > 0 && (latest[slug] == null || ts > latest[slug])) {
          latest[slug] = ts;
        }
      }
    }
  }
  return latest;
}

export function weeksSinceTraining(now: number, lastTrained: number): number {
  return Math.max(0, Math.floor((now - lastTrained) / 86400000 / 7));
}

export interface StrengthExerciseRow {
  id: string;
  name: string;
  est: number;
  estDate: string;
  primary: string | null;
  decay: number;
  current: number;
}

function strengthFromAge(ageMs: number): number {
  if (!Number.isFinite(ageMs) || ageMs < 0) return STRENGTH_FLOOR;
  if (ageMs <= STRENGTH_FULL_MS) return 1;
  return Math.max(STRENGTH_FLOOR, halfLifeDecay(ageMs - STRENGTH_FULL_MS, STRENGTH_HALF_LIFE_MS));
}

export function strengthExerciseRowsForMuscle(
  workouts: ProfileWorkoutSession[],
  now: number,
  slug: MuscleSlug,
  bodyweightKg?: number
): StrengthExerciseRow[] {
  const byEx = new Map<
    string,
    {
      entry: ProfileWorkoutEntry;
      bestEst: number;
      bestDate: string;
      lastAt: number;
    }
  >();

  for (const w of workouts) {
    const ts = workoutTimestamp(w);
    if (!Number.isFinite(ts)) continue;
    for (const entry of w.entries) {
      if (entry.assisted || entry.isCardio) continue;
      const weightOnMuscle = entry.muscleWeights?.[slug] || 0;
      if (!(weightOnMuscle > 0)) continue;

      const workSets = entry.sets.filter((s) => !s.isWarmup && (s.r ?? 0) >= 1 && (s.w ?? 0) > 0);
      if (workSets.length === 0) continue;

      let sessionBest = 0;
      for (const s of workSets) {
        const logged = rirOf(s);
        const effReps = logged != null ? (s.r || 0) + logged : s.r || 0;
        const est = estimateEpley1RM(loadKgFor(entry, s, bodyweightKg), effReps);
        if (est && est > sessionBest) sessionBest = est;
      }
      if (!(sessionBest > 0)) continue;

      const prev = byEx.get(entry.id);
      if (!prev) {
        byEx.set(entry.id, { entry, bestEst: sessionBest, bestDate: w.d, lastAt: ts });
      } else {
        if (sessionBest > prev.bestEst) {
          prev.bestEst = sessionBest;
          prev.bestDate = w.d;
        }
        if (ts > prev.lastAt) {
          prev.lastAt = ts;
          prev.entry = entry;
        }
      }
    }
  }

  const rows: StrengthExerciseRow[] = [];
  for (const [id, info] of byEx) {
    const decay = strengthFromAge(now - info.lastAt);
    const primary = info.entry.primaries?.[0] || null;
    rows.push({
      id,
      name: getExerciseName(info.entry) || info.entry.name,
      est: info.bestEst,
      estDate: info.bestDate,
      primary,
      decay,
      current: Math.round(info.bestEst * decay * 10) / 10,
    });
  }

  return rows.sort((a, b) => b.current - a.current || a.name.localeCompare(b.name));
}
