import { useMemo } from 'react';

import { DayStrip } from '@/components/ui/day-strip';
import { formatKcal, weekOf, type DiaryDaySummary, type DiaryGoal } from '@/lib/nutrition';
import { t } from '@/i18n';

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

const TONE_LABEL = { none: t('brak wpisów'), under: t('poniżej celu'), hit: t('cel trafiony'), over: t('ponad cel') } as const;

interface WeekStripProps {
    date: string;
    onChange: (date: string) => void;
    /** Per-day totals of the visible week; days without entries are simply missing. */
    days?: DiaryDaySummary[];
    goal: DiaryGoal | null;
}

/** The diary's week: rings show how much of the calorie goal was eaten, so missed and finished days stand out. */
export function WeekStrip({ date, onChange, days, goal }: WeekStripProps) {
    const byDate = useMemo(() => new Map((days ?? []).map((day) => [day.date, day])), [days]);

    const logged = weekOf(date).map((day) => byDate.get(day)).filter((day): day is DiaryDaySummary => !!day && day.calories > 0);
    const average = logged.length >= 2 ? logged.reduce((sum, day) => sum + day.calories, 0) / logged.length : null;

    return (
        <DayStrip
            data-tour="nutrition-day"
            date={date}
            onChange={onChange}
            note={average !== null && t('śr. tygodnia {kcal} kcal', { kcal: formatKcal(average) })}
            ringOf={(day, dayName) => {
                const calories = byDate.get(day)?.calories ?? 0;
                const { share, tone } = dayState(calories, goal?.dailyCalories ?? null);
                return {
                    share,
                    color: TONE_STROKE[tone],
                    label:
                        calories > 0
                            ? t('{date}, {kcal} kcal, {status}', { date: dayName, kcal: formatKcal(calories), status: TONE_LABEL[tone] })
                            : t('{date}, brak wpisów', { date: dayName }),
                };
            }}
        />
    );
}
