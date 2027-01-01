import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import useSWR from 'swr';
import { CopyPlus, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

import { apiFetch } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { useFrozenDuringTransition } from '@/lib/page-transition';
import {
    MEAL_TYPES,
    formatKcal,
    mealForNow,
    restoreBody,
    shiftISO,
    sumTotals,
    todayISO,
    weekOf,
    type DiaryDaySummary,
    type DiaryEntry,
    type DiaryGoal,
    type DiaryResponse,
    type MealType,
} from '@/lib/nutrition';
import { plural, t } from '@/i18n';
import { Skeleton } from '@/components/ui/skeleton';
import { AddFoodDialog } from '@/components/nutrition/AddFoodDialog';
import { DayBalance } from '@/components/nutrition/DayBalance';
import { EntrySheet } from '@/components/nutrition/EntrySheet';
import { GoalSheet } from '@/components/nutrition/GoalSheet';
import { GoalSuggestion } from '@/components/nutrition/GoalSuggestion';
import { MealSection } from '@/components/nutrition/MealSection';
import { SaveMealSheet, type MealDraft } from '@/components/nutrition/SaveMealSheet';
import { WeekStrip } from '@/components/nutrition/WeekStrip';
import { TourAnchor } from '@/components/tour/TourAnchor';
import { cn } from '@/lib/utils';
import { AdSlot } from '@/components/ads/AdSlot';
import { LoadError } from '@/components/ui/states';

async function diaryFetcher(url: string): Promise<DiaryResponse> {
    const response = await apiFetch(url);
    if (!response.ok) throw new Error(`Failed to fetch: ${response.statusText}`);
    return response.json();
}

async function summaryFetcher(url: string): Promise<DiaryDaySummary[]> {
    const response = await apiFetch(url);
    if (!response.ok) throw new Error(`Failed to fetch: ${response.statusText}`);
    return (await response.json()).days ?? [];
}

const EMPTY_TOTALS = { calories: 0, protein: 0, carbs: 0, fat: 0 };

/** "Skopiowano: śniadanie (300 kcal)." — one sentence per meal, so every language can inflect the meal name. */
function copiedMealMessage(type: MealType, kcal: string): string {
    switch (type) {
        case 'Breakfast':
            return t('Skopiowano: śniadanie ({kcal} kcal).', { kcal });
        case 'Lunch':
            return t('Skopiowano: obiad ({kcal} kcal).', { kcal });
        case 'Dinner':
            return t('Skopiowano: kolacja ({kcal} kcal).', { kcal });
        case 'Snack':
            return t('Skopiowano: przekąska ({kcal} kcal).', { kcal });
    }
}

export default function NutritionPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    // ?date=YYYY-MM-DD opens a given day (e.g. right after adding a recipe for tomorrow).
    const [date, setDate] = useState(() => {
        const requested = searchParams.get('date');
        return requested && /^\d{4}-\d{2}-\d{2}$/.test(requested) ? requested : todayISO();
    });
    const [dialogOpen, setDialogOpen] = useState(false);
    const [dialogMealType, setDialogMealType] = useState<MealType>('Breakfast');
    const [editing, setEditing] = useState<DiaryEntry | null>(null);
    const [mealDraft, setMealDraft] = useState<MealDraft | null>(null);
    const [goalOpen, setGoalOpen] = useState(false);
    /** Meal being copied from the previous day; 'all' for the whole day. */
    const [copying, setCopying] = useState<MealType | 'all' | null>(null);

    // "+" shortcuts land here with ?add=1 and go straight to adding food.
    useEffect(() => {
        if (searchParams.get('add') !== '1') return;
        setDialogMealType(mealForNow());
        setDialogOpen(true);
        setSearchParams({}, { replace: true });
    }, [searchParams, setSearchParams]);

    // Every write through apiFetch revalidates these reads, so handlers only patch the cache for instant feedback.
    const { data, error, isLoading, mutate } = useSWR<DiaryResponse>(`/api/athlete/nutrition/diary?date=${date}`, diaryFetcher, {
        keepPreviousData: true,
    });
    const previousDate = shiftISO(date, -1);
    const { data: previousDay } = useSWR<DiaryResponse>(`/api/athlete/nutrition/diary?date=${previousDate}`, diaryFetcher);
    const week = useMemo(() => weekOf(date), [date]);
    const { data: weekDays } = useSWR<DiaryDaySummary[]>(`/api/athlete/nutrition/diary/summary?from=${week[0]}&to=${week[6]}`, summaryFetcher, {
        keepPreviousData: true,
    });

    const frozen = useFrozenDuringTransition(useMemo(() => ({ data: data ?? null, isLoading }), [data, isLoading]));
    const diary = frozen.data;
    // The previous day's entries stay on screen (dimmed) until the newly chosen day arrives.
    const showingOtherDay = frozen.isLoading && diary !== null;
    const isToday = date === todayISO();

    const entriesByMeal = useMemo(() => groupByMeal(diary?.entries), [diary]);
    const previousByMeal = useMemo(() => groupByMeal(previousDay?.entries), [previousDay]);

    const totals = diary?.totals ?? EMPTY_TOTALS;
    const goal = diary?.goal ?? null;
    const dayIsEmpty = (diary?.entries.length ?? 0) === 0;
    const previousEntries = previousDay?.entries ?? [];
    // "The day before" in the words the athlete would use for the open day.
    const isDayBeforeToday = date === todayISO(1);
    const copyQuestion = isToday
        ? t('Jesz podobnie jak wczoraj?')
        : isDayBeforeToday
          ? t('Jesz podobnie jak dzisiaj?')
          : t('Jesz podobnie jak dzień wcześniej?');
    const copyLabel = isToday ? t('Jak wczoraj') : isDayBeforeToday ? t('Jak dzisiaj') : t('Jak dzień wcześniej');

    // The open day's own totals are fresher than the weekly summary, which reloads after each write.
    const stripDays = useMemo(() => {
        const others = (weekDays ?? []).filter((day) => day.date !== date);
        return diary && !showingOtherDay && diary.entries.length > 0 ? [...others, { date, ...diary.totals, entries: diary.entries.length }] : others;
    }, [weekDays, diary, date, showingOtherDay]);

    const showGoal = (saved: DiaryGoal) => void mutate((current) => (current ? { ...current, goal: saved } : current), { revalidate: false });

    const openAddDialog = (mealType: MealType) => {
        setDialogMealType(mealType);
        setDialogOpen(true);
    };

    /** Swaps the cached entries (and their totals) without waiting for the server. */
    const patchEntries = (update: (entries: DiaryEntry[]) => DiaryEntry[]) =>
        mutate(
            (current) => {
                if (!current) return current;
                const entries = update(current.entries);
                return { ...current, entries, totals: sumTotals(entries) };
            },
            { revalidate: false }
        );

    const restoreEntry = async (entry: DiaryEntry) => {
        try {
            const response = await apiFetch('/api/athlete/nutrition/diary', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(restoreBody(entry)),
            });
            if (!response.ok) throw new Error('Request failed');
            toast.success(t('Przywrócono „{name}".', { name: entry.name }));
        } catch {
            toast.error(t('Nie udało się przywrócić wpisu.'));
        }
    };

    const handleDelete = async (entry: DiaryEntry) => {
        haptic('impact');
        void patchEntries((entries) => entries.filter((item) => item.id !== entry.id));
        try {
            const response = await apiFetch(`/api/athlete/nutrition/diary/${entry.id}`, { method: 'DELETE' });
            if (!response.ok) throw new Error('Request failed');
            toast(
                (toastItem) => (
                    <span className="flex min-w-0 items-center gap-3">
                        <span className="min-w-0 flex-1 truncate">{t('Usunięto „{name}"', { name: entry.name })}</span>
                        <button
                            type="button"
                            onClick={() => {
                                toast.dismiss(toastItem.id);
                                void restoreEntry(entry);
                            }}
                            className="press -my-1 shrink-0 rounded-lg px-2 py-1 font-semibold text-primary active:bg-secondary"
                        >
                            {t('Cofnij')}
                        </button>
                    </span>
                ),
                { duration: 6000 }
            );
        } catch {
            toast.error(t('Nie udało się usunąć wpisu.'));
            void mutate();
        }
    };

    const handleCopy = async (mealType?: MealType) => {
        if (copying) return;
        setCopying(mealType ?? 'all');
        try {
            const response = await apiFetch('/api/athlete/nutrition/diary/copy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ fromDate: previousDate, toDate: date, mealType }),
            });
            if (!response.ok) throw new Error('Request failed');
            const result = await response.json();
            const copied: DiaryEntry[] = result.entries ?? [];
            void patchEntries((entries) => [...entries, ...copied.filter((entry) => !entries.some((item) => item.id === entry.id))]);
            haptic('success');
            toast.success(
                mealType
                    ? copiedMealMessage(mealType, formatKcal(sumTotals(copied).calories))
                    : t('Skopiowano {entries}.', { entries: plural(copied.length, 'wpis', 'wpisy', 'wpisów') })
            );
        } catch {
            toast.error(t('Nie udało się skopiować. Spróbuj ponownie.'));
        } finally {
            setCopying(null);
        }
    };

    return (
        <div className="page space-y-4">
            <WeekStrip date={date} onChange={setDate} days={stripDays} goal={goal} />

            {frozen.isLoading && !diary ? (
                <>
                    <Skeleton className="h-44 w-full rounded-lg" />
                    <Skeleton className="h-[104px] w-full rounded-lg" />
                    <Skeleton className="h-[104px] w-full rounded-lg" />
                    <Skeleton className="h-[104px] w-full rounded-lg" />
                </>
            ) : error && !diary ? (
                <LoadError title={t('Nie udało się wczytać dzienniczka')} onRetry={() => void mutate()} />
            ) : (
                <div className={cn('space-y-5 transition-opacity duration-200', showingOtherDay && 'pointer-events-none opacity-40')}>
                    <DayBalance totals={totals} goal={goal} onEditGoal={() => setGoalOpen(true)} />
                    {isToday && !showingOtherDay && (
                        <TourAnchor name="nutrition-goal">
                            <GoalSuggestion goal={goal} onSaved={showGoal} />
                        </TourAnchor>
                    )}

                    {dayIsEmpty && previousEntries.length > 1 && !showingOtherDay && (
                        <button
                            type="button"
                            onClick={() => handleCopy()}
                            data-tour="nutrition-copy"
                            disabled={copying !== null}
                            className="press-card flex w-full items-center gap-3 rounded-lg border border-dashed border-foreground/30 px-4 py-3 text-left disabled:opacity-60"
                        >
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md text-volt border border-border">
                                {copying === 'all' ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <CopyPlus className="h-[18px] w-[18px]" />}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold">{copyQuestion}</span>
                                <span className="block truncate text-xs tabular-nums text-muted-foreground">
                                    {t('Skopiuj cały dzień · {entries} · {kcal} kcal', {
                                        entries: plural(previousEntries.length, 'wpis', 'wpisy', 'wpisów'),
                                        kcal: formatKcal(sumTotals(previousEntries).calories),
                                    })}
                                </span>
                            </span>
                        </button>
                    )}

                    {MEAL_TYPES.map((type) => (
                        <MealSection
                            key={type}
                            type={type}
                            entries={entriesByMeal.get(type) ?? []}
                            highlighted={isToday && type === mealForNow()}
                            onAdd={() => openAddDialog(type)}
                            onOpenEntry={setEditing}
                            onSaveMeal={() => setMealDraft({ mealType: type, entries: entriesByMeal.get(type) ?? [] })}
                            previous={showingOtherDay ? undefined : previousByMeal.get(type)}
                            previousLabel={copyLabel}
                            onCopyPrevious={() => handleCopy(type)}
                            isCopying={copying === type}
                        />
                    ))}
                </div>
            )}

            <AdSlot placement="nutrition" />

            <AddFoodDialog
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                date={date}
                defaultMealType={dialogMealType}
                onAdded={(entry) => void patchEntries((entries) => (entries.some((item) => item.id === entry.id) ? entries : [...entries, entry]))}
                goal={goal}
                totals={totals}
            />

            <EntrySheet
                entry={editing}
                onClose={() => setEditing(null)}
                onSaved={(updated) => void patchEntries((entries) => entries.map((item) => (item.id === updated.id ? updated : item)))}
                onDelete={handleDelete}
                goal={goal}
                totals={totals}
            />

            <SaveMealSheet draft={mealDraft} onClose={() => setMealDraft(null)} />

            <GoalSheet
                open={goalOpen}
                onOpenChange={setGoalOpen}
                goal={goal}
                onSaved={showGoal}
            />
        </div>
    );
}

function groupByMeal(entries: DiaryEntry[] | undefined): Map<MealType, DiaryEntry[]> {
    const groups = new Map<MealType, DiaryEntry[]>(MEAL_TYPES.map((type) => [type, []]));
    for (const entry of entries ?? []) groups.get(entry.mealType)?.push(entry);
    return groups;
}
