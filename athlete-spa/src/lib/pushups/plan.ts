import type { PushupFeedback, PushupSession } from '@/models/types';

/**
 * The push-ups trainer ("Pompki"): from zero to 100 push-ups in one set.
 *
 * How the plan works — the same loop as the classic "100 push-ups" programmes:
 *
 * 1. A **test**: as many push-ups as possible in one go, with good form.
 *    The result places the athlete on a level (`levelForMax`).
 * 2. Each level is **6 training days**, ideally every other day (3 a week).
 *    A day is 5 sets with a rest in between; the last set is "max, at least N".
 * 3. A day counts when every set reached its target. A missed set or a "too
 *    hard" rating repeats the day; "too easy" skips one ahead.
 * 4. After the last day comes the next **test**, which places the athlete
 *    again — usually a level or two higher; a weak test repeats the level.
 * 5. The goal is 100 push-ups in the test. Past that the plan carries on at
 *    the top level, for the athletes who want to keep the form.
 *
 * Everything here is pure (no React, no storage), so the screens, the summary
 * and the history all read the plan the same way.
 */

export const PUSHUP_GOAL = 100;
export const DAYS_PER_LEVEL = 6;
export const SETS_PER_DAY = 5;

/** Lowest test result of each level; the index + 1 is the level number. */
const LEVEL_FLOORS = [0, 6, 11, 16, 21, 26, 31, 36, 41, 46, 51, 61, 71, 81, 91] as const;
export const LEVEL_COUNT = LEVEL_FLOORS.length;

/** Share of the level's floor result a day's sets build on: harder day after day. */
const DAY_FACTORS = [0.38, 0.43, 0.48, 0.53, 0.57, 0.62] as const;
/** Shape of the 5 sets: a moderate opener, the heaviest second set, two lighter ones, then the max set. */
const SET_WEIGHTS = [1.0, 1.1, 0.85, 0.8, 1.0] as const;

export interface PushupLevel {
  level: number;
  /** Test results that land on this level: `[min, max]`, `max` null on the top level. */
  min: number;
  max: number | null;
  /** Rest between sets the level is designed for, seconds. */
  restSeconds: number;
}

export interface PushupDayPlan {
  level: number;
  day: number;
  /** Target reps per set; the last one is "at least". */
  sets: number[];
  total: number;
  restSeconds: number;
}

export interface PushupPlanState {
  /** False until the first test or a level picked by hand. */
  started: boolean;
  level: number;
  day: number;
  /** All days of the level are done — the test comes next. */
  needsTest: boolean;
  /** When the last entry that moved the plan was made. */
  updatedAt: Date | null;
}

export const INITIAL_PLAN_STATE: PushupPlanState = { started: false, level: 1, day: 1, needsTest: false, updatedAt: null };

function clampLevel(level: number): number {
  return Math.min(LEVEL_COUNT, Math.max(1, Math.round(level) || 1));
}

function clampDay(day: number): number {
  return Math.min(DAYS_PER_LEVEL, Math.max(1, Math.round(day) || 1));
}

/** Longer rests as the sets grow: short sets recover fast, sets of 40+ do not. */
function restForLevel(level: number): number {
  if (level <= 5) return 60;
  if (level <= 10) return 90;
  return 120;
}

export function getLevel(level: number): PushupLevel {
  const index = clampLevel(level) - 1;
  const next = LEVEL_FLOORS[index + 1];
  return {
    level: index + 1,
    min: LEVEL_FLOORS[index],
    max: next === undefined ? null : next - 1,
    restSeconds: restForLevel(index + 1),
  };
}

export const PUSHUP_LEVELS: PushupLevel[] = LEVEL_FLOORS.map((_, index) => getLevel(index + 1));

/** The level a test result places the athlete on. */
export function levelForMax(max: number): number {
  const reps = Math.max(0, Math.floor(max) || 0);
  let level = 1;
  LEVEL_FLOORS.forEach((floor, index) => {
    if (reps >= floor) level = index + 1;
  });
  return level;
}

