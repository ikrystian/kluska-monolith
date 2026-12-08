import type { DayPlan, PlanDayRef, TrainingPlan, TrainingWeek, Workout } from '@/lib/types';

/**
 * Plany publiczne: trener układa jeden tydzień, a sportowiec rozpoczyna go
 * jako własną kopię — wybiera liczbę tygodni i kolejność dni. Kopia jest
 * zwykłym planem (`trainerId` = sportowiec, `sourcePlanId` = oryginał), więc
 * dni oznaczają się jako wykonane tak jak w każdym planie: przez `planDay` w logu.
 */

export const DAYS_IN_WEEK = 7;
export const MIN_PLAN_WEEKS = 1;
export const MAX_PLAN_WEEKS = 16;
export const DEFAULT_PLAN_WEEKS = 4;

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Klucz dnia planu w obrębie jednego planu (etap-tydzień-dzień). */
export const planDayKey = (stage: number, week: number, day: number) => `${stage}-${week}-${day}`;

export const identityDayOrder = (): number[] => Array.from({ length: DAYS_IN_WEEK }, (_, i) => i);

export const isTrainingDay = (day: DayPlan | undefined): day is Workout => typeof day === 'object' && day !== null;

/** Dni tygodnia w nowej kolejności: na pozycji `i` staje dzień `days[order[i]]`. */
export function reorderDays<T>(days: readonly T[], order: readonly number[]): T[] {
  return order.map(index => days[index]);
}

