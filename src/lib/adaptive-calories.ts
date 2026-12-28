import { daysBetween, shiftDayKey } from './gamification/streaks';

/**
 * Rzeczywiste zapotrzebowanie policzone z dziennika i wagi oraz propozycja
 * nowego celu kcal. Czyste funkcje — bez bazy. Dni są kluczami `YYYY-MM-DD`.
 */

export const DIRECTIONS = ['cut', 'keep', 'bulk'] as const;
export type GoalDirection = (typeof DIRECTIONS)[number];

/** Te same współczynniki co GOAL_DIRECTIONS w athlete-spa/src/lib/nutrition.ts. */
const DIRECTION_FACTOR: Record<GoalDirection, number> = { cut: 0.85, keep: 1, bulk: 1.1 };

export const isGoalDirection = (value: unknown): value is GoalDirection => DIRECTIONS.includes(value as GoalDirection);

export const WINDOW_DAYS = 28;
export const MIN_DIARY_DAYS = 14;
export const MIN_WEIGH_INS = 4;
export const MIN_WEIGHT_SPAN_DAYS = 14;
/** Świeżo ustawiony cel zostawiamy w spokoju na tydzień. */
export const MIN_GOAL_AGE_DAYS = 7;

const KCAL_PER_KG = 7700;
/** Dzień z mniejszą liczbą kcal uznajemy za niedokończony wpis. */
const MIN_DAY_KCAL = 800;
const MIN_DAY_GOAL_SHARE = 0.5;
const MAX_STEP_KCAL = 200;
const MIN_CHANGE_KCAL = 100;
const ROUND_KCAL = 50;
const PLAUSIBLE_KCAL = { min: 1000, max: 6000 };
const FLOOR_KCAL = { female: 1200, other: 1500 };
const ADULT_AGE = 18;

export type SuggestionStatus =
  | 'ready'
  | 'on_track'
  | 'not_enough_data'
  | 'needs_direction'
  | 'trainer_goal'
  | 'no_goal'
  | 'too_soon'
  /** Wynik niewiarygodny albo obniżka, której nie proponujemy tej osobie. */
  | 'unavailable';

export interface AdaptiveInput {
  /** Dzisiejszy dzień sportowca; nie wchodzi do okna, bo jeszcze trwa. */
  today: string;
  goal: { dailyCalories: number; direction?: GoalDirection; setByTrainer: boolean; startDay: string } | null;
  /** `goal`: cel obowiązujący tego dnia, jeśli jakiś był. */
  diary: { date: string; calories: number; goal?: number }[];
  weights: { date: string; kg: number }[];
  gender?: string;
  age?: number;
}

export interface AdaptiveSuggestion {
  status: SuggestionStatus;
  currentCalories?: number;
  suggestedCalories?: number;
  /** Policzone dzienne zapotrzebowanie. */
  expenditure?: number;
  averageCalories?: number;
  weeklyChangeKg?: number;
  diaryDays: number;
  weighIns: number;
  missingDiaryDays: number;
  missingWeighIns: number;
  /** Ważeń wystarczy, ale są zbyt blisko siebie. */
  weighInsTooClose: boolean;
}

/** Nachylenie prostej najmniejszych kwadratów, w kg na dzień. */
export function weightSlope(weights: { date: string; kg: number }[]): number {
  if (weights.length < 2) return 0;
  const xs = weights.map(w => daysBetween(weights[0].date, w.date));
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = weights.reduce((a, w) => a + w.kg, 0) / weights.length;
  let top = 0;
  let bottom = 0;
  weights.forEach((w, i) => {
    top += (xs[i] - meanX) * (w.kg - meanY);
    bottom += (xs[i] - meanX) ** 2;
  });
  return bottom > 0 ? top / bottom : 0;
}