/**
 * Low levels get relatively bigger sets (a set of 4 recovers in seconds),
 * high levels relatively smaller ones — 1.45× the base on level 1, 0.89× on the top.
 */
function levelScale(level: number): number {
  return 1.45 - 0.04 * (level - 1);
}

/** Sets of one day of the plan. Every set is at least one rep and never more than the level's floor allows. */
export function getDayPlan(level: number, day: number): PushupDayPlan {
  const info = getLevel(level);
  const dayIndex = clampDay(day) - 1;
  // Everyone on the level managed at least its floor in the test; level 1 starts from 4.
  const base = Math.max(4, info.min);
  const volume = base * DAY_FACTORS[dayIndex] * levelScale(info.level);
  const sets = SET_WEIGHTS.map(weight => Math.max(1, Math.round(volume * weight)));
  return {
    level: info.level,
    day: dayIndex + 1,
    sets,
    total: sets.reduce((sum, reps) => sum + reps, 0),
    restSeconds: info.restSeconds,
  };
}

export function getLevelPlan(level: number): PushupDayPlan[] {
  return Array.from({ length: DAYS_PER_LEVEL }, (_, index) => getDayPlan(level, index + 1));
}

/** Every set reached its target (the last one counts with "at least"). */
export function isDayCompleted(planned: number[], done: number[]): boolean {
  return planned.every((target, index) => (done[index] ?? 0) >= target);
}

/** Where a finished training day leaves the athlete. */
export function nextAfterTraining(
  state: Pick<PushupPlanState, 'level' | 'day'>,
  completed: boolean,
  feedback: PushupFeedback
): Pick<PushupPlanState, 'level' | 'day' | 'needsTest'> {
  const level = clampLevel(state.level);
  const day = clampDay(state.day);
  if (!completed || feedback === 'hard') return { level, day, needsTest: false };
  const next = day + (feedback === 'easy' ? 2 : 1);
  if (next > DAYS_PER_LEVEL) return { level, day: DAYS_PER_LEVEL, needsTest: true };
  return { level, day: next, needsTest: false };
}

/** Where a test leaves the athlete: the level of the result, from day 1. */
export function nextAfterTest(max: number): Pick<PushupPlanState, 'level' | 'day' | 'needsTest'> {
  return { level: levelForMax(max), day: 1, needsTest: false };
}

function sessionTime(session: Pick<PushupSession, 'date' | 'createdAt'>): number {
  const time = new Date(session.date).getTime();
  return Number.isFinite(time) ? time : new Date(session.createdAt ?? 0).getTime();
}

/** Newest first, with the save time breaking ties between entries of the same minute. */
export function sortSessions<T extends Pick<PushupSession, 'date' | 'createdAt'>>(sessions: T[]): T[] {
  return [...sessions].sort((a, b) => {
    const diff = sessionTime(b) - sessionTime(a);
    if (diff !== 0) return diff;
    return new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime();
  });
}

/** The plan as the latest entry that moved it left it. */
export function derivePlanState(sessions: PushupSession[]): PushupPlanState {
  const latest = sortSessions(sessions).find(session => session.kind !== 'free' && typeof session.nextLevel === 'number');
  if (!latest) return INITIAL_PLAN_STATE;
  return {
    started: true,
    level: clampLevel(latest.nextLevel!),
    day: clampDay(latest.nextDay ?? 1),
    needsTest: Boolean(latest.needsTest),
    updatedAt: new Date(sessionTime(latest)),
  };
}

/** Days the plan is through, 0…`LEVEL_COUNT × DAYS_PER_LEVEL`, for the overall progress bar. */
export function overallProgress(state: PushupPlanState): number {
  const total = LEVEL_COUNT * DAYS_PER_LEVEL;
  const done = (state.level - 1) * DAYS_PER_LEVEL + (state.needsTest ? DAYS_PER_LEVEL : state.day - 1);
  return Math.min(1, Math.max(0, done / total));
}

/**
 * How long a day takes, in whole minutes: ~2.5 s a push-up plus the rests
 * between sets. Shown before the start, so the athlete knows what they sign up for.
 */