/** Przesuwa dzień z pozycji `from` na `to` (zamiana z sąsiadem przy przesunięciu o jeden). */
export function moveDay(order: readonly number[], from: number, to: number): number[] {
  if (to < 0 || to >= order.length || from === to) return [...order];
  const next = [...order];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

/** Tydzień planu publicznego — zawsze pierwszy tydzień pierwszego etapu. */
export function publicPlanWeek(plan: TrainingPlan): TrainingWeek | undefined {
  return plan.stages?.[0]?.weeks?.[0];
}

export const clampPlanWeeks = (weeks: number) =>
  Math.min(MAX_PLAN_WEEKS, Math.max(MIN_PLAN_WEEKS, Math.round(weeks) || MIN_PLAN_WEEKS));

/** Kopia planu publicznego, którą sportowiec prowadzi jako swój aktywny plan. */
export function buildPlanCopy(
  plan: TrainingPlan,
  { weeks, dayOrder, athleteId, now = new Date() }: { weeks: number; dayOrder: number[]; athleteId: string; now?: Date }
): Omit<TrainingPlan, 'id'> {
  const week = publicPlanWeek(plan);
  const days = reorderDays(week?.days ?? Array(DAYS_IN_WEEK).fill('Rest Day'), dayOrder) as TrainingWeek['days'];
  return {
    name: plan.name,
    level: plan.level,
    description: plan.description,
    ...(plan.imageUrl ? { imageUrl: plan.imageUrl } : {}),
    isChallenge: plan.isChallenge,
    trainerId: athleteId,
    sourcePlanId: plan.id,
    startedAt: now.toISOString(),
    isActive: true,
    dayOrder: [...dayOrder],
    stages: [{
      name: plan.stages?.[0]?.name ?? plan.name,
      weeks: Array.from({ length: clampPlanWeeks(weeks) }, () => ({ days: [...days] as TrainingWeek['days'] })),
    }],
  };
}

/** Poniedziałek tygodnia, w którym przypada `date` (dzień 0 planu to poniedziałek). */
function startOfWeek(date: Date): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

/** Tydzień planu, który trwa teraz (od tygodnia rozpoczęcia), ograniczony do długości planu. */
export function currentWeekIndex(plan: TrainingPlan, now = new Date()): number {
  const weekCount = plan.stages?.[0]?.weeks?.length ?? 0;
  if (!plan.startedAt || weekCount === 0) return 0;
  const elapsed = Math.floor((startOfWeek(now).getTime() - startOfWeek(new Date(plan.startedAt)).getTime()) / WEEK_MS);
  return Math.min(weekCount - 1, Math.max(0, elapsed));
}

/** Ile dni treningowych planu jest, a ile z nich wykonano. */
export function planProgress(plan: TrainingPlan, completedDays?: Set<string>) {
  let total = 0;
  let done = 0;
  plan.stages?.forEach((stage, s) => stage.weeks?.forEach((week, w) => week.days?.forEach((day, d) => {
    if (!isTrainingDay(day)) return;
    total += 1;
    if (completedDays?.has(planDayKey(s, w, d))) done += 1;
  })));
  return { total, done };
}

/** Pierwszy niewykonany dzień treningowy, licząc od tygodnia `fromWeek` (a gdy wszystkie za nim są zrobione — od początku). */
export function nextPendingDay(plan: TrainingPlan, completedDays: Set<string> | undefined, fromWeek = 0): PlanDayRef | null {
  const weeks = plan.stages?.[0]?.weeks ?? [];
  const order = [...weeks.keys()].filter(w => w >= fromWeek).concat([...weeks.keys()].filter(w => w < fromWeek));
  for (const w of order) {
    const days = weeks[w]?.days ?? [];
    for (let d = 0; d < days.length; d += 1) {
      if (isTrainingDay(days[d]) && !completedDays?.has(planDayKey(0, w, d))) {
        return { planId: plan.id, stage: 0, week: w, day: d };
      }
    }
  }
  return null;
}

/** Czy w tygodniu jest już wykonany dzień — wtedy jego kolejności nie wolno zmieniać (logi wskazują dzień po indeksie). */
export function weekHasCompletedDay(completedDays: Set<string> | undefined, stage: number, week: number): boolean {
  if (!completedDays) return false;
  for (let d = 0; d < DAYS_IN_WEEK; d += 1) if (completedDays.has(planDayKey(stage, week, d))) return true;
  return false;
}

/** Tożsamość dnia: ten sam trening w każdym tygodniu kopii ma ten sam klucz, dni wolne są wymienne. */
const dayIdentity = (day: DayPlan | undefined) =>
  isTrainingDay(day) ? `w:${day.id ?? (day as Workout & { _id?: string })._id ?? day.name}` : 'rest';

/** Pierwszy tydzień (od `fromWeek`), w którym nie ma jeszcze wykonanego dnia — tylko takie można przestawiać. */
export function firstEditableWeek(plan: TrainingPlan, completedDays: Set<string> | undefined, fromWeek = 0): number | null {
  const weeks = plan.stages?.[0]?.weeks ?? [];
  for (let w = fromWeek; w < weeks.length; w += 1) if (!weekHasCompletedDay(completedDays, 0, w)) return w;
  return null;
}

/**
 * Przestawia dni w kopii planu. `positions` opisuje nowy układ tygodnia wzorcowego
 * (`refWeek`): na pozycji `i` staje jego dzień `positions[i]`. Każdy tydzień bez
 * wykonanych dni dostaje ten sam układ — dni dopasowujemy po treningu, nie po
 * indeksie, więc tygodnie ułożone wcześniej inaczej też trafiają we właściwe miejsca.
 * Tygodnie z wykonanymi dniami zostają bez zmian: logi wskazują w nich konkretne pozycje.
 */
export function applyDayOrder(
  plan: TrainingPlan,
  positions: number[],
  refWeek: number,
  completedDays: Set<string> | undefined
): Pick<TrainingPlan, 'stages' | 'dayOrder'> {
  const stage = plan.stages[0];
  const reference = stage.weeks[refWeek]?.days ?? [];
  const layout = positions.map(p => dayIdentity(reference[p]));
  const oldOrder = plan.dayOrder?.length === DAYS_IN_WEEK ? plan.dayOrder : identityDayOrder();

  const rearrange = (days: TrainingWeek['days']): TrainingWeek['days'] => {
    const pool = [...days];
    const next = layout.map(key => {
      const index = pool.findIndex(day => day !== undefined && dayIdentity(day) === key);
      if (index === -1) return undefined;
      const [day] = pool.splice(index, 1, undefined as unknown as DayPlan);
      return day;
    });
    // Tydzień o innym składzie (nie powinien się zdarzyć) zostawiamy w spokoju.
    return next.some(day => day === undefined) ? days : (next as TrainingWeek['days']);
  };

  return {
    // Kolejność względem oryginału, zakładając że tydzień wzorcowy był ułożony według `dayOrder`.
    dayOrder: positions.map(p => oldOrder[p]),
    stages: plan.stages.map((st, s) => s !== 0 ? st : {
      ...st,
      weeks: st.weeks.map((week, w) => (weekHasCompletedDay(completedDays, s, w) ? week : { days: rearrange(week.days) })),
    }),
  };
}
