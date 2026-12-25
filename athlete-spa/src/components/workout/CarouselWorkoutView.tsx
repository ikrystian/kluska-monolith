'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  type CarouselApi,
} from '@/components/ui/carousel';
import { SetInfoSlide } from './SetInfoSlide';
import { RestTimerSlide } from './RestTimerSlide';
import { WorkoutOverviewSheet } from './WorkoutOverviewSheet';
import { AddExerciseSheet } from './AddExerciseSheet';
import { Button } from '@/components/ui/button';
import { type Exercise, SetType } from '@/lib/types';
import { type ExerciseType } from '@/lib/set-type-config';
import { cn } from '@/lib/utils';
import { haptic } from '@/lib/haptics';
import { dropSetFrom } from '@/lib/set-actions';
import type { WarmupSet } from '@/lib/warmup';
import { isLinkedWithNext, orderedSets, restSecondsOf, supersetLabels } from '@/lib/superset';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Check,
  ListOrdered,
  Layers,
} from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { t } from '@/i18n';

// Form values schema
interface LogFormValues {
  workoutName: string;
  exerciseSeries: {
    exerciseId: string;
    sets: {
      number?: number;
      type: SetType;
      reps: number;
      weight: number;
      restTimeSeconds: number;
      completed?: boolean;
      duration?: number;
      rpe?: number;
      note?: string;
    }[];
    tempo?: string;
    tip?: string;
    supersetId?: string;
  }[];
  level: string;
  durationMinutes?: number;
  startTime?: any;
}

interface SlideData {
  type: 'set-info' | 'rest-timer';
  exerciseIndex: number;
  setIndex: number;
  globalSetIndex: number;
}

export interface CarouselWorkoutViewProps {
  allExercises: Exercise[] | null;
  isLoadingExercises: boolean;
  onSetComplete: (exerciseIndex: number, setIndex: number) => void;
  onAddExercise?: (exerciseId: string, exercise?: Exercise) => void;
  onRemoveExercise?: (exerciseIndex: number) => void;
  /** Joins an exercise with the next one into a superset, or splits them. */
  onToggleSuperset?: (exerciseIndex: number) => void;
  userId?: string | null;
  workoutName?: string;
  onFinishWorkout?: () => void;
  /**
   * A set completed outside the carousel (the widget, a watch): its rest
   * slide comes up, which starts the countdown. Each new nonce jumps once.
   */
  completedElsewhere?: { exerciseIndex: number; setIndex: number; nonce: number } | null;
}

