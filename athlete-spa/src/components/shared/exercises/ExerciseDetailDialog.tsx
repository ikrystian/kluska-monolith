'use client';

import { Exercise } from '@/lib/types';
import { resolveMediaUrl } from '@/lib/api-client';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Copy, Dumbbell, Edit, LineChart as ChartIcon, Target } from 'lucide-react';
import { FavoriteButton, exerciseTypeMeta, getMainMuscleNames, isVideoUrl, useCopyExerciseId } from './ExerciseCardParts';
import { t, tv } from '@/i18n';
import { getExerciseDescription, getExerciseInstructions, getExerciseName } from '@/lib/exercise-localization';

interface ExerciseDetailDialogProps {
    exercise: Exercise | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Pokazuje przycisk "Zobacz postęp" w stopce */
    onShowProgress?: (exercise: Exercise) => void;
    /** Pokazuje przycisk "Edytuj" w stopce */
    onEdit?: (exercise: Exercise) => void;
    /** Pokazuje gwiazdkę ulubionych przy nazwie */
    isFavorite?: boolean;
    onToggleFavorite?: (exercise: Exercise) => void;
}

/**
 * Zwraca lokalny URL animacji ćwiczenia (zapisany podczas importu openGym
 * w `setup` jako grupa "Animacja"), gdy istnieje.
 */
function getAnimationUrl(exercise: Exercise | null): string | undefined {
    if (!exercise?.setup) return undefined;
    const item = exercise.setup.find((s) => s.group === 'Animacja' && s.value);
    return item?.value;
}

function getYouTubeEmbedUrl(url: string) {
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/;
    const match = url.match(regExp);
    return match && match[2].length === 11 ? `https://www.youtube.com/embed/${match[2]}` : null;
}

/** Dzieli instrukcje na kroki (po liniach), usuwając numerację/punktory z początku. */
function splitSteps(text: string): string[] {
    return text
        .split(/\r?\n/)
        .map((line) => line.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, '').trim())
        .filter(Boolean);
}

export function ExerciseMedia({ exercise }: { exercise: Exercise }) {
    // Animacja (z importu openGym) ma pierwszeństwo nad obrazkiem w szczegółach.
    const animationUrl = getAnimationUrl(exercise);
    const mediaUrl = resolveMediaUrl(animationUrl || exercise.mediaUrl || exercise.image || '');
    const posterUrl = resolveMediaUrl(exercise.image || exercise.mediaUrl || '');

    if (!mediaUrl) {
        return (
            <div className="flex aspect-video w-full items-center justify-center bg-gradient-to-br from-muted to-secondary">
                <Dumbbell className="h-14 w-14 text-muted-foreground/30" />
            </div>
        );
    }

    if (isVideoUrl(mediaUrl)) {
        const youtubeEmbedUrl = getYouTubeEmbedUrl(mediaUrl);
        return (
            <div className="relative aspect-video w-full bg-black">
                {youtubeEmbedUrl ? (
                    <iframe
                        src={youtubeEmbedUrl}
                        title={exercise.name}
                        className="h-full w-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                    />
                ) : (
                    <video
                        src={mediaUrl}
                        className="h-full w-full object-contain"
                        controls={!animationUrl}
                        autoPlay
                        loop
                        muted
                        playsInline
                        poster={posterUrl || undefined}
                    >
                        <source src={mediaUrl} />
                    </video>
                )}
            </div>
        );
    }

    return (
        <div className="relative aspect-video w-full bg-muted">
            <img src={mediaUrl} alt={exercise.name} className="absolute inset-0 h-full w-full object-contain" />
        </div>
    );
}

