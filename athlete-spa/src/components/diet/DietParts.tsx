import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ChevronRight, Clock, Loader2, NotebookPen, Plus } from 'lucide-react';
import { photos } from '@/lib/photos';

import { MACROS, MEAL_TYPE_LABELS, formatGrams, formatKcal, type DiaryGoal, type DiaryTotals, type MealType } from '@/lib/nutrition';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { BigNumber } from '@/components/ui/section';
import { CalorieRing } from '@/components/nutrition/DayBalance';
import { MealPhoto } from '@/components/nutrition/FoodParts';
import { plural, t, tx } from '@/i18n';

export interface DietIngredient {
    name: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    amount?: number;
    unit?: string;
}

export interface DietMealDetails {
    id: string;
    name: string;
    category: MealType;
    ingredients: DietIngredient[];
    totalCalories: number;
    totalProtein: number;
    totalCarbs: number;
    totalFat: number;
}

export interface DietDayMeal {
    type: MealType;
    time?: string;
    meal: DietMealDetails | null;
}

export interface DietDay {
    dayNumber: number;
    meals: DietDayMeal[];
}

export interface AssignedDiet {
    id: string;
    name: string;
    description?: string;
    days: DietDay[];
    updatedAt?: string;
}

const MEAL_TYPE_ORDER: Record<MealType, number> = { Breakfast: 0, Lunch: 1, Dinner: 2, Snack: 3 };

export function sortDayMeals(meals: DietDayMeal[]): DietDayMeal[] {
    return [...meals].sort((a, b) => {
        if (a.time && b.time) return a.time.localeCompare(b.time);
        if (a.time) return -1;
        if (b.time) return 1;
        return MEAL_TYPE_ORDER[a.type] - MEAL_TYPE_ORDER[b.type];
    });
}

