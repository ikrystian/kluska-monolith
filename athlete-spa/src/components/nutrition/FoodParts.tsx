import type { ReactNode } from 'react';
import { ArrowLeft, Check, ChevronRight, Coffee, Cookie, Loader2, Minus, Moon, Plus, Sun, type LucideIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';

import { MEAL_TYPES, MEAL_TYPE_LABELS, formatGrams, formatKcal, type DiaryGoal, type DiaryTotals, type FoodServing, type MealType } from '@/lib/nutrition';
import { cn } from '@/lib/utils';
import { photos, PHOTO_FOCUS } from '@/lib/photos';
import { formatNumber, pluralForm, t, tx } from '@/i18n';

export const MEAL_TYPE_ICONS: Record<MealType, LucideIcon> = {
    Breakfast: Coffee,
    Lunch: Sun,
    Dinner: Moon,
    Snack: Cookie,
};

/** A real plate for each part of the day, used wherever a meal used to get an icon. */
export const MEAL_TYPE_PHOTOS: Record<MealType, string> = {
    Breakfast: photos.mealBreakfast,
    Lunch: photos.chickenPlate,
    Dinner: photos.mealDinner,
    Snack: photos.mealSnack,
};

/** Square photo of a meal type, for list rows and pickers. */
export function MealPhoto({ type, className, muted }: { type: MealType; className?: string; muted?: boolean }) {
    const src = MEAL_TYPE_PHOTOS[type];
    return (
        <span className={cn('relative block shrink-0 overflow-hidden rounded-md bg-neutral-900', className)}>
            <img
                src={src}
                alt=""
                aria-hidden
                loading="lazy"
                className={cn('h-full w-full object-cover transition-[filter,opacity] duration-300', muted && 'opacity-60 grayscale')}
                style={{ objectPosition: PHOTO_FOCUS[src] }}
            />
        </span>
    );
}

/**
 * Segmented picker for the diary section the food goes to. `compact` drops the
 * icons for a single slim row — used where the picker sits above a long list.
 */
export function MealTypePicker({ value, onChange, compact }: { value: MealType; onChange: (type: MealType) => void; compact?: boolean }) {
    return (
        <div className={cn('grid grid-cols-4', compact ? 'segmented gap-0.5 rounded-md border border-border p-0.5' : 'gap-1.5')} role="radiogroup" aria-label={t('Posiłek')}>
            {MEAL_TYPES.map((type) => {
                const active = value === type;
                return (
                    <button
                        key={type}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => onChange(type)}
                        className={cn(
                            'flex min-w-0 items-center font-semibold transition-colors',
                            compact
                                ? cn('h-8 justify-center px-1 text-[12.5px]', active ? 'bg-foreground text-background' : 'text-muted-foreground')
                                : cn('flex-col gap-1.5 text-[11px]', active ? 'text-foreground' : 'text-muted-foreground')
                        )}
                    >
                        {!compact && (
                            <MealPhoto
                                type={type}
                                muted={!active}
                                className={cn('aspect-square w-full ring-offset-2 ring-offset-background transition-shadow', active && 'ring-2 ring-food')}
                            />
                        )}
                        <span className={cn('truncate', !compact && 'font-label w-full text-center text-[9.5px] font-bold')}>{MEAL_TYPE_LABELS[type]}</span>
                    </button>
                );
            })}
        </div>
    );
}

/**
 * The day's calorie budget on one line: eaten so far, the portion being
 * considered (`pending`) and what would be left — the dialog's live answer to
 * "can I still fit this in?".
 */
