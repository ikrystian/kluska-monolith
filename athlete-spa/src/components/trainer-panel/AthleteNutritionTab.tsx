import { useState } from 'react';
import useSWR from 'swr';
import { Utensils } from '@/components/icons';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/ui/states';
import { AthleteHydrationWeek } from '@/components/trainer-panel/AthleteHydrationWeek';
import { MacroStats } from '@/components/nutrition/MacroStats';
import { PeriodNav } from '@/components/ui/period-nav';
import { jsonFetcher } from '@/lib/db-hooks';
import {
  MACROS,
  MEAL_TYPES,
  MEAL_TYPE_LABELS,
  formatGrams,
  formatKcal,
  isServingsUnit,
  shiftISO,
  sumTotals,
  todayISO,
  weekOf,
  type DiaryEntry,
  type DiaryGoal,
  type DiaryTotals,
} from '@/lib/nutrition';
import { formatDate, formatNumber, plural, pluralForm, t } from '@/i18n';

/** Response of GET /api/trainer/athletes/:athleteId/nutrition. */
interface AthleteDiary {
  entries: DiaryEntry[];
  goal: DiaryGoal | null;
}

const dayDate = (day: string) => new Date(`${day}T00:00:00`);

const macroLine = (totals: DiaryTotals) => MACROS.map(macro => `${macro.short} ${formatGrams(totals[macro.key])} g`).join(' · ');

function amountLabel({ amount, unit }: DiaryEntry) {
  const label = isServingsUnit(unit) ? pluralForm(Number.isInteger(amount) ? amount : 5, 'porcja', 'porcje', 'porcji') : unit;
  return `${formatNumber(amount, { maximumFractionDigits: 2 })} ${label}`;
}

/** The athlete's food diary, one week at a time (read-only). */
export function AthleteNutritionTab({ athleteId }: { athleteId: string }) {
  const [anchor, setAnchor] = useState(() => todayISO());
  const week = weekOf(anchor);
  const isCurrentWeek = week.includes(todayISO());

  const { data, error, isLoading, mutate } = useSWR<AthleteDiary>(
    `/api/trainer/athletes/${athleteId}/nutrition?from=${week[0]}&to=${week[6]}`,
    jsonFetcher
  );

  return (
    <div className="space-y-4">
      <PeriodNav
        previousLabel={t('Poprzedni tydzień')}
        nextLabel={t('Następny tydzień')}
        nextDisabled={isCurrentWeek}
        onPrevious={() => setAnchor(day => shiftISO(day, -7))}
        onNext={() => setAnchor(day => shiftISO(day, 7))}
      >
        {`${formatDate(dayDate(week[0]), 'd MMM')} – ${formatDate(dayDate(week[6]), 'd MMM yyyy')}`}
      </PeriodNav>

      {data ? (
        <DiaryWeek diary={data} week={week} />
      ) : error && !isLoading ? (
        <LoadError onRetry={() => void mutate()} />
      ) : (
        <Skeleton className="h-64 rounded-2xl" />
      )}

      <AthleteHydrationWeek athleteId={athleteId} week={week} />
    </div>
  );
}

function DiaryWeek({ diary: { entries, goal }, week }: { diary: AthleteDiary; week: string[] }) {
  // Newest day first; days without entries are left out.
  const days = [...week].reverse().flatMap(date => {
    const dayEntries = entries.filter(entry => entry.date === date);
    return dayEntries.length > 0 ? [{ date, entries: dayEntries, totals: sumTotals(dayEntries) }] : [];
  });

  if (days.length === 0) {
    return <EmptyState icon={Utensils} title={t('Brak wpisów w tym tygodniu')} description={t('Podopieczny nie zapisał żadnych posiłków.')} />;
  }

  const total = sumTotals(days.map(day => day.totals));
  const average: DiaryTotals = {
    calories: total.calories / days.length,
    protein: total.protein / days.length,
    carbs: total.carbs / days.length,
    fat: total.fat / days.length,
  };

  return (
    <>
      <section className="rounded-2xl bg-card p-4">
        <p className="eyebrow">
          {t('Średnio z {days} z wpisami', { days: plural(days.length, 'dnia', 'dni', 'dni') })}
        </p>
        <p className="num mt-2 text-[2.25rem]">
          {formatKcal(average.calories)}
          <span className="ml-1 text-sm font-bold text-muted-foreground">
            {goal ? `/ ${formatKcal(goal.dailyCalories)} kcal` : 'kcal'}
          </span>
        </p>
        <MacroStats totals={average} goal={goal} className="mt-3 border-b-0" />
      </section>

      <Accordion key={week[0]} type="single" collapsible defaultValue={days[0].date} className="overflow-hidden rounded-2xl bg-card px-4">
        {days.map(day => (
          <AccordionItem key={day.date} value={day.date} className="border-border/60 last:border-b-0">
            <AccordionTrigger className="gap-3">
              <span className="min-w-0 flex-1 truncate text-left text-sm first-letter:uppercase">{formatDate(dayDate(day.date), 'EEEE, d MMM')}</span>
              <span className="shrink-0 text-sm tabular-nums">{`${formatKcal(day.totals.calories)} kcal`}</span>
            </AccordionTrigger>
            <AccordionContent className="space-y-3">
              {goal && goal.dailyCalories > 0 && <Progress value={Math.min(100, (day.totals.calories / goal.dailyCalories) * 100)} />}
              <p className="text-xs tabular-nums text-muted-foreground">{macroLine(day.totals)}</p>
              {MEAL_TYPES.map(type => {
                const items = day.entries.filter(entry => entry.mealType === type);
                if (items.length === 0) return null;
                return (
                  <div key={type} className="rounded-xl bg-secondary/50 p-3">
                    <div className="flex justify-between gap-3 text-sm font-semibold">
                      <span>{MEAL_TYPE_LABELS[type]}</span>
                      <span className="tabular-nums">{`${formatKcal(sumTotals(items).calories)} kcal`}</span>
                    </div>
                    <ul className="mt-2 space-y-2">
                      {items.map(entry => (
                        <li key={entry.id} className="flex justify-between gap-3">
                          <span className="min-w-0 break-words">
                            {entry.name}
                            <span className="block text-xs text-muted-foreground">{amountLabel(entry)}</span>
                          </span>
                          <span className="shrink-0 text-right tabular-nums">
                            {`${formatKcal(entry.calories)} kcal`}
                            <span className="block text-xs text-muted-foreground">{macroLine(entry)}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </>
  );
}
