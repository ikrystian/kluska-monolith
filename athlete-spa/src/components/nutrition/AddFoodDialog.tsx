import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import useSWR from 'swr';
import { Apple, BookOpen, Check, ChefHat, ChevronDown, ChevronRight, Globe, History, Loader2, PencilLine, Plus, ScanBarcode, Search, Sparkles, X, Zap } from 'lucide-react';
import toast from 'react-hot-toast';

import { apiFetch } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import {
    MACROS,
    formatGrams,
    formatKcal,
    formatServingAmount,
    isServingsUnit,
    servingCount,
    productId,
    recipeHref,
    relogBody,
    type DiaryEntry,
    type DiaryGoal,
    type DiaryTotals,
    type FoodProduct,
    type FoodServing,
    type MealType,
    type ReadyMeal,
    type RecentFood,
} from '@/lib/nutrition';
import { formatNumber, plural, pluralForm, t } from '@/i18n';
import { ReadyMealCarousel, ReadyMealDetail, ReadyMealList, ReadyMealRow, useDebounced, useMyMeals, useReadyMeals } from '@/components/nutrition/ReadyMeals';
import {
    BudgetLine,
    FoodList,
    FoodRow,
    GramsStepper,
    MacroSummary,
    MealTypePicker,
    QuickAddButton,
    SectionLabel,
    SubHeader,
    UnitPicker,
    UnitStepper,
} from '@/components/nutrition/FoodParts';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { photos, PHOTO_FOCUS } from '@/lib/photos';

// html5-qrcode is ~300 kB — only pulled in when the athlete opens the scanner.
const BarcodeScanner = lazy(() =>
    import('@/components/nutrition/BarcodeScanner').then((m) => ({ default: m.BarcodeScanner }))
);

interface AddFoodDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Diary day the entry will be saved to (YYYY-MM-DD). */
    date: string;
    defaultMealType: MealType;
    /** Called with every entry saved while the dialog is open — it stays open so a whole meal can be logged in one go. */
    onAdded: (entry: DiaryEntry) => void;
    /** Daily goal + current totals; when provided, the header shows the budget and what a portion would leave. */
    goal?: DiaryGoal | null;
    totals?: DiaryTotals;
}

/** Full-sheet steps reached from the list; picking a product or a dish opens its portion view on top of any of them. */
type View = 'home' | 'dishes' | 'scan' | 'manual';
type SelectedProduct = FoodProduct & {
    entrySource: 'search' | 'barcode' | 'manual';
    /** Grams of the logged portion a product opened from history starts with. */
    initialAmount?: number;
    /** The household unit that portion was logged in, when it was. */
    initialServing?: FoodServing;
};

const VIEW_TITLES: Record<View, string> = {
    home: t('Dodaj jedzenie'),
    dishes: t('Gotowe dania'),
    scan: t('Skanuj kod kreskowy'),
    manual: t('Szybki wpis'),
};

/** The three other ways in, shown as one row of equal tiles under the search field. */
const SHORTCUTS = [
    { view: 'scan', icon: ScanBarcode, label: t('Skanuj kod'), photo: photos.grocery },
    { view: 'dishes', icon: ChefHat, label: t('Gotowe dania'), photo: photos.bowlDark },
    { view: 'manual', icon: Zap, label: t('Szybki wpis'), photo: photos.mealPrep },
] as const;

/** "Zwykle na …" — one whole label per meal, so every language can inflect the meal name. */
const USUAL_LABELS: Record<MealType, string> = {
    Breakfast: t('Zwykle na śniadanie'),
    Lunch: t('Zwykle na obiad'),
    Dinner: t('Zwykle na kolację'),
    Snack: t('Zwykle na przekąskę'),
};

/**
 * The plain list and the name search keep returning a bare array: their keys
 * already sit in athletes' persisted SWR caches in that shape, and a cached
 * value is rendered before any refetch.
 */
async function recentFetcher(url: string): Promise<RecentFood[]> {
    const response = await apiFetch(url);
    if (!response.ok) throw new Error('Request failed');
    const data = await response.json();
    return Array.isArray(data.foods) ? data.foods : [];
}

interface UsualResponse {
    foods: RecentFood[];
    /** Echo of the `mealType` filter; `null` when the backend predates it and returned the unfiltered list. */
    mealType: MealType | null;
}

/** Foods usually logged at one meal (`?mealType=`) — a key of its own, so its shape is free to differ. */
async function usualFetcher(url: string): Promise<UsualResponse> {
    const response = await apiFetch(url);
    if (!response.ok) throw new Error('Request failed');
    const data = await response.json();
    return { foods: Array.isArray(data.foods) ? data.foods : [], mealType: data.mealType ?? null };
}

/** Cached products only; an older backend without this route simply yields no instant matches. */
async function localProductsFetcher(url: string): Promise<FoodProduct[]> {
    const response = await apiFetch(url);
    if (!response.ok) return [];
    const data = await response.json();
    return data.products ?? [];
}

// Servings are stored under a Polish plural form; show the one that fits the amount (a fraction takes the genitive plural).
const unitLabel = (food: { amount: number; unit: string }) =>
    isServingsUnit(food.unit) ? pluralForm(Number.isInteger(food.amount) ? food.amount : 5, 'porcja', 'porcje', 'porcji') : food.unit;
const formatAmount = (food: { amount: number; unit: string; serving?: FoodServing }) => formatServingAmount(food) ?? `${formatNumber(food.amount)} ${unitLabel(food)}`;
const macroLine = (food: { protein: number; carbs: number; fat: number }) => MACROS.map((macro) => `${macro.short} ${formatGrams(Math.round(food[macro.key]))}`).join(' · ');
const productMacros = (product: FoodProduct) => MACROS.map((macro) => `${macro.short} ${formatGrams(product[macro.key])}`).join(' · ');
const isDish = (food: RecentFood) => food.source === 'meal' || food.source === 'recipe';
const foodKey = (food: { name: string }) => `food:${food.name.toLowerCase()}`;
const mealKey = (meal: ReadyMeal) => `meal:${meal.id}`;
/** Name a product is stored under in the diary (brand appended unless the name already has it). */
const entryName = (product: Pick<FoodProduct, 'name' | 'brand'>) =>
    product.brand && !product.name.toLowerCase().includes(product.brand.toLowerCase()) ? `${product.name} (${product.brand})` : product.name;