export function ExerciseDetailBody({ exercise }: { exercise: Exercise }) {
    const copyId = useCopyExerciseId();
    const mainMuscles = getMainMuscleNames(exercise);
    const secondaryMuscles = exercise.secondaryMuscleGroups?.map((mg) => mg.name) ?? [];
    const setup = exercise.setup?.filter((item) => item.group !== 'Animacja' && item.group && item.value) ?? [];
    const description = getExerciseDescription(exercise);
    const instructions = getExerciseInstructions(exercise) || description;
    const steps = splitSteps(instructions);

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 items-start gap-4">
                {/* Partie mięśniowe */}
                {(mainMuscles.length > 0 || secondaryMuscles.length > 0) && (
                    <section>
                        <div className="space-y-2.5">
                            {mainMuscles.length > 0 && (
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="w-full text-xs text-muted-foreground">{t('Główne')}</span>
                                    {mainMuscles.map((name) => (
                                        <span
                                            key={name}
                                            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
                                        >
                                            <Target className="h-3 w-3" />
                                            {tv(name)}
                                        </span>
                                    ))}
                                </div>
                            )}
                            {secondaryMuscles.length > 0 && (
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="w-full text-xs text-muted-foreground">{t('Pomocnicze')}</span>
                                    {secondaryMuscles.map((name) => (
                                        <span
                                            key={name}
                                            className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground"
                                        >
                                            {tv(name)}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    </section>
                )}

                {/* Konfiguracja (pary group/value z bazy) */}
                {setup.length > 0 && (
                    <section>
                        <dl className="divide-y divide-border/60 overflow-hidden rounded-2xl border bg-card">
                            {setup.map((item, idx) => (
                                <div key={idx} className="flex flex-col gap-0.5 px-4 py-2.5 text-sm">
                                    <dt className="font-medium text-muted-foreground">{tv(item.group)}</dt>
                                    <dd className="min-w-0 whitespace-pre-wrap break-words">{tv(item.value)}</dd>
                                </div>
                            ))}
                        </dl>
                    </section>
                )}
            </div>

            {/* Opis (jeśli inny niż kroki instrukcji) */}
            {description && description !== instructions && (
                <section>
                    <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
                </section>
            )}

            {/* Instrukcje */}
            <section>
                {steps.length > 1 ? (
                    <ol className="space-y-3">
                        {steps.map((step, idx) => (
                            <li key={idx} className="flex gap-3 text-sm leading-relaxed">
                                <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                                    {idx + 1}
                                </span>
                                <span className="pt-0.5">{step}</span>
                            </li>
                        ))}
                    </ol>
                ) : (
                    <p className="whitespace-pre-wrap rounded-2xl bg-muted/60 p-4 text-sm leading-relaxed text-muted-foreground">
                        {instructions || t('Brak instrukcji dla tego ćwiczenia.')}
                    </p>
                )}
            </section>

            {/* ID — do wyszukiwania i przekazywania konkretnego ćwiczenia */}
            <section className="flex items-center gap-2 rounded-2xl border bg-card py-1.5 pl-4 pr-1.5 text-xs">
                {/* i18n-ignore */}
                <span className="font-medium text-muted-foreground">ID</span>
                <code className="min-w-0 flex-1 select-all truncate font-mono">{exercise.id}</code>
                <Button type="button" variant="ghost" size="sm" className="h-8" onClick={() => void copyId(exercise)}>
                    <Copy className="mr-1.5 h-3.5 w-3.5" />
                    {t('Kopiuj')}
                </Button>
            </section>
        </div>
    );
}

export function ExerciseDetailDialog({
    exercise,
    open,
    onOpenChange,
    onShowProgress,
    onEdit,
    isFavorite = false,
    onToggleFavorite,
}: ExerciseDetailDialogProps) {
    if (!exercise) return null;

    const typeMeta = exercise.type ? exerciseTypeMeta[exercise.type] : null;
    const hasActions = !!onShowProgress || !!onEdit;

    const header = (
        <div className="space-y-1.5 px-5 pt-5 text-left">
            {typeMeta && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <typeMeta.icon className="h-3 w-3" />
                    {typeMeta.label}
                </span>
            )}
            <div className="flex items-start justify-between gap-2">
                <SheetTitle className="font-display text-[2rem] font-bold uppercase leading-none">{getExerciseName(exercise)}</SheetTitle>
                {onToggleFavorite && (
                    <FavoriteButton
                        active={isFavorite}
                        onToggle={() => onToggleFavorite(exercise)}
                        className="-mr-2 h-10 w-10"
                        iconClassName="h-5 w-5"
                    />
                )}
            </div>
            <SheetDescription className="sr-only">{t('Szczegółowe informacje o ćwiczeniu')}</SheetDescription>
        </div>
    );

    const actions = hasActions && (
        <div className="flex shrink-0 gap-2 border-t border-border/60 bg-background/90 px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
            {onEdit && (
                <Button variant="outline" className="flex-1" onClick={() => onEdit(exercise)}>
                    <Edit className="mr-2 h-4 w-4" />
                    {t('Edytuj')}
                </Button>
            )}
            {onShowProgress && (
                <Button className="flex-1" onClick={() => onShowProgress(exercise)}>
                    <ChartIcon className="mr-2 h-4 w-4" />
                    {t('Zobacz postęp')}
                </Button>
            )}
        </div>
    );

    const scrollBody = (
        <div className="min-h-0 flex-1 overflow-y-auto">
            <ExerciseMedia exercise={exercise} />
            {header}
            <div className="px-5 pb-6 pt-5">
                <ExerciseDetailBody exercise={exercise} />
            </div>
        </div>
    );

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent side="bottom" className="z-[60] flex flex-col gap-0 overflow-hidden p-0 [&>button]:z-10">
                {scrollBody}
                {actions}
            </SheetContent>
        </Sheet>
    );
}