/** Zmiana najwyżej o krok, zawsze w pełnych 50 kcal i nigdy dalej niż krok. */
function stepTowards(current: number, target: number): number {
  if (target > current + MAX_STEP_KCAL) return Math.floor((current + MAX_STEP_KCAL) / ROUND_KCAL) * ROUND_KCAL;
  if (target < current - MAX_STEP_KCAL) return Math.ceil((current - MAX_STEP_KCAL) / ROUND_KCAL) * ROUND_KCAL;
  return Math.round(target / ROUND_KCAL) * ROUND_KCAL;
}

export function suggestCalories(input: AdaptiveInput): AdaptiveSuggestion {
  const from = shiftDayKey(input.today, -WINDOW_DAYS);
  const inWindow = (row: { date: string }) => row.date >= from && row.date < input.today;

  const days = input.diary.filter(
    day => inWindow(day) && day.calories >= Math.max(MIN_DAY_KCAL, (day.goal ?? 0) * MIN_DAY_GOAL_SHARE)
  );
  const weights = input.weights.filter(w => inWindow(w) && w.kg > 0).sort((a, b) => a.date.localeCompare(b.date));
  const span = weights.length > 1 ? daysBetween(weights[0].date, weights[weights.length - 1].date) : 0;

  const base = {
    currentCalories: input.goal?.dailyCalories,
    diaryDays: days.length,
    weighIns: weights.length,
    missingDiaryDays: Math.max(0, MIN_DIARY_DAYS - days.length),
    missingWeighIns: Math.max(0, MIN_WEIGH_INS - weights.length),
    weighInsTooClose: weights.length >= MIN_WEIGH_INS && span < MIN_WEIGHT_SPAN_DAYS,
  };
  const answer = (status: SuggestionStatus, extra: Partial<AdaptiveSuggestion> = {}): AdaptiveSuggestion => ({
    ...base,
    ...extra,
    status,
  });

  const { goal } = input;
  if (!goal) return answer('no_goal');
  if (goal.setByTrainer) return answer('trainer_goal');
  if (daysBetween(goal.startDay, input.today) < MIN_GOAL_AGE_DAYS) return answer('too_soon');
  if (base.missingDiaryDays > 0 || base.missingWeighIns > 0 || base.weighInsTooClose) return answer('not_enough_data');
  if (!goal.direction) return answer('needs_direction');

  const average = days.reduce((sum, day) => sum + day.calories, 0) / days.length;
  const slope = weightSlope(weights);
  const expenditure = average - slope * KCAL_PER_KG;
  if (expenditure < PLAUSIBLE_KCAL.min || expenditure > PLAUSIBLE_KCAL.max) return answer('unavailable');

  const facts = {
    expenditure: Math.round(expenditure / 10) * 10,
    averageCalories: Math.round(average),
    weeklyChangeKg: Math.round(slope * 7 * 100) / 100,
  };
  const current = goal.dailyCalories;
  const floor = input.gender === 'female' ? FLOOR_KCAL.female : FLOOR_KCAL.other;
  const target = Math.max(floor, expenditure * DIRECTION_FACTOR[goal.direction]);
  if (Math.abs(target - current) < MIN_CHANGE_KCAL) return answer('on_track', facts);

  const suggested = stepTowards(current, target);
  if (suggested < current && !(input.age !== undefined && input.age >= ADULT_AGE)) return answer('unavailable');
  // Skok ograniczony krokiem mógłby zatrzymać się poniżej minimum.
  if (suggested < floor) return answer('ready', { ...facts, suggestedCalories: floor });
  return answer('ready', { ...facts, suggestedCalories: suggested });
}

/** Wiek w pełnych latach w dniu `today`; daty urodzenia są zapisane jako północ UTC. */
export function ageOn(dateOfBirth: Date | string | null | undefined, today: string): number | undefined {
  if (!dateOfBirth) return undefined;
  const born = new Date(dateOfBirth);
  if (Number.isNaN(born.getTime())) return undefined;
  const key = born.toISOString().slice(0, 10);
  return Number(today.slice(0, 4)) - Number(key.slice(0, 4)) - (today.slice(5) < key.slice(5) ? 1 : 0);
}
