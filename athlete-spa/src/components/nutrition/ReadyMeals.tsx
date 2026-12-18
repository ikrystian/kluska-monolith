import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import useSWR from 'swr';
import { BookOpen, Bookmark, ChefHat, Loader2, Plus, Trash2, UserRound } from 'lucide-react';

import toast from 'react-hot-toast';

import { apiFetch } from '@/lib/api-client';
import {
    DISH_CATEGORIES,
    MEAL_TYPE_LABELS,
    isServingsUnit,
    mealWeight,
    recipeHref,
    type DiaryEntry,
    type DishCategory,
    type MealType,
    type ReadyMeal,
} from '@/lib/nutrition';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { FoodList, FoodRow, MacroSummary, SectionLabel, ServingsStepper } from '@/components/nutrition/FoodParts';
import { formatNumber, plural, pluralForm, t } from '@/i18n';
import { cn } from '@/lib/utils';
import { photos, PHOTO_FOCUS } from '@/lib/photos';

/**
 * A photo that sets the mood for a dish category. It shows the kind of food,
 * not the dish itself, so it stays in the card's corner and never claims to be
 * the exact recipe.
 */
const DISH_PHOTO: Partial<Record<DishCategory, string>> = {
    breakfast: photos.mealBreakfast,
    meat: photos.chickenPlate,
    polish: photos.chickenPlate,
    fish: photos.mealDinner,
    pasta: photos.mealPrep,
    salad: photos.bowlBlack,
    vegetarian: photos.bowlBlack,
    snack: photos.mealSnack,
    dessert: photos.mealSnack,
};
export const dishPhoto = (category: DishCategory | undefined) => (category && DISH_PHOTO[category]) || photos.bowlDark;

export const DISH_CATEGORY_LABEL = Object.fromEntries(DISH_CATEGORIES.map((c) => [c.value, c.label])) as Record<DishCategory, string>;

async function mealsFetcher(url: string): Promise<ReadyMeal[]> {
    const response = await apiFetch(url);
    if (!response.ok) throw new Error(`Failed to fetch: ${response.statusText}`);
    const data = await response.json();
    return data.meals ?? [];
}

export function useDebounced<T>(value: T, delay: number): T {
    const [debounced, setDebounced] = useState(value);
    useEffect(() => {
        const timer = setTimeout(() => setDebounced(value), delay);
        return () => clearTimeout(timer);
    }, [value, delay]);
    return debounced;
}

/** Ready-made dishes visible to the athlete, filtered by name and/or category. */
export function useReadyMeals(query: string, category: DishCategory | null = null) {
    const params = new URLSearchParams();
    if (query) params.set('query', query);
    if (category) params.set('category', category);
    return useSWR<ReadyMeal[]>(`/api/athlete/nutrition/meals?${params.toString()}`, mealsFetcher, { keepPreviousData: true });
}

/** Meals the athlete saved from their own diary, newest first. */
export function useMyMeals(enabled = true) {
    const { data, ...rest } = useSWR<ReadyMeal[]>(enabled ? '/api/athlete/nutrition/meals?mine=1' : null, mealsFetcher);
    // A backend that predates saved meals ignores the filter and returns the whole catalogue.
    return { ...rest, data: data?.filter((meal) => meal.mine) };
}

/** What kind of dish it is; the athlete's own meals have no dish category, so they show the meal they were saved from. */
const mealKind = (meal: ReadyMeal) => (meal.mine ? MEAL_TYPE_LABELS[meal.mealType] : DISH_CATEGORY_LABEL[meal.dishCategory] ?? t('Inne'));

function ingredientAmount(amount: number, unit = 'g') {
    if (!isServingsUnit(unit)) return `${Math.round(amount)} ${unit}`;
    return `${formatNumber(amount, { maximumFractionDigits: 2 })} ${pluralForm(Number.isInteger(amount) ? amount : 5, 'porcja', 'porcje', 'porcji')}`;
}

function mealDetail(meal: ReadyMeal) {
    const weight = mealWeight(meal);
    return (
        <>
            {meal.fromTrainer && (
                <span className="font-medium text-primary">
                    <UserRound className="mr-0.5 inline h-3 w-3 align-[-2px]" />
                    {t('Od trenera')} ·{' '}
                </span>
            )}
            {meal.articleId && (
                <span className="font-medium text-food">
                    <ChefHat className="mr-0.5 inline h-3 w-3 align-[-2px]" />
                    {t('Przepis')} ·{' '}
                </span>
            )}
            {meal.mine && (
                <span className="font-medium text-primary">
                    <Bookmark className="mr-0.5 inline h-3 w-3 align-[-2px]" />
                    {t('Mój posiłek')} ·{' '}
                </span>
            )}
            {mealKind(meal)}
            {weight ? ` · ${weight} g` : ''} · {t('B {protein} g', { protein: Math.round(meal.protein) })}
        </>
    );
}

