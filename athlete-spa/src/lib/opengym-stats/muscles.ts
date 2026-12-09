import { format, startOfWeek } from 'date-fns';
import { t } from '@/i18n';
import { MUSCLES, type MuscleSlug, type ProfileWorkoutSession, type ProfileWorkoutSet } from './types';

export { MUSCLES, type MuscleSlug };

export const MUSCLE_NAME: Record<MuscleSlug, string> = {
  trapezius: t('Kaptury'),
  'front-delts': t('Przednie aktony barków'),
  'side-delts': t('Boczne aktony barków'),
  'rear-delts': t('Tylne aktony barków'),
  chest: t('Klatka piersiowa'),
  lats: t('Najszersze grzbietu'),
  'upper-back': t('Góra pleców'),
  serratus: t('Zębaty przedni'),
  biceps: t('Biceps'),
  triceps: t('Triceps'),
  forearm: t('Przedramiona'),
  abs: t('Brzuch'),
  obliques: t('Skośne brzucha'),
  'lower-back': t('Dolny odcinek pleców'),
  gluteal: t('Pośladki'),
  quadriceps: t('Czworogłowe uda'),
  hamstring: t('Dwugłowe uda'),
  adductors: t('Przywodziciele'),
  'hip-flexors': t('Zginacze bioder'),
  calves: t('Łydki'),
  tibialis: t('Piszczele'),
};

export const DEFAULT_TARGETS: Partial<Record<MuscleSlug, [number, number]>> = {
  chest: [10, 20],
  lats: [10, 20],
  'upper-back': [6, 16],
  'front-delts': [4, 12],
  'side-delts': [8, 20],
  'rear-delts': [6, 16],
  biceps: [8, 18],
  triceps: [6, 16],
  quadriceps: [8, 18],
  hamstring: [6, 16],
  gluteal: [4, 16],
  calves: [8, 16],
  abs: [6, 16],
};

export const TARGET_MUSCLES = Object.keys(DEFAULT_TARGETS) as MuscleSlug[];

export type TargetStatus = 'below' | 'in' | 'above';

export const statusOf = (sets: number, [lo, hi]: [number, number]): TargetStatus =>
  sets < lo - 1e-9 ? 'below' : sets > hi + 1e-9 ? 'above' : 'in';

export const roundSets = (n: number): number => Math.round((Number(n) || 0) * 10) / 10;

export interface LevelThreshold {
  at: number;
  level: number;
  exclusive?: boolean;
}

export const FATIGUE_LEVELS: LevelThreshold[] = [
  { at: 0, level: 0 },
  { at: 0.15, level: 1 },
  { at: 0.25, level: 2 },
  { at: 0.4, level: 3 },
  { at: 0.55, level: 4, exclusive: true },
];

export const STRENGTH_FLOOR = 0.5;

export const STRENGTH_LEVELS: LevelThreshold[] = [
  { at: STRENGTH_FLOOR, level: 0 },
  { at: 0.625, level: 1 },
  { at: 0.75, level: 2 },
  { at: 0.875, level: 3 },
  { at: 1, level: 4 },
];

export function workoutTimestamp(workout: ProfileWorkoutSession): number {
  const ts = Date.parse(workout.at);
  if (Number.isFinite(ts)) return ts;
  return Date.parse(`${workout.d}T12:00:00`);
}

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function weekStartDate(dayOrDate: string | Date): Date {
  const d = typeof dayOrDate === 'string' ? new Date(`${dayOrDate}T12:00:00`) : dayOrDate;
  return startOfWeek(d, { weekStartsOn: 1 });
}

export function weekKeyOf(day: string): string {
  return format(weekStartDate(day), 'yyyy-MM-dd');
}

export function loadOfWorkouts(
  workouts: ProfileWorkoutSession[],
  pick?: ((set: ProfileWorkoutSet) => boolean) | null
): Record<string, number> {
  const load: Record<string, number> = {};
  for (const w of workouts) {
    for (const e of w.entries) {
      const setsCount = e.sets.reduce(
        (n, s) => (s && !s.isWarmup && (!pick || pick(s)) ? n + 1 : n),
        0
      );
      if (!setsCount) continue;
      for (const [slug, weight] of Object.entries(e.muscleWeights || {})) {
        if (weight > 0) {
          load[slug] = (load[slug] || 0) + weight * setsCount;
        }
      }
    }
  }
  return load;
}

export function muscleBalanceWindow(
  workouts: ProfileWorkoutSession[],
  win: number,
  now = Date.now(),
  today = todayISO()
): ProfileWorkoutSession[] {
  const todayWk = weekKeyOf(today);
  return workouts.filter((workout) => {
    if (win === 0) return true;
    if (win === 7) return weekKeyOf(workout.d) === todayWk;
    return workoutTimestamp(workout) > now - win * 86400000;
  });
}

export function weeksInWindow(win: number, workouts: ProfileWorkoutSession[], now: number): number {
  if (win) return win / 7;
  let first = Infinity;
  for (const w of workouts) {
    const t0 = workoutTimestamp(w);
    if (Number.isFinite(t0) && t0 < first) first = t0;
  }
  return Number.isFinite(first) ? Math.max(1, (now - first) / (7 * 86400000)) : 1;
}

export function levelsOf(
  load: Record<string, number>,
  thresholds?: LevelThreshold[]
): Record<string, number> {
  const lv: Record<string, number> = {};
  if (thresholds) {
    for (const m of MUSCLES) {
      const value = Number(load[m] || 0);
      let level = 0;
      for (const rule of thresholds) {
        const matches = rule.exclusive ? value > rule.at : value >= rule.at;
        if (matches) level = Math.max(0, Math.min(4, rule.level));
      }
      lv[m] = level;
    }
    return lv;
  }

  let max = 0;
  for (const m of MUSCLES) {
    if ((load[m] || 0) > max) max = load[m] || 0;
  }
  for (const m of MUSCLES) {
    const v = load[m] || 0;
    lv[m] = !v || max <= 0 ? 0 : Math.max(1, Math.min(4, Math.ceil((v / max) * 4)));
  }
  return lv;
}

export function rankOf(load: Record<string, number>): { worked: MuscleSlug[]; missed: MuscleSlug[] } {
  const worked = MUSCLES.filter((m) => (load[m] || 0) > 0).sort(
    (a, b) => (load[b] || 0) - (load[a] || 0) || MUSCLES.indexOf(a) - MUSCLES.indexOf(b)
  );
  const missed = MUSCLES.filter((m) => !((load[m] || 0) > 0));
  return { worked, missed };
}
