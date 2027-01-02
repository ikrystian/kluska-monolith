import { BookmarkPlus, CopyPlus, Loader2, Plus } from '@/components/icons';

import { RowChevron } from '@/components/ui/pill';
import { MACROS, MEAL_TYPE_LABELS, formatGrams, formatKcal, formatServingAmount, isServingsUnit, sumTotals, type DiaryEntry, type MealType } from '@/lib/nutrition';
import { formatNumber, plural, pluralForm, t } from '@/i18n';
import { MEAL_TYPE_PHOTOS } from '@/components/nutrition/FoodParts';
import { PHOTO_FOCUS } from '@/lib/photos';
import { cn } from '@/lib/utils';

// Servings are stored under a Polish plural form; show the one that fits the amount (a fraction takes the genitive plural).
const unitLabel = (entry: DiaryEntry) =>
    isServingsUnit(entry.unit) ? pluralForm(Number.isInteger(entry.amount) ? entry.amount : 5, 'porcja', 'porcje', 'porcji') : entry.unit;
const formatAmount = (entry: DiaryEntry) => formatServingAmount(entry) ?? `${formatNumber(entry.amount, { maximumFractionDigits: 2 })} ${unitLabel(entry)}`;
const macroLine = (totals: { protein: number; carbs: number; fat: number }) =>
    MACROS.map((macro) => `${macro.short} ${formatGrams(totals[macro.key])}`).join(' · ');

interface MealSectionProps {
    type: MealType;
    entries: DiaryEntry[];
    /** The meal that fits the current time of day — its "+" is the primary action on the screen. */
    highlighted: boolean;
    onAdd: () => void;
    onOpenEntry: (entry: DiaryEntry) => void;
    /** Saves the meal's entries as one reusable meal. */
    onSaveMeal: () => void;
    /** What this meal looked like the day before; offered as a one-tap copy while the meal is empty. */
    previous?: DiaryEntry[];
    previousLabel: string;
    onCopyPrevious: () => void;
    isCopying: boolean;
}

/**
 * One meal of the day: a photo banner of the meal with its name and calories,
 * what was eaten listed under it, and the way to add more. An empty meal shows
 * its photo faded, so the day fills with colour as it gets logged.
 */
export function MealSection({ type, entries, highlighted, onAdd, onOpenEntry, onSaveMeal, previous, previousLabel, onCopyPrevious, isCopying }: MealSectionProps) {
    const photo = MEAL_TYPE_PHOTOS[type];
    const totals = sumTotals(entries);
    const hasEntries = entries.length > 0;
    const previousTotals = previous && previous.length > 0 ? sumTotals(previous) : null;

    return (
        <section data-tour="nutrition-meal">
            <div className="on-photo relative isolate overflow-hidden rounded-lg bg-neutral-900">
                <img
                    src={photo}
                    alt=""
                    aria-hidden
                    loading="lazy"
                    className={cn('absolute inset-0 -z-10 h-full w-full object-cover transition-[filter,opacity] duration-300', !hasEntries && !highlighted && 'opacity-75 saturate-[0.35]')}
                    style={{ objectPosition: PHOTO_FOCUS[photo] }}
                />
                <span aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-r from-black/85 via-black/55 to-black/15" />
                {hasEntries && <span aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-[3px] bg-food" />}

                <div className="flex min-h-[6.5rem] items-end gap-3 p-3.5">
                    <button type="button" onClick={onAdd} className="min-w-0 flex-1 text-left" aria-label={t('Dodaj do: {meal}', { meal: MEAL_TYPE_LABELS[type] })}>
                        <span className="eyebrow block truncate">
                            {hasEntries
                                ? macroLine({ protein: Math.round(totals.protein), carbs: Math.round(totals.carbs), fat: Math.round(totals.fat) })
                                : highlighted
                                    ? t('Pora na ten posiłek')
                                    : t('Nic jeszcze nie dodano')}
                        </span>
                        <span className="mt-1.5 flex items-baseline gap-2.5">
                            <span className="font-poster truncate text-[2.125rem]">{MEAL_TYPE_LABELS[type]}</span>
                            {hasEntries && (
                                <span className="shrink-0 text-[13px] tabular-nums text-foreground/80">
                                    <span className="num text-[1.5rem] text-foreground">{formatKcal(totals.calories)}</span> kcal
                                </span>
                            )}
                        </span>
                    </button>
                    <button
                        type="button"
                        onClick={onAdd}
                        aria-hidden
                        tabIndex={-1}
                        className={cn(
                            'press grid h-11 w-11 shrink-0 place-items-center rounded-md',
                            highlighted ? 'bg-primary text-primary-foreground' : 'border border-white/30 bg-black/40 text-white backdrop-blur-sm'
                        )}
                    >
                        <Plus className="h-5 w-5" strokeWidth={2.5} />
                    </button>
                </div>
            </div>

            {hasEntries && (
                <ul className="stagger-rise divide-y divide-border border-b border-border">
                    {entries.map((entry) => (
                        <li key={entry.id}>
                            <button
                                type="button"
                                onClick={() => onOpenEntry(entry)}
                                aria-label={t('Edytuj: {name}', { name: entry.name })}
                                className="row-tap flex w-full items-center gap-3 py-3 text-left"
                            >
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[15px] font-semibold">{entry.name}</span>
                                    <span className="mt-0.5 block truncate text-[12px] tabular-nums text-muted-foreground">
                                        {formatAmount(entry)} · {macroLine(entry)}
                                    </span>
                                </span>
                                <span className="shrink-0 text-right">
                                    <span className="num text-[1.5rem]">{formatKcal(entry.calories)}</span>
                                    <span className="ml-1 text-[11px] text-muted-foreground">kcal</span>
                                </span>
                                <RowChevron />
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            {/* A single entry is already one tap away in the add dialog, so only a set is worth naming. */}
            {entries.length > 1 && (
                <button
                    type="button"
                    onClick={onSaveMeal}
                    className="row-tap flex w-full items-center gap-2 border-b border-border py-2.5 text-left text-[13px] font-semibold text-muted-foreground"
                >
                    <BookmarkPlus className="h-4 w-4 shrink-0 text-volt" />
                    {t('Zapisz jako posiłek')}
                </button>
            )}

            {!hasEntries && previous && previousTotals && (
                <button
                    type="button"
                    onClick={onCopyPrevious}
                    disabled={isCopying}
                    className="row-tap flex w-full items-center gap-3 border-b border-border py-3 text-left disabled:opacity-60"
                >
                    <span className="min-w-0 flex-1">
                        <span className="block text-[13px] font-semibold">{previousLabel}</span>
                        <span className="block truncate text-xs tabular-nums text-muted-foreground">
                            {previous.length === 1
                                ? previous[0].name
                                : `${plural(previous.length, 'produkt', 'produkty', 'produktów')}: ${previous.map((entry) => entry.name).join(', ')}`}
                        </span>
                    </span>
                    <span className="shrink-0 text-[13px] font-semibold tabular-nums text-muted-foreground">{formatKcal(previousTotals.calories)} kcal</span>
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border text-volt">
                        {isCopying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CopyPlus className="h-4 w-4" />}
                    </span>
                </button>
            )}
        </section>
    );
}