export function BudgetLine({ goal, totals, pending = 0 }: { goal?: DiaryGoal | null; totals?: DiaryTotals; pending?: number }) {
    const eaten = totals?.calories ?? 0;
    if (!goal || goal.dailyCalories <= 0) {
        return (
            <p className="text-[13px] tabular-nums text-muted-foreground">
                {t('Dziś')} <span className="font-semibold text-foreground">{formatKcal(eaten)} kcal</span>
                {pending > 0 && <span className="font-semibold text-food"> + {formatKcal(pending)}</span>}
            </p>
        );
    }

    const left = Math.round(goal.dailyCalories - eaten - pending);
    // Past the goal the bar stretches to fit everything, so the portion being added stays visible.
    const scale = Math.max(goal.dailyCalories, eaten + pending);
    const eatenWidth = (eaten / scale) * 100;
    const pendingWidth = (pending / scale) * 100;
    const leftAmount = (children: ReactNode) => <span className={cn('font-semibold', left < 0 ? 'text-destructive' : 'text-foreground')}>{children}</span>;
    return (
        <div className="flex items-center gap-3">
            <div className="flex h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-secondary">
                <div className={cn('h-full transition-[width] duration-300', left < 0 && pending === 0 ? 'bg-destructive' : 'bg-food/50')} style={{ width: `${eatenWidth}%` }} />
                <div className={cn('h-full transition-[width] duration-300', left < 0 ? 'bg-destructive' : 'bg-food')} style={{ width: `${pendingWidth}%` }} />
            </div>
            <p className="shrink-0 text-[13px] tabular-nums text-muted-foreground">
                {left >= 0
                    ? pending > 0
                        ? tx('zostanie <b>{kcal} kcal</b>', { kcal: formatKcal(Math.abs(left)), b: leftAmount })
                        : tx('zostało <b>{kcal} kcal</b>', { kcal: formatKcal(Math.abs(left)), b: leftAmount })
                    : tx('ponad cel o <b>{kcal} kcal</b>', { kcal: formatKcal(Math.abs(left)), b: leftAmount })}
            </p>
        </div>
    );
}

/** "← Title" row for the dialog's sub-views. */
export function SubHeader({ title, onBack, action }: { title: string; onBack: () => void; action?: ReactNode }) {
    return (
        <div className="flex items-center gap-2">
            <button
                type="button"
                onClick={onBack}
                aria-label={t('Wstecz')}
                className="-ml-1.5 grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors active:bg-secondary"
            >
                <ArrowLeft className="h-5 w-5" />
            </button>
            <p className="min-w-0 flex-1 truncate text-[15px] font-semibold">{title}</p>
            {action}
        </div>
    );
}

export function SectionLabel({ children, action }: { children: ReactNode; action?: ReactNode }) {
    return (
        <div className="flex items-center justify-between gap-3">
            <p className="eyebrow uppercase tracking-wide">{children}</p>
            {action}
        </div>
    );
}

