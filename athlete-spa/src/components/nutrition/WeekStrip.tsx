import { useMemo } from 'react';
import { parseISO } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { formatKcal, shiftISO, todayISO, weekOf, type DiaryDaySummary, type DiaryGoal } from '@/lib/nutrition';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { formatDate, t } from '@/i18n';

const RING = 34;
const STROKE = 3;
const RADIUS = (RING - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/** How a logged day reads against the goal: still under, on target (±5%) or over. */
function dayState(calories: number, goal: number | null): { share: number; tone: 'none' | 'under' | 'hit' | 'over' } {
    if (calories <= 0) return { share: 0, tone: 'none' };
    if (!goal) return { share: 1, tone: 'under' };
    const ratio = calories / goal;
    if (ratio > 1.05) return { share: 1, tone: 'over' };
    if (ratio >= 0.95) return { share: 1, tone: 'hit' };
    return { share: ratio, tone: 'under' };
}

const TONE_STROKE = {
    none: 'transparent',
    under: 'hsl(var(--food))',
    hit: 'hsl(var(--volt))',
    over: 'hsl(var(--destructive))',
} as const;

/** Monday first; date-fns' short Polish names ("nie" for Sunday) read oddly on their own. */
const WEEKDAYS = [t('pn'), t('wt'), t('śr'), t('czw'), t('pt'), t('sob'), t('nd')];

const TONE_LABEL = { none: t('brak wpisów'), under: t('poniżej celu'), hit: t('cel trafiony'), over: t('ponad cel') } as const;

interface WeekStripProps {
    date: string;
    onChange: (date: string) => void;
    /** Per-day totals of the visible week; days without entries are simply missing. */
    days?: DiaryDaySummary[];
    goal: DiaryGoal | null;
}

/**
 * The week around the open day: one tap per day, each with a ring showing how
 * much of the calorie goal was eaten, so missed and finished days stand out.
 */
export function WeekStrip({ date, onChange, days, goal }: WeekStripProps) {
    const today = todayISO();
    const week = useMemo(() => weekOf(date), [date]);
    const byDate = useMemo(() => new Map((days ?? []).map((day) => [day.date, day])), [days]);
    const isToday = date === today;
    const parsed = parseISO(date);

    const logged = week.map((day) => byDate.get(day)).filter((day): day is DiaryDaySummary => !!day && day.calories > 0);
    const average = logged.length >= 2 ? logged.reduce((sum, day) => sum + day.calories, 0) / logged.length : null;

    const go = (next: string) => {
        if (next === date) return;
        haptic('tap');
        onChange(next);
    };

    return (
        <div data-tour="nutrition-day" className="space-y-2.5">
            <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                    <p className="font-poster truncate text-[2.5rem]">
                        {isToday ? t('Dzisiaj') : date === shiftISO(today, -1) ? t('Wczoraj') : date === shiftISO(today, 1) ? t('Jutro') : formatDate(parsed, 'EEEE')}
                    </p>
                    <p className="font-deck mt-1 truncate text-[1rem] text-muted-foreground">
                        {formatDate(parsed, 'd MMMM')}
                        {average !== null && <span className="tabular-nums"> · {t('śr. tygodnia {kcal} kcal', { kcal: formatKcal(average) })}</span>}
                    </p>
                </div>
                {!isToday && (
                    <button
                        type="button"
                        onClick={() => go(today)}
                        className="pressable-sm h-9 shrink-0 rounded-md border border-border px-3 text-[13px] font-semibold"
                    >
                        {t('Dziś')}
                    </button>
                )}
                <div className="flex shrink-0 gap-1">
                    <button
                        type="button"
                        onClick={() => go(shiftISO(date, -7))}
                        aria-label={t('Poprzedni tydzień')}
                        className="pressable-sm grid h-9 w-9 place-items-center rounded-md border border-border text-muted-foreground"
                    >
                        <ChevronLeft className="h-[18px] w-[18px]" />
                    </button>
                    <button
                        type="button"
                        onClick={() => go(shiftISO(date, 7))}
                        aria-label={t('Następny tydzień')}
                        className="pressable-sm grid h-9 w-9 place-items-center rounded-md border border-border text-muted-foreground"
                    >
                        <ChevronRight className="h-[18px] w-[18px]" />
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-7 border-y border-border" role="tablist" aria-label={t('Dni tygodnia')}>
                {week.map((day, index) => {
                    const selected = day === date;
                    const calories = byDate.get(day)?.calories ?? 0;
                    const { share, tone } = dayState(calories, goal?.dailyCalories ?? null);
                    const dayDate = parseISO(day);
                    const dayName = formatDate(dayDate, 'EEEE, d MMMM');
                    return (
                        <button
                            key={day}
                            type="button"
                            role="tab"
                            aria-selected={selected}
                            aria-label={
                                calories > 0
                                    ? t('{date}, {kcal} kcal, {status}', { date: dayName, kcal: formatKcal(calories), status: TONE_LABEL[tone] })
                                    : t('{date}, brak wpisów', { date: dayName })
                            }
                            onClick={() => go(day)}
                            className={cn(
                                'relative flex min-w-0 flex-col items-center gap-1.5 pb-2.5 pt-2.5 transition-colors',
                                selected ? 'bg-secondary after:absolute after:inset-x-2 after:bottom-0 after:h-[2px] after:bg-foreground' : 'active:bg-secondary/60'
                            )}
                        >
                            <span
                                className={cn(
                                    'font-label text-[9.5px] font-bold leading-none',
                                    day === today ? 'text-primary' : selected ? 'text-foreground' : 'text-muted-foreground'
                                )}
                            >
                                {day === today ? t('dziś') : WEEKDAYS[index]}
                            </span>
                            <span className="relative grid place-items-center" style={{ width: RING, height: RING }}>
                                <svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} className="absolute inset-0 -rotate-90" aria-hidden>
                                    <circle cx={RING / 2} cy={RING / 2} r={RADIUS} fill="none" stroke="hsl(var(--foreground) / 0.1)" strokeWidth={STROKE} />
                                    {share > 0 && (
                                        <circle
                                            cx={RING / 2}
                                            cy={RING / 2}
                                            r={RADIUS}
                                            fill="none"
                                            stroke={TONE_STROKE[tone]}
                                            strokeWidth={STROKE}
                                            strokeLinecap="butt"
                                            strokeDasharray={CIRCUMFERENCE}
                                            strokeDashoffset={CIRCUMFERENCE * (1 - share)}
                                            className="transition-[stroke-dashoffset] duration-500"
                                        />
                                    )}
                                </svg>
                                <span
                                    className={cn(
                                        'num text-[1.125rem]',
                                        !selected && day > today && 'text-muted-foreground'
                                    )}
                                >
                                    {dayDate.getDate()}
                                </span>
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
