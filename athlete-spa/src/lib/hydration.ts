import type { DrinkKind, HydrationSettings, WaterEntry } from '../models/types/common';
import { shiftISO } from './iso-day';

/**
 * The rules of "Nawodnienie": the suggested goal, days and streaks, and when to
 * remind. No React, network or texts here, so it is covered by plain tests.
 */

/** Same limits as the backend model (WaterEntry). */
export const AMOUNT_ML = { min: 10, max: 3000 } as const;
export const GOAL_ML = { min: 500, max: 8000 } as const;
export const DEFAULT_PORTIONS_ML = [250, 500, 750];

export const DRINK_KINDS: DrinkKind[] = ['water', 'tea', 'coffee', 'isotonic', 'juice', 'milk', 'other'];

/** Drinks a day needs per kilogram of body weight; water in food comes on top of it. */
export const ML_PER_KG = 30;

const clamp = (value: number, { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, value));

/**
 * The goal offered before the athlete sets their own: 30 ml per kilogram, and
 * without a weight the EFSA reference intake less the ~20% that comes with food.
 */
export function suggestedGoalMl({ weight, gender }: { weight?: number; gender?: string }): number {
  if (!weight || !Number.isFinite(weight) || weight <= 0) return gender === 'female' ? 1600 : 2000;
  return clamp(Math.round((weight * ML_PER_KG) / 50) * 50, { min: 1500, max: 3500 });
}

/** The athlete's own goal, or `null` while they follow the suggested one. */
export function ownGoalMl(settings: HydrationSettings | undefined): number | null {
  const goal = settings?.goalMl;
  return typeof goal === 'number' && Number.isFinite(goal) ? clamp(goal, GOAL_ML) : null;
}

export function portionsMl(settings: HydrationSettings | undefined): number[] {
  const portions = (settings?.portionsMl ?? []).filter(ml => ml >= AMOUNT_ML.min && ml <= AMOUNT_ML.max);
  return portions.length === DEFAULT_PORTIONS_ML.length ? portions : DEFAULT_PORTIONS_ML;
}

/* ---------- Days ---------- */

export interface HydrationDay {
  date: string;
  ml: number;
  /** The goal the day was lived with. */
  goalMl?: number;
}

export type HydrationDays = ReadonlyMap<string, HydrationDay>;

export const sumMl = (entries: readonly Pick<WaterEntry, 'amountMl'>[]) => entries.reduce((sum, entry) => sum + entry.amountMl, 0);

/**
 * Server totals with the days whose drinks are loaded counted anew from them:
 * those also hold what was logged a second ago or without a network.
 */
export function mergeDays(summary: readonly HydrationDay[], entries: readonly WaterEntry[], loadedDates: readonly string[]): HydrationDays {
  const days = new Map(summary.map(day => [day.date, day]));
  for (const date of loadedDates) {
    const drinks = entries.filter(entry => entry.date === date);
    if (drinks.length === 0) {
      days.delete(date);
      continue;
    }
    const last = drinks.reduce((latest, entry) => (entry.at > latest.at ? entry : latest));
    days.set(date, { date, ml: sumMl(drinks), ...(last.goalMl ? { goalMl: last.goalMl } : {}) });
  }
  return days;
}

/** The goal of a day: today's is the current one, a past day keeps its own. */
export function goalOfDay(days: HydrationDays, date: string, today: string, currentGoalMl: number): number {
  return date === today ? currentGoalMl : (days.get(date)?.goalMl ?? currentGoalMl);
}

export function isGoalMet(days: HydrationDays, date: string, today: string, currentGoalMl: number): boolean {
  return (days.get(date)?.ml ?? 0) >= goalOfDay(days, date, today, currentGoalMl);
}

/** Days in a row with the goal met. Today joins once it is met; until then it does not break the streak. */
export function goalStreak(days: HydrationDays, today: string, currentGoalMl: number): number {
  let streak = isGoalMet(days, today, today, currentGoalMl) ? 1 : 0;
  for (let date = shiftISO(today, -1); isGoalMet(days, date, today, currentGoalMl); date = shiftISO(date, -1)) streak++;
  return streak;
}

export interface HydrationStats {
  days: HydrationDay[];
  /** Over the days with anything logged, without today until its goal is met: an unfinished day would drag it down. */
  averageMl: number;
  metDays: number;
}

/** The last `length` days up to today, oldest first, empty ones included. */
export function hydrationStats(days: HydrationDays, today: string, currentGoalMl: number, length: number): HydrationStats {
  const range = Array.from({ length }, (_, index) => {
    const date = shiftISO(today, index - length + 1);
    return { date, ml: days.get(date)?.ml ?? 0, goalMl: goalOfDay(days, date, today, currentGoalMl) };
  });
  const logged = range.filter(day => day.ml > 0);
  const complete = logged.filter(day => day.date !== today || day.ml >= day.goalMl);
  return {
    days: range,
    averageMl: complete.length > 0 ? Math.round(complete.reduce((sum, day) => sum + day.ml, 0) / complete.length) : 0,
    metDays: logged.filter(day => day.ml >= day.goalMl).length,
  };
}

/* ---------- Today ---------- */

/** What a training takes: about half a litre an hour, worth drinking on top of the goal. */
export function trainingExtraMl(minutes: number): number {
  if (minutes < 20) return 0;
  return clamp(Math.round(((minutes / 60) * 500) / 50) * 50, { min: 200, max: 1500 });
}

/** Where an even pace through the day would be right now. */
export function paceMl(goalMl: number, window: { from: number; to: number }, now: Date): number {
  const minute = now.getHours() * 60 + now.getMinutes();
  if (window.to <= window.from) return 0;
  return goalMl * clamp((minute - window.from) / (window.to - window.from), { min: 0, max: 1 });
}

/** Past this the app stops cheering: much more than a day needs. */
export function isTooMuch(ml: number, goalMl: number): boolean {
  return ml >= Math.max(5000, goalMl * 1.6);
}

/* ---------- Reminders ---------- */

export interface WaterReminderSettings {
  enabled: boolean;
  /** Minutes after midnight. */
  from: number;
  to: number;
  /** Minutes between reminders. */
  every: number;
}

/** Reminder times of one day, in minutes after midnight. */
export function reminderTimes({ from, to, every }: Pick<WaterReminderSettings, 'from' | 'to' | 'every'>): number[] {
  const times: number[] = [];
  if (every <= 0) return times;
  for (let time = from; time <= to; time += every) times.push(time);
  return times;
}

const REMINDER_DAYS = 7;

/**
 * The next reminders, at most `limit`. Today's are left out once the goal is
 * met, and so is one that would come right after a drink. They reach a week
 * ahead and are planned anew whenever the app is opened or a drink is logged.
 */
export function planWaterReminders(
  settings: WaterReminderSettings,
  { goalMet, lastDrinkAt }: { goalMet: boolean; lastDrinkAt?: string },
  limit: number,
  now: Date = new Date()
): Date[] {
  if (!settings.enabled) return [];
  const quietUntil = lastDrinkAt ? new Date(lastDrinkAt).getTime() + (settings.every / 2) * 60_000 : 0;
  const plan: Date[] = [];
  for (let offset = goalMet ? 1 : 0; offset < REMINDER_DAYS; offset++) {
    for (const time of reminderTimes(settings)) {
      const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 0, time);
      if (at.getTime() <= now.getTime() || at.getTime() < quietUntil) continue;
      if (plan.length >= limit) return plan;
      plan.push(at);
    }
  }
  return plan;
}
