import { useState } from 'react';
import useSWR from 'swr';
import { ArrowRight, Loader2, X } from 'lucide-react';
import toast from 'react-hot-toast';

import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api-client';
import { jsonFetcher, useUser } from '@/lib/db-hooks';
import { haptic } from '@/lib/haptics';
import { GOAL_DIRECTIONS, formatKcal, macrosForCalories, todayISO, type DiaryGoal } from '@/lib/nutrition';
import { formatDecimal, plural, t } from '@/i18n';

/** Answer of /api/athlete/nutrition/goal/suggestion (src/lib/adaptive-calories.ts). */
interface Suggestion {
    status: 'ready' | 'on_track' | 'not_enough_data' | 'needs_direction' | 'trainer_goal' | 'no_goal' | 'too_soon' | 'unavailable';
    currentCalories?: number;
    suggestedCalories?: number;
    expenditure?: number;
    averageCalories?: number;
    weeklyChangeKg?: number;
    diaryDays: number;
    missingDiaryDays: number;
    missingWeighIns: number;
    weighInsTooClose: boolean;
}

const HIDE_MS = 7 * 24 * 60 * 60 * 1000;
/** Someone who hardly keeps the diary is not told what it is missing. */
const MIN_DAYS_TO_HINT = 7;

const hideKey = (userId: string) => `athlete-spa:goal-suggestion-hidden:${userId}`;

function isHidden(userId: string): boolean {
    try {
        return Number(localStorage.getItem(hideKey(userId))) > Date.now();
    } catch {
        return false;
    }
}

function explain({ averageCalories = 0, weeklyChangeKg = 0, expenditure = 0 }: Suggestion): string {
    const params = { eaten: formatKcal(averageCalories), burned: formatKcal(expenditure), kg: formatDecimal(Math.abs(weeklyChangeKg), 2) };
    if (weeklyChangeKg <= -0.05) return t('Jesz średnio {eaten} kcal, a waga spada o {kg} kg tygodniowo. Twoje zapotrzebowanie to około {burned} kcal.', params);
    if (weeklyChangeKg >= 0.05) return t('Jesz średnio {eaten} kcal, a waga rośnie o {kg} kg tygodniowo. Twoje zapotrzebowanie to około {burned} kcal.', params);
    return t('Jesz średnio {eaten} kcal, a waga stoi. Twoje zapotrzebowanie to około {burned} kcal.', params);
}

function missingText({ missingDiaryDays, missingWeighIns }: Suggestion): string {
    const days = plural(missingDiaryDays, 'dzień', 'dni', 'dni');
    const weighIns = plural(missingWeighIns, 'ważenie', 'ważenia', 'ważeń');
    if (missingDiaryDays > 0 && missingWeighIns > 0) return t('Brakuje jeszcze: pełny dziennik ({days}) i pomiary wagi ({weighIns}).', { days, weighIns });
    if (missingDiaryDays > 0) return t('Brakuje jeszcze: pełny dziennik ({days}).', { days });
    if (missingWeighIns > 0) return t('Brakuje jeszcze: pomiary wagi ({weighIns}).', { weighIns });
    return t('Pomiary wagi muszą obejmować co najmniej dwa tygodnie.');
}

/** A new calorie target worked out from the last four weeks of the diary and weight. Applied only on a tap. */
export function GoalSuggestion({ goal, onSaved }: { goal: DiaryGoal | null; onSaved: (goal: DiaryGoal) => void }) {
    const { user } = useUser();
    const userId = user?.uid ?? '';
    const [hiddenNow, setHiddenNow] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const hidden = hiddenNow || isHidden(userId);
    const wanted = Boolean(userId && goal && !goal.setByTrainer && !hidden);
    const { data } = useSWR<Suggestion>(wanted ? `/api/athlete/nutrition/goal/suggestion?today=${todayISO()}` : null, jsonFetcher);

    if (!wanted || !goal || !data) return null;

    const hide = () => {
        haptic('tap');
        try {
            localStorage.setItem(hideKey(userId), String(Date.now() + HIDE_MS));
        } catch {
            // Private browsing: hidden until the screen is opened again.
        }
        setHiddenNow(true);
    };

    const save = async (next: DiaryGoal, message: string) => {
        setIsSaving(true);
        try {
            const { dailyCalories, dailyProtein, dailyCarbs, dailyFat, direction } = next;
            const response = await apiFetch('/api/athlete/nutrition/goal', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ dailyCalories, dailyProtein, dailyCarbs, dailyFat, direction }),
            });
            if (!response.ok) throw new Error('Request failed');
            const saved = (await response.json()).goal as DiaryGoal | undefined;
            haptic('success');
            toast.success(message);
            onSaved(saved ?? next);
        } catch {
            toast.error(t('Nie udało się zapisać celu. Spróbuj ponownie.'));
        } finally {
            setIsSaving(false);
        }
    };

    const closeButton = (
        <button type="button" onClick={hide} aria-label={t('Ukryj na tydzień')} className="press -mr-1 -mt-1 shrink-0 rounded-md p-1.5 text-muted-foreground">
            <X className="h-4 w-4" />
        </button>
    );

    if (data.status === 'not_enough_data') {
        if (data.diaryDays < MIN_DAYS_TO_HINT) return null;
        return (
            <section className="flex items-start gap-3 border-l-[3px] border-food py-1 pl-4">
                <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-medium leading-tight">{t('Policzymy Twoje prawdziwe zapotrzebowanie')}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{missingText(data)}</p>
                </div>
                {closeButton}
            </section>
        );
    }

    if (data.status === 'needs_direction') {
        return (
            <section className="rounded-2xl bg-card p-4">
                <div className="flex items-start gap-3">
                    <p className="min-w-0 flex-1 text-sm font-semibold">{t('Jaki masz cel? Na tej podstawie dopasujemy kalorie.')}</p>
                    {closeButton}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                    {GOAL_DIRECTIONS.map((option) => (
                        <Button
                            key={option.id}
                            type="button"
                            variant="secondary"
                            size="sm"
                            disabled={isSaving}
                            onClick={() => void save({ ...goal, direction: option.id }, t('Kierunek zapisany.'))}
                        >
                            {option.label}
                        </Button>
                    ))}
                </div>
            </section>
        );
    }

    if (data.status !== 'ready' || !data.suggestedCalories) return null;
    const suggested = data.suggestedCalories;

    return (
        <section className="rounded-2xl bg-card p-4">
            <p className="eyebrow">{t('Propozycja nowego celu')}</p>
            <p className="mt-1.5 flex items-center gap-2 font-display text-2xl font-bold tabular-nums">
                <span className="text-muted-foreground">{formatKcal(goal.dailyCalories)}</span>
                <ArrowRight aria-hidden className="h-4 w-4 text-muted-foreground" />
                <span>{formatKcal(suggested)}</span>
                <span className="text-sm font-medium text-muted-foreground">kcal</span>
            </p>
            <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">{explain(data)}</p>
            <div className="mt-3 flex gap-2">
                <Button
                    type="button"
                    className="flex-1"
                    disabled={isSaving}
                    onClick={() => void save({ ...goal, dailyCalories: suggested, ...macrosForCalories(goal, suggested) }, t('Cel dzienny zapisany.'))}
                >
                    {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                    {t('Zastosuj')}
                </Button>
                <Button type="button" variant="secondary" disabled={isSaving} onClick={hide}>
                    {t('Nie teraz')}
                </Button>
            </div>
        </section>
    );
}