export function dayTotals(day: DietDay): DiaryTotals {
    return day.meals.reduce(
        (acc, { meal }) =>
            meal
                ? {
                    calories: acc.calories + meal.totalCalories,
                    protein: acc.protein + meal.totalProtein,
                    carbs: acc.carbs + meal.totalCarbs,
                    fat: acc.fat + meal.totalFat,
                }
                : acc,
        { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
}

interface DiarySummaryProps {
    totals?: DiaryTotals;
    goal?: DiaryGoal | null;
    isLoading?: boolean;
}

/** Today's diary in one line: eaten vs goal, the way into the full diary. */
export function DiaryStrip({ totals, goal, isLoading }: DiarySummaryProps) {
    const eaten = totals?.calories ?? 0;
    const target = goal?.dailyCalories ?? 0;
    const percent = target > 0 ? Math.min(100, (eaten / target) * 100) : 0;
    const over = target > 0 && eaten > target;

    return (
        <Link to="/athlete/nutrition" className="pressable-sm flex items-center gap-4 border-y border-border py-3">
            <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-neutral-900">
                <img src={photos.bowlDark} alt="" aria-hidden loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
            </span>
            <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold">{t('Dzienniczek · dziś')}</p>
                    <p className={cn('shrink-0 text-xs tabular-nums text-muted-foreground', isLoading && 'opacity-50')}>
                        <span className={cn('text-sm font-bold', over ? 'text-destructive' : 'text-foreground')}>{formatKcal(eaten)}</span>
                        {target > 0 ? ` / ${formatKcal(target)} kcal` : ' kcal'}
                    </p>
                </div>
                <div className="mt-1.5 h-[3px] overflow-hidden bg-secondary">
                    <div
                        className={cn('h-full transition-[width] duration-500', over ? 'bg-destructive' : 'bg-food')}
                        style={{ width: `${target > 0 ? percent : eaten > 0 ? 100 : 0}%` }}
                    />
                </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
        </Link>
    );
}

/** Prominent calorie diary hero for the diet hub: balance, macros and straight paths into the diary. */
export function DiaryHero({ totals, goal, entriesCount = 0, isLoading }: DiarySummaryProps & { entriesCount?: number }) {
    const eaten = totals?.calories ?? 0;
    const target = goal?.dailyCalories ?? 0;
    const remaining = target > 0 ? target - eaten : null;
    const over = remaining !== null && remaining < 0;

    return (
        <section className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900 px-5 pb-5 pt-36">
            <img src={photos.bowlDark} alt="" aria-hidden className="absolute inset-x-0 top-0 -z-10 h-[75%] w-full object-cover" style={{ objectPosition: '50% 35%' }} />
            <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-neutral-950 from-45% via-neutral-950/80 via-65% to-neutral-950/10" />

            <Link to="/athlete/nutrition" className="relative block active:opacity-80">
                <div className="flex items-center justify-between gap-2">
                    <p className="eyebrow flex items-center gap-1.5">
                        <NotebookPen className="h-3.5 w-3.5 text-food" />
                        {t('Dzienniczek kalorii')}
                        {entriesCount > 0 && <span className="font-normal">· {plural(entriesCount, 'wpis', 'wpisy', 'wpisów')}</span>}
                    </p>
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </div>

                <div className="mt-3 flex items-center gap-4">
                    <div className={cn('min-w-0 flex-1', isLoading && 'opacity-50')}>
                        <p className="text-xs font-medium text-muted-foreground">
                            {remaining === null ? t('Zjedzone dziś') : over ? t('Ponad cel') : t('Zostało')}
                        </p>
                        <p className="mt-1 flex items-baseline gap-1.5">
                            <BigNumber
                                value={formatKcal(Math.abs(remaining ?? eaten))}
                                className={cn('text-[4rem]', over && 'text-destructive')}
                            />
                            <span className="text-sm font-medium text-muted-foreground">kcal</span>
                        </p>
                        <p className="mt-1.5 text-[13px] tabular-nums text-muted-foreground">
                            {target > 0
                                ? tx('<b>{eaten}</b> z {goal} kcal', {
                                      eaten: formatKcal(eaten),
                                      goal: formatKcal(target),
                                      b: (children) => <span className="font-semibold text-foreground">{children}</span>,
                                  })
                                : t('Zapisuj posiłki, kalorie i makroskładniki')}
                        </p>
                    </div>
                    {target > 0 ? (
                        <CalorieRing eaten={eaten} goal={target} size={84} stroke={8} />
                    ) : (
                        null
                    )}
                </div>

                <div className={cn('mt-4 grid grid-cols-3 gap-3', isLoading && 'opacity-50')}>
                    {MACROS.map((macro) => {
                        const value = totals?.[macro.key] ?? 0;
                        const macroTarget = goal?.[macro.goalKey] ?? 0;
                        const percent = macroTarget > 0 ? Math.min(100, (value / macroTarget) * 100) : 0;
                        return (
                            <div key={macro.key} className="min-w-0">
                                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: macro.color }} />
                                    <span className="truncate">{macro.label}</span>
                                </p>
                                <p className="mt-1 truncate text-[13px] tabular-nums text-muted-foreground">
                                    <span className="text-[15px] font-bold text-foreground">{formatGrams(value)}</span>
                                    {macroTarget > 0 ? ` / ${macroTarget} g` : ' g'}
                                </p>
                                <div className="mt-1.5 h-[3px] overflow-hidden bg-white/20">
                                    <div
                                        className="h-full transition-[width] duration-500"
                                        style={{
                                            width: `${macroTarget > 0 ? percent : value > 0 ? 100 : 0}%`,
                                            background: macro.color,
                                            opacity: macroTarget > 0 ? 1 : 0.45,
                                        }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </Link>

            <div className="relative mt-5 flex gap-2.5">
                <Button asChild className="h-12 flex-1 font-semibold">
                    <Link to="/athlete/nutrition">
                        <NotebookPen className="mr-2 h-4 w-4" />
                        {t('Otwórz dzienniczek')}
                    </Link>
                </Button>
                <Button asChild variant="ghost" className="h-12 shrink-0 border border-white/35 bg-white/10 px-4 font-semibold text-white backdrop-blur-sm active:bg-white/20 active:text-white">
                    <Link to="/athlete/nutrition?add=1">
                        <Plus className="mr-1.5 h-4 w-4" />
                        {t('Posiłek')}
                    </Link>
                </Button>
            </div>
        </section>
    );
}

/** Day calories big, with the macro split as one stacked bar and a legend in grams. */
export function DaySummary({ dayNumber, totals, mealCount, goal }: { dayNumber: number; totals: DiaryTotals; mealCount: number; goal?: DiaryGoal | null }) {
    const macroKcal = MACROS.map((macro) => totals[macro.key] * macro.kcalPerGram);
    const sum = macroKcal.reduce((a, b) => a + b, 0);

    return (
        <section className="rounded-2xl bg-card p-4">
            <div className="flex items-end justify-between gap-3">
                <div>
                    <p className="eyebrow">
                        {t('Dzień {day} · {meals}', { day: dayNumber, meals: plural(mealCount, 'posiłek', 'posiłki', 'posiłków') })}
                    </p>
                    <BigNumber value={formatKcal(totals.calories)} unit="kcal" className="mt-1 block text-[2.75rem]" />
                </div>
                {goal?.dailyCalories ? (
                    <p className="pb-1 text-right text-xs text-muted-foreground">
                        {t('Twój cel')}
                        <span className="block text-sm font-semibold tabular-nums text-foreground">{formatKcal(goal.dailyCalories)} kcal</span>
                    </p>
                ) : null}
            </div>

            <div className="mt-4 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-secondary">
                {sum > 0 &&
                    MACROS.map((macro, i) => (
                        <div key={macro.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(macroKcal[i] / sum) * 100}%`, backgroundColor: macro.color }} />
                    ))}
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
                {MACROS.map((macro, i) => (
                    <div key={macro.key} className="min-w-0">
                        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: macro.color }} />
                            {macro.label}
                        </p>
                        <p className="mt-0.5 text-[15px] font-bold tabular-nums">
                            {Math.round(totals[macro.key])} g
                            <span className="ml-1 text-xs font-medium text-muted-foreground">{sum > 0 ? Math.round((macroKcal[i] / sum) * 100) : 0}%</span>
                        </p>
                    </div>
                ))}
            </div>
        </section>
    );
}

interface DietMealCardProps {
    dayMeal: DietDayMeal;
    /** Already in today's diary under this meal. */
    logged: boolean;
    isLogging: boolean;
    onLog: (dayMeal: DietDayMeal) => void;
}

/** One planned meal: what, when, macros, ingredients on demand and a one-tap "eaten". */
export function DietMealCard({ dayMeal, logged, isLogging, onLog }: DietMealCardProps) {
    const [expanded, setExpanded] = useState(false);
    const { meal } = dayMeal;

    return (
        <article className="rounded-2xl bg-card p-4">
            <div className="flex items-start gap-3">
                <span className="relative shrink-0">
                    <MealPhoto type={dayMeal.type} className="h-12 w-12" />
                    {logged && (
                        <span className="absolute inset-0 grid place-items-center rounded-md bg-black/55 text-volt">
                            <Check className="h-5 w-5" strokeWidth={3} />
                        </span>
                    )}
                </span>
                <div className="min-w-0 flex-1">
                    <p className="eyebrow flex items-center gap-1.5">
                        {MEAL_TYPE_LABELS[dayMeal.type]}
                        {dayMeal.time && (
                            <span className="flex items-center gap-0.5 tabular-nums">
                                · <Clock className="h-3 w-3" /> {dayMeal.time}
                            </span>
                        )}
                    </p>
                    <h3 className="mt-0.5 text-[15px] font-semibold leading-snug">{meal ? meal.name : t('Posiłek niedostępny')}</h3>
                    {meal && (
                        <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                            {t('B {protein} g · W {carbs} g · T {fat} g', {
                                protein: Math.round(meal.totalProtein),
                                carbs: Math.round(meal.totalCarbs),
                                fat: Math.round(meal.totalFat),
                            })}
                        </p>
                    )}
                </div>
                {meal && (
                    <div className="shrink-0 text-right">
                        <BigNumber value={Math.round(meal.totalCalories)} className="text-2xl" />
                        <p className="text-[10px] text-muted-foreground">kcal</p>
                    </div>
                )}
            </div>

            {meal ? (
                <>
                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                        {meal.ingredients.length > 0 ? (
                            <button
                                type="button"
                                onClick={() => setExpanded((v) => !v)}
                                aria-expanded={expanded}
                                className="-ml-1 flex items-center gap-1 rounded-lg px-1 py-1 text-sm font-medium text-muted-foreground active:text-foreground"
                            >
                                {t('Składniki ({count})', { count: meal.ingredients.length })}
                                <ChevronDown className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')} />
                            </button>
                        ) : (
                            <span />
                        )}
                        <button
                            type="button"
                            onClick={() => onLog(dayMeal)}
                            disabled={logged || isLogging}
                            className={cn(
                                'flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-transform active:scale-95 disabled:active:scale-100',
                                logged ? 'bg-volt/15 text-volt' : 'bg-secondary text-foreground'
                            )}
                        >
                            {isLogging ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : logged ? (
                                <Check className="h-4 w-4" strokeWidth={2.5} />
                            ) : (
                                <Plus className="h-4 w-4" />
                            )}
                            {logged ? t('W dzienniczku') : t('Zjedzone')}
                        </button>
                    </div>

                    {expanded && (
                        <ul className="mt-2 space-y-1.5">
                            {meal.ingredients.map((ingredient, index) => (
                                <li key={index} className="flex items-baseline justify-between gap-3 rounded-xl bg-secondary/40 px-3 py-2 text-[13px]">
                                    <span className="min-w-0 truncate">
                                        {ingredient.name}
                                        {ingredient.amount != null && (
                                            <span className="ml-1.5 tabular-nums text-muted-foreground">
                                                {ingredient.amount} {ingredient.unit || 'g'}
                                            </span>
                                        )}
                                    </span>
                                    <span className="shrink-0 tabular-nums text-muted-foreground">{Math.round(ingredient.calories)} kcal</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            ) : (
                <p className="mt-2 text-sm text-muted-foreground">{t('Ten posiłek został usunięty przez trenera. Zapytaj go o aktualizację diety.')}</p>
            )}
        </article>
    );
}