export function estimateMinutes(sets: number[], restSeconds: number): number {
  const reps = sets.reduce((sum, value) => sum + value, 0);
  const seconds = reps * 2.5 + Math.max(0, sets.length - 1) * restSeconds;
  return Math.max(1, Math.ceil(seconds / 60));
}

/** Rough energy cost: ~0.4 kcal a push-up at 70 kg, scaled by body weight when known. */
export function estimateKcal(reps: number, weightKg?: number | null): number {
  const factor = weightKg && weightKg > 30 && weightKg < 250 ? weightKg / 70 : 1;
  return reps * 0.4 * factor;
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export interface PushupStats {
  /** Every push-up ever counted (tests, days, free sets). */
  total: number;
  sessions: number;
  trainingDays: number;
  tests: number;
  bestSet: number;
  bestTest: number;
  /** Push-ups today. */
  today: number;
  /** Consecutive calendar weeks with at least one session, up to this one. */
  weekStreak: number;
  /** Most push-ups in a single day. */
  bestDay: number;
  goalReached: boolean;
}

/** Monday 00:00 of the week `date` is in. */
function weekStart(date: Date): number {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start.getTime();
}

export function computeStats(sessions: PushupSession[], now: Date = new Date()): PushupStats {
  const counted = sessions.filter(session => session.kind !== 'start');
  const byDay = new Map<string, number>();
  for (const session of counted) {
    const key = dayKey(new Date(session.date));
    byDay.set(key, (byDay.get(key) ?? 0) + (session.total ?? 0));
  }

  const weeks = new Set(counted.map(session => weekStart(new Date(session.date))));
  let weekStreak = 0;
  const cursor = new Date(weekStart(now));
  // A week without a session yet does not break the streak until it is over.
  if (!weeks.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 7);
  while (weeks.has(cursor.getTime())) {
    weekStreak += 1;
    cursor.setDate(cursor.getDate() - 7);
  }

  const tests = counted.filter(session => session.kind === 'test');
  const bestTest = tests.reduce((max, session) => Math.max(max, session.maxSet ?? 0), 0);

  return {
    total: counted.reduce((sum, session) => sum + (session.total ?? 0), 0),
    sessions: counted.length,
    trainingDays: counted.filter(session => session.kind === 'training').length,
    tests: tests.length,
    bestSet: counted.reduce((max, session) => Math.max(max, session.maxSet ?? 0), 0),
    bestTest,
    today: byDay.get(dayKey(now)) ?? 0,
    weekStreak,
    bestDay: Math.max(0, ...byDay.values()),
    goalReached: bestTest >= PUSHUP_GOAL,
  };
}

export interface DailyTotal {
  /** Local midnight of the day. */
  date: Date;
  key: string;
  total: number;
}

/** One entry per calendar day of the last `days` days, oldest first, zeros included. */
export function dailyTotals(sessions: PushupSession[], days: number, now: Date = new Date()): DailyTotal[] {
  const totals = new Map<string, number>();
  for (const session of sessions) {
    if (session.kind === 'start') continue;
    const key = dayKey(new Date(session.date));
    totals.set(key, (totals.get(key) ?? 0) + (session.total ?? 0));
  }
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1 - index));
    const key = dayKey(date);
    return { date, key, total: totals.get(key) ?? 0 };
  });
}

/** Test results, oldest first, for the progress line. */
export function testHistory(sessions: PushupSession[]): { date: Date; max: number }[] {
  return sortSessions(sessions.filter(session => session.kind === 'test'))
    .reverse()
    .map(session => ({ date: new Date(session.date), max: session.maxSet ?? 0 }));
}

/** Calendar days since the last training day or test; null when there was none. */
export function daysSinceLastWorkout(sessions: PushupSession[], now: Date = new Date()): number | null {
  const last = sortSessions(sessions).find(session => session.kind === 'training' || session.kind === 'test');
  if (!last) return null;
  const then = new Date(last.date);
  const a = new Date(then.getFullYear(), then.getMonth(), then.getDate()).getTime();
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((b - a) / 86_400_000);
}