/** What has been logged since the dialog opened. */
interface Session {
    count: number;
    calories: number;
}

/** One-tap logging shared by every list: which row is being saved and which were already added (each is added once). */
interface QuickAdd {
    busyKey: string | null;
    added: Set<string>;
    relog: (food: RecentFood) => void;
    addMeal: (meal: ReadyMeal) => void;
}

export function AddFoodDialog({ open, onOpenChange, date, defaultMealType, onAdded, goal, totals }: AddFoodDialogProps) {
    const [view, setView] = useState<View>('home');
    /** The dish list was opened from "Moje posiłki", so it starts narrowed to them. */
    const [dishesMine, setDishesMine] = useState(false);
    const [mealType, setMealType] = useState<MealType>(defaultMealType);
    const [selected, setSelected] = useState<SelectedProduct | null>(null);
    const [selectedMeal, setSelectedMeal] = useState<ReadyMeal | null>(null);
    /** Calories of the portion being adjusted in a detail view — previewed in the header's budget line. */
    const [pending, setPending] = useState(0);

    const [query, setQuery] = useState('');
    const [isSearching, setIsSearching] = useState(false);
    const [results, setResults] = useState<FoodProduct[] | null>(null);
    const [searchedQuery, setSearchedQuery] = useState('');

    const [busyKey, setBusyKey] = useState<string | null>(null);
    const [added, setAdded] = useState<Set<string>>(new Set());
    /** Set synchronously on tap, so a second tap before the next render can't send the same food twice. */
    const claimed = useRef(new Set<string>());
    const [session, setSession] = useState<Session>({ count: 0, calories: 0 });

    // Fresh state on every open, with the meal type the user tapped "+" on
    useEffect(() => {
        if (open) {
            setView('home');
            setMealType(defaultMealType);
            setSelected(null);
            setSelectedMeal(null);
            setPending(0);
            setQuery('');
            setResults(null);
            setSearchedQuery('');
            setAdded(new Set());
            claimed.current.clear();
            setSession({ count: 0, calories: 0 });
        }
    }, [open, defaultMealType]);

    const trimmedQuery = query.trim();
    const debouncedQuery = useDebounced(trimmedQuery, 250);
    const liveQuery = debouncedQuery.length >= 2 ? debouncedQuery : '';
    const searching = trimmedQuery.length >= 2;

    const { data: recent, mutate: mutateRecent } = useSWR<RecentFood[]>(open ? '/api/athlete/nutrition/recent' : null, recentFetcher);
    const { data: usual, mutate: mutateUsual } = useSWR<UsualResponse>(open ? `/api/athlete/nutrition/recent?mealType=${mealType}` : null, usualFetcher, {
        keepPreviousData: true,
    });
    const { data: dishes } = useReadyMeals(open ? liveQuery : '');
    const { data: history } = useSWR<RecentFood[]>(
        open && liveQuery ? `/api/athlete/nutrition/recent?query=${encodeURIComponent(liveQuery)}` : null,
        recentFetcher,
        { keepPreviousData: true }
    );
    const { data: localProducts, isLoading: isLoadingLocal } = useSWR<FoodProduct[]>(
        open && liveQuery ? `/api/athlete/nutrition/search/local?query=${encodeURIComponent(liveQuery)}` : null,
        localProductsFetcher,
        { keepPreviousData: true }
    );

    /** Records a saved entry; `backHome` also returns to the list, ready for the next product. */
    const afterAdd = (entry: DiaryEntry, backHome: boolean) => {
        haptic('success');
        // Whatever the way in, the same food or dish is added once per opening of the dialog.
        const keys = [foodKey(entry), ...(entry.source === 'meal' && entry.productId ? [`meal:${entry.productId}`] : [])];
        keys.forEach((key) => claimed.current.add(key));
        setAdded((current) => new Set([...current, ...keys]));
        setSession((current) => ({ count: current.count + 1, calories: current.calories + entry.calories }));
        onAdded(entry);
        void mutateRecent();
        void mutateUsual();
        if (backHome) {
            setSelected(null);
            setSelectedMeal(null);
            setView('home');
            setQuery('');
            setResults(null);
            setSearchedQuery('');
        }
    };

    const notifyAdded = () => toast(t('Już dodano do dziennika'));

    /** Opens a product's amount picker, unless it was already added in this session. */
    const selectProduct = (product: FoodProduct, entrySource: SelectedProduct['entrySource']) => {
        if (claimed.current.has(foodKey({ name: entryName(product) }))) return notifyAdded();
        setSelected({ ...product, entrySource });
    };

    const selectMeal = (meal: ReadyMeal) => {
        if (claimed.current.has(mealKey(meal))) return notifyAdded();
        setSelectedMeal(meal);
    };

    /** Looks the query up on the web — slower, so it only runs when asked for. */
    const handleWebSearch = async (event?: React.FormEvent) => {
        event?.preventDefault();
        if (view !== 'home' || trimmedQuery.length < 2 || isSearching) return;

        setIsSearching(true);
        setResults(null);
        setSearchedQuery(trimmedQuery);
        try {
            const response = await apiFetch(`/api/athlete/nutrition/search?query=${encodeURIComponent(trimmedQuery)}&mode=web`);
            if (!response.ok) throw new Error('Request failed');
            const data = await response.json();
            setResults(data.products ?? []);
        } catch {
            setSearchedQuery('');
            toast.error(t('Nie udało się wyszukać produktów. Spróbuj ponownie.'));
        } finally {
            setIsSearching(false);
        }
    };

    /** Saves a ready-to-send diary body straight from a list row. */
    const quickPost = async (key: string, body: unknown) => {
        if (busyKey || claimed.current.has(key)) {
            if (added.has(key)) notifyAdded();
            return;
        }
        claimed.current.add(key);
        setBusyKey(key);
        try {
            const response = await apiFetch('/api/athlete/nutrition/diary', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!response.ok) throw new Error('Request failed');
            const data = await response.json();
            setAdded((current) => new Set(current).add(key));
            afterAdd(data.entry, false);
        } catch {
            claimed.current.delete(key);
            toast.error(t('Nie udało się dodać. Spróbuj ponownie.'));
        } finally {
            setBusyKey(null);
        }
    };

    const quick: QuickAdd = {
        busyKey,
        added,
        relog: (food) => void quickPost(foodKey(food), relogBody(food, date, mealType)),
        addMeal: (meal) => void quickPost(mealKey(meal), { date, mealType, mealId: meal.id, servings: 1 }),
    };

    /** Opens a recent product in the amount picker (per-100 g values rebuilt from the logged portion). */
    const openRecent = (food: RecentFood) => {
        // Dishes and quick entries have no per-100 g base to rescale — they repeat as logged.
        if (isDish(food) || food.unit !== 'g') {
            quick.relog(food);
            return;
        }
        const per = (value: number) => Math.round((value / Math.max(food.amount, 0.1)) * 1000) / 10;
        const servings = food.servings ?? [];
        // A unit the product's own list no longer has (or never had) still has to stay selectable
        const known = food.serving ? [food.serving, ...servings.filter((item) => item.label.toLowerCase() !== food.serving?.label.toLowerCase())] : servings;
        setSelected({
            id: food.productId,
            name: food.name,
            calories: per(food.calories),
            protein: per(food.protein),
            carbs: per(food.carbs),
            fat: per(food.fat),
            unit: 'g',
            barcode: food.barcode,
            entrySource: food.source === 'barcode' ? 'barcode' : food.source === 'manual' ? 'manual' : 'search',
            initialAmount: food.amount,
            initialServing: food.serving,
            servings: known,
        });
    };

    const showDishes = (mine: boolean) => {
        setDishesMine(mine);
        setView('dishes');
    };

    const subTitle = selected ? t('Ile zjedzone?') : selectedMeal ? t('Ile porcji?') : VIEW_TITLES[view];
    const goBack = () => {
        if (selected) setSelected(null);
        else if (selectedMeal) setSelectedMeal(null);
        else setView('home');
    };
    const isHome = view === 'home' && !selected && !selectedMeal;
    /** Both lists allow adding several things in a row, so both end with "Gotowe". */
    const isList = (view === 'home' || view === 'dishes') && !selected && !selectedMeal;

    // Web results (once asked for) come first; cached matches that aren't among them follow.
    const webShown = results !== null && searchedQuery === trimmedQuery;
    const cached = liveQuery && trimmedQuery.toLowerCase().includes(liveQuery.toLowerCase()) ? localProducts ?? [] : [];
    const products = webShown ? [...results, ...cached.filter((item) => !results.some((found) => productId(found) === productId(item)))] : cached;
    const historyMatches = (liveQuery && Array.isArray(history) ? history : []).filter((food) => food.name.toLowerCase().includes(trimmedQuery.toLowerCase()));

    // "Usually at this meal" only when the backend really scoped the list to the chosen meal.
    const usualFoods = usual?.mealType === mealType && Array.isArray(usual.foods) ? usual.foods.slice(0, 5) : [];
    // Values restored from the persisted cache are whatever an earlier build stored, hence the shape checks.
    const frequentFoods = Array.isArray(recent) ? recent.filter((food) => !usualFoods.some((item) => foodKey(item) === foodKey(food))) : undefined;

    /** One field for both lists: products and dishes on the start screen, dishes only in the catalogue. */
    const searchField = (
        <form onSubmit={handleWebSearch} className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-muted-foreground" />
            <Input
                placeholder={view === 'dishes' ? t('Szukaj dania, np. pierogi') : t('Szukaj produktu lub dania')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="h-12 rounded-md border-transparent bg-secondary/60 pl-11 pr-11 text-[15px]"
                enterKeyHint="search"
                autoComplete="off"
            />
            {query && (
                <button
                    type="button"
                    onClick={() => {
                        setQuery('');
                        setResults(null);
                    }}
                    aria-label={t('Wyczyść')}
                    className="press absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-muted-foreground active:bg-secondary"
                >
                    <X className="h-4 w-4" />
                </button>
            )}
        </form>
    );

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            {/* The sheet itself doesn't scroll: the budget and the meal picker stay put above the list, "Gotowe" below it. */}
            <DialogContent className="flex h-[92dvh] max-h-[92dvh] flex-col gap-0 overflow-hidden pb-0" onOpenAutoFocus={(event) => event.preventDefault()}>
                <div className="pb-4">
                    <div className="flex min-h-9 items-center pr-10">
                        {isHome ? (
                            <DialogTitle className="text-lg">{VIEW_TITLES.home}</DialogTitle>
                        ) : (
                            <>
                                <DialogTitle className="sr-only">{subTitle}</DialogTitle>
                                <SubHeader title={subTitle} onBack={goBack} />
                            </>
                        )}
                    </div>
                    <div className="mt-1.5">
                        <BudgetLine goal={goal} totals={totals} pending={pending} />
                    </div>
                    <div className="mt-3.5">
                        <MealTypePicker value={mealType} onChange={setMealType} compact />
                    </div>
                </div>

                <div className="-mx-5 min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-0.5">
                    {selected ? (
                        <ProductDetail
                            key={`${productId(selected) ?? ''}-${selected.name}`}
                            product={selected}
                            date={date}
                            mealType={mealType}
                            onPreview={setPending}
                            onSaved={(entry) => afterAdd(entry, true)}
                        />
                    ) : selectedMeal ? (
                        <ReadyMealDetail
                            key={selectedMeal.id}
                            meal={selectedMeal}
                            date={date}
                            mealType={mealType}
                            onPreview={setPending}
                            onSaved={(entry) => afterAdd(entry, true)}
                            onError={(message) => toast.error(message)}
                            onDeleted={() => setSelectedMeal(null)}
                        />
                    ) : view === 'scan' ? (
                        <ScanView onFound={(product) => selectProduct(product, 'barcode')} />
                    ) : view === 'manual' ? (
                        <QuickEntry date={date} mealType={mealType} initialName={trimmedQuery} onPreview={setPending} onSaved={(entry) => afterAdd(entry, true)} />
                    ) : view === 'dishes' ? (
                        <div className="space-y-4">
                            {searchField}
                            <ReadyMealList query={trimmedQuery} initialCategory={dishesMine ? 'mine' : null} onSelect={selectMeal} trailing={(meal) => <MealQuickAdd meal={meal} quick={quick} />} />
                        </div>
                    ) : (
                        <div className="space-y-5">
                            <div className="space-y-2.5">
                                {searchField}

                                {!searching && (
                                    <div className="grid grid-cols-3 gap-2">
                                        {SHORTCUTS.map(({ view: target, icon: Icon, label, photo }) => (
                                            <button
                                                key={target}
                                                type="button"
                                                onClick={() => (target === 'dishes' ? showDishes(false) : setView(target))}
                                                className="on-photo press relative isolate flex h-[5.5rem] min-w-0 flex-col justify-end overflow-hidden rounded-md bg-neutral-900 p-2.5 text-left"
                                            >
                                                <img src={photo} alt="" aria-hidden className="absolute inset-0 -z-10 h-full w-full object-cover" style={{ objectPosition: PHOTO_FOCUS[photo] }} />
                                                <span aria-hidden className="photo-scrim-soft absolute inset-0 -z-10" />
                                                <Icon className="mb-1 h-4 w-4" />
                                                <span className="line-clamp-2 block w-full font-display text-[0.9375rem] font-extrabold uppercase leading-[0.95]">{label}</span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {searching ? (
                                <SearchResults
                                    query={trimmedQuery}
                                    history={historyMatches}
                                    quick={quick}
                                    onOpenRecent={openRecent}
                                    dishes={liveQuery ? dishes : undefined}
                                    products={products}
                                    isLoadingProducts={trimmedQuery !== liveQuery || (isLoadingLocal && !localProducts)}
                                    isSearchingWeb={isSearching}
                                    webSearched={webShown}
                                    onSearchWeb={() => handleWebSearch()}
                                    onSelectProduct={(product) => selectProduct(product, 'search')}
                                    onSelectMeal={selectMeal}
                                    onShowAllDishes={() => showDishes(false)}
                                    onManual={() => setView('manual')}
                                />
                            ) : (
                                <StartScreen
                                    usual={usualFoods}
                                    usualLabel={USUAL_LABELS[mealType]}
                                    frequent={frequentFoods}
                                    quick={quick}
                                    onOpenRecent={openRecent}
                                    mealType={mealType}
                                    onShowDishes={() => showDishes(false)}
                                    onShowMyMeals={() => showDishes(true)}
                                    onSelectMeal={selectMeal}
                                />
                            )}
                        </div>
                    )}
                </div>

                {isList && session.count > 0 && (
                    <div className="-mx-5 border-t border-border/50 px-5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] pt-3">
                        <Button className="h-12 w-full justify-between px-4 text-[15px]" onClick={() => onOpenChange(false)}>
                            <span className="flex min-w-0 items-center gap-2">
                                <Check className="h-4 w-4 shrink-0" />
                                <span className="truncate">{t('Gotowe')}</span>
                            </span>
                            <span className="shrink-0 text-[13px] font-medium tabular-nums opacity-85">
                                {t('{entries} · {kcal} kcal', { entries: plural(session.count, 'wpis', 'wpisy', 'wpisów'), kcal: formatKcal(session.calories) })}
                            </span>
                        </Button>
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
}

/* ───────────────────────── Rows ───────────────────────── */

/** A food from the athlete's own history: tap to adjust the amount, "+" to log it again as it was. */
function RecentRow({ food, quick, onOpen }: { food: RecentFood; quick: QuickAdd; onOpen: (food: RecentFood) => void }) {
    const key = foodKey(food);
    return (
        <FoodRow
            title={food.name}
            detail={`${formatAmount(food)} · ${macroLine(food)}`}
            calories={food.calories}
            onClick={() => onOpen(food)}
            trailing={<QuickAddButton label={t('Dodaj ponownie: {name}', { name: food.name })} busy={quick.busyKey === key} added={quick.added.has(key)} onClick={() => quick.relog(food)} />}
        />
    );
}

/** "+" of a dish row: logs one serving without opening the portion view. A dish made from a recipe also gets a way to the recipe. */
function MealQuickAdd({ meal, quick }: { meal: ReadyMeal; quick: QuickAdd }) {
    const key = mealKey(meal);
    const recipe = recipeHref(meal);
    return (
        <span className="flex shrink-0 items-center gap-1.5">
            {recipe && (
                <Link
                    to={recipe}
                    aria-label={t('Przejdź do przepisu: {name}', { name: meal.name })}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-background/70 text-food active:bg-background"
                >
                    <BookOpen className="h-4 w-4" />
                </Link>
            )}
            <QuickAddButton label={t('Dodaj 1 porcję: {name}', { name: meal.name })} busy={quick.busyKey === key} added={quick.added.has(key)} onClick={() => quick.addMeal(meal)} />
        </span>
    );
}

/* ───────────────────────── Start screen ───────────────────────── */

const FREQUENT_PREVIEW = 6;
const MY_MEALS_PREVIEW = 4;

function StartScreen({
    usual,
    usualLabel,
    frequent,
    quick,
    onOpenRecent,
    mealType,
    onShowDishes,
    onShowMyMeals,
    onSelectMeal,
}: {
    /** What the athlete tends to log at the chosen meal. */
    usual: RecentFood[];
    usualLabel: string;
    /** The rest of the frequently logged foods; `undefined` while loading. */
    frequent: RecentFood[] | undefined;
    quick: QuickAdd;
    onOpenRecent: (food: RecentFood) => void;
    mealType: MealType;
    onShowDishes: () => void;
    onShowMyMeals: () => void;
    onSelectMeal: (meal: ReadyMeal) => void;
}) {
    const [showAll, setShowAll] = useState(false);
    const known = usual.length + (frequent?.length ?? 0);
    // Newcomers have little history to tap, so they get dish ideas instead.
    const { data: popular } = useReadyMeals('');
    const suggestDishes = frequent !== undefined && known < 4 && popular && popular.length > 0;
    const { data: myMeals = [] } = useMyMeals();
    // Meals saved from this part of the day first; each group stays newest-first.
    const sortedMyMeals = [...myMeals.filter((meal) => meal.mealType === mealType), ...myMeals.filter((meal) => meal.mealType !== mealType)];
    const shownFrequent = showAll ? frequent : frequent?.slice(0, FREQUENT_PREVIEW);

    if (frequent === undefined) {
        return <Skeleton className="h-[244px] w-full rounded-2xl" />;
    }

    return (
        <div className="space-y-5">
            {sortedMyMeals.length > 0 && (
                <section className="space-y-2">
                    <SectionLabel
                        action={
                            sortedMyMeals.length > MY_MEALS_PREVIEW && (
                                <button type="button" onClick={onShowMyMeals} className="press flex items-center text-xs font-semibold text-volt">
                                    {t('Wszystkie ({count})', { count: sortedMyMeals.length })} <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                            )
                        }
                    >
                        {t('Moje posiłki')}
                    </SectionLabel>
                    <FoodList>
                        {sortedMyMeals.slice(0, MY_MEALS_PREVIEW).map((meal) => (
                            <ReadyMealRow key={meal.id} meal={meal} onSelect={onSelectMeal} trailing={<MealQuickAdd meal={meal} quick={quick} />} />
                        ))}
                    </FoodList>
                </section>
            )}

            {usual.length > 0 && (
                <section className="space-y-2">
                    <SectionLabel>{usualLabel}</SectionLabel>
                    <FoodList>
                        {usual.map((food) => (
                            <RecentRow key={food.name} food={food} quick={quick} onOpen={onOpenRecent} />
                        ))}
                    </FoodList>
                </section>
            )}

            {frequent.length > 0 && (
                <section className="space-y-2">
                    <SectionLabel>{usual.length > 0 ? t('Inne często dodawane') : t('Często dodawane')}</SectionLabel>
                    <FoodList>
                        {shownFrequent?.map((food) => (
                            <RecentRow key={food.name} food={food} quick={quick} onOpen={onOpenRecent} />
                        ))}
                    </FoodList>
                    {!showAll && frequent.length > FREQUENT_PREVIEW && (
                        <button
                            type="button"
                            onClick={() => setShowAll(true)}
                            className="press flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-[13px] font-semibold text-muted-foreground active:bg-secondary/60"
                        >
                            {t('Pokaż więcej ({count})', { count: frequent.length - FREQUENT_PREVIEW })} <ChevronDown className="h-4 w-4" />
                        </button>
                    )}
                </section>
            )}

            {known === 0 && (
                <div className="flex items-center gap-3 rounded-2xl border border-dashed px-4 py-3.5 text-[13px] text-muted-foreground">
                    <History className="h-5 w-5 shrink-0" />
                    {t('Tu pojawią się produkty, które jesz najczęściej — dodasz je jednym tapnięciem.')}
                </div>
            )}

            {suggestDishes && (
                <section className="space-y-2">
                    <SectionLabel
                        action={
                            <button type="button" onClick={onShowDishes} className="press flex items-center text-xs font-semibold text-volt">
                                {t('Wszystkie')} <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                        }
                    >
                        {t('Gotowe dania')}
                    </SectionLabel>
                    <ReadyMealCarousel meals={pickVaried(popular.filter((meal) => !meal.mine), 10)} onSelect={onSelectMeal} />
                </section>
            )}
        </div>
    );
}

/** One dish per category first, so the strip isn't ten breakfasts in a row. */
function pickVaried(meals: ReadyMeal[], count: number): ReadyMeal[] {
    const seen = new Set<string>();
    const first: ReadyMeal[] = [];
    const rest: ReadyMeal[] = [];
    for (const meal of meals) {
        const key = meal.fromTrainer ? 'trainer' : meal.dishCategory;
        if (!seen.has(key)) {
            seen.add(key);
            first.push(meal);
        } else {
            rest.push(meal);
        }
    }
    const trainerFirst = [...first.filter((m) => m.fromTrainer), ...first.filter((m) => !m.fromTrainer)];
    return [...trainerFirst, ...rest].slice(0, count);
}

/* ───────────────────────── Search results ───────────────────────── */

function SearchResults({
    query,
    history,
    quick,
    onOpenRecent,
    dishes,
    products,
    isLoadingProducts,
    isSearchingWeb,
    webSearched,
    onSearchWeb,
    onSelectProduct,
    onSelectMeal,
    onShowAllDishes,
    onManual,
}: {
    query: string;
    /** Matching foods the athlete has logged before. */
    history: RecentFood[];
    quick: QuickAdd;
    onOpenRecent: (food: RecentFood) => void;
    dishes: ReadyMeal[] | undefined;
    /** Cached matches, plus web results once they were asked for. */
    products: FoodProduct[];
    isLoadingProducts: boolean;
    isSearchingWeb: boolean;
    webSearched: boolean;
    onSearchWeb: () => void;
    onSelectProduct: (product: FoodProduct) => void;
    onSelectMeal: (meal: ReadyMeal) => void;
    onShowAllDishes: () => void;
    onManual: () => void;
}) {
    return (
        <div className="space-y-5">
            {history.length > 0 && (
                <section className="space-y-2">
                    <SectionLabel>{t('Twoje')}</SectionLabel>
                    <FoodList>
                        {history.slice(0, 4).map((food) => (
                            <RecentRow key={food.name} food={food} quick={quick} onOpen={onOpenRecent} />
                        ))}
                    </FoodList>
                </section>
            )}

            {dishes && dishes.length > 0 && (
                <section className="space-y-2">
                    <SectionLabel
                        action={
                            dishes.length > 3 && (
                                <button type="button" onClick={onShowAllDishes} className="press flex items-center text-xs font-semibold text-volt">
                                    {t('Wszystkie ({count})', { count: dishes.length })} <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                            )
                        }
                    >
                        {t('Dania · na porcję')}
                    </SectionLabel>
                    <FoodList>
                        {dishes.slice(0, 3).map((meal) => (
                            <ReadyMealRow key={meal.id} meal={meal} onSelect={onSelectMeal} trailing={<MealQuickAdd meal={meal} quick={quick} />} />
                        ))}
                    </FoodList>
                </section>
            )}

            <section className="space-y-2">
                <SectionLabel>{t('Produkty · na 100 g')}</SectionLabel>

                {products.length > 0 && (
                    <FoodList>
                        {products.map((product, index) => (
                            <FoodRow
                                key={productId(product) ?? index}
                                title={product.name}
                                detail={`${product.brand ? `${product.brand} · ` : ''}${productMacros(product)}`}
                                calories={product.calories}
                                onClick={() => onSelectProduct(product)}
                            />
                        ))}
                    </FoodList>
                )}

                {isSearchingWeb ? (
                    <div className="space-y-2">
                        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
                            <Sparkles className="h-4 w-4 animate-pulse text-volt" />
                            {t('Szukam w internecie…')}
                        </p>
                        <Skeleton className="h-[120px] w-full rounded-2xl" />
                    </div>
                ) : isLoadingProducts && products.length === 0 ? (
                    <Skeleton className="h-[120px] w-full rounded-2xl" />
                ) : webSearched ? (
                    <div className="rounded-2xl bg-secondary/40 px-4 py-4 text-center">
                        <p className="text-[13px] text-muted-foreground">
                            {products.length === 0 ? t('Nie znaleziono produktów dla „{query}".', { query }) : t('Nie ma tu tego, czego szukasz?')}
                        </p>
                        <Button variant="secondary" size="sm" className="mt-2.5" onClick={onManual}>
                            <PencilLine className="mr-1.5 h-4 w-4" />
                            {t('Wpisz kalorie ręcznie')}
                        </Button>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={onSearchWeb}
                        className={cn(
                            'press flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left',
                            products.length === 0 ? 'bg-food/10' : 'border border-dashed border-border'
                        )}
                    >
                        <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl', products.length === 0 ? 'bg-food text-background' : 'bg-secondary text-muted-foreground')}>
                            <Globe className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">
                                {products.length === 0 ? t('Szukaj „{query}" w internecie', { query }) : t('Nie ma na liście? Szukaj w internecie')}
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">{t('Sprawdzimy wartości odżywcze · kilka sekund')}</span>
                        </span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                    </button>
                )}
            </section>
        </div>
    );
}

function ProductThumb({ product, size = 'sm' }: { product: FoodProduct; size?: 'sm' | 'lg' }) {
    const [failed, setFailed] = useState(false);
    const box = size === 'lg' ? 'h-14 w-14 rounded-2xl' : 'h-9 w-9 rounded-xl';
    if (product.imageUrl && !failed) {
        return (
            <img
                src={product.imageUrl}
                alt=""
                loading="lazy"
                onError={() => setFailed(true)}
                className={cn(box, 'shrink-0 bg-white object-contain')}
            />
        );
    }
    return (
        <span className={cn(box, 'grid shrink-0 place-items-center bg-food/15 text-volt')}>
            <Apple className={size === 'lg' ? 'h-6 w-6' : 'h-4 w-4'} />
        </span>
    );
}

/* ───────────────────────── Product amount picker ───────────────────────── */

function ProductDetail({
    product,
    date,
    mealType,
    onPreview,
    onSaved,
}: {
    product: SelectedProduct;
    date: string;
    mealType: MealType;
    onPreview: (calories: number) => void;
    onSaved: (entry: DiaryEntry) => void;
}) {
    const servings = product.servings ?? [];
    // `null` measures in grams; otherwise the index of the household unit. A product opened from history repeats how it was logged.
    const loggedIndex = product.initialServing ? servings.findIndex((item) => item.label.toLowerCase() === product.initialServing?.label.toLowerCase()) : -1;
    const [unitIndex, setUnitIndex] = useState<number | null>(loggedIndex >= 0 ? loggedIndex : servings.length > 0 && product.initialAmount === undefined ? 0 : null);
    const [amount, setAmount] = useState(
        unitIndex === null
            ? String(product.initialAmount ?? 100)
            : product.initialAmount !== undefined
              ? String(servingCount({ amount: product.initialAmount, serving: servings[unitIndex] }))
              : '1'
    );
    const [isSaving, setIsSaving] = useState(false);
    const saving = useRef(false);
    const serving = unitIndex === null ? null : servings[unitIndex];
    const quantity = Number(amount.replace(',', '.')) || 0;
    const grams = Math.round(quantity * (serving?.grams ?? 1) * 10) / 10;
    const factor = grams / 100;
    const added = {
        calories: Math.round(product.calories * factor),
        protein: product.protein * factor,
        carbs: product.carbs * factor,
        fat: product.fat * factor,
    };

    useEffect(() => {
        onPreview(added.calories);
        return () => onPreview(0);
    }, [added.calories, onPreview]);

    /** Switching unit keeps the weight: 150 g becomes 1 sztuka of 150 g, and back. */
    const changeUnit = (index: number | null) => {
        if (index === unitIndex) return;
        if (index === null) {
            setAmount(String(Math.max(1, Math.round(grams))));
        } else {
            const count = Math.round((grams / servings[index].grams) * 2) / 2;
            setAmount(String(count > 0 ? count : 1));
        }
        setUnitIndex(index);
    };

    const handleSave = async () => {
        if (saving.current) return;
        if (!Number.isFinite(grams) || grams <= 0 || grams > 5000) {
            toast.error(serving ? t('Podaj ilość do 5000 g łącznie.') : t('Podaj ilość od 1 do 5000 g.'));
            return;
        }
        const name = entryName(product);

        saving.current = true;
        setIsSaving(true);
        try {
            const response = await apiFetch('/api/athlete/nutrition/diary', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    date,
                    mealType,
                    name,
                    amount: grams,
                    serving: serving ?? undefined,
                    per100: { calories: product.calories, protein: product.protein, carbs: product.carbs, fat: product.fat },
                    productId: productId(product),
                    barcode: product.barcode,
                    source: product.entrySource,
                }),
            });
            if (!response.ok) throw new Error('Request failed');
            onSaved((await response.json()).entry);
        } catch {
            saving.current = false;
            toast.error(t('Nie udało się zapisać wpisu. Spróbuj ponownie.'));
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="flex min-h-full flex-col gap-4">
            <div className="flex items-start gap-3">
                <ProductThumb product={product} size="lg" />
                <div className="min-w-0 pt-0.5">
                    <p className="text-[17px] font-semibold leading-snug">{product.name}</p>
                    <p className="mt-0.5 text-[13px] text-muted-foreground">
                        {product.brand ? `${product.brand} · ` : ''}
                        {Math.round(product.calories)} kcal · {productMacros(product)} / 100 g
                    </p>
                </div>
            </div>

            {servings.length > 0 && <UnitPicker servings={servings} value={unitIndex} onChange={changeUnit} />}

            {serving ? <UnitStepper value={amount} onChange={setAmount} serving={serving} /> : <GramsStepper value={amount} onChange={setAmount} />}

            <MacroSummary {...added} />

            {/* Pushed to the bottom of the sheet, where the thumb already is. */}
            <div className="mt-auto pt-1">
                <Button className="h-12 w-full text-[15px]" onClick={handleSave} disabled={isSaving || grams <= 0}>
                    {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                    {t('Dodaj · {kcal} kcal', { kcal: added.calories })}
                </Button>
            </div>
        </div>
    );
}

/* ───────────────────────── Barcode scanner ───────────────────────── */

function ScanView({ onFound }: { onFound: (product: FoodProduct) => void }) {
    const [isResolving, setIsResolving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [manualCode, setManualCode] = useState('');
    // The camera is closed as soon as a code is read; after a failed lookup the
    // athlete reopens it on purpose, so the same code isn't looked up in a loop.
    const [isScannerOpen, setIsScannerOpen] = useState(true);
    const [pendingCode, setPendingCode] = useState<string | null>(null);

    const resolve = async (code: string) => {
        if (isResolving) return;
        haptic('tap');
        setIsScannerOpen(false);
        setPendingCode(code);
        setIsResolving(true);
        setError(null);
        try {
            const response = await apiFetch(`/api/athlete/nutrition/barcode?code=${encodeURIComponent(code)}`);
            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.product) {
                setError(data.error ?? t('Nie znaleziono produktu dla tego kodu. Spróbuj wyszukać po nazwie.'));
                return;
            }
            onFound(data.product);
        } catch {
            setError(t('Nie udało się rozpoznać kodu. Sprawdź połączenie z internetem.'));
        } finally {
            setIsResolving(false);
        }
    };

    const reopenScanner = () => {
        setError(null);
        setPendingCode(null);
        setIsScannerOpen(true);
    };

    const handleManualSubmit = (event: React.FormEvent) => {
        event.preventDefault();
        if (isResolving) return;
        // Spaces/dashes are common when copying the number from packaging — the API expects bare digits
        const digits = manualCode.replace(/\D/g, '');
        if (digits.length < 8 || digits.length > 14) {
            setError(t('Kod kreskowy składa się z 8–14 cyfr (najczęściej 13). Sprawdź numer pod kodem na opakowaniu.'));
            return;
        }
        void resolve(digits);
    };

    return (
        <div className="space-y-3">
            {isResolving ? (
                <div
                    role="status"
                    aria-live="polite"
                    className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-secondary/40 px-4 py-12 text-center"
                >
                    <div className="relative flex h-14 w-14 items-center justify-center">
                        <Loader2 className="absolute h-14 w-14 animate-spin text-volt/40" strokeWidth={1.5} />
                        <ScanBarcode className="h-6 w-6 text-volt" />
                    </div>
                    <div className="space-y-1">
                        <p className="font-medium">{t('Szukam produktu…')}</p>
                        <p className="text-sm text-muted-foreground">{t('To może chwilę potrwać.')}</p>
                    </div>
                    {pendingCode && <p className="font-mono text-xs tabular-nums text-muted-foreground">{pendingCode}</p>}
                </div>
            ) : isScannerOpen ? (
                <div className="overflow-hidden rounded-2xl">
                    <Suspense
                        fallback={
                            <div className="flex items-center justify-center bg-black py-16">
                                <Loader2 className="h-6 w-6 animate-spin text-white/70" />
                            </div>
                        }
                    >
                        <BarcodeScanner onDetected={resolve} />
                    </Suspense>
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-secondary/40 px-4 py-8 text-center">
                    {pendingCode && <p className="font-mono text-xs tabular-nums text-muted-foreground">{pendingCode}</p>}
                    <Button type="button" variant="outline" onClick={reopenScanner}>
                        <ScanBarcode className="mr-2 h-4 w-4" />
                        {t('Skanuj ponownie')}
                    </Button>
                </div>
            )}

            {isResolving ? null : error ? (
                <p className="rounded-2xl bg-destructive/10 px-3 py-2.5 text-center text-sm text-destructive">{error}</p>
            ) : isScannerOpen ? (
                <p className="text-center text-sm text-muted-foreground">{t('Nakieruj aparat na kod kreskowy lub QR produktu.')}</p>
            ) : null}

            <form onSubmit={handleManualSubmit} className="space-y-2 rounded-2xl bg-secondary/40 p-3">
                <Label htmlFor="manual-barcode" className="text-xs text-muted-foreground">
                    {t('Lub wpisz numer spod kodu')}
                </Label>
                <div className="flex gap-2">
                    <Input
                        id="manual-barcode"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder={t('np. 5901234123457')}
                        maxLength={20}
                        value={manualCode}
                        onChange={(event) => setManualCode(event.target.value)}
                        className="rounded-xl bg-background/60"
                    />
                    <Button type="submit" className="shrink-0" disabled={isResolving || manualCode.replace(/\D/g, '').length < 8}>
                        {isResolving ? <Loader2 className="h-4 w-4 animate-spin" /> : t('Szukaj')}
                    </Button>
                </div>
            </form>
        </div>
    );
}

/* ───────────────────────── Quick entry ───────────────────────── */

const QUICK_KCAL = [100, 200, 300, 500];

/**
 * Calories typed in by hand — a restaurant dish, a label, a rough guess. Only
 * the calories are required; a name, macros and the portion weight are optional.
 */
function QuickEntry({
    date,
    mealType,
    initialName,
    onPreview,
    onSaved,
}: {
    date: string;
    mealType: MealType;
    initialName: string;
    onPreview: (calories: number) => void;
    onSaved: (entry: DiaryEntry) => void;
}) {
    const [name, setName] = useState(initialName);
    const [calories, setCalories] = useState('');
    const [details, setDetails] = useState({ protein: '', carbs: '', fat: '', grams: '' });
    const [isSaving, setIsSaving] = useState(false);
    const saving = useRef(false);

    const num = (value: string) => Number(value.replace(',', '.')) || 0;
    const clean = (value: string) => value.replace(/[^\d.,]/g, '');
    const kcal = Math.round(num(calories));
    const grams = num(details.grams);
    const valid = calories !== '' && kcal >= 0 && kcal <= 10000 && grams <= 5000;

    useEffect(() => {
        onPreview(kcal);
        return () => onPreview(0);
    }, [kcal, onPreview]);

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!valid || saving.current) return;

        saving.current = true;
        setIsSaving(true);
        try {
            const response = await apiFetch('/api/athlete/nutrition/diary', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    date,
                    mealType,
                    entry: {
                        name: name.trim(),
                        calories: kcal,
                        protein: num(details.protein),
                        carbs: num(details.carbs),
                        fat: num(details.fat),
                        ...(grams > 0 ? { amount: grams, unit: 'g' } : { amount: 1, unit: 'porcja' }),
                        source: 'manual',
                    },
                }),
            });
            if (!response.ok) throw new Error('Request failed');
            onSaved((await response.json()).entry);
        } catch {
            saving.current = false;
            toast.error(t('Nie udało się zapisać wpisu. Sprawdź wartości i spróbuj ponownie.'));
        } finally {
            setIsSaving(false);
        }
    };

    const fields = [
        ...MACROS.map((macro) => ({ key: macro.key, label: macro.label, color: macro.color as string | undefined })),
        { key: 'grams' as const, label: t('Waga'), color: undefined },
    ];

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-2xl bg-secondary/40 p-3">
                <label className="flex items-baseline justify-center gap-1.5 py-1">
                    <input
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        autoFocus
                        value={calories}
                        onChange={(event) => setCalories(event.target.value.replace(/\D/g, ''))}
                        placeholder="0"
                        aria-label={t('Kalorie')}
                        style={{ width: `${Math.max(1, calories.length) + 0.5}ch` }}
                        className="bg-transparent text-center font-display text-[3.25rem] font-bold leading-none tabular-nums outline-none placeholder:text-muted-foreground/40"
                    />
                    <span className="text-sm font-medium text-muted-foreground">kcal</span>
                </label>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                    {QUICK_KCAL.map((quick) => (
                        <button
                            key={quick}
                            type="button"
                            onClick={() => setCalories(String(Math.min(10000, kcal + quick)))}
                            className="press rounded-xl bg-background/60 py-1.5 text-xs font-semibold tabular-nums text-muted-foreground"
                        >
                            +{quick}
                        </button>
                    ))}
                </div>
            </div>

            <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
                placeholder={t('Nazwa (opcjonalnie), np. obiad na mieście')}
                aria-label={t('Nazwa')}
                className="h-12 rounded-2xl border-transparent bg-secondary/60 text-[15px]"
            />

            <div>
                <p className="eyebrow mb-1.5">{t('Opcjonalnie · makro i waga porcji (g)')}</p>
                <div className="grid grid-cols-4 gap-2">
                    {fields.map((field) => (
                        <label key={field.key} className="block min-w-0 rounded-xl bg-secondary/60 px-2.5 py-2">
                            <span className="flex items-center gap-1 truncate text-[11px] font-medium text-muted-foreground">
                                {field.color && <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: field.color }} />}
                                {field.label}
                            </span>
                            <input
                                type="text"
                                inputMode="decimal"
                                maxLength={6}
                                value={details[field.key]}
                                onChange={(event) => setDetails((current) => ({ ...current, [field.key]: clean(event.target.value) }))}
                                placeholder="–"
                                aria-label={t('{field} w gramach', { field: field.label })}
                                className="w-full min-w-0 bg-transparent font-display text-xl font-bold tabular-nums outline-none placeholder:text-muted-foreground/40"
                            />
                        </label>
                    ))}
                </div>
            </div>

            <Button type="submit" className="h-12 w-full text-[15px]" disabled={!valid || isSaving}>
                {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                {kcal > 0 ? t('Dodaj · {kcal} kcal', { kcal: formatKcal(kcal) }) : t('Dodaj')}
            </Button>
        </form>
    );
}
