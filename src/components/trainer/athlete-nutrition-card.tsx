'use client';

import { useState } from 'react';
import useSWR from 'swr';
import { addDays, format, startOfWeek } from 'date-fns';
import { pl } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, Loader2, Utensils } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';

const MEALS = [
  { type: 'Breakfast', label: 'Śniadanie' },
  { type: 'Lunch', label: 'Obiad' },
  { type: 'Dinner', label: 'Kolacja' },
  { type: 'Snack', label: 'Przekąska' },
] as const;

interface Macros {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

interface DiaryEntry extends Macros {
  id: string;
  date: string;
  mealType: (typeof MEALS)[number]['type'];
  name: string;
  amount: number;
  unit: string;
}

interface DiaryResponse {
  entries: DiaryEntry[];
  goal: { dailyCalories: number; dailyProtein: number; dailyCarbs: number; dailyFat: number } | null;
}

const sumMacros = (items: Macros[]): Macros =>
  items.reduce<Macros>(
    (acc, item) => ({
      calories: acc.calories + item.calories,
      protein: acc.protein + item.protein,
      carbs: acc.carbs + item.carbs,
      fat: acc.fat + item.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );

const number = (value: number) => value.toLocaleString('pl-PL', { maximumFractionDigits: 1 });

const macrosLabel = (m: Macros) => `B ${number(m.protein)} g · W ${number(m.carbs)} g · T ${number(m.fat)} g`;

const fetcher = async (url: string): Promise<DiaryResponse> => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch food diary (${res.status})`);
  return res.json();
};

/** The athlete's food diary, one week at a time (read-only). */
export function AthleteNutritionCard({ athleteId }: { athleteId: string }) {
  const currentWeek = startOfWeek(new Date(), { weekStartsOn: 1 });
  const [weekStart, setWeekStart] = useState(currentWeek);
  const weekEnd = addDays(weekStart, 6);

  const { data, error, isLoading, mutate } = useSWR(
    `/api/trainer/athletes/${athleteId}/nutrition?from=${format(weekStart, 'yyyy-MM-dd')}&to=${format(weekEnd, 'yyyy-MM-dd')}`,
    fetcher
  );

  const goal = data?.goal;
  // Newest day first; days without entries are left out.
  const days = [...new Set(data?.entries.map((entry) => entry.date) ?? [])]
    .sort()
    .reverse()
    .map((date) => {
      const entries = data!.entries.filter((entry) => entry.date === date);
      return { date, entries, totals: sumMacros(entries) };
    });
  const weekTotals = sumMacros(days.map((day) => day.totals));

  return (
    <Card className="lg:col-span-5">
      <CardHeader className="flex flex-col gap-4 space-y-0 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <CardTitle className="font-headline">Dziennik żywieniowy</CardTitle>
          <CardDescription>
            {goal
              ? `Cel dzienny: ${number(goal.dailyCalories)} kcal · ${macrosLabel({
                  calories: goal.dailyCalories,
                  protein: goal.dailyProtein,
                  carbs: goal.dailyCarbs,
                  fat: goal.dailyFat,
                })}`
              : 'Posiłki zapisane przez sportowca.'}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            aria-label="Poprzedni tydzień"
            onClick={() => setWeekStart((week) => addDays(week, -7))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-36 text-center text-sm font-medium">
            {format(weekStart, 'd MMM', { locale: pl })} – {format(weekEnd, 'd MMM yyyy', { locale: pl })}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label="Następny tydzień"
            disabled={weekStart >= currentWeek}
            onClick={() => setWeekStart((week) => addDays(week, 7))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center p-4">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : error ? (
          <div className="space-y-3 py-8 text-center text-muted-foreground">
            <p>Nie udało się wczytać dziennika żywieniowego.</p>
            <Button variant="outline" size="sm" onClick={() => mutate()}>
              Spróbuj ponownie
            </Button>
          </div>
        ) : days.length === 0 ? (
          <div className="py-8 text-center text-muted-foreground">
            <Utensils className="mx-auto mb-4 h-12 w-12" />
            <p>Brak wpisów w tym tygodniu.</p>
          </div>
        ) : (
          <>
            <p className="mb-2 text-sm text-muted-foreground">
              Średnio na dzień z wpisami ({days.length} z 7):{' '}
              <span className="font-medium text-foreground">{number(Math.round(weekTotals.calories / days.length))} kcal</span>
              {' · '}
              {macrosLabel({
                calories: 0,
                protein: weekTotals.protein / days.length,
                carbs: weekTotals.carbs / days.length,
                fat: weekTotals.fat / days.length,
              })}
            </p>
            <Accordion type="single" collapsible className="w-full">
              {days.map((day) => (
                <AccordionItem key={day.date} value={day.date}>
                  <AccordionTrigger className="hover:no-underline">
                    <div className="flex w-full items-center justify-between gap-4 pr-4">
                      <p className="text-left font-semibold">
                        {format(new Date(`${day.date}T00:00:00`), 'EEEE, d MMMM', { locale: pl })}
                      </p>
                      <div className="text-right">
                        <p className="font-semibold">
                          {number(day.totals.calories)}
                          {goal ? ` / ${number(goal.dailyCalories)}` : ''} kcal
                        </p>
                        <p className="text-sm text-muted-foreground">{macrosLabel(day.totals)}</p>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="space-y-4">
                    {goal && goal.dailyCalories > 0 && (
                      <Progress value={Math.min(100, (day.totals.calories / goal.dailyCalories) * 100)} />
                    )}
                    {MEALS.map(({ type, label }) => {
                      const items = day.entries.filter((entry) => entry.mealType === type);
                      if (items.length === 0) return null;
                      const totals = sumMacros(items);
                      return (
                        <div key={type} className="rounded-md bg-secondary/30 p-3">
                          <div className="mb-2 flex justify-between gap-4 font-semibold">
                            <span>{label}</span>
                            <span>{number(totals.calories)} kcal</span>
                          </div>
                          <ul className="space-y-2">
                            {items.map((entry) => (
                              <li key={entry.id} className="flex justify-between gap-4">
                                <span className="min-w-0 break-words">
                                  {entry.name}{' '}
                                  <span className="text-muted-foreground">
                                    ({number(entry.amount)} {entry.unit})
                                  </span>
                                </span>
                                <span className="shrink-0 text-right">
                                  {number(entry.calories)} kcal
                                  <span className="block text-xs text-muted-foreground">{macrosLabel(entry)}</span>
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
        )}
      </CardContent>
    </Card>
  );
}