export function CarouselWorkoutView({
  allExercises,
  isLoadingExercises,
  onSetComplete,
  onAddExercise,
  onRemoveExercise,
  onToggleSuperset,
  userId,
  onFinishWorkout,
  completedElsewhere,
}: CarouselWorkoutViewProps) {
  const form = useFormContext<LogFormValues>();
  const [api, setApi] = useState<CarouselApi>();
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [validationSlideIndex, setValidationSlideIndex] = useState<number | null>(null);
  const [overviewSheetOpen, setOverviewSheetOpen] = useState(false);
  const isValidatingRef = useRef(false);
  /** True during a jump that finishes no set: to another set, or past one completed elsewhere. */
  const externalJumpRef = useRef(false);
  const exerciseRailRef = useRef<HTMLDivElement>(null);
  const dotsContainerRef = useRef<HTMLDivElement>(null);

  // Watch exerciseSeries for reactive updates
  const exerciseSeries = useWatch({ control: form.control, name: 'exerciseSeries' }) || [];

  // A set-info slide for each set in the order it is done, and a rest slide
  // where a rest follows. The last one stays also without a rest: it ends the workout.
  const slides = useMemo((): SlideData[] => {
    const order = orderedSets(exerciseSeries);
    return order.flatMap(({ exerciseIndex, setIndex, rest }, globalSetIndex) => {
      const ref = { exerciseIndex, setIndex, globalSetIndex };
      const hasRestSlide =
        globalSetIndex === order.length - 1 ||
        (rest && restSecondsOf(exerciseSeries[exerciseIndex].sets[setIndex]) > 0);
      return [{ type: 'set-info' as const, ...ref }, ...(hasRestSlide ? [{ type: 'rest-timer' as const, ...ref }] : [])];
    });
  }, [exerciseSeries]);
  const labels = useMemo(() => supersetLabels(exerciseSeries), [exerciseSeries]);

  const currentSlide = slides[currentSlideIndex];

  // Helper to fetch exercise definition
  const getCurrentExerciseDetails = useCallback(
    (exerciseIndex: number) => {
      const exerciseId = exerciseSeries[exerciseIndex]?.exerciseId;
      return allExercises?.find((ex) => ex.id === exerciseId);
    },
    [exerciseSeries, allExercises]
  );

  // Current exercise index based on slide
  const currentExerciseIndex = currentSlide?.exerciseIndex ?? 0;
  const currentSetIndex = currentSlide?.setIndex ?? 0;

  // Validation function
  const validateSet = useCallback(
    (exerciseIndex: number, setIndex: number): { valid: boolean; error?: string } => {
      // The current values, not the last render's: the check runs right after an edit.
      const series = form.getValues(`exerciseSeries.${exerciseIndex}`);
      const set = series?.sets[setIndex];
      if (!set) return { valid: false, error: t('Seria nie istnieje') };

      const exerciseId = series.exerciseId;
      const exerciseDetails = allExercises?.find((ex) => ex.id === exerciseId);
      const exerciseType: ExerciseType = exerciseDetails?.type || 'weight';

      if (exerciseType === 'weight') {
        if (!set.reps || set.reps <= 0) {
          return { valid: false, error: t('Uzupełnij liczbę powtórzeń (większą od 0)') };
        }
        if (
          set.weight === undefined ||
          set.weight === null ||
          (set.weight as any) === '' ||
          isNaN(Number(set.weight))
        ) {
          return { valid: false, error: t('Uzupełnij ciężar (0 dla masy ciała)') };
        }
      } else if (exerciseType === 'reps') {
        if (!set.reps || set.reps <= 0) {
          return { valid: false, error: t('Uzupełnij liczbę powtórzeń (większą od 0)') };
        }
      } else if (exerciseType === 'duration') {
        if (!set.duration || set.duration <= 0) {
          return { valid: false, error: t('Uzupełnij czas trwania (większy od 0)') };
        }
      }

      return { valid: true };
    },
    [form, allExercises]
  );

  // Auto-scroll the active exercise chip into view
  useEffect(() => {
    const activeChip = exerciseRailRef.current?.querySelector<HTMLElement>(
      `[data-ex-idx="${currentExerciseIndex}"]`
    );
    activeChip?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [currentExerciseIndex]);

  // Auto-scroll the active dot indicator
  useEffect(() => {
    const el = dotsContainerRef.current?.querySelector<HTMLElement>(
      `[data-idx="${currentSlideIndex}"]`
    );
    el?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [currentSlideIndex]);

  // Handle slide changes & validation snap-back
  useEffect(() => {
    if (!api) return;

    const onSelect = () => {
      if (isValidatingRef.current) return;

      const newIndex = api.selectedScrollSnap();
      const previousIndex = currentSlideIndex;

      // Going on from a set (to its rest, or straight to the next set of a round): validate & complete it
      if (!externalJumpRef.current && previousIndex < slides.length && newIndex < slides.length) {
        const previousSlide = slides[previousIndex];
        const newSlide = slides[newIndex];

        if (
          previousSlide?.type === 'set-info' &&
          newIndex > previousIndex &&
          (newSlide?.type === 'rest-timer' || newIndex === previousIndex + 1)
        ) {
          const validation = validateSet(previousSlide.exerciseIndex, previousSlide.setIndex);

          if (!validation.valid) {
            isValidatingRef.current = true;
            setValidationError(validation.error || t('Uzupełnij wymagane pola'));
            setValidationSlideIndex(previousIndex);

            setTimeout(() => {
              api.scrollTo(previousIndex);
              setTimeout(() => {
                isValidatingRef.current = false;
              }, 300);
            }, 0);
            return;
          }

          setValidationError(null);
          setValidationSlideIndex(null);
          onSetComplete(previousSlide.exerciseIndex, previousSlide.setIndex);
        }
      }

      setCurrentSlideIndex(newIndex);
    };

    api.on('select', onSelect);
    return () => {
      api.off('select', onSelect);
    };
  }, [api, currentSlideIndex, slides, onSetComplete, validateSet]);

  // Embla emits 'select' within scrollTo, so the flag covers exactly this jump.
  useEffect(() => {
    if (!api || !completedElsewhere) return;
    const completed = slides.findIndex(
      (s) =>
        s.type === 'set-info' &&
        s.exerciseIndex === completedElsewhere.exerciseIndex &&
        s.setIndex === completedElsewhere.setIndex
    );
    // Its rest, or the next set of the round when there is none.
    const target = completed + 1;
    if (completed < 0 || target >= slides.length || target === api.selectedScrollSnap()) return;
    externalJumpRef.current = true;
    try {
      api.scrollTo(target);
    } finally {
      externalJumpRef.current = false;
    }
    // Only a new completion jumps, not a later change to the slides.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, completedElsewhere?.nonce]);

  // What comes after a slide, for the rest slide's preview and the button that ends a set
  const getNextSetInfo = useCallback(
    (slideIndex: number) => {
      const slide = slides[slideIndex];
      const next = slides.slice(slideIndex + 1).find((s) => s.type === 'set-info');
      // Last set of workout
      if (!slide || !next) return null;
      const nextSets = exerciseSeries[next.exerciseIndex]?.sets ?? [];
      const nextSet = nextSets[next.setIndex];
      return {
        exerciseName: getCurrentExerciseDetails(next.exerciseIndex)?.name || t('Następne ćwiczenie'),
        setNumber: next.setIndex + 1,
        totalSetsInExercise: nextSets.length,
        isNewExercise: next.exerciseIndex !== slide.exerciseIndex,
        targetWeight: nextSet?.weight,
        targetReps: nextSet?.reps,
        targetDuration: nextSet?.duration,
      };
    },
    [slides, exerciseSeries, getCurrentExerciseDetails]
  );

  /** Goes to a slide without finishing the set on screen, unless it is that of a rest. */
  const goToSlide = useCallback(
    (index: number) => {
      if (!api) return;
      externalJumpRef.current = slides[index]?.type === 'set-info';
      try {
        api.scrollTo(index);
      } finally {
        externalJumpRef.current = false;
      }
    },
    [api, slides]
  );

  // Advance forward with validation
  const handleNavigateNext = useCallback(() => {
    if (!api || currentSlideIndex >= slides.length - 1) return;

    const currentSlideData = slides[currentSlideIndex];

    if (currentSlideData?.type === 'set-info') {
      const validation = validateSet(currentSlideData.exerciseIndex, currentSlideData.setIndex);

      if (!validation.valid) {
        setValidationError(validation.error || t('Uzupełnij wymagane pola'));
        setValidationSlideIndex(currentSlideIndex);
        haptic('warning');
        return;
      }

      setValidationError(null);
      setValidationSlideIndex(null);
      onSetComplete(currentSlideData.exerciseIndex, currentSlideData.setIndex);
    }

    api.scrollNext();
  }, [api, currentSlideIndex, slides, validateSet, onSetComplete]);

  // Jump to specific exercise
  const jumpToExercise = useCallback(
    (targetExIndex: number) => {
      const ex = exerciseSeries[targetExIndex];
      if (!ex) return;

      // Find first incomplete set, or first set
      const incompleteSetIdx = ex.sets.findIndex((s) => !s.completed);
      const targetSetIdx = incompleteSetIdx >= 0 ? incompleteSetIdx : 0;

      const slideIdx = slides.findIndex(
        (s) => s.exerciseIndex === targetExIndex && s.setIndex === targetSetIdx && s.type === 'set-info'
      );

      if (slideIdx >= 0 && api) {
        haptic('tap');
        goToSlide(slideIdx);
      }
    },
    [exerciseSeries, slides, api, goToSlide]
  );

  // Jump directly to a set
  const jumpToSet = useCallback(
    (targetExIndex: number, targetSetIndex: number) => {
      const slideIdx = slides.findIndex(
        (s) => s.exerciseIndex === targetExIndex && s.setIndex === targetSetIndex && s.type === 'set-info'
      );
      if (slideIdx >= 0 && api) {
        haptic('tap');
        goToSlide(slideIdx);
      }
    },
    [slides, api, goToSlide]
  );

  // Timer complete handler
  const handleTimerComplete = useCallback(() => {
    if (api && currentSlideIndex < slides.length - 1) {
      setTimeout(() => {
        api.scrollNext();
      }, 500);
    }
  }, [api, currentSlideIndex, slides.length]);

  // Skip rest timer
  const handleSkip = useCallback(() => {
    if (api && currentSlideIndex < slides.length - 1) {
      api.scrollNext();
    }
  }, [api, currentSlideIndex, slides.length]);

  // Add extra set to exercise
  const handleAddSetToExercise = useCallback(
    (exerciseIndex: number) => {
      const currentSets = form.getValues(`exerciseSeries.${exerciseIndex}.sets`) || [];
      const lastSet = currentSets[currentSets.length - 1];
      const newSet = {
        number: currentSets.length + 1,
        type: lastSet?.type || SetType.WorkingSet,
        reps: lastSet?.reps || 0,
        weight: lastSet?.weight || 0,
        restTimeSeconds: lastSet?.restTimeSeconds ?? 60,
        duration: lastSet?.duration,
        rpe: undefined,
        completed: false,
      };
      form.setValue(`exerciseSeries.${exerciseIndex}.sets`, [...currentSets, newSet]);
      haptic('tap');
      toast({
        title: t('Dodano serię'),
        description: t('Seria {number} została dodana do ćwiczenia.', { number: currentSets.length + 1 }),
      });
    },
    [form]
  );

  // Delete set from exercise
  const handleDeleteSet = useCallback(
    (exerciseIndex: number, setIndex: number) => {
      const currentSets = form.getValues(`exerciseSeries.${exerciseIndex}.sets`) || [];
      if (currentSets.length <= 1) {
        toast({
          title: t('Nie można usunąć'),
          description: t('Ćwiczenie musi mieć przynajmniej jedną serię.'),
          variant: 'destructive',
        });
        return;
      }
      const updated = currentSets
        .filter((_, idx) => idx !== setIndex)
        .map((s, idx) => ({ ...s, number: idx + 1 }));
      form.setValue(`exerciseSeries.${exerciseIndex}.sets`, updated);
      haptic('tap');
      toast({
        title: t('Usunięto serię'),
        description: t('Seria {number} została usunięta.', { number: setIndex + 1 }),
      });
    },
    [form]
  );

  // Insert a set right after `setIndex` (copy / drop set from the set menu)
  const insertSetAfter = useCallback(
    (exerciseIndex: number, setIndex: number, makeSet: (source: any) => any) => {
      const currentSets = form.getValues(`exerciseSeries.${exerciseIndex}.sets`) || [];
      const source = currentSets[setIndex];
      if (!source) return;
      const updated = [...currentSets.slice(0, setIndex + 1), makeSet(source), ...currentSets.slice(setIndex + 1)].map(
        (s, idx) => ({ ...s, number: idx + 1 })
      );
      form.setValue(`exerciseSeries.${exerciseIndex}.sets`, updated);
    },
    [form]
  );

  const handleCopySet = useCallback(
    (exerciseIndex: number, setIndex: number) =>
      insertSetAfter(exerciseIndex, setIndex, (source) => ({ ...source, rpe: undefined, note: undefined, completed: false })),
    [insertSetAfter]
  );

  const handleAddDropSet = useCallback(
    (exerciseIndex: number, setIndex: number) => insertSetAfter(exerciseIndex, setIndex, (source) => dropSetFrom(source)),
    [insertSetAfter]
  );

  /** Set to bring back into view once a change has put the slides in a new order. */
  const revealRef = useRef<{ exerciseIndex: number; setIndex: number } | null>(null);
  const handleAddWarmup = useCallback(
    (exerciseIndex: number, warmup: WarmupSet[]) => {
      const currentSets = form.getValues(`exerciseSeries.${exerciseIndex}.sets`) || [];
      revealRef.current = { exerciseIndex, setIndex: 0 };
      form.setValue(
        `exerciseSeries.${exerciseIndex}.sets`,
        [...warmup, ...currentSets].map((s, idx) => ({ ...s, number: idx + 1 }))
      );
      haptic('tap');
    },
    [form]
  );

  // Update set type
  const handleSetTypeChange = useCallback(
    (exerciseIndex: number, setIndex: number, type: SetType) => {
      // In a superset the type decides when the set is done.
      if (labels[exerciseIndex]) revealRef.current = { exerciseIndex, setIndex };
      form.setValue(`exerciseSeries.${exerciseIndex}.sets.${setIndex}.type`, type);
    },
    [form, labels]
  );

  const handleToggleSuperset = (exerciseIndex: number) => {
    revealRef.current = { exerciseIndex: currentExerciseIndex, setIndex: currentSetIndex };
    onToggleSuperset?.(exerciseIndex);
  };

  // Form field mutators
  const handleStartEditing = useCallback(
    (exerciseIndex: number, setIndex: number) => {
      form.setValue(`exerciseSeries.${exerciseIndex}.sets.${setIndex}.completed`, false);
    },
    [form]
  );

  const handleRepsChange = useCallback(
    (exerciseIndex: number, setIndex: number, value: number) => {
      form.setValue(`exerciseSeries.${exerciseIndex}.sets.${setIndex}.reps`, value);
    },
    [form]
  );

  const handleWeightChange = useCallback(
    (exerciseIndex: number, setIndex: number, value: number) => {
      form.setValue(`exerciseSeries.${exerciseIndex}.sets.${setIndex}.weight`, value);
    },
    [form]
  );

  const handleDurationChange = useCallback(
    (exerciseIndex: number, setIndex: number, value: number) => {
      form.setValue(`exerciseSeries.${exerciseIndex}.sets.${setIndex}.duration`, value);
    },
    [form]
  );

  const handleRpeChange = useCallback(
    (exerciseIndex: number, setIndex: number, value: number | undefined) => {
      form.setValue(`exerciseSeries.${exerciseIndex}.sets.${setIndex}.rpe`, value);
    },
    [form]
  );

  useEffect(() => {
    const reveal = revealRef.current;
    if (!api || !reveal) return;
    revealRef.current = null;
    const target = slides.findIndex(
      (s) => s.type === 'set-info' && s.exerciseIndex === reveal.exerciseIndex && s.setIndex === reveal.setIndex
    );
    if (target < 0) return;
    // Embla has to learn about the new slides first; the jump completes no set.
    api.reInit();
    externalJumpRef.current = true;
    try {
      api.scrollTo(target, true);
    } finally {
      externalJumpRef.current = false;
    }
    setCurrentSlideIndex(target);
  }, [api, slides]);

  if (slides.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-center px-4">
        <p className="text-base font-semibold text-foreground">{t('Brak ćwiczeń w treningu')}</p>
        <p className="text-sm text-muted-foreground mt-1">
          {t('Dodaj ćwiczenie, aby rozpocząć rejestrację serii.')}
        </p>
        {onAddExercise && (
          <div className="mt-4">
            <AddExerciseSheet onAddExercise={onAddExercise} />
          </div>
        )}
      </div>
    );
  }

  // Prepare overview exercises data
  const overviewExercises = exerciseSeries.map((ex, idx) => ({
    exerciseId: ex.exerciseId,
    name: getCurrentExerciseDetails(idx)?.name || t('Ćwiczenie {number}', { number: idx + 1 }),
    sets: ex.sets || [],
    supersetLabel: labels[idx],
    linkedWithNext: isLinkedWithNext(exerciseSeries, idx),
  }));

  const activeExerciseData = exerciseSeries[currentExerciseIndex];

  return (
    <div className="flex flex-col h-full min-h-0 select-none">
      {/* Top Exercise Navigation Rail */}
      <div className="shrink-0 pb-2">
        <div
          ref={exerciseRailRef}
          className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4"
        >
          {exerciseSeries.map((ex, idx) => {
            const exDetails = getCurrentExerciseDetails(idx);
            const isActive = idx === currentExerciseIndex;
            const completedSetsCount = ex.sets.filter((s) => s.completed).length;
            const isCompleted = ex.sets.length > 0 && completedSetsCount === ex.sets.length;

            return (
              <button
                key={ex.exerciseId || idx}
                data-ex-idx={idx}
                type="button"
                onClick={() => jumpToExercise(idx)}
                className={cn(
                  'flex h-8.5 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold tabular-nums transition-all press border',
                  isActive
                    ? 'bg-foreground text-background border-foreground shadow-xs font-bold'
                    : isCompleted
                      ? 'border-volt/40 bg-volt/10 text-volt hover:bg-volt/15'
                      : 'border-border/60 bg-card text-muted-foreground hover:text-foreground'
                )}
              >
                <span className={cn(labels[idx] && !isActive && 'text-primary')}>{labels[idx] ?? `${idx + 1}.`}</span>
                <span className="max-w-[7.5rem] truncate">
                  {exDetails?.name || t('Ćw. {number}', { number: idx + 1 })}
                </span>
                {isCompleted ? (
                  <Check className="h-3 w-3 text-volt stroke-[2.5]" />
                ) : (
                  <span className="opacity-70 text-[11px]">
                    ({completedSetsCount}/{ex.sets.length})
                  </span>
                )}
              </button>
            );
          })}

          {/* Quick Add Exercise button in rail */}
          {onAddExercise && (
            <AddExerciseSheet
              onAddExercise={onAddExercise}
              trigger={
                <button
                  type="button"
                  aria-label={t('Dodaj kolejne ćwiczenie')}
                  className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full border border-dashed border-border/80 bg-secondary/50 text-muted-foreground hover:text-foreground transition-colors press"
                >
                  <Plus className="h-4 w-4" />
                </button>
              }
            />
          )}
        </div>
      </div>

      {/* Main Carousel viewport */}
      <div className="flex-1 min-h-0 overflow-hidden relative">
        <Carousel
          setApi={setApi}
          opts={{
            align: 'center',
            loop: false,
            slidesToScroll: 1,
            containScroll: false,
          }}
          className="w-full h-full"
        >
          <CarouselContent className="h-full -ml-2.5">
            {slides.map((slide, index) => {
              const exerciseDetails = getCurrentExerciseDetails(slide.exerciseIndex);
              const exerciseData = exerciseSeries[slide.exerciseIndex];
              const setData = exerciseData?.sets[slide.setIndex];
              const isActive = currentSlideIndex === index;

              if (!setData || !exerciseData) return null;

              if (slide.type === 'set-info') {
                const showError = validationSlideIndex === index ? validationError : null;

                return (
                  <CarouselItem
                    key={`set-${slide.exerciseIndex}-${slide.setIndex}`}
                    className="h-full basis-[92%] sm:basis-[88%] pl-2.5"
                  >
                    <div
                      className={cn(
                        'h-full transition-all duration-300',
                        isActive ? 'scale-100 opacity-100' : 'scale-[0.96] opacity-35'
                      )}
                    >
                      <SetInfoSlide
                        exerciseName={
                          exerciseDetails?.name ||
                          (isLoadingExercises ? t('Ładowanie...') : t('Ćwiczenie'))
                        }
                        exerciseDetails={exerciseDetails}
                        setIndex={slide.setIndex}
                        setTypes={exerciseData.sets.map((set) => set.type)}
                        totalSets={exerciseData.sets.length}
                        setType={setData.type}
                        targetReps={setData.reps}
                        targetWeight={setData.weight}
                        targetDuration={setData.duration}
                        actualReps={setData.reps}
                        actualWeight={setData.weight}
                        actualDuration={setData.duration}
                        rpe={setData.rpe}
                        tempo={exerciseData.tempo}
                        tip={exerciseData.tip}
                        onRepsChange={(val) =>
                          handleRepsChange(slide.exerciseIndex, slide.setIndex, val)
                        }
                        onWeightChange={(val) =>
                          handleWeightChange(slide.exerciseIndex, slide.setIndex, val)
                        }
                        onDurationChange={(val) =>
                          handleDurationChange(slide.exerciseIndex, slide.setIndex, val)
                        }
                        onRpeChange={(val) =>
                          handleRpeChange(slide.exerciseIndex, slide.setIndex, val)
                        }
                        onSetTypeChange={(val) =>
                          handleSetTypeChange(slide.exerciseIndex, slide.setIndex, val)
                        }
                        onDeleteSet={() => handleDeleteSet(slide.exerciseIndex, slide.setIndex)}
                        canDeleteSet={exerciseData.sets.length > 1}
                        onCopySet={() => handleCopySet(slide.exerciseIndex, slide.setIndex)}
                        onAddDropSet={() => handleAddDropSet(slide.exerciseIndex, slide.setIndex)}
                        onAddWarmup={(sets) => handleAddWarmup(slide.exerciseIndex, sets)}
                        exerciseSets={exerciseData.sets}
                        supersetLabel={labels[slide.exerciseIndex]}
                        nextLabel={
                          slides[index + 1]?.type === 'set-info'
                            ? getNextSetInfo(index)?.exerciseName ?? null
                            : null
                        }
                        note={setData.note}
                        onNoteChange={(value) =>
                          form.setValue(`exerciseSeries.${slide.exerciseIndex}.sets.${slide.setIndex}.note`, value || undefined)
                        }
                        restSeconds={setData.restTimeSeconds || 0}
                        onRestChange={(value) =>
                          form.setValue(`exerciseSeries.${slide.exerciseIndex}.sets.${slide.setIndex}.restTimeSeconds`, value)
                        }
                        onAddSet={() => handleAddSetToExercise(slide.exerciseIndex)}
                        userId={userId}
                        isCompleted={setData.completed}
                        validationError={showError}
                        onStartEditing={() =>
                          handleStartEditing(slide.exerciseIndex, slide.setIndex)
                        }
                        onConfirm={handleNavigateNext}
                      />
                    </div>
                  </CarouselItem>
                );
              }

              // Rest timer slide
              return (
                <CarouselItem
                  key={`rest-${slide.exerciseIndex}-${slide.setIndex}`}
                  className="h-full basis-[92%] sm:basis-[88%] pl-2.5"
                >
                  <div
                    className={cn(
                      'h-full transition-all duration-300',
                      isActive ? 'scale-100 opacity-100' : 'scale-[0.96] opacity-35'
                    )}
                  >
                    <RestTimerSlide
                      restTimeSeconds={setData.restTimeSeconds ?? 60}
                      nextSetInfo={getNextSetInfo(index)}
                      isActive={currentSlideIndex === index}
                      onComplete={handleTimerComplete}
                      onSkip={handleSkip}
                      onFinishWorkout={onFinishWorkout}
                    />
                  </div>
                </CarouselItem>
              );
            })}
          </CarouselContent>
        </Carousel>
      </div>

      {/* Docked Bottom Controls: Thumb reach */}
      <div className="shrink-0 pt-2 pb-1">
        <div className="flex items-center justify-between gap-2">
          {/* Previous Slide Button */}
          <Button
            type="button"
            variant="secondary"
            size="icon"
            disabled={!api || currentSlideIndex === 0}
            onClick={() => {
              haptic('tap');
              api?.scrollPrev();
            }}
            aria-label={t('Poprzedni slajd')}
            className="h-11 w-11 shrink-0 rounded-2xl shadow-xs"
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>

          {/* Quick Jump & Overview Drawer Trigger */}
          <button
            type="button"
            onClick={() => {
              haptic('tap');
              setOverviewSheetOpen(true);
            }}
            className="flex-1 h-11 flex items-center justify-center gap-2 px-3 rounded-2xl bg-secondary/70 hover:bg-secondary border border-border/50 text-foreground transition-all press-card"
          >
            <ListOrdered className="h-4 w-4 text-primary shrink-0" />
            <span className="text-xs font-bold truncate tabular-nums">
              {currentSlide?.type === 'rest-timer'
                ? t('Przerwa')
                : t('Ćw. {exercise}/{exercises} · S. {set}/{sets}', {
                    exercise: currentExerciseIndex + 1,
                    exercises: exerciseSeries.length,
                    set: currentSetIndex + 1,
                    sets: activeExerciseData?.sets.length || 0,
                  })}
            </span>
            <span className="text-[11px] text-muted-foreground font-medium hidden sm:inline">
              {t('· Przegląd')}
            </span>
          </button>

          {/* Next Slide Button */}
          <Button
            type="button"
            variant="secondary"
            size="icon"
            disabled={!api || currentSlideIndex >= slides.length - 1}
            onClick={() => {
              haptic('tap');
              handleNavigateNext();
            }}
            aria-label={t('Następny slajd')}
            className="h-11 w-11 shrink-0 rounded-2xl shadow-xs"
          >
            <ChevronRight className="h-5 w-5" />
          </Button>
        </div>

        {/* Compact slide dots strip */}
        <div
          ref={dotsContainerRef}
          className="flex items-center justify-center gap-1 mt-2 overflow-x-auto no-scrollbar py-0.5"
        >
          {slides.map((slide, index) => {
            const exData = exerciseSeries[slide.exerciseIndex];
            const setData = exData?.sets[slide.setIndex];
            const isDone = slide.type === 'set-info' && setData?.completed;

            return (
              <button
                key={index}
                data-idx={index}
                type="button"
                onClick={() => {
                  haptic('tap');
                  goToSlide(index);
                }}
                className={cn(
                  'h-1 rounded-full shrink-0 transition-all duration-200',
                  index === currentSlideIndex
                    ? 'w-6 bg-primary'
                    : isDone
                      ? 'w-1.5 bg-volt'
                      : slide.type === 'set-info'
                        ? 'w-1.5 bg-muted-foreground/40'
                        : 'w-1 bg-muted/70'
                )}
                aria-label={t('Przejdź do slajdu {number}', { number: index + 1 })}
              />
            );
          })}
        </div>
      </div>

      {/* Workout Overview Sheet */}
      <WorkoutOverviewSheet
        open={overviewSheetOpen}
        onOpenChange={setOverviewSheetOpen}
        exercises={overviewExercises}
        currentExerciseIndex={currentExerciseIndex}
        currentSetIndex={currentSetIndex}
        onJumpToSet={jumpToSet}
        onAddExercise={onAddExercise}
        onRemoveExercise={onRemoveExercise}
        onToggleSuperset={onToggleSuperset && handleToggleSuperset}
        onFinishWorkout={onFinishWorkout}
      />
    </div>
  );
}
