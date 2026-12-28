import { useEffect, useRef, useState } from 'react';
import { Camera, ImageIcon, Loader2, PencilLine, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import toast from 'react-hot-toast';

import { apiFetch } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { shrinkPhoto } from '@/lib/photo-resize';
import { formatKcal, sumTotals, type DiaryEntry, type MealType } from '@/lib/nutrition';
import { MacroSummary, SectionLabel, ServingsStepper } from '@/components/nutrition/FoodParts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatNumber, getLanguage, t } from '@/i18n';

/** One ingredient as returned by /api/athlete/nutrition/photo: estimated weight, nutrition per 100 g. */
interface PhotoIngredient {
    name: string;
    grams: number;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
}

interface PhotoDish {
    name: string;
    ingredients: PhotoIngredient[];
}

const MAX_GRAMS = 5000;

interface FoodPhotoViewProps {
    date: string;
    mealType: MealType;
    /** Calories of the portion as it stands, for the dialog's budget line. */
    onPreview: (calories: number) => void;
    onSaved: (entry: DiaryEntry) => void;
    onManual: () => void;
}

/** Calories from a photo: pick a shot, let the model estimate the dish, correct it and save it as one entry. */
export function FoodPhotoView({ onManual, ...rest }: FoodPhotoViewProps) {
    const [photo, setPhoto] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const [dish, setDish] = useState<PhotoDish | null>(null);
    const [isAnalyzing, setIsAnalyzing] = useState(false);
    /** `canRetry` — sending the same photo again could work (it can't when there is no food in it). */
    const [error, setError] = useState<{ message: string; canRetry: boolean } | null>(null);
    const cameraInput = useRef<HTMLInputElement>(null);
    const galleryInput = useRef<HTMLInputElement>(null);
    /** Only the latest photo's answer counts; leaving the view makes every pending one stale. */
    const request = useRef(0);

    useEffect(() => {
        if (!photo) return;
        const url = URL.createObjectURL(photo);
        setPreview(url);
        return () => URL.revokeObjectURL(url);
    }, [photo]);

    useEffect(() => () => void (request.current += 1), []);

    const analyze = async (shot: File) => {
        const id = ++request.current;
        const isCurrent = () => request.current === id;
        setDish(null);
        setError(null);
        setIsAnalyzing(true);
        try {
            const body = new FormData();
            body.append('file', shot);
            body.append('language', getLanguage());
            // Only an estimate comes back, so nothing the app has cached goes stale.
            const response = await apiFetch('/api/athlete/nutrition/photo', { method: 'POST', body }, { affects: () => false });
            if (!isCurrent()) return;
            if (!response.ok) {
                setError(
                    response.status === 429
                        ? { message: t('Osiągnięto godzinny limit analiz AI. Spróbuj ponownie później.'), canRetry: false }
                        : { message: t('Nie udało się przeanalizować zdjęcia. Spróbuj ponownie.'), canRetry: true }
                );
                return;
            }
            const data: { dish: PhotoDish | null } = await response.json();
            if (!isCurrent()) return;
            if (!data.dish) {
                setError({ message: t('Nie widać tu jedzenia. Zrób zdjęcie z góry, tak żeby cały talerz był w kadrze.'), canRetry: false });
                return;
            }
            haptic('success');
            setDish(data.dish);
        } catch {
            if (isCurrent()) setError({ message: t('Nie udało się wysłać zdjęcia. Sprawdź połączenie z internetem.'), canRetry: true });
        } finally {
            if (isCurrent()) setIsAnalyzing(false);
        }
    };

    const handlePick = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        // Cleared so that picking the same photo again still fires a change.
        event.target.value = '';
        if (!file) return;

        const id = ++request.current;
        try {
            const shot = await shrinkPhoto(file);
            if (request.current !== id) return;
            setPhoto(shot);
            void analyze(shot);
        } catch {
            if (request.current === id) toast.error(t('Nie udało się odczytać tego zdjęcia. Wybierz inne.'));
        }
    };

    const pickers = (
        <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={photo ? 'secondary' : 'default'} className="w-full" onClick={() => cameraInput.current?.click()}>
                <Camera /> {photo ? t('Zrób nowe') : t('Zrób zdjęcie')}
            </Button>
            <Button type="button" variant="secondary" className="w-full" onClick={() => galleryInput.current?.click()}>
                <ImageIcon /> {photo ? t('Wybierz inne') : t('Z galerii')}
            </Button>
        </div>
    );

    return (
        <div className="flex min-h-full flex-col gap-4">
            {/* `capture` opens the phone camera straight away; the plain input offers the gallery. */}
            <input type="file" ref={cameraInput} accept="image/*" capture="environment" onChange={handlePick} className="hidden" />
            <input type="file" ref={galleryInput} accept="image/*" onChange={handlePick} className="hidden" />

            {dish && preview ? (
                <DishEstimate dish={dish} preview={preview} pickers={pickers} {...rest} />
            ) : (
                <>
                    {preview ? (
                        <div className="relative overflow-hidden rounded-2xl bg-neutral-900">
                            <img src={preview} alt={t('Podgląd zdjęcia')} className="h-[min(44dvh,22rem)] w-full object-cover" />
                            {isAnalyzing && (
                                <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 px-6 text-center text-white">
                                    <Loader2 className="h-8 w-8 animate-spin" />
                                    <p className="font-semibold">{t('Rozpoznaję danie…')}</p>
                                    <p className="text-[13px] opacity-80">{t('To potrwa kilka sekund.')}</p>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="flex flex-col items-center gap-3 rounded-2xl bg-secondary/40 px-5 py-8 text-center">
                            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-food/15 text-food">
                                <Camera className="h-6 w-6" />
                            </span>
                            <div className="space-y-1">
                                <p className="font-semibold">{t('Pokaż, co jesz')}</p>
                                <p className="text-[13px] text-muted-foreground">
                                    {t('Rozpoznamy danie i oszacujemy wagę, kalorie i makro. Najlepiej wychodzi zdjęcie z góry, z całym talerzem w kadrze.')}
                                </p>
                            </div>
                        </div>
                    )}

                    {error && (
                        <div role="alert" className="space-y-2.5 rounded-2xl bg-destructive/10 px-4 py-3 text-center">
                            <p className="text-sm text-destructive">{error.message}</p>
                            <div className="flex flex-wrap justify-center gap-2">
                                {photo && error.canRetry && (
                                    <Button type="button" variant="secondary" size="sm" onClick={() => void analyze(photo)}>
                                        <RotateCcw className="h-4 w-4" />
                                        {t('Spróbuj ponownie')}
                                    </Button>
                                )}
                                <Button type="button" variant="secondary" size="sm" onClick={onManual}>
                                    <PencilLine className="h-4 w-4" />
                                    {t('Wpisz kalorie ręcznie')}
                                </Button>
                            </div>
                        </div>
                    )}

                    {!isAnalyzing && pickers}
                    {!photo && (
                        <p className="text-center text-xs text-muted-foreground">{t('Zdjęcie wysyłamy do analizy przez AI. Nie zapisujemy go w aplikacji.')}</p>
                    )}
                </>
            )}
        </div>
    );
}

/** The estimate, open to corrections: name, weight of every ingredient and how much of it was eaten. */
function DishEstimate({
    dish,
    preview,
    pickers,
    date,
    mealType,
    onPreview,
    onSaved,
}: Omit<FoodPhotoViewProps, 'onManual'> & { dish: PhotoDish; preview: string; pickers: React.ReactNode }) {
    const [name, setName] = useState(dish.name);
    const [items, setItems] = useState(() => dish.ingredients.map((item, id) => ({ ...item, id, weight: String(item.grams) })));
    const [servings, setServings] = useState(1);
    const [isSaving, setIsSaving] = useState(false);
    const saving = useRef(false);

    const eaten = items.map((item) => {
        const grams = Number(item.weight.replace(',', '.')) || 0;
        const factor = grams / 100;
        return { grams, calories: item.calories * factor, protein: item.protein * factor, carbs: item.carbs * factor, fat: item.fat * factor };
    });
    const dishGrams = eaten.reduce((sum, item) => sum + item.grams, 0);
    const grams = Math.round(dishGrams * servings * 10) / 10;
    const whole = sumTotals(eaten);
    const added = {
        calories: Math.round(whole.calories * servings),
        protein: whole.protein * servings,
        carbs: whole.carbs * servings,
        fat: whole.fat * servings,
    };
    const valid = name.trim() !== '' && grams > 0 && grams <= MAX_GRAMS;

    useEffect(() => {
        onPreview(added.calories);
        return () => onPreview(0);
    }, [added.calories, onPreview]);

    const handleSave = async () => {
        if (!valid || saving.current) return;
        saving.current = true;
        setIsSaving(true);
        try {
            const per100 = (value: number) => (value / dishGrams) * 100;
            const response = await apiFetch('/api/athlete/nutrition/diary', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    date,
                    mealType,
                    name: name.trim(),
                    amount: grams,
                    per100: { calories: per100(whole.calories), protein: per100(whole.protein), carbs: per100(whole.carbs), fat: per100(whole.fat) },
                    source: 'manual',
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
        <>
            <div className="flex items-center gap-3">
                <img src={preview} alt={t('Podgląd zdjęcia')} className="h-20 w-20 shrink-0 rounded-2xl bg-neutral-900 object-cover" />
                <div className="min-w-0 flex-1 space-y-1.5">
                    <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} aria-label={t('Nazwa')} placeholder={t('Nazwa')} className="font-semibold" />
                    <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                        <Sparkles className="mt-px h-3.5 w-3.5 shrink-0 text-food" />
                        {t('To szacunek AI. Popraw wagi, jeśli je znasz.')}
                    </p>
                </div>
            </div>

            <MacroSummary {...added} />

            <section className="space-y-2">
                <SectionLabel>{t('Składniki')}</SectionLabel>
                {items.length > 0 ? (
                    <ul className="divide-y divide-border/60 overflow-hidden rounded-lg bg-secondary/40">
                        {items.map((item, index) => (
                            <li key={item.id} className="flex items-center gap-2 py-2 pl-3.5 pr-1.5">
                                <span className="min-w-0 flex-1">
                                    <span className="line-clamp-2 text-sm font-medium leading-5">{item.name}</span>
                                    <span className="block text-xs tabular-nums text-muted-foreground">{formatKcal(eaten[index].calories)} kcal</span>
                                </span>
                                <label className="flex shrink-0 items-baseline gap-1 rounded-xl bg-background/60 px-2.5 py-2">
                                    <input
                                        type="text"
                                        inputMode="decimal"
                                        maxLength={5}
                                        value={item.weight}
                                        onChange={(event) => {
                                            const weight = event.target.value.replace(/[^\d.,]/g, '');
                                            setItems((current) => current.map((row) => (row.id === item.id ? { ...row, weight } : row)));
                                        }}
                                        onFocus={(event) => event.target.select()}
                                        aria-label={t('{name}: waga w gramach', { name: item.name })}
                                        className="w-10 bg-transparent text-right font-display text-lg font-bold leading-none tabular-nums outline-none"
                                    />
                                    <span className="text-xs text-muted-foreground">g</span>
                                </label>
                                <button
                                    type="button"
                                    onClick={() => setItems((current) => current.filter((row) => row.id !== item.id))}
                                    aria-label={t('Usuń składnik: {name}', { name: item.name })}
                                    className="press grid h-10 w-9 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-secondary"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="rounded-lg bg-secondary/40 px-3.5 py-3 text-[13px] text-muted-foreground">{t('Brak składników. Wybierz inne zdjęcie.')}</p>
                )}
            </section>

            <section className="space-y-2">
                <SectionLabel>{t('Ile zjedzone?')}</SectionLabel>
                <ServingsStepper value={servings} onChange={setServings} detail={t('≈ {grams} g', { grams: formatNumber(Math.round(grams)) })} />
            </section>

            {pickers}

            {/* Stays in view under a long ingredient list; covers the sheet's own bottom padding so nothing shows through below it. */}
            <div className="sticky bottom-[calc(-1.25rem-env(safe-area-inset-bottom))] -mx-5 -mb-[calc(1.25rem+env(safe-area-inset-bottom))] mt-auto border-t border-border/50 bg-popover px-5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] pt-3">
                <Button className="h-12 w-full text-[15px]" onClick={handleSave} disabled={!valid || isSaving}>
                    {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                    {t('Dodaj · {kcal} kcal', { kcal: formatKcal(added.calories) })}
                </Button>
            </div>
        </>
    );
}