/** `trailing` replaces the chevron, e.g. with a one-tap "add one serving" button. */
export function ReadyMealRow({ meal, onSelect, trailing }: { meal: ReadyMeal; onSelect: (meal: ReadyMeal) => void; trailing?: ReactNode }) {
    return (
        <FoodRow
            title={meal.name}
            detail={mealDetail(meal)}
            calories={meal.calories}
            onClick={() => onSelect(meal)}
            trailing={trailing}
        />
    );
}

/** Horizontal strip of dish cards for the dialog's start screen. */
export function ReadyMealCarousel({ meals, onSelect }: { meals: ReadyMeal[]; onSelect: (meal: ReadyMeal) => void }) {
    return (
        // w-0 + min-w-full keeps the scroll row from widening the dialog to fit every card
        <div className="-mx-5">
            <div className="no-scrollbar flex w-0 min-w-full snap-x gap-2.5 overflow-x-auto px-5 pb-1">
                {meals.map((meal) => (
                    <button
                        key={meal.id}
                        type="button"
                        onClick={() => onSelect(meal)}
                        className="pressable-sm flex w-[9.5rem] shrink-0 snap-start flex-col text-left"
                    >
                        <span className="relative block h-[5.5rem] w-full overflow-hidden rounded-md bg-neutral-900">
                            <img
                                src={dishPhoto(meal.dishCategory)}
                                alt=""
                                aria-hidden
                                loading="lazy"
                                className="h-full w-full object-cover"
                                style={{ objectPosition: PHOTO_FOCUS[dishPhoto(meal.dishCategory)] }}
                            />
                            <span className="font-label absolute left-1.5 top-1.5 max-w-[calc(100%-0.75rem)] truncate rounded-sm bg-black/60 px-1.5 py-0.5 text-[9px] font-bold text-white backdrop-blur-sm">
                                {meal.fromTrainer ? t('Od trenera') : DISH_CATEGORY_LABEL[meal.dishCategory] ?? t('Inne')}
                            </span>
                        </span>
                        <span className="mt-2 line-clamp-2 h-10 overflow-hidden text-sm font-semibold leading-5">{meal.name}</span>
                        <span className="mt-1 text-[11px] text-muted-foreground">
                            <span className="num text-[1.375rem] text-foreground">{Math.round(meal.calories)}</span> kcal
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}

/**
 * Browsable list of ready-made dishes (public catalogue + the trainer's own),
 * narrowed by category chips and by the `query` typed in the dialog's search field.
 */
export function ReadyMealList({
    query = '',
    initialCategory = null,
    onSelect,
    trailing,
}: {
    query?: string;
    initialCategory?: 'mine' | null;
    onSelect: (meal: ReadyMeal) => void;
    trailing?: (meal: ReadyMeal) => ReactNode;
}) {
    const [category, setCategory] = useState<DishCategory | 'mine' | null>(initialCategory);
    const { data: myMeals } = useMyMeals();
    const debouncedQuery = useDebounced(query.trim(), 250);
    const {
        data: found,
        error,
        isLoading,
    } = useReadyMeals(debouncedQuery.length >= 2 ? debouncedQuery : '', category === 'mine' ? null : category);
    const meals = category === 'mine' ? found?.filter((meal) => meal.mine) : found;

    return (
        <div className="space-y-3">
            <div className="-mx-5">
                <div className="no-scrollbar flex w-0 min-w-full gap-1.5 overflow-x-auto px-5 pb-0.5">
                    {[
                        { value: null, label: t('Wszystkie') } as const,
                        ...(category === 'mine' || (myMeals && myMeals.length > 0) ? [{ value: 'mine', label: t('Moje') } as const] : []),
                        ...DISH_CATEGORIES.filter((c) => c.value !== 'other'),
                    ].map((option) => (
                        <button
                            key={option.value ?? 'all'}
                            type="button"
                            onClick={() => setCategory(option.value)}
                            className={cn(
                                'pressable-sm shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                                category === option.value ? 'bg-foreground text-background' : 'bg-secondary/60 text-muted-foreground'
                            )}
                        >
                            {option.label}
                        </button>
                    ))}
                </div>
            </div>

            {isLoading && !meals ? (
                <Skeleton className="h-[244px] w-full rounded-2xl" />
            ) : error && !meals ? (
                <p className="rounded-2xl bg-secondary/40 py-8 text-center text-sm text-muted-foreground">{t('Nie udało się pobrać dań. Spróbuj ponownie.')}</p>
            ) : meals && meals.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-2xl bg-secondary/40 px-4 py-8 text-center text-sm text-muted-foreground">
                    <ChefHat className="h-6 w-6" />
                    {debouncedQuery.length >= 2 ? t('Brak dań pasujących do „{query}".', { query: debouncedQuery }) : t('Brak dań w tej kategorii.')}
                </div>
            ) : (
                <div className="space-y-2">
                    <SectionLabel>
                        {t('{dishes} · na porcję', { dishes: plural(meals?.length ?? 0, 'danie', 'dania', 'dań') })}
                    </SectionLabel>
                    <FoodList>
                        {meals?.map((meal) => (
                            <ReadyMealRow key={meal.id} meal={meal} onSelect={onSelect} trailing={trailing?.(meal)} />
                        ))}
                    </FoodList>
                </div>
            )}
        </div>
    );
}

interface ReadyMealDetailProps {
    meal: ReadyMeal;
    date: string;
    mealType: MealType;
    /** Reports the calories of the chosen portion while it is being adjusted (0 when the view closes). */
    onPreview?: (calories: number) => void;
    onSaved: (entry: DiaryEntry) => void;
    onError: (message: string) => void;
    /** One of the athlete's own meals was deleted. */
    onDeleted: () => void;
}

/** Portion picker + "add to diary" for one ready-made dish. */
export function ReadyMealDetail({ meal, date, mealType, onPreview, onSaved, onError, onDeleted }: ReadyMealDetailProps) {
    const [servings, setServings] = useState(1);
    const [isSaving, setIsSaving] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const saving = useRef(false);
    const weight = mealWeight(meal);
    const recipe = recipeHref(meal);

    const added = {
        calories: Math.round(meal.calories * servings),
        protein: meal.protein * servings,
        carbs: meal.carbs * servings,
        fat: meal.fat * servings,
    };

    useEffect(() => {
        onPreview?.(added.calories);
        return () => onPreview?.(0);
    }, [added.calories, onPreview]);

    const handleSave = async () => {
        if (saving.current) return;
        saving.current = true;
        setIsSaving(true);
        try {
            const response = await apiFetch('/api/athlete/nutrition/diary', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ date, mealType, mealId: meal.id, servings }),
            });
            if (!response.ok) throw new Error('Request failed');
            onSaved((await response.json()).entry);
        } catch {
            saving.current = false;
            onError(t('Nie udało się zapisać wpisu. Spróbuj ponownie.'));
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!confirmDelete) {
            setConfirmDelete(true);
            return;
        }
        setIsDeleting(true);
        try {
            const response = await apiFetch(`/api/athlete/nutrition/meals/${meal.id}`, { method: 'DELETE' });
            if (!response.ok) throw new Error('Request failed');
            toast.success(t('Usunięto „{name}"', { name: meal.name }));
            onDeleted();
        } catch {
            onError(t('Nie udało się usunąć posiłku.'));
            setIsDeleting(false);
        }
    };

    return (
        <div className="flex min-h-full flex-col gap-4">
            <div className="flex items-start gap-3">
                <span className="grid h-14 w-14 shrink-0 place-items-center text-food">
                    <ChefHat className="h-6 w-6" />
                </span>
                <div className="min-w-0 pt-0.5">
                    <p className="text-[17px] font-semibold leading-snug">{meal.name}</p>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">
                        {meal.fromTrainer ? `${t('Od Twojego trenera')} · ` : ''}
                        {mealKind(meal)}
                        {weight ? ` · ${t('porcja ok. {weight} g', { weight })}` : ''}
                    </p>
                </div>
            </div>

            {meal.description && <p className="text-sm text-muted-foreground">{meal.description}</p>}

            <ServingsStepper value={servings} onChange={setServings} detail={weight ? `${Math.round(weight * servings)} g` : undefined} />

            <MacroSummary {...added} />

            {meal.ingredients.length > 0 && (
                <details className="group rounded-2xl bg-secondary/40 px-3 py-2.5">
                    <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-medium">
                        {t('Składniki ({count})', { count: meal.ingredients.length })}
                        <span className="text-muted-foreground transition-transform group-open:rotate-90">›</span>
                    </summary>
                    <ul className="mt-2 space-y-1.5 text-[13px]">
                        {meal.ingredients.map((ingredient, index) => (
                            <li key={index} className="flex justify-between gap-3">
                                <span className="truncate">{ingredient.name}</span>
                                {ingredient.amount != null && (
                                    <span className="shrink-0 tabular-nums text-muted-foreground">
                                        {ingredientAmount(ingredient.amount * servings, ingredient.unit)}
                                    </span>
                                )}
                            </li>
                        ))}
                    </ul>
                </details>
            )}

            {meal.mine && (
                <Button
                    type="button"
                    variant="secondary"
                    className="h-11 w-full text-destructive"
                    onClick={handleDelete}
                    disabled={isSaving || isDeleting}
                >
                    {isDeleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                    {confirmDelete ? t('Na pewno usunąć posiłek?') : t('Usuń z moich posiłków')}
                </Button>
            )}

            <div className="mt-auto space-y-2 pt-1">
                {recipe && (
                    <Button asChild variant="secondary" className="h-12 w-full text-[15px]">
                        <Link to={recipe}>
                            <BookOpen className="mr-2 h-4 w-4" />
                            {t('Przejdź do przepisu')}
                        </Link>
                    </Button>
                )}
                <Button className="h-12 w-full text-[15px]" onClick={handleSave} disabled={isSaving || isDeleting}>
                    {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                    {t('Dodaj · {kcal} kcal', { kcal: added.calories })}
                </Button>
            </div>
        </div>
    );
}