/** Calories + macros of what is about to be added. */
export function MacroSummary({ calories, protein, carbs, fat }: { calories: number; protein: number; carbs: number; fat: number }) {
    const items = [
        { label: t('Białko'), value: protein },
        { label: t('Węgle'), value: carbs },
        { label: t('Tłuszcz'), value: fat },
    ];
    return (
        <div className="flex items-stretch gap-3 rounded-2xl bg-secondary/50 p-3">
            <div className="flex min-w-[5.5rem] flex-col justify-center rounded-xl bg-food/15 px-3 py-2">
                <span className="font-display text-3xl font-bold leading-none tabular-nums text-food">{Math.round(calories)}</span>
                <span className="mt-1 text-[11px] font-medium text-muted-foreground">kcal</span>
            </div>
            <div className="grid flex-1 grid-cols-3 gap-2">
                {items.map((item) => (
                    <div key={item.label} className="flex flex-col justify-center">
                        <span className="text-lg font-bold leading-none tabular-nums">
                            {formatGrams(item.value)}
                            <span className="ml-0.5 text-xs font-medium text-muted-foreground">g</span>
                        </span>
                        <span className="mt-1 truncate text-[11px] text-muted-foreground">{item.label}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

/** How the portion compares to the daily goal, with a bar showing today before/after. */
export function GoalImpact({ goal, totals, adding }: { goal?: DiaryGoal | null; totals?: DiaryTotals; adding: number }) {
    if (!goal || goal.dailyCalories <= 0) return null;
    const eaten = totals?.calories ?? 0;
    const remainingAfter = Math.round(goal.dailyCalories - eaten - adding);
    const percent = Math.round((adding / goal.dailyCalories) * 100);
    const eatenWidth = Math.min(100, (eaten / goal.dailyCalories) * 100);
    const addingWidth = Math.max(0, Math.min(100 - eatenWidth, (adding / goal.dailyCalories) * 100));

    return (
        <div className="space-y-2 rounded-2xl border px-3 py-2.5">
            <div className="flex h-2 overflow-hidden rounded-full bg-secondary">
                <div className="h-full bg-food/45" style={{ width: `${eatenWidth}%` }} />
                <div className={cn('h-full transition-[width] duration-300', remainingAfter < 0 ? 'bg-destructive' : 'bg-food')} style={{ width: `${addingWidth}%` }} />
            </div>
            <p className="text-xs text-muted-foreground">
                {tx('<b>{percent}%</b> dziennego celu.', { percent, b: (children) => <span className="font-semibold text-foreground">{children}</span> })}{' '}
                {remainingAfter >= 0
                    ? tx('Zostanie <b>{kcal} kcal</b>.', { kcal: remainingAfter, b: (children) => <span className="font-semibold text-foreground">{children}</span> })
                    : tx('Przekroczysz cel o <b>{kcal} kcal</b>.', { kcal: -remainingAfter, b: (children) => <span className="font-semibold text-destructive">{children}</span> })}
            </p>
        </div>
    );
}

/** Groups food rows into one card with hairlines between them. */
export function FoodList({ children, className }: { children: ReactNode; className?: string }) {
    return <ul className={cn('divide-y divide-border/60 overflow-hidden rounded-lg bg-secondary/40', className)}>{children}</ul>;
}

/** One tappable food/dish row: name, detail line, calories on the right and a trailing action (a chevron by default). Lives inside a `FoodList`. */
export function FoodRow({
    title,
    detail,
    calories,
    onClick,
    trailing,
}: {
    title: string;
    detail: ReactNode;
    calories: number;
    onClick: () => void;
    trailing?: ReactNode;
}) {
    return (
        <li className="flex items-center gap-2 pr-2.5">
            <button type="button" onClick={onClick} className="row-tap flex min-w-0 flex-1 items-center gap-3 py-3 pl-3.5 text-left">
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium leading-5">{title}</span>
                    <span className="block truncate text-xs leading-4 text-muted-foreground">{detail}</span>
                </span>
                <span className="shrink-0 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                    <span className="text-sm font-bold text-foreground">{formatKcal(calories)}</span> kcal
                </span>
            </button>
            {trailing ?? (
                <span className="grid h-9 w-9 shrink-0 place-items-center">
                    <ChevronRight className="h-4 w-4 text-muted-foreground/60" />
                </span>
            )}
        </li>
    );
}

/** The one-tap "log it as it is" button of a row. It logs once: afterwards it stays a tick and is disabled. */
export function QuickAddButton({ label, busy, added, onClick }: { label: string; busy: boolean; added: boolean; onClick: () => void }) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={busy || added}
            aria-label={added ? t('Dodano: {label}', { label }) : label}
            className={cn(
                'grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors',
                added ? 'bg-lime text-lime-foreground' : 'bg-background/70 text-primary active:bg-background'
            )}
        >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : added ? <Check className="h-4 w-4" /> : <Plus className="h-[18px] w-[18px]" />}
        </button>
    );
}

const QUICK_AMOUNTS = [50, 100, 150, 200, 250];

/** Big gram counter: type the weight, nudge it by 10 g or pick a common amount. */
export function GramsStepper({ value, onChange }: { value: string; onChange: (amount: string) => void }) {
    const grams = Number(value.replace(',', '.')) || 0;
    const step = (delta: number) => onChange(String(Math.min(5000, Math.max(5, Math.round((grams + delta) / 5) * 5))));
    return (
        <div className="rounded-2xl bg-secondary/40 p-3">
            <div className="flex items-center gap-3">
                <Button type="button" variant="secondary" size="icon" className="rounded-full bg-background/70" onClick={() => step(-10)} aria-label={t('Mniej')}>
                    <Minus className="h-4 w-4" />
                </Button>
                <label className="flex min-w-0 flex-1 items-baseline justify-center gap-1">
                    <input
                        type="text"
                        inputMode="decimal"
                        maxLength={6}
                        value={value}
                        onChange={(event) => onChange(event.target.value.replace(/[^\d.,]/g, ''))}
                        onFocus={(event) => event.target.select()}
                        aria-label={t('Ilość w gramach')}
                        style={{ width: `${Math.max(2, value.length) + 0.5}ch` }}
                        className="bg-transparent text-center font-display text-4xl font-bold tabular-nums outline-none"
                    />
                    <span className="text-sm font-medium text-muted-foreground">g</span>
                </label>
                <Button type="button" variant="secondary" size="icon" className="rounded-full bg-background/70" onClick={() => step(10)} aria-label={t('Więcej')}>
                    <Plus className="h-4 w-4" />
                </Button>
            </div>
            <div className="mt-3 grid grid-cols-5 gap-1.5">
                {QUICK_AMOUNTS.map((quick) => (
                    <button
                        key={quick}
                        type="button"
                        onClick={() => onChange(String(quick))}
                        className={cn(
                            'pressable-sm rounded-xl py-1.5 text-xs font-semibold transition-colors',
                            grams === quick ? 'bg-foreground text-background' : 'bg-background/60 text-muted-foreground'
                        )}
                    >
                        {quick} g
                    </button>
                ))}
            </div>
        </div>
    );
}

const QUICK_UNITS = [0.5, 1, 2, 3];
/** Most a single entry may weigh — mirrors the diary API. */
const MAX_GRAMS = 5000;

/** Picks how the amount is measured: in grams or in one of the product's household units. */
export function UnitPicker({ servings, value, onChange }: { servings: FoodServing[]; value: number | null; onChange: (index: number | null) => void }) {
    const options = [...servings.map((serving, index) => ({ index: index as number | null, label: serving.label, detail: `${formatNumber(serving.grams)} g` })), { index: null, label: t('gramy'), detail: '' }];
    return (
        <div className="-mx-5 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="radiogroup" aria-label={t('Jednostka')}>
            <div className="flex w-max gap-1.5">
                {options.map((option) => (
                    <button
                        key={option.index ?? 'g'}
                        type="button"
                        role="radio"
                        aria-checked={value === option.index}
                        onClick={() => onChange(option.index)}
                        className={cn(
                            'pressable-sm flex shrink-0 items-baseline gap-1.5 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors',
                            value === option.index ? 'bg-foreground text-background' : 'bg-secondary/60 text-muted-foreground'
                        )}
                    >
                        {option.label}
                        {option.detail && <span className="text-[11px] font-medium opacity-70">{option.detail}</span>}
                    </button>
                ))}
            </div>
        </div>
    );
}

/** Big counter for a household unit (sztuka, szklanka…): half-unit steps, any count up to the weight limit. */
export function UnitStepper({ value, onChange, serving }: { value: string; onChange: (count: string) => void; serving: FoodServing }) {
    const count = Number(value.replace(',', '.')) || 0;
    const maxCount = Math.floor((MAX_GRAMS / serving.grams) * 2) / 2;
    const step = (delta: number) => onChange(String(Math.min(maxCount, Math.max(0.5, Math.round((count + delta) * 2) / 2))));
    return (
        <div className="rounded-2xl bg-secondary/40 p-3">
            <div className="flex items-center gap-3">
                <Button type="button" variant="secondary" size="icon" className="rounded-full bg-background/70" onClick={() => step(-0.5)} disabled={count <= 0.5} aria-label={t('Mniej')}>
                    <Minus className="h-4 w-4" />
                </Button>
                <div className="min-w-0 flex-1 text-center">
                    <input
                        type="text"
                        inputMode="decimal"
                        maxLength={5}
                        value={value}
                        onChange={(event) => onChange(event.target.value.replace(/[^\d.,]/g, ''))}
                        onFocus={(event) => event.target.select()}
                        aria-label={t('Liczba: {unit}', { unit: serving.label })}
                        style={{ width: `${Math.max(2, value.length) + 0.5}ch` }}
                        className="bg-transparent text-center font-display text-4xl font-bold leading-none tabular-nums outline-none"
                    />
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                        {serving.label} · {t('≈ {grams} g', { grams: formatNumber(Math.round(count * serving.grams)) })}
                    </p>
                </div>
                <Button type="button" variant="secondary" size="icon" className="rounded-full bg-background/70" onClick={() => step(0.5)} disabled={count >= maxCount} aria-label={t('Więcej')}>
                    <Plus className="h-4 w-4" />
                </Button>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1.5">
                {QUICK_UNITS.map((quick) => (
                    <button
                        key={quick}
                        type="button"
                        onClick={() => onChange(String(quick))}
                        className={cn(
                            'pressable-sm rounded-xl py-1.5 text-xs font-semibold transition-colors',
                            count === quick ? 'bg-foreground text-background' : 'bg-background/60 text-muted-foreground'
                        )}
                    >
                        {formatNumber(quick)}×
                    </button>
                ))}
            </div>
        </div>
    );
}

const QUICK_SERVINGS = [0.5, 1, 1.5, 2];

export const formatServings = (n: number) => formatNumber(n, { maximumFractionDigits: 2 });

/** Big portion counter with ± in half-serving steps and quick picks. */
export function ServingsStepper({ value, onChange, detail }: { value: number; onChange: (servings: number) => void; detail?: string }) {
    const step = (delta: number) => onChange(Math.min(10, Math.max(0.5, Math.round((value + delta) * 2) / 2)));
    return (
        <div className="rounded-2xl bg-secondary/40 p-3">
            <div className="flex items-center gap-3">
                <Button type="button" variant="secondary" size="icon" className="rounded-full bg-background/70" onClick={() => step(-0.5)} disabled={value <= 0.5} aria-label={t('Mniej')}>
                    <Minus className="h-4 w-4" />
                </Button>
                <div className="min-w-0 flex-1 text-center">
                    <span className="font-display text-4xl font-bold leading-none tabular-nums">{formatServings(value)}</span>
                    <p className="mt-1 text-xs text-muted-foreground">
                        {/* A fractional count (1,5 porcji) always takes the genitive plural. */}
                        {pluralForm(Number.isInteger(value) ? value : 5, 'porcja', 'porcje', 'porcji')}
                        {detail ? ` · ${detail}` : ''}
                    </p>
                </div>
                <Button type="button" variant="secondary" size="icon" className="rounded-full bg-background/70" onClick={() => step(0.5)} disabled={value >= 10} aria-label={t('Więcej')}>
                    <Plus className="h-4 w-4" />
                </Button>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1.5">
                {QUICK_SERVINGS.map((quick) => (
                    <button
                        key={quick}
                        type="button"
                        onClick={() => onChange(quick)}
                        className={cn(
                            'pressable-sm rounded-xl py-1.5 text-xs font-semibold transition-colors',
                            value === quick ? 'bg-foreground text-background' : 'bg-background/60 text-muted-foreground'
                        )}
                    >
                        {formatServings(quick)}×
                    </button>
                ))}
            </div>
        </div>
    );
}
