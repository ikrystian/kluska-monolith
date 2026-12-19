'use client';

import { apiFetch } from '@/lib/api-client';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useForm, useFieldArray, FormProvider, useFormContext } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PlusCircle, Trash2, Copy, Save, Loader2, Dumbbell, ArrowLeft, ArrowRight, Play, Calendar, ChevronRight, ChevronDown, LayoutList, GalleryHorizontal, RotateCcw, Check, CheckCircle2, Timer, AlertCircle, Minus, Plus, X, Camera, Image as ImageIcon, Footprints, BookOpen, House } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';

import { Button } from '@/components/ui/button';
import { FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import {
  type TrainingPlan,
  type Workout,
  type Exercise,
  type WorkoutLog,
  type UserProfile,
  SetType,
  TrainingLevel,
  type ExerciseSeries,
  type WorkoutSet,
  type DayPlan,
  type PlanDayRef,
  type RunningProgram
} from '@/lib/types';
import { StartRunDialog } from '@/components/running/StartRunDialog';
import { IntervalsSection } from '@/components/intervals/IntervalsSection';
import { intervalRepeatPath } from '@/lib/intervals/session-log';
import { intervalFormula } from '@/lib/intervals/timeline';
import { useCollection, useUser, useDoc, useCreateDoc, useDeleteDoc, useUpdateDoc } from '@/lib/db-hooks';
import { useActiveWorkout } from '@/hooks/useActiveWorkout';
import { useExerciseHistory } from '@/hooks/useExerciseHistory';
import { noteExercises, useExercisesByIds } from '@/hooks/useExercisesByIds';
import { useRestTimer } from '@/hooks/useRestTimer';
import { useWakeLock } from '@/hooks/useWakeLock';
import { useWorkoutGym } from '@/hooks/useWorkoutGym';
import { DetectedGym } from '@/components/workout/DetectedGym';
import { PlanImageBanner, PlanImageThumb } from '@/components/workout/PlanImage';
import { useLiveWidget } from '@/hooks/useLiveWidget';
import { useWidgetCommands } from '@/hooks/useWidgetCommands';
import {
  WIDGET_COMMAND_COMPLETE_SET,
  WIDGET_COMMAND_EXTEND_REST,
  WIDGET_COMMAND_SKIP_REST,
  WIDGET_REST_EXTENSION_SECONDS,
} from '@/lib/live-widget';
import { haptic } from '@/lib/haptics';
import { prepareWorkoutNotification } from '@/lib/workout-notification';
import { isSpotifyWidgetEnabled } from '@/lib/app-permissions';
import { PlateCalculator } from '@/components/workout/PlateCalculator';
import { rpeToRir } from '@/components/workout/RpeSelector';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ExerciseHistoryBadge } from '@/components/workout/ExerciseProgressIndicator';
import { SpotifyWidget } from '@/components/workout/SpotifyWidget';
import { AddExerciseSheet } from '@/components/workout/AddExerciseSheet';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { EmptyState } from '@/components/ui/section';
import { MuscleRecovery } from '@/components/workout/MuscleRecovery';
import { exercisesLabel, plural, pluralForm, setsLabel } from '@/lib/plural';
import { formatDate, localeTag, t, tv } from '@/i18n';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { CarouselWorkoutView } from '@/components/workout/CarouselWorkoutView';
import { SetActionsSheet, SetNumberMark } from '@/components/workout/SetActionsSheet';
import { SET_NOTE_MAX_LENGTH, describeSet, dropSetFrom } from '@/lib/set-actions';
import { getSetTypeConfig, type ExerciseType } from '@/lib/set-type-config';
import { useMotionValue, useTransform, type PanInfo } from 'framer-motion';
import { AnimatePresence, motion, listItemMotion } from '@/components/motion';
import { cn } from '@/lib/utils';
import { useSWRConfig } from 'swr';
import { purgePersistedEntries } from '@/lib/swr-cache';
import { Skeleton } from '@/components/ui/skeleton';
import { NewTemplateTile, TemplateTile, WorkoutExercisesPreview } from '@/components/workout/TemplateCards';
import { FOCUS_META } from '@/components/workout/template-meta';
import { photos, PHOTO_FOCUS } from '@/lib/photos';
import { ImageCropDialog, STORY_ASPECT } from '@/components/shared/ImageCropDialog';
import { TourAnchor } from '@/components/tour/TourAnchor';
import { PublicPlansList, QuickCompleteDialog, ReorderPlanDaysSheet, StartPublicPlanSheet, WEEKDAY_LABELS } from '@/components/workout/PublicPlans';
import {
  applyDayOrder,
  applyTrainerDayOrder,
  buildNextWeeksIfNeeded,
  buildTrainerPlanCopy,
  currentPlanPosition,
  currentWeekIndex,
  firstEditableWeek,
  flattenPlanWeeks,
  isTrainingDay,
  nextPendingDay,
  nextPendingPlanDay,
  planDayKey,
  planProgress,
  weekHasCompletedDay,
} from '@/lib/public-plan';

/**
 * Every locally-held `workoutLogs` list read (the active-workout lookup, the
 * history list). The `/api/db/workoutLogs/:id` detail read is deliberately not
 * matched — the history screen we navigate to right after saving needs it.
 */
const isWorkoutLogsListKey = (key: unknown): key is string =>
  typeof key === 'string' && key.includes('/api/db/workoutLogs?');

/** Every cached read of workout logs: the lists and the single documents. */
const isWorkoutLogKey = (key: string) => key.startsWith('/api/db/workoutLogs');

/**
 * Wipes those reads from local storage — both the in-memory SWR entry and the
 * localStorage snapshot it gets serialised into — so an app that is killed
 * before it next backgrounds can't restore a saved/discarded session as a
 * phantom "in-progress" workout. Pass SWR's scoped `mutate` (from
 * `useSWRConfig`); the module-level `mutate` import is bound to a different
 * cache than the app's provider and would be a no-op here.
 */
const clearWorkoutLogsCache = (mutate: ReturnType<typeof useSWRConfig>['mutate']) => {
  purgePersistedEntries(isWorkoutLogsListKey);
  void mutate(isWorkoutLogsListKey, undefined, { revalidate: true });
};

/**
 * What a set needs before it can be checked off, by exercise type. Shared by
 * the set rows and the home-screen widget's "✓ Seria" button, so the widget
 * can't complete a set the screen itself would refuse.
 */
const validateSetValues = (
  exerciseType: ExerciseType,
  { reps, weight, duration }: { reps?: number | null; weight?: number | string | null; duration?: number | null }
): { valid: boolean; error?: string } => {
  if (exerciseType === 'weight') {
    // Weight exercises need both reps and weight
    if (!reps || reps <= 0) {
      return { valid: false, error: t('Uzupełnij liczbę powtórzeń') };
    }
    if (weight === undefined || weight === null || weight === '') {
      return { valid: false, error: t('Uzupełnij ciężar') };
    }
  } else if (exerciseType === 'reps') {
    // Reps-only exercises just need reps
    if (!reps || reps <= 0) {
      return { valid: false, error: t('Uzupełnij liczbę powtórzeń') };
    }
  } else if (exerciseType === 'duration') {
    // Duration exercises need duration
    if (!duration || duration <= 0) {
      return { valid: false, error: t('Uzupełnij czas trwania') };
    }
  }

  return { valid: true };
};


// --- HELPER FUNCTIONS ---
/**
 * Extracts exercise ID from various possible locations in an exercise object.
 * Handles cases where ID might be in 'id', '_id', or as an ObjectId.
 */
const getExerciseId = (exercise: any): string => {
  // Try multiple possible ID locations
  const id = exercise?.id || exercise?._id || exercise?.exerciseId;

  if (id) {
    // Handle ObjectId objects
    return typeof id === 'object' && id.toString ? id.toString() : String(id);
  }

  return '';
};

/**
 * Selects the whole input content on focus so typing immediately replaces
 * the existing value. select() is deferred via rAF because on touch devices
 * the tap's default caret placement lands after focus and would collapse
 * an immediate selection.
 */
const selectAllOnFocus = (e: React.FocusEvent<HTMLInputElement>) => {
  const input = e.currentTarget;
  requestAnimationFrame(() => input.select());
};

const formatSeconds = (total: number) => {
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
};

/** "Seria 2/4 · 80 kg × 8" — the set the home-screen widget's "Seria ✓" would check off. */
const describeSetForWidget = (
  exerciseType: Exercise['type'],
  set: Pick<WorkoutSet, 'reps' | 'weight' | 'duration'>,
  setNumber: number,
  setCount: number
) => {
  const parts = [t('Seria {number}/{count}', { number: setNumber, count: setCount })];
  const reps = Number(set.reps) || 0;
  const weight = Number(set.weight) || 0;
  const duration = Number(set.duration) || 0;
  if (exerciseType === 'duration') {
    if (duration > 0) parts.push(formatSeconds(duration));
  } else if (exerciseType === 'weight' && weight > 0) {
    parts.push(`${weight} kg × ${reps}`);
  } else if (reps > 0) {
    parts.push(t('{count} powt.', { count: reps }));
  }
  return parts.join(' · ');
};

/**
 * Session clock that keeps ticking on its own. Isolated in a tiny component so
 * the once-a-second interval re-renders just the clock, not the form.
 */
function ElapsedClock({ startTime }: { startTime: Date }) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), 1000);
    return () => clearInterval(id);
  }, []);
  const seconds = Math.max(0, Math.round((Date.now() - startTime.getTime()) / 1000));
  return <span className="font-display text-[1.875rem] font-bold leading-none tabular-nums">{formatSeconds(seconds)}</span>;
}

// --- SCHEMA DEFINITIONS ---
const setSchema = z.object({
  number: z.number().optional(),
  type: z.nativeEnum(SetType).default(SetType.WorkingSet),
  reps: z.coerce.number().min(0, t('Powtórzenia muszą być dodatnie.')).optional(),
  weight: z.coerce.number().min(0, t('Ciężar musi być dodatni.')).optional(),
  restTimeSeconds: z.coerce.number().min(0).default(60),
  duration: z.coerce.number().min(0, t('Czas musi być dodatni.')).optional(),
  rpe: z.coerce.number().min(1).max(10).optional(),
  completed: z.boolean().optional(),
  note: z.string().max(SET_NOTE_MAX_LENGTH).optional(),
});

const exerciseSeriesSchema = z.object({
  exerciseId: z.string().min(1, t('Proszę wybrać ćwiczenie.')),
  sets: z.array(setSchema).default([]),
  tempo: z.string().default("2-0-2-0"),
  tip: z.string().optional(),
});

const logSchema = z.object({
  workoutName: z.string().min(1, t('Nazwa treningu jest wymagana.')),
  exerciseSeries: z.array(exerciseSeriesSchema),
  level: z.nativeEnum(TrainingLevel).default(TrainingLevel.Beginner),
  durationMinutes: z.number().optional(),
  startTime: z.any().optional(), // Allow passing start time for resume
});

type LogFormValues = z.infer<typeof logSchema>;


/** Trening (z biblioteki albo z planu) jako wartości formularza dziennika. */
function workoutToLogValues(workout: Workout): LogFormValues {
  return {
    workoutName: workout.name,
    exerciseSeries: workout.exerciseSeries.map(series => ({
      exerciseId: getExerciseId(series.exercise),
      sets: series.sets.map((s, i) => ({
        number: i + 1,
        type: s.type || SetType.WorkingSet,
        reps: s.reps || 0,
        weight: s.weight || 0,
        restTimeSeconds: s.restTimeSeconds || 60,
        duration: undefined, // WorkoutSet doesn't have duration in data.ts, but ExerciseSeries might? No.
        completed: false,
        // Notatka trenera/autora szablonu do serii przechodzi do sesji.
        ...(s.note ? { note: s.note } : {}),
      })),
      tempo: series.tempo || "2-0-2-0",
      tip: series.tip
    })),
    level: workout.level || TrainingLevel.Intermediate
  };
}

/** Zakończony trening jako punkt wyjścia nowej sesji: te same serie, żadna nie odhaczona. */
function logToLogValues(log: WorkoutLog): LogFormValues {
  return {
    workoutName: log.workoutName,
    exerciseSeries: log.exercises.map(ex => ({
      exerciseId: getExerciseId(ex.exercise) || ex.exerciseId || '',
      sets: ex.sets.map((s, i) => ({
        number: s.number || i + 1,
        type: s.type || SetType.WorkingSet,
        reps: s.reps,
        weight: s.weight,
        restTimeSeconds: s.restTimeSeconds || 60,
        duration: s.duration,
        completed: false
      })),
      tempo: ex.tempo || "2-0-2-0",
      tip: ex.tip
    })),
    level: TrainingLevel.Intermediate
  };
}

// --- WORKOUT BUILDER VIEW ---
// Allows the user to prepare the workout before starting the timer
function WorkoutBuilderView({ initialData, onStart, onCancel }: { initialData: LogFormValues; onStart: (data: LogFormValues) => void; onCancel: () => void }) {
  const form = useForm<LogFormValues>({
    resolver: zodResolver(logSchema),
    defaultValues: initialData,
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "exerciseSeries",
  });

  // Only the exercises in this workout — never the whole library.
  const {
    exercises: allExercises,
    isLoading: isLoadingExercises,
    remember: rememberExercise,
  } = useExercisesByIds(form.watch('exerciseSeries').map(series => series.exerciseId));

  const handleAddExercise = (exerciseId: string, exercise?: Exercise) => {
    if (exercise) rememberExercise(exercise);
    const exerciseDef = exercise ?? allExercises?.find(e => e.id === exerciseId);
    // Add default sets based on exercise type
    let defaultSets: WorkoutSet[] = [];
    // Default to 3 working sets
    defaultSets = [
      { number: 1, type: SetType.WorkingSet, reps: 0, weight: 0, restTimeSeconds: 60, completed: false },
      { number: 2, type: SetType.WorkingSet, reps: 0, weight: 0, restTimeSeconds: 60, completed: false },
      { number: 3, type: SetType.WorkingSet, reps: 0, weight: 0, restTimeSeconds: 60, completed: false }
    ];

    append({ exerciseId, sets: defaultSets, tempo: "2-0-2-0" });
  };

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(onStart)} className="flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onCancel}
            aria-label={t('Wróć')}
            className="-ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full active:bg-secondary"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <FormField
            control={form.control}
            name="workoutName"
            render={({ field }) => (
              <FormItem className="min-w-0 flex-1 space-y-0">
                <FormControl>
                  <Input
                    {...field}
                    aria-label={t('Nazwa treningu')}
                    placeholder={t('Nazwa treningu')}
                    className="h-11 rounded-none bg-transparent px-0 font-display text-[1.875rem] font-bold uppercase leading-none"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <p className="eyebrow mb-2 mt-1 shrink-0 px-1">{exercisesLabel(fields.length)}</p>

        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
          {fields.length === 0 ? (
            <EmptyState icon={Dumbbell} title={t('Brak ćwiczeń')} description={t('Dodaj pierwsze ćwiczenie i ruszaj.')} />
          ) : (
            <div className="divide-y divide-border/50 overflow-hidden rounded-2xl bg-card">
              <AnimatePresence initial={false}>
                {fields.map((field, index) => {
                  const exerciseDetails = allExercises?.find(ex => ex.id === field.exerciseId);
                  return (
                    <motion.div key={field.id} {...listItemMotion}>
                      <div className="flex items-center gap-3 py-2.5 pl-3.5 pr-1.5">
                        <span className="w-5 shrink-0 text-center font-display text-xl font-bold tabular-nums text-muted-foreground">
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-[15px] font-semibold leading-tight">{exerciseDetails?.name || (isLoadingExercises ? t('Ładowanie...') : t('Nieznane ćwiczenie'))}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {exerciseDetails?.mainMuscleGroups?.map(mg => tv(mg.name)).join(', ') || t('Ogólnorozwojowe')}
                          </p>
                        </div>
                        <Button type="button" variant="ghost" size="icon" className="shrink-0 text-muted-foreground" aria-label={t('Usuń ćwiczenie')} onClick={() => remove(index)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2 pt-3">
          <AddExerciseSheet onAddExercise={handleAddExercise} />
          <Button type="submit" className="flex-1">
            <Play className="fill-current" /> {t('Rozpocznij trening')}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}


// --- EXERCISE RAIL ---
// Horizontal strip of chips: one per exercise. Gives orientation (where am I,
// what's done, what's left) and jump navigation without listing everything.
function ExerciseRail({ statuses, activeIndex, onSelect }: {
  statuses: { name: string; isComplete: boolean }[];
  activeIndex: number;
  onSelect: (index: number) => void;
}) {
  const chipRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    chipRefs.current[activeIndex]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeIndex]);

  if (statuses.length === 0) return null;

  return (
    <div className="no-scrollbar -mx-4 mb-2 flex shrink-0 gap-1.5 overflow-x-auto px-4">
      {statuses.map((status, i) => {
        const isActive = i === activeIndex;
        return (
          <button
            key={i}
            ref={el => { chipRefs.current[i] = el; }}
            type="button"
            onClick={() => onSelect(i)}
            aria-label={t('Ćwiczenie {number}: {name}', { number: i + 1, name: status.name })}
            aria-current={isActive}
            className={cn(
              'flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-full font-display text-lg font-bold tabular-nums transition-colors press',
              isActive
                ? 'bg-foreground px-3.5 text-background'
                : status.isComplete
                  ? 'w-9 bg-volt/15 text-volt'
                  : 'w-9 bg-card text-muted-foreground'
            )}
          >
            {isActive ? (
              <>
                {i + 1}
                <span className="max-w-[9rem] truncate font-body text-[13px] font-semibold">
                  {status.name}
                </span>
              </>
            ) : status.isComplete ? (
              <Check className="h-4 w-4" />
            ) : (
              i + 1
            )}
          </button>
        );
      })}
    </div>
  );
}

// --- ACTIVE WORKOUT VIEW ---
type ViewMode = 'list' | 'carousel';

function ActiveWorkoutView({ initialWorkout, onFinishWorkout, initialLogId, sourceWorkoutId, pendingExerciseId, planDay }: { initialWorkout: LogFormValues; onFinishWorkout: () => void; initialLogId?: string | null; sourceWorkoutId?: string | null; pendingExerciseId?: string | null; planDay?: PlanDayRef | null }) {
  const [startTime] = useState(initialWorkout.startTime ? new Date(initialWorkout.startTime) : new Date());
  const [workoutLogId, setWorkoutLogId] = useState<string | null>(initialLogId || null);
  const isCreatingWorkoutRef = useRef(false);
  const [isFinished, setIsFinished] = useState(false);
  // Once the finish screen opens, work out which gym this was (on-device; nothing is sent).
  const workoutGym = useWorkoutGym(isFinished);
  const [isSaving, setIsSaving] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  // Picked file waiting for the 9:16 crop; nothing is saved until the crop is confirmed.
  const [photoToCrop, setPhotoToCrop] = useState<File | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const { user } = useUser();
  const { refetch: refetchActiveWorkout } = useActiveWorkout();
  const { mutate: swrMutate } = useSWRConfig();

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeExerciseIndex, setActiveExerciseIndex] = useState(0);
  const [newExerciseId, setNewExerciseId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const urlMode = searchParams.get('mode') || searchParams.get('view');
    if (urlMode === 'carousel' || urlMode === 'list') return urlMode;
    return localStorage.getItem('athlete-log-view-mode') === 'carousel' ? 'carousel' : 'list';
  });
  const [isHeaderExpanded, setIsHeaderExpanded] = useState(false);

  const [spotifyWidgetVisible, setSpotifyWidgetVisible] = useState(false);
  useEffect(() => {
    if (!isSpotifyWidgetEnabled()) return;
    let cancelled = false;
    apiFetch('/api/spotify/status')
      .then(async (response) => {
        if (cancelled || !response.ok) return;
        const data = await response.json();
        setSpotifyWidgetVisible(!!data.connected);
      })
      .catch(() => {
        // Stay hidden — the athlete can still control music from their phone directly.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Transient rest countdown shown after checking off a set in list mode
  const [isResting, setIsResting] = useState(false);
  const restTimer = useRestTimer(() => setIsResting(false));

  // A set takes minutes of not touching the phone — keep the screen on until
  // the athlete reaches the summary screen.
  useWakeLock(!isFinished);

  // The workout notification (mirrored on a watch) needs the notification permission; asked once.
  useEffect(() => {
    prepareWorkoutNotification();
  }, []);

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    localStorage.setItem('athlete-log-view-mode', mode);
    if (mode === 'carousel') {
      // Carousel has its own rest slides — drop the inline countdown
      restTimer.reset();
      setIsResting(false);
    }
  };

  const handleSetCompleted = useCallback((restSeconds: number) => {
    if (restSeconds > 0) {
      restTimer.start(restSeconds);
      setIsResting(true);
    }
  }, [restTimer.start]);

  const dismissRest = () => {
    restTimer.reset();
    setIsResting(false);
  };

  const form = useForm<LogFormValues>({
    resolver: zodResolver(logSchema),
    defaultValues: initialWorkout,
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "exerciseSeries",
  });

  useEffect(() => {
    if (fields.length > 0 && activeExerciseIndex >= fields.length) {
      setActiveExerciseIndex(fields.length - 1);
    }
  }, [fields.length, activeExerciseIndex]);

  // Mirror the in-progress workout on the Android home-screen widget until
  // the athlete reaches the summary screen. Leaving this screen mid-workout
  // keeps it there (without the set button — nothing is left to act on it).
  const liveSeries = form.watch('exerciseSeries');
  // Only the exercises in this workout — never the whole library.
  const {
    exercises: allExercises,
    isLoading: isLoadingExercises,
    remember: rememberExercise,
  } = useExercisesByIds(liveSeries.map(series => series.exerciseId));
  const liveTotalSets = liveSeries.reduce((acc, s) => acc + (s.sets?.length ?? 0), 0);
  const liveCompletedSets = liveSeries.reduce((acc, s) => acc + (s.sets?.filter(set => set.completed).length ?? 0), 0);
  const liveCurrentSeries =
    liveSeries.find(s => (s.sets?.length ?? 0) > 0 && s.sets.some(set => !set.completed)) ?? liveSeries[activeExerciseIndex];
  const liveCurrentExerciseDef = allExercises?.find(ex => ex.id === liveCurrentSeries?.exerciseId);
  const liveCurrentExercise = liveCurrentExerciseDef?.name ?? '';
  const liveNextSetIndex = liveCurrentSeries?.sets?.findIndex(set => !set.completed) ?? -1;
  const liveNextSet =
    liveNextSetIndex >= 0
      ? describeSetForWidget(
        liveCurrentExerciseDef?.type ?? 'weight',
        liveCurrentSeries.sets[liveNextSetIndex],
        liveNextSetIndex + 1,
        liveCurrentSeries.sets.length
      )
      : t('Wszystkie serie zrobione');
  const liveWorkoutName = form.watch('workoutName');

  // A set the widget or a watch completed in carousel mode; the carousel brings up its rest slide.
  const [carouselCompletion, setCarouselCompletion] = useState<{ exerciseIndex: number; setIndex: number; nonce: number } | null>(null);

  // Why the widget's last "✓ Seria" did nothing, shown in place of the exercise name for a few seconds.
  const [widgetNotice, setWidgetNotice] = useState<string | null>(null);
  const widgetNoticeTimeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(widgetNoticeTimeoutRef.current), []);
  const showWidgetNotice = (text: string) => {
    setWidgetNotice(text);
    clearTimeout(widgetNoticeTimeoutRef.current);
    widgetNoticeTimeoutRef.current = setTimeout(() => setWidgetNotice(null), 6000);
  };

  const liveWorkoutPath = workoutLogId ? `/athlete/log?logId=${workoutLogId}` : '/athlete';
  useLiveWidget(
    isFinished
      ? null
      : {
        activity: 'workout',
        title: liveWorkoutName || t('Trening'),
        line1: liveCurrentExercise || t('{done}/{total} serii', { done: liveCompletedSets, total: liveTotalSets }),
        line2: widgetNotice ?? liveNextSet,
        setsDone: liveCompletedSets,
        setsTotal: liveTotalSets,
        // Only the list view's countdown lives here; the carousel's rest slides keep their own.
        restEndsAt: viewMode === 'list' && isResting ? restTimer.deadline : null,
        running: true,
        openPath: liveWorkoutPath,
        finishPath: workoutLogId ? `${liveWorkoutPath}&finish=true` : liveWorkoutPath,
        interactive: true,
      },
    () => Date.now() - startTime.getTime(),
    { keepOnUnmount: true }
  );

  // The widget's "✓ Seria": check off the set the widget is showing, under the
  // same rules as tapping it here — an incomplete set is reported, not forced.
  const completeNextSetFromWidget = () => {
    const series = form.getValues('exerciseSeries');
    for (let i = 0; i < series.length; i++) {
      const setIndex = series[i].sets?.findIndex(set => !set.completed) ?? -1;
      if (setIndex < 0) continue;

      const set = series[i].sets[setIndex];
      const exerciseType = allExercises?.find(ex => ex.id === series[i].exerciseId)?.type ?? 'weight';
      const check = validateSetValues(exerciseType, set);
      if (!check.valid) {
        haptic('warning');
        showWidgetNotice(check.error ? t('{error} w aplikacji', { error: check.error }) : t('Uzupełnij dane serii w aplikacji'));
        return;
      }

      form.setValue(`exerciseSeries.${i}.sets.${setIndex}.completed`, true);
      setActiveExerciseIndex(i);
      haptic('tap');
      // The inline countdown is the list view's; the carousel runs the set's rest slide.
      if (viewMode === 'list') handleSetCompleted(Number(set.restTimeSeconds) || 0);
      else setCarouselCompletion(prev => ({ exerciseIndex: i, setIndex, nonce: (prev?.nonce ?? 0) + 1 }));
      return;
    }
  };
  useWidgetCommands(
    {
      [WIDGET_COMMAND_COMPLETE_SET]: completeNextSetFromWidget,
      [WIDGET_COMMAND_SKIP_REST]: dismissRest,
      [WIDGET_COMMAND_EXTEND_REST]: () => {
        if (restTimer.isRunning) restTimer.addTime(WIDGET_REST_EXTENSION_SECONDS);
      },
    },
    !isFinished
  );

  // Check for finish param
  useEffect(() => {
    if (searchParams.get('finish') === 'true') {
      setIsFinished(true);
    }
  }, [searchParams]);

  // Effect to create the workout document on start (only if not resuming)
  useEffect(() => {
    if (!user || workoutLogId || isCreatingWorkoutRef.current) return;

    const createInitialWorkoutLog = async () => {
      isCreatingWorkoutRef.current = true;

      // Validate that all exercises have valid IDs before creating the log
      const invalidExercises = initialWorkout.exerciseSeries.filter(
        series => !series.exerciseId || series.exerciseId === '' || series.exerciseId.startsWith('temp-')
      );

      if (invalidExercises.length > 0) {
        console.error('Invalid exercises found (missing exerciseId):', invalidExercises);
        toast({
          title: t('Błąd'),
          description: t('Niektóre ćwiczenia nie mają prawidłowych identyfikatorów. Spróbuj dodać je ponownie.'),
          variant: 'destructive',
        });
        isCreatingWorkoutRef.current = false;
        onFinishWorkout();
        return;
      }

      // Map form data to WorkoutLog structure
      const exercisesWithNames = initialWorkout.exerciseSeries.map(series => {
        const exerciseDetails = allExercises?.find(ex => ex.id === series.exerciseId);

        const exerciseSnapshot: Exercise = exerciseDetails || {
          id: series.exerciseId,
          name: 'Unknown Exercise', // i18n-ignore — snapshot name saved with the log, not a UI label
          mainMuscleGroups: [],
          secondaryMuscleGroups: [],
          type: 'weight' // Default
        };

        return {
          exerciseId: series.exerciseId,
          exercise: exerciseSnapshot,
          sets: series.sets || [],
          tempo: series.tempo,
          tip: series.tip
        };
      });

      const initialLogData = {
        workoutName: initialWorkout.workoutName,
        exercises: exercisesWithNames,
        status: 'in-progress',
        startTime: startTime,
        athleteId: user.uid,
        ...(sourceWorkoutId && { sourceWorkoutId }), // Track the original workout template
        ...(planDay && { planDay }), // Dzień planu, żeby po zakończeniu oznaczyć go jako wykonany
      };

      try {
        const response = await apiFetch('/api/db/workoutLogs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(initialLogData),
        });

        if (!response.ok) {
          throw new Error('Failed to create workout log');
        }

        const result = await response.json();
        setWorkoutLogId(result.data.id);

        // Notify the ActiveWorkoutContext that a workout has started
        refetchActiveWorkout();
      } catch (error) {
        isCreatingWorkoutRef.current = false;
        console.error('Error creating workout log:', error);
        toast({ title: t('Błąd'), description: t('Nie udało się rozpocząć sesji treningowej.'), variant: 'destructive' });
        onFinishWorkout();
      }
    };

    createInitialWorkoutLog();
  }, [user, initialWorkout, onFinishWorkout, workoutLogId, startTime, toast, allExercises, planDay]);

  // Effect to update URL with logId
  useEffect(() => {
    if (workoutLogId) {
      const currentLogId = searchParams.get('logId');
      if (currentLogId !== workoutLogId) {
        setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          next.set('logId', workoutLogId);
          // Clean up workoutId if present as we are now in a specific log
          next.delete('workoutId');
          next.delete('historyId');
          return next;
        }, { replace: true });
      }
    }
  }, [workoutLogId, searchParams, setSearchParams]);

  // Ćwiczenie z kodu QR, gdy trening już trwa: dodaj je raz i zdejmij parametr z adresu.
  const pendingExerciseHandledRef = useRef(false);
  useEffect(() => {
    if (!pendingExerciseId || pendingExerciseHandledRef.current) return;
    pendingExerciseHandledRef.current = true;
    handleAddExercise(pendingExerciseId);
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.delete('addExercise');
      return next;
    }, { replace: true });
  }, [pendingExerciseId, setSearchParams]);

  // Auto-save: 2 s after the last change to the form, and only when what would
  // be sent differs from what the server already has.
  //
  // The effect used to depend on `form.watch()`, a new object on every render,
  // so any re-render re-armed the timer. Each save refreshed the cached log,
  // which re-rendered this screen, which armed the next save — a PATCH (plus a
  // refetch of every visible read) every 2 s for the whole workout.
  const lastAutoSavedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!workoutLogId || !user || isFinished) return;

    let saveTimeout: ReturnType<typeof setTimeout> | undefined;

    const save = async () => {
      const currentData = form.getValues();
      const exercisesWithNames = currentData.exerciseSeries.map(series => {
        const exerciseDetails = allExercises?.find(ex => ex.id === series.exerciseId);
        const exerciseSnapshot: Exercise = exerciseDetails || {
          id: series.exerciseId,
          name: 'Unknown Exercise', // i18n-ignore — snapshot name saved with the log, not a UI label
          mainMuscleGroups: [],
          secondaryMuscleGroups: [],
          type: 'weight'
        };
        return {
          exerciseId: series.exerciseId,
          exercise: exerciseSnapshot,
          sets: series.sets || [],
          tempo: series.tempo,
          tip: series.tip
        };
      });

      const updateData = {
        exercises: exercisesWithNames,
        // Don't update status or endTime here
      };

      const body = JSON.stringify(updateData);
      if (body === lastAutoSavedRef.current) return;

      try {
        const response = await apiFetch(
          `/api/db/workoutLogs/${workoutLogId}`,
          { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body },
          // A draft of the workout in progress changes nothing but the log
          // itself — no need to refetch the dashboard, goals, exercises….
          { affects: isWorkoutLogKey }
        );
        if (response.ok) lastAutoSavedRef.current = body;
      } catch (error) {
        console.error('Error auto-saving workout:', error);
      }
    };

    const schedule = () => {
      clearTimeout(saveTimeout);
      saveTimeout = setTimeout(save, 2000); // Debounce for 2 seconds
    };

    // Once when the session opens (or the exercise library arrives, which
    // completes the snapshots saved with each exercise), then on every edit.
    schedule();
    const subscription = form.watch(schedule);

    return () => {
      subscription.unsubscribe();
      clearTimeout(saveTimeout);
    };
  }, [form, workoutLogId, user, allExercises, isFinished]);


  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      // Open the 9:16 crop first; the photo is only set once the crop is confirmed.
      setPhotoToCrop(e.target.files[0]);
    }
    // Reset so picking / shooting the same file again still fires onChange.
    e.target.value = '';
  };

  const handleCroppedPhoto = (cropped: File) => {
    setPhotoFile(cropped);
    setPhotoPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(cropped);
    });
    setPhotoToCrop(null);
  };

  const handleAddExercise = (exerciseId: string, exercise?: Exercise) => {
    // Picked in the library sheet: known at once, before any fetch.
    if (exercise) rememberExercise(exercise);
    const defaultSets: WorkoutSet[] = [
      { number: 1, type: SetType.WorkingSet, reps: 0, weight: 0, restTimeSeconds: 60, completed: false },
      { number: 2, type: SetType.WorkingSet, reps: 0, weight: 0, restTimeSeconds: 60, completed: false },
      { number: 3, type: SetType.WorkingSet, reps: 0, weight: 0, restTimeSeconds: 60, completed: false }
    ];
    const newExercise = { exerciseId, sets: defaultSets, tempo: "2-0-2-0" };
    append(newExercise);
    setActiveExerciseIndex(fields.length); // Switch to the newly added exercise

    setNewExerciseId(exerciseId);
    setTimeout(() => setNewExerciseId(null), 300);
  };

  const handleRemoveExercise = (index: number) => {
    remove(index);
    if (index === activeExerciseIndex) {
      if (index > 0) {
        setActiveExerciseIndex(index - 1);
      } else {
        setActiveExerciseIndex(0);
      }
    } else if (index < activeExerciseIndex) {
      setActiveExerciseIndex(activeExerciseIndex - 1);
    }
  }

  // Handle set completion from carousel view
  const handleSetComplete = useCallback((exerciseIndex: number, setIndex: number) => {
    form.setValue(`exerciseSeries.${exerciseIndex}.sets.${setIndex}.completed`, true);
    haptic('tap');
  }, [form]);


  const handleSaveWorkout = async (data: LogFormValues) => {
    if (!user || !workoutLogId) return;

    setIsSaving(true);

    let photoURL: string | undefined = undefined;
    if (photoFile) {
      try {
        const formData = new FormData();
        formData.append('file', photoFile);
        formData.append('userId', user.uid);

        const uploadResponse = await apiFetch('/api/upload', {
          method: 'POST',
          body: formData,
        });

        if (uploadResponse.ok) {
          const uploadResult = await uploadResponse.json();
          photoURL = uploadResult.url;
        }
      } catch (error) {
        console.error("Error uploading photo: ", error);
        toast({
          title: t('Błąd przesyłania zdjęcia'),
          description: t('Nie udało się przesłać zdjęcia. Trening zostanie zapisany bez niego.'),
          variant: 'destructive',
        });
      }
    }

    const endTime = new Date();
    const duration = Math.round((endTime.getTime() - startTime.getTime()) / (1000 * 60));

    // Never blocks saving: resolves to null when there's no fix or no gym nearby.
    const gymMatch = await workoutGym.resolve();

    const exercisesWithNames = data.exerciseSeries.map(series => {
      const exerciseDetails = allExercises?.find(ex => ex.id === series.exerciseId);
      const exerciseSnapshot: Exercise = exerciseDetails || {
        id: series.exerciseId,
        name: 'Unknown Exercise', // i18n-ignore — snapshot name saved with the log, not a UI label
        mainMuscleGroups: [],
        secondaryMuscleGroups: [],
        type: 'weight'
      };
      return {
        exerciseId: series.exerciseId,
        exercise: exerciseSnapshot,
        sets: series.sets || [],
        tempo: series.tempo,
        tip: series.tip
      };
    });

    const finalLogData = {
      workoutName: data.workoutName,
      exercises: exercisesWithNames,
      duration: duration,
      endTime: endTime,
      status: 'completed',
      ...(photoURL && { photoURL }),
      ...(gymMatch && { gymId: gymMatch.gym.id ?? (gymMatch.gym as { _id?: string })._id, gymName: gymMatch.gym.name }),
    };

    try {
      const response = await apiFetch(`/api/db/workoutLogs/${workoutLogId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(finalLogData),
      });

      if (!response.ok) {
        throw new Error('Failed to save workout');
      }

      const saved = await response.json().catch(() => null);
      const archivedPlan = saved?.data?.archivedPlan as { name?: string } | undefined;

      toast({
        title: archivedPlan ? t('Plan ukończony!') : t('Trening Zapisany!'),
        description: archivedPlan
          ? t('Plan „{name}” trafił do archiwum w zakładce „Mój program”.', { name: archivedPlan.name ?? '' })
          : t('{name} został zapisany w Twojej historii.', { name: data.workoutName }),
      });

      // Notify the ActiveWorkoutContext that the workout has been completed
      // and drop the now-finished session from local storage right away.
      clearWorkoutLogsCache(swrMutate);
      refetchActiveWorkout();

      navigate(`/athlete/history/${workoutLogId}?summary=1`, { state: { title: data.workoutName } });
    } catch (error) {
      console.error('Error saving workout:', error);
      toast({
        title: t('Błąd'),
        description: t('Nie udało się zapisać treningu.'),
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDiscardWorkout = async () => {
    // Nothing was persisted yet (no log was created), so there is nothing to delete.
    if (!workoutLogId) {
      clearWorkoutLogsCache(swrMutate);
      refetchActiveWorkout();
      navigate('/athlete/dashboard');
      return;
    }

    setIsSaving(true);
    try {
      const response = await apiFetch(`/api/db/workoutLogs/${workoutLogId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete workout');
      }

      toast({
        title: t('Trening odrzucony'),
        description: t('Twój trening został usunięty.'),
      });

      // Wipe the discarded session from local storage before leaving the page.
      clearWorkoutLogsCache(swrMutate);
      refetchActiveWorkout();
      navigate('/athlete/dashboard');
    } catch (error) {
      console.error('Error discarding workout:', error);
      toast({
        title: t('Błąd'),
        description: t('Nie udało się odrzucić treningu.'),
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  if (isFinished) {
    const finishedSeries = form.getValues('exerciseSeries');
    const loggedSetsCount = finishedSeries.reduce(
      (acc, series) => acc + (series.sets?.filter((set) => set.completed).length ?? 0),
      0
    );
    const elapsedMinutes = Math.round((new Date().getTime() - startTime.getTime()) / (1000 * 60));

    const finishedVolume = finishedSeries.reduce(
      (acc, series) =>
        acc + (series.sets ?? []).filter(set => set.completed).reduce((sum, set) => sum + (Number(set.reps) || 0) * (Number(set.weight) || 0), 0),
      0
    );

    return (
      <div className="no-scrollbar flex h-full flex-col overflow-y-auto">
        <div className="flex-1 space-y-3 pt-2">
          <div className="rounded-2xl bg-primary p-4 text-primary-foreground ring-1 ring-inset ring-white/10">
            <p className="text-[13px] font-semibold opacity-80">{t('Dobra robota!')}</p>
            <h2 className="mt-1 line-clamp-2 font-display text-[3rem] font-bold uppercase leading-[0.95]">{form.getValues('workoutName')}</h2>
          </div>

          <div className="grid grid-cols-3 divide-x divide-border/50 rounded-2xl bg-card py-3.5 text-center">
            <div>
              <p className="font-display text-[1.875rem] font-bold leading-none tabular-nums">{elapsedMinutes}</p>
              <p className="mt-1 text-xs text-muted-foreground">{pluralForm(elapsedMinutes, 'minuta', 'minuty', 'minut')}</p>
            </div>
            <div>
              <p className="font-display text-[1.875rem] font-bold leading-none tabular-nums">{loggedSetsCount}</p>
              <p className="mt-1 text-xs text-muted-foreground">{pluralForm(loggedSetsCount, 'seria', 'serie', 'serii')}</p>
            </div>
            <div>
              <p className="font-display text-[1.875rem] font-bold leading-none tabular-nums">{Math.round(finishedVolume).toLocaleString(localeTag())}</p>
              <p className="mt-1 text-xs text-muted-foreground">{t('kg objętości')}</p>
            </div>
          </div>

          <DetectedGym status={workoutGym.status} match={workoutGym.match} onDismiss={workoutGym.dismiss} />

          {photoPreview && (
            // 9:16 frame, sized by height so it stays fully visible on phones.
            <div className="relative mx-auto h-[min(60svh,28rem)] aspect-[9/16] overflow-hidden rounded-2xl bg-muted">
              <img src={photoPreview} alt={t('Podgląd zdjęcia')} className="absolute inset-0 h-full w-full object-cover" />
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" className="w-full" onClick={() => cameraInputRef.current?.click()}>
              <Camera /> {photoFile ? t('Zrób nowe') : t('Zrób zdjęcie')}
            </Button>
            <Button variant="secondary" className="w-full" onClick={() => photoInputRef.current?.click()}>
              <ImageIcon /> {photoFile ? t('Wybierz inne') : t('Z galerii')}
            </Button>
          </div>
          {/* `capture` opens the phone camera straight away; the plain input lets
              the athlete pick an existing shot from the gallery. */}
          <input type="file" ref={cameraInputRef} accept="image/*" capture="environment" onChange={handlePhotoChange} className="hidden" />
          <input type="file" ref={photoInputRef} accept="image/*" onChange={handlePhotoChange} className="hidden" />
          <ImageCropDialog
            file={photoToCrop}
            aspect={STORY_ASPECT}
            title={t('Przytnij zdjęcie')}
            description={t('Ustaw ramkę w proporcjach 9:16, aby kadr pasował do relacji na telefonie.')}
            onCancel={() => setPhotoToCrop(null)}
            onConfirm={handleCroppedPhoto}
          />
        </div>

        <div className="space-y-1 pb-2 pt-4">
          <Button onClick={form.handleSubmit(handleSaveWorkout)} className="w-full" size="lg" disabled={isSaving}>
            {isSaving ? <Loader2 className="animate-spin" /> : <Save />}
            {t('Zapisz trening')}
          </Button>
          <Button onClick={() => setIsFinished(false)} variant="ghost" className="w-full">{t('Wróć do treningu')}</Button>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" className="w-full text-destructive active:text-destructive">{t('Odrzuć bez zapisywania')}</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('Odrzucić trening?')}</AlertDialogTitle>
                <AlertDialogDescription>
                  {loggedSetsCount > 0
                    ? t('Stracisz bezpowrotnie {sets} i {minutes} pracy. Tego nie da się cofnąć.', {
                      sets: setsLabel(loggedSetsCount),
                      minutes: plural(elapsedMinutes, 'minuta', 'minuty', 'minut'),
                    })
                    : t('Sesja zostanie usunięta bez zapisu. Tego nie da się cofnąć.')}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('Wróć do treningu')}</AlertDialogCancel>
                <AlertDialogAction onClick={handleDiscardWorkout} className="bg-destructive text-destructive-foreground">
                  {loggedSetsCount > 0 ? t('Zaryzykuję, odrzuć') : t('Odrzuć')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    )
  }

  const currentExercise = fields[activeExerciseIndex];
  const selectedExerciseId = form.watch(`exerciseSeries.${activeExerciseIndex}.exerciseId`);
  const exerciseDetails = allExercises?.find(ex => ex.id === selectedExerciseId);

  // Live overview data for the header bar and the exercise rail
  const watchedWorkoutName = form.watch('workoutName');
  const watchedSeries = form.watch('exerciseSeries');
  const totalSets = watchedSeries.reduce((acc, s) => acc + (s.sets?.length ?? 0), 0);
  const completedSets = watchedSeries.reduce(
    (acc, s) => acc + (s.sets?.filter(set => set.completed).length ?? 0),
    0
  );
  const exerciseStatuses = watchedSeries.map(s => {
    const total = s.sets?.length ?? 0;
    const done = s.sets?.filter(set => set.completed).length ?? 0;
    return {
      name: allExercises?.find(ex => ex.id === s.exerciseId)?.name ?? t('Ćwiczenie'),
      isComplete: total > 0 && done === total,
    };
  });

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <FormProvider {...form}>
        <form onSubmit={form.handleSubmit(() => {
          // No sets were ever added: there is nothing to save, so end the session without the summary.
          if (totalSets === 0) {
            handleDiscardWorkout();
            return;
          }
          setIsFinished(true);
        }, (errors) => {
          console.error("Validation errors:", errors);
          toast({
            title: t('Błąd walidacji'),
            description: t('Sprawdź czy wszystkie wymagane pola są wypełnione poprawnie.'),
            variant: "destructive",
          });
        })} className="flex flex-col h-full">

          {/* Session bar: what, how far, how long, and the way out */}
          <div className="mb-2 shrink-0 pt-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  haptic('tap');
                  setIsHeaderExpanded(expanded => !expanded);
                }}
                className="min-w-0 flex-1 text-left active:opacity-70"
                aria-expanded={isHeaderExpanded}
                aria-label={t('Ustawienia treningu')}
              >
                <span className="flex items-center gap-1">
                  <span className="truncate text-[15px] font-semibold leading-tight">{watchedWorkoutName || t('Trening')}</span>
                  <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', isHeaderExpanded && 'rotate-180')} />
                </span>
                <span className="block text-xs tabular-nums text-muted-foreground">
                  {t('{done}/{total} serii · {count} ćw.', { done: completedSets, total: totalSets, count: fields.length })}
                </span>
              </button>

              <div className="flex h-8 shrink-0 items-center segmented rounded-md border border-border p-0.5" role="tablist" aria-label={t('Przełącznik widoku')}>
                <button
                  type="button"
                  aria-label={t('Widok listy')}
                  aria-pressed={viewMode === 'list'}
                  onClick={() => handleViewModeChange('list')}
                  className={cn(
                    'grid h-7 w-7.5 place-items-center rounded-lg transition-colors',
                    viewMode === 'list' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <LayoutList className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={t('Widok karuzeli')}
                  aria-pressed={viewMode === 'carousel'}
                  onClick={() => handleViewModeChange('carousel')}
                  className={cn(
                    'grid h-7 w-7.5 place-items-center rounded-lg transition-colors',
                    viewMode === 'carousel' ? 'bg-background text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <GalleryHorizontal className="h-3.5 w-3.5" />
                </button>
              </div>

              <ElapsedClock startTime={startTime} />
              <Button type="submit" size="sm" variant="volt">
                {t('Zakończ')}
              </Button>
            </div>

            {/* One segment per exercise, so the whole session's shape is visible at a glance. */}
            <div className="mt-2 flex gap-1" aria-hidden>
              {watchedSeries.map((series, i) => {
                const total = series.sets?.length ?? 0;
                const done = series.sets?.filter(set => set.completed).length ?? 0;
                return (
                  <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-secondary">
                    <span
                      className={cn('block h-full rounded-full transition-[width] duration-300', total > 0 && done === total ? 'bg-volt' : 'bg-primary')}
                      style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }}
                    />
                  </span>
                );
              })}
            </div>

            {isHeaderExpanded && (
              <div className="mt-2.5 flex items-center gap-2">
                <FormField
                  control={form.control}
                  name="workoutName"
                  render={({ field }) => (
                    <FormItem className="min-w-0 flex-1 space-y-0">
                      <FormControl>
                        <Input {...field} aria-label={t('Nazwa treningu')} className="h-10 text-[15px] font-semibold" />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <div className="flex h-10 shrink-0 items-center segmented rounded-md border border-border p-0.5">
                  <button
                    type="button"
                    aria-label={t('Widok listy')}
                    aria-pressed={viewMode === 'list'}
                    onClick={() => handleViewModeChange('list')}
                    className={cn('grid h-8 w-9 place-items-center rounded-lg transition-colors', viewMode === 'list' ? 'bg-background text-foreground' : 'text-muted-foreground')}
                  >
                    <LayoutList className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={t('Widok karuzeli')}
                    aria-pressed={viewMode === 'carousel'}
                    onClick={() => handleViewModeChange('carousel')}
                    className={cn('grid h-8 w-9 place-items-center rounded-lg transition-colors', viewMode === 'carousel' ? 'bg-background text-foreground' : 'text-muted-foreground')}
                  >
                    <GalleryHorizontal className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {spotifyWidgetVisible && <SpotifyWidget className="mt-2.5" />}
          </div>

          {/* Main Content - Conditional based on view mode */}
          {viewMode === 'carousel' ? (
            <div className="flex-1 min-h-0 overflow-hidden pb-1">
              <CarouselWorkoutView
                allExercises={allExercises}
                isLoadingExercises={isLoadingExercises}
                onSetComplete={handleSetComplete}
                onAddExercise={handleAddExercise}
                onRemoveExercise={handleRemoveExercise}
                userId={user?.uid || null}
                workoutName={watchedWorkoutName}
                onFinishWorkout={() => setIsFinished(true)}
                completedElsewhere={carouselCompletion}
              />
            </div>
          ) : (
            <>
              {/* Exercise Rail - orientation + jump navigation */}
              <ExerciseRail
                statuses={exerciseStatuses}
                activeIndex={activeExerciseIndex}
                onSelect={setActiveExerciseIndex}
              />

              {/* List View - Scrollable */}
              <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-24">
                {currentExercise ? (
                  <div className={newExerciseId === currentExercise.exerciseId ? 'animate-slide-in-up' : ''}>
                    <ExerciseCard
                      key={currentExercise.id}
                      index={activeExerciseIndex}
                      exerciseDetails={exerciseDetails}
                      onRemoveExercise={() => handleRemoveExercise(activeExerciseIndex)}
                      isLoadingExercises={isLoadingExercises}
                      userId={user?.uid || null}
                      onSetCompleted={handleSetCompleted}
                    />
                  </div>
                ) : (
                  <EmptyState icon={Dumbbell} title={t('Pusty trening')} description={t('Dodaj pierwsze ćwiczenie, aby zacząć.')} className="mt-4" />
                )}
              </div>

              {/* Docked controls: thumb reach, always in the same place. */}
              <div id="docker-control" className="app-column fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-background/95 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl">
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    aria-label={t('Poprzednie ćwiczenie')}
                    disabled={activeExerciseIndex === 0 || fields.length === 0}
                    onClick={() => setActiveExerciseIndex(prev => prev - 1)}
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </Button>

                  <AddExerciseSheet onAddExercise={handleAddExercise} />

                  <Button
                    type="button"
                    variant="secondary"
                    aria-label={t('Następne ćwiczenie')}
                    disabled={activeExerciseIndex === fields.length - 1 || fields.length === 0}
                    onClick={() => setActiveExerciseIndex(prev => prev + 1)}
                    className="h-11 min-w-0 flex-1 justify-between gap-2 px-3 text-sm"
                  >
                    <span className="truncate">
                      {exerciseStatuses[activeExerciseIndex + 1]?.name ?? t('To ostatnie')}
                    </span>
                    <ArrowRight className="h-5 w-5 shrink-0" />
                  </Button>

                  {/* Leaves the view only — the workout stays active and can be resumed. */}
                  <Button asChild variant="secondary" size="icon" aria-label={t('Panel główny')}>
                    <Link to="/athlete/dashboard">
                      <House className="h-5 w-5" />
                    </Link>
                  </Button>
                </div>
              </div>

              {/* Rest countdown: big enough to read from the bench */}
              <AnimatePresence>
                {isResting && (
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 16 }}
                    className="app-column fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-40 px-2 pb-1.5"
                  >
                    <div className="relative overflow-hidden rounded-2xl bg-primary text-primary-foreground ring-1 ring-inset ring-white/10">
                      <div className="absolute inset-y-0 left-0 bg-black/15 transition-[width] duration-1000 ease-linear" style={{ width: `${restTimer.progress * 100}%` }} />
                      <div className="relative flex items-center gap-2 py-2 pl-4 pr-2">
                        <span className="font-display text-[2.5rem] font-bold leading-none tabular-nums">
                          {formatSeconds(restTimer.timeRemaining)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[13px] font-semibold opacity-80">{t('Przerwa')}</span>
                        <button
                          type="button"
                          onClick={() => restTimer.addTime(15)}
                          aria-label={t('Wydłuż przerwę o 15 sekund')}
                          className="h-10 shrink-0 rounded-xl bg-black/15 px-3 text-sm font-semibold tabular-nums active:bg-black/25"
                        >
                          +15 s
                        </button>
                        <button
                          type="button"
                          onClick={dismissRest}
                          aria-label={t('Pomiń przerwę')}
                          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black/15 active:bg-black/25"
                        >
                          <X className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}

        </form>
      </FormProvider>
    </div>
  )
}

const SET_CONFETTI_COLORS = [
  '#a3e635', // bright lime
  '#f97316', // vivid orange
  '#3b82f6', // electric blue
  '#facc15', // gold
  '#ec4899', // magenta
  '#10b981', // emerald
];

const RIR_OPTIONS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4] as const;

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  rotationSpeed: number;
  tiltPhase: number;
  tiltSpeed: number;
  life: number;
  maxLife: number;
  isCircle: boolean;
}

const activeConfettiParticles: ConfettiParticle[] = [];
let confettiCanvasEl: HTMLCanvasElement | null = null;
let confettiRafId: number | null = null;
let confettiLastTime = 0;

function stepConfetti(now: number) {
  if (!confettiCanvasEl) {
    confettiRafId = null;
    return;
  }
  const ctx = confettiCanvasEl.getContext('2d');
  if (!ctx) {
    confettiCanvasEl.remove();
    confettiCanvasEl = null;
    confettiRafId = null;
    return;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth;
  const h = window.innerHeight;
  const targetW = Math.floor(w * dpr);
  const targetH = Math.floor(h * dpr);
  if (confettiCanvasEl.width !== targetW || confettiCanvasEl.height !== targetH) {
    confettiCanvasEl.width = targetW;
    confettiCanvasEl.height = targetH;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const dt = confettiLastTime ? Math.min((now - confettiLastTime) / 16.67, 2.5) : 1;
  confettiLastTime = now;

  for (let i = activeConfettiParticles.length - 1; i >= 0; i--) {
    const p = activeConfettiParticles[i];
    p.life += dt;
    if (p.life >= p.maxLife) {
      activeConfettiParticles.splice(i, 1);
      continue;
    }

    p.vx *= Math.pow(0.965, dt);
    p.vy = p.vy * Math.pow(0.965, dt) + 0.25 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rotation += p.rotationSpeed * dt;
    p.tiltPhase += p.tiltSpeed * dt;

    const progress = p.life / p.maxLife;
    const alpha = progress > 0.65 ? Math.max(0, 1 - (progress - 0.65) / 0.35) : 1;
    const tilt = Math.cos(p.tiltPhase);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    ctx.fillStyle = p.color;

    if (p.isCircle) {
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-p.size / 2, (-p.size * 0.55 * tilt) / 2, p.size, Math.max(1.5, Math.abs(p.size * 0.55 * tilt)));
    }
    ctx.restore();
  }

  if (activeConfettiParticles.length > 0) {
    confettiRafId = window.requestAnimationFrame(stepConfetti);
  } else {
    confettiCanvasEl.remove();
    confettiCanvasEl = null;
    confettiRafId = null;
    confettiLastTime = 0;
  }
}

/** Fires a crisp canvas confetti burst anchored to the clicked completion button. */
function fireSetConfetti(el: HTMLElement | null) {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !el) return;

  const rect = el.getBoundingClientRect();
  const ox = rect.left + rect.width / 2;
  const oy = rect.top + rect.height / 2;

  for (let i = 0; i < 32; i++) {
    // Bias angles upward and inward so particles stay visible on the right edge of mobile screens
    const angle = -Math.PI * 1.08 + Math.random() * (Math.PI * 1.24);
    const speed = 3.8 + Math.random() * 6.2;
    activeConfettiParticles.push({
      x: ox,
      y: oy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.5,
      size: 6 + Math.random() * 4.5,
      color: SET_CONFETTI_COLORS[i % SET_CONFETTI_COLORS.length],
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 0.28,
      tiltPhase: Math.random() * Math.PI * 2,
      tiltSpeed: 0.14 + Math.random() * 0.18,
      life: 0,
      maxLife: 44 + Math.random() * 24,
      isCircle: i % 4 === 0,
    });
  }

  if (!confettiCanvasEl) {
    confettiCanvasEl = document.createElement('canvas');
    confettiCanvasEl.setAttribute('aria-hidden', 'true');
    confettiCanvasEl.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:9999;';
    document.body.appendChild(confettiCanvasEl);
  }

  if (confettiRafId === null) {
    confettiLastTime = 0;
    confettiRafId = window.requestAnimationFrame(stepConfetti);
  }
}

/** Compact RIR button placed before the completion button; stores value as `rpe = 10 - rir`. */
function RirButton({
  value,
  onChange,
  isActive,
}: {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  isActive: boolean;
}) {
  const [open, setOpen] = useState(false);
  const hasValue = value !== undefined && value !== null && Number(value) > 0;
  const rir = hasValue ? Math.max(0, Math.round((10 - Number(value)) * 10) / 10) : null;

  const handleSelectRir = (nextRir: number) => {
    haptic('tap');
    onChange(rir === nextRir ? undefined : 10 - nextRir);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={
            rir !== null
              ? t('RIR {rir} — zmień powtórzenia w zapasie', { rir })
              : t('Ustaw RIR (powtórzenia w zapasie)')
          }
          className={cn(
            'flex h-11 w-full flex-col items-center justify-center rounded-xl transition-[transform,background-color,border-color] press',
            rir !== null
              ? 'bg-primary/15 text-primary ring-1 ring-primary/30'
              : isActive
                ? 'border border-border/80 bg-background text-muted-foreground'
                : 'bg-secondary text-muted-foreground'
          )}
        >
          {rir !== null ? (
            <>
              <span className="font-display text-base font-bold leading-none tabular-nums">{rir}</span>
              <span className="mt-0.5 text-[8px] font-bold uppercase leading-none tracking-wider opacity-75">RIR</span>
            </>
          ) : (
            <span className="text-[11px] font-semibold uppercase tracking-wide">RIR</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        side="top"
        className="w-64 p-3"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-semibold">{t('RIR (powtórzenia w zapasie)')}</p>
            <p className="text-[11px] text-muted-foreground">
              {rir !== null ? rpeToRir(10 - rir) : t('Ile powtórzeń zostało?')}
            </p>
          </div>
          {rir !== null && (
            <button
              type="button"
              onClick={() => {
                haptic('tap');
                onChange(undefined);
                setOpen(false);
              }}
              className="rounded-lg px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              {t('Wyczyść')}
            </button>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {RIR_OPTIONS.map((option) => {
            const selected = rir === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() => handleSelectRir(option)}
                className={cn(
                  'flex h-10 flex-col items-center justify-center rounded-xl border text-sm font-bold tabular-nums transition-all press',
                  selected
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border/60 bg-secondary/40 text-foreground hover:bg-secondary'
                )}
              >
                <span className="leading-none">{option}</span>
                {option === 0 && (
                  <span className={cn('mt-0.5 text-[9px] font-medium leading-none', selected ? 'text-primary-foreground/85' : 'text-muted-foreground')}>
                    {t('upadek')}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Numeric set input flanked by `-` and `+` stepper buttons. */
function SetStepperInput({
  value,
  onChange,
  onBlur,
  name,
  stepDelta,
  inputStep,
  inputMode,
  ariaLabel,
  decreaseLabel,
  increaseLabel,
  isActive,
  hasError,
  isCompleted,
  onStep,
}: {
  value: number | string | undefined;
  onChange: (value: number | React.ChangeEvent<HTMLInputElement>) => void;
  onBlur: () => void;
  name: string;
  stepDelta: number;
  inputStep?: string;
  inputMode: 'decimal' | 'numeric';
  ariaLabel: string;
  decreaseLabel: string;
  increaseLabel: string;
  isActive: boolean;
  hasError: boolean;
  isCompleted: boolean;
  onStep: () => void;
}) {
  const adjust = (delta: number) => {
    const current = Number(value) || 0;
    const next = Math.max(0, Math.round((current + delta) * 100) / 100);
    haptic('tap');
    onChange(next);
    onStep();
  };

  return (
    <div
      className={cn(
        'flex h-11 min-w-0 items-center overflow-hidden rounded-xl transition-colors',
        isCompleted
          ? 'bg-transparent'
          : isActive
            ? 'bg-background ring-1 ring-primary/60'
            : 'bg-secondary',
        hasError && 'ring-1 ring-destructive'
      )}
    >
      <button
        type="button"
        onClick={() => adjust(-stepDelta)}
        aria-label={decreaseLabel}
        className="grid h-full w-5 shrink-0 place-items-center text-muted-foreground transition-colors press active:bg-foreground/10 active:text-foreground sm:w-5"
      >
        <Minus className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.5} />
      </button>
      <Input
        type="number"
        inputMode={inputMode}
        step={inputStep}
        min={0}
        placeholder="0"
        aria-label={ariaLabel}
        name={name}
        value={value ?? ''}
        onBlur={onBlur}
        onFocus={selectAllOnFocus}
        onChange={(e) => {
          onChange(e);
          onStep();
        }}
        className="h-full min-w-0 flex-1 rounded-none border-0 bg-transparent px-0 text-center font-display text-[1.125rem] font-bold leading-none tabular-nums focus-visible:border-0 sm:text-[1.375rem] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <button
        type="button"
        onClick={() => adjust(stepDelta)}
        aria-label={increaseLabel}
        className="grid h-full w-5 shrink-0 place-items-center text-muted-foreground transition-colors press active:bg-foreground/10 active:text-foreground sm:w-5"
      >
        <Plus className="h-3 w-3 sm:h-3.5 sm:w-3.5" strokeWidth={2.5} />
      </button>
    </div>
  );
}

const SET_SWIPE_OFFSET = 72;
const SET_SWIPE_VELOCITY = 450;

/**
 * Wraps a set row with horizontal drag gestures:
 * - drag right: clone the set (reveals Copy icon)
 * - drag left: request set deletion (reveals Trash icon)
 */
function SwipeableSetRow({
  isCompleted,
  isActive,
  onClone,
  onRequestDelete,
  children,
}: {
  isCompleted: boolean;
  isActive: boolean;
  onClone: () => void;
  onRequestDelete: () => void;
  children: React.ReactNode;
}) {
  const x = useMotionValue(0);
  const armedSideRef = useRef<'left' | 'right' | null>(null);

  const cloneBgOpacity = useTransform(x, [0, 8], [0, 1]);
  const cloneContentOpacity = useTransform(x, [12, SET_SWIPE_OFFSET], [0.45, 1]);
  const cloneIconScale = useTransform(x, [12, SET_SWIPE_OFFSET], [0.8, 1.15]);

  const deleteBgOpacity = useTransform(x, [-8, 0], [1, 0]);
  const deleteContentOpacity = useTransform(x, [-SET_SWIPE_OFFSET, -12], [1, 0.45]);
  const deleteIconScale = useTransform(x, [-SET_SWIPE_OFFSET, -12], [1.15, 0.8]);

  const handleDrag = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.x <= -SET_SWIPE_OFFSET && armedSideRef.current !== 'left') {
      armedSideRef.current = 'left';
      haptic('tap');
    } else if (info.offset.x >= SET_SWIPE_OFFSET && armedSideRef.current !== 'right') {
      armedSideRef.current = 'right';
      haptic('tap');
    } else if (Math.abs(info.offset.x) < SET_SWIPE_OFFSET) {
      armedSideRef.current = null;
    }
  };

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    armedSideRef.current = null;
    if (info.offset.x >= SET_SWIPE_OFFSET || (info.offset.x >= 36 && info.velocity.x >= SET_SWIPE_VELOCITY)) {
      onClone();
    } else if (info.offset.x <= -SET_SWIPE_OFFSET || (info.offset.x <= -36 && info.velocity.x <= -SET_SWIPE_VELOCITY)) {
      onRequestDelete();
    }
  };

  return (
    <div className="relative overflow-hidden rounded-xl">
      {/* Revealed action backdrops */}
      <motion.div
        aria-hidden
        style={{ opacity: cloneBgOpacity }}
        className="pointer-events-none absolute inset-0 flex items-center justify-start bg-primary pl-4 text-primary-foreground"
      >
        <motion.div style={{ opacity: cloneContentOpacity, scale: cloneIconScale }} className="flex items-center gap-1.5">
          <Copy className="h-4 w-4" />
          <span className="text-xs font-semibold">{t('Klonuj')}</span>
        </motion.div>
      </motion.div>

      <motion.div
        aria-hidden
        style={{ opacity: deleteBgOpacity }}
        className="pointer-events-none absolute inset-0 flex items-center justify-end bg-destructive pr-4 text-destructive-foreground"
      >
        <motion.div style={{ opacity: deleteContentOpacity, scale: deleteIconScale }} className="flex items-center gap-1.5">
          <span className="text-xs font-semibold">{t('Usuń')}</span>
          <Trash2 className="h-4 w-4" />
        </motion.div>
      </motion.div>

      {/* Opaque card base keeps backdrops hidden until dragged */}
      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.45}
        onDrag={handleDrag}
        onDragEnd={handleDragEnd}
        style={{ x, touchAction: 'pan-y' }}
        className="relative rounded-xl bg-card"
      >
        <div
          className={cn(
            'rounded-xl transition-colors',
            isCompleted ? 'bg-volt/10' : isActive ? 'bg-primary/10' : ''
          )}
        >
          {children}
        </div>
      </motion.div>
    </div>
  );
}

function ExerciseCard({ index, exerciseDetails, onRemoveExercise, isLoadingExercises, userId, onSetCompleted }: { index: number, exerciseDetails: Exercise | undefined, onRemoveExercise: () => void, isLoadingExercises: boolean, userId: string | null, onSetCompleted?: (restSeconds: number) => void }) {
  const { control, watch, setValue, getValues } = useFormContext<LogFormValues>();
  const { fields, append, insert, remove } = useFieldArray({
    control,
    name: `exerciseSeries.${index}.sets`
  });
  const [validationErrors, setValidationErrors] = useState<Record<number, string>>({});
  const [pendingDeleteSetIndex, setPendingDeleteSetIndex] = useState<number | null>(null);
  const { toast } = useToast();

  // Get exercise type from exercise details
  const exerciseType: ExerciseType = exerciseDetails?.type || 'weight';

  // The plate calculator opens on the exercise's top set — the load people
  // actually need help building.
  const watchedSets = watch(`exerciseSeries.${index}.sets`);
  const heaviestPlannedWeight = useMemo(
    () => (watchedSets ?? []).reduce((max, set) => Math.max(max, Number(set?.weight) || 0), 0),
    [watchedSets]
  );

  // Fetch exercise history for progress comparison
  const exerciseId = watch(`exerciseSeries.${index}.exerciseId`);
  const { data: exerciseHistory, isLoading: isHistoryLoading } = useExerciseHistory(
    exerciseId || exerciseDetails?.id || null,
    userId
  );

  // Validation function for a set - depends on exercise type
  const validateSet = (setIndex: number): { valid: boolean; error?: string } =>
    validateSetValues(exerciseType, {
      reps: watch(`exerciseSeries.${index}.sets.${setIndex}.reps`),
      weight: watch(`exerciseSeries.${index}.sets.${setIndex}.weight`),
      duration: watch(`exerciseSeries.${index}.sets.${setIndex}.duration`),
    });

  // Handle set completion with validation; returns true if the set was marked completed
  const handleSetCompletion = (setIndex: number, currentValue: boolean): boolean => {
    // If trying to mark as complete (not unchecking), validate first
    if (!currentValue) {
      const validation = validateSet(setIndex);
      if (!validation.valid) {
        haptic('warning');
        setValidationErrors(prev => ({ ...prev, [setIndex]: validation.error || t('Uzupełnij wymagane pola') }));
        toast({
          title: t('Uzupełnij dane'),
          description: validation.error || t('Wprowadź wymagane dane przed zatwierdzeniem serii.'),
          variant: "destructive",
        });
        return false;
      }
    }

    // Clear validation error for this set
    setValidationErrors(prev => {
      const newErrors = { ...prev };
      delete newErrors[setIndex];
      return newErrors;
    });

    // Toggle the completion status
    setValue(`exerciseSeries.${index}.sets.${setIndex}.completed`, !currentValue);
    haptic('tap');

    // Kick off the rest countdown when a set gets checked off
    if (!currentValue) {
      const rest = Number(watch(`exerciseSeries.${index}.sets.${setIndex}.restTimeSeconds`)) || 0;
      onSetCompleted?.(rest);
      return true;
    }

    return false;
  };

  // Clear validation error when user changes input
  const clearValidationError = (setIndex: number) => {
    if (validationErrors[setIndex]) {
      const validation = validateSet(setIndex);
      if (validation.valid) {
        setValidationErrors(prev => {
          const newErrors = { ...prev };
          delete newErrors[setIndex];
          return newErrors;
        });
      }
    }
  };

  const handleAddSet = () => {
    if (fields.length > 0) {
      const lastSetIndex = fields.length - 1;
      const lastReps = watch(`exerciseSeries.${index}.sets.${lastSetIndex}.reps`);
      const lastWeight = watch(`exerciseSeries.${index}.sets.${lastSetIndex}.weight`);
      const lastType = watch(`exerciseSeries.${index}.sets.${lastSetIndex}.type`);
      const lastRest = watch(`exerciseSeries.${index}.sets.${lastSetIndex}.restTimeSeconds`);

      append({
        number: fields.length + 1,
        type: lastType || SetType.WorkingSet,
        reps: lastReps,
        weight: lastWeight,
        restTimeSeconds: Number(lastRest) || 60,
        completed: false
      });
    } else {
      append({
        number: 1,
        type: SetType.WorkingSet,
        reps: 0,
        weight: 0,
        restTimeSeconds: 60,
        completed: false
      });
    }
  };

  const handleCloneSet = (setIndex: number) => {
    const source = getValues(`exerciseSeries.${index}.sets.${setIndex}`);
    if (!source) return;
    insertSetAfter(setIndex, {
      number: setIndex + 2,
      type: source.type || SetType.WorkingSet,
      reps: source.reps ?? 0,
      weight: source.weight ?? 0,
      restTimeSeconds: Number(source.restTimeSeconds) || 60,
      duration: source.duration,
      completed: false,
    });
  };

  // Drop set: zaraz po serii, ~20% mniej ciężaru, te same powtórzenia.
  const handleAddDropSet = (setIndex: number) => {
    const source = getValues(`exerciseSeries.${index}.sets.${setIndex}`);
    if (!source) return;
    insertSetAfter(setIndex, {
      ...dropSetFrom({
        reps: source.reps ?? 0,
        weight: source.weight ?? 0,
        duration: source.duration,
        restTimeSeconds: Number(source.restTimeSeconds) || 60,
      }),
      number: setIndex + 2,
    });
  };

  const insertSetAfter = (setIndex: number, set: LogFormValues['exerciseSeries'][number]['sets'][number]) => {
    insert(setIndex + 1, set);
    setValidationErrors(prev => {
      const next: Record<number, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        const idx = Number(k);
        next[idx >= setIndex + 1 ? idx + 1 : idx] = v;
      }
      return next;
    });
    haptic('tap');
  };

  const confirmDeleteSet = () => {
    if (pendingDeleteSetIndex === null) return;
    const removeIdx = pendingDeleteSetIndex;
    remove(removeIdx);
    setValidationErrors(prev => {
      const next: Record<number, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        const idx = Number(k);
        if (idx < removeIdx) next[idx] = v;
        else if (idx > removeIdx) next[idx - 1] = v;
      }
      return next;
    });
    haptic('tap');
    setPendingDeleteSetIndex(null);
  };

  const tempo = watch(`exerciseSeries.${index}.tempo`);
  const tip = watch(`exerciseSeries.${index}.tip`);

  // One rest value per exercise (shown in the footer stepper); editing it
  // writes through to every set so the data model stays per-set.
  const restSeconds = Number(watch(`exerciseSeries.${index}.sets.0.restTimeSeconds`)) || 0;
  const handleRestChange = (delta: number) => {
    const next = Math.min(600, Math.max(0, restSeconds + delta));
    fields.forEach((_, i) => setValue(`exerciseSeries.${index}.sets.${i}.restTimeSeconds`, next));
  };

  // Label + input columns differ by exercise type; rows and their heading share one template.
  const gridColumns =
    exerciseType === 'weight'
      ? 'grid-cols-[1.25rem_minmax(2rem,0.42fr)_minmax(0,1.12fr)_minmax(0,1fr)_2.125rem_2.375rem]'
      : 'grid-cols-[1.25rem_minmax(2.25rem,0.5fr)_minmax(0,1.7fr)_2.125rem_2.375rem]';

  const inputClass = (isActive: boolean, hasError: boolean, isCompleted: boolean) =>
    cn(
      'h-11 rounded-xl px-1 text-center font-display text-[1.5rem] font-bold tabular-nums',
      isCompleted && 'bg-transparent',
      isActive && 'bg-background ring-1 ring-primary/60',
      hasError && 'ring-1 ring-destructive'
    );

  /** Tap the last result to start from it; most sets repeat or nudge last time's numbers. */
  const applyPrevious = (setIndex: number) => {
    const previous = exerciseHistory?.sets[setIndex];
    if (!previous) return;
    haptic('tap');
    if (exerciseType === 'duration') {
      setValue(`exerciseSeries.${index}.sets.${setIndex}.duration`, previous.duration ?? 0);
    } else {
      setValue(`exerciseSeries.${index}.sets.${setIndex}.reps`, previous.reps);
      if (exerciseType === 'weight') setValue(`exerciseSeries.${index}.sets.${setIndex}.weight`, previous.weight);
    }
    clearValidationError(setIndex);
  };

  const previousLabel = (setIndex: number) => {
    const previous = exerciseHistory?.sets[setIndex];
    if (!previous) return '–';
    if (exerciseType === 'duration') return previous.duration ? `${previous.duration} s` : '–';
    if (exerciseType === 'reps') return `${previous.reps}×`;
    return `${previous.weight}×${previous.reps}`;
  };

  return (
    <div>
      <div className="flex items-start gap-1 pb-3 pt-1">
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 font-display text-xl font-bold uppercase leading-[1]">
            {exerciseDetails?.name || (isLoadingExercises ? t('Ładowanie...') : t('Wybierz ćwiczenie'))}
          </h2>
          {(tempo || exerciseHistory) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted-foreground">
              {tempo && <span>{t('Tempo {tempo}', { tempo })}</span>}
              {tempo && exerciseHistory && <span aria-hidden>·</span>}
              {exerciseHistory && (
                <ExerciseHistoryBadge lastWorkoutDate={exerciseHistory.lastWorkoutDate} lastWorkoutName={exerciseHistory.lastWorkoutName} />
              )}
            </div>
          )}
          {tip && <p className="mt-1 text-[13px] italic text-muted-foreground">{t('Wskazówka: {tip}', { tip })}</p>}
        </div>
        {exerciseType === 'weight' && <PlateCalculator targetWeight={heaviestPlannedWeight} />}
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <button type="button" aria-label={t('Usuń ćwiczenie')} className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-muted-foreground active:bg-secondary">
              <Trash2 className="h-4 w-4" />
            </button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('Usunąć ćwiczenie?')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('Wszystkie serie tego ćwiczenia zostaną utracone.')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
              <AlertDialogAction onClick={onRemoveExercise} className="bg-destructive text-destructive-foreground">
                {t('Usuń')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      {/* Adding a set stays at the top, above the table: new sets appear
      right under it (newest first), so it never drifts out of reach. */}
      <div className="mb-2 flex items-center gap-2">
        <Button type="button" variant="secondary" size="sm" id="add-series-button" className="flex-1" onClick={handleAddSet}>
          <PlusCircle /> {t('Dodaj serię')}
        </Button>
        {fields.length > 0 && (
          <div className="flex h-10 shrink-0 items-center gap-0.5 rounded-xl bg-secondary px-1" aria-label={t('Przerwa między seriami')}>
            <Timer className="ml-1.5 h-3.5 w-3.5 text-muted-foreground" />
            <button
              type="button"
              aria-label={t('Skróć przerwę o 15 sekund')}
              onClick={() => handleRestChange(-15)}
              className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground active:bg-background"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[2.75rem] text-center text-[13px] font-semibold tabular-nums">{restSeconds} s</span>
            <button
              type="button"
              aria-label={t('Wydłuż przerwę o 15 sekund')}
              onClick={() => handleRestChange(15)}
              className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground active:bg-background"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      <div className="rounded-xl bg-card p-1.5">
        {/* Column labels mirror the set rows below */}
        <div className={cn('font-label grid items-center gap-1 px-0.5 pb-1.5 pt-1 text-center text-[9px] font-bold tracking-[0.02em] text-muted-foreground [&>span]:truncate', gridColumns)}>
          <span title={t('Seria')}>
            <span aria-hidden>#</span>
            <span className="sr-only">{t('Seria')}</span>
          </span>
          <span>{t('Ostatnio')}</span>
          {exerciseType === 'weight' ? (
            <>
              <span>kg</span>
              <span>{t('Powt.')}</span>
            </>
          ) : (
            <span>{exerciseType === 'reps' ? t('Powtórzenia') : t('Czas (s)')}</span>
          )}
          <span>RIR</span>
          <span className="sr-only">{t('Zaliczona')}</span>
        </div>

        <AnimatePresence initial={false}>
          {/* Newest set on top: only the display order is reversed, setIndex stays
          the real position so numbering, validation and saved order are unchanged. */}
          {fields
            .map((setField, setIndex) => ({ setField, setIndex }))
            .reverse()
            .map(({ setField, setIndex }) => {
              const isCompleted = watch(`exerciseSeries.${index}.sets.${setIndex}.completed`);
              const sets = watch(`exerciseSeries.${index}.sets`);
              // Find the first uncompleted set to mark as active
              const firstUncompletedIndex = sets?.findIndex((s: any) => !s.completed);
              const isActive = firstUncompletedIndex === setIndex;
              const hasError = Boolean(validationErrors[setIndex]);

              return (
                <motion.div key={setField.id} {...listItemMotion}>
                  <SwipeableSetRow
                    isCompleted={Boolean(isCompleted)}
                    isActive={isActive}
                    onClone={() => handleCloneSet(setIndex)}
                    onRequestDelete={() => setPendingDeleteSetIndex(setIndex)}
                  >
                    <div
                      className={cn(
                        'grid items-center gap-1 px-0.5 py-1',
                        gridColumns
                      )}
                    >
                      {/* Set number opens the set menu (openGym-style): failure, drop set,
                    copy, note, warm-up, type, rest after the set, delete. */}
                      <FormField
                        control={control}
                        name={`exerciseSeries.${index}.sets.${setIndex}.type`}
                        render={({ field }) => {
                          const setType = field.value || SetType.WorkingSet;
                          const typeConfig = getSetTypeConfig(setType);
                          const isWorkingSet = setType === SetType.WorkingSet;
                          const set = sets?.[setIndex];
                          const note = set?.note ?? '';
                          return (
                            <FormItem className="space-y-0">
                              <FormControl>
                                <SetActionsSheet
                                  setNumber={setIndex + 1}
                                  subtitle={set ? describeSet(set, exerciseType, t('powt.')) : undefined}
                                  type={setType}
                                  onTypeChange={field.onChange}
                                  onAddDropSet={exerciseType === 'weight' ? () => handleAddDropSet(setIndex) : undefined}
                                  onCopy={() => handleCloneSet(setIndex)}
                                  note={note}
                                  onNoteChange={(value) =>
                                    setValue(`exerciseSeries.${index}.sets.${setIndex}.note`, value || undefined, { shouldDirty: true })
                                  }
                                  restSeconds={Number(set?.restTimeSeconds) || 0}
                                  onRestChange={(seconds) =>
                                    setValue(`exerciseSeries.${index}.sets.${setIndex}.restTimeSeconds`, seconds, { shouldDirty: true })
                                  }
                                  onDelete={() => setPendingDeleteSetIndex(setIndex)}
                                  renderTrigger={
                                    <button
                                      type="button"
                                      aria-label={t('Seria {number}: {type}. Otwórz menu serii', { number: setIndex + 1, type: typeConfig.name })}
                                      className={cn(
                                        'flex h-11 w-full items-center justify-center rounded-lg text-xs font-semibold tabular-nums active:bg-secondary',
                                        isWorkingSet ? 'text-muted-foreground/80' : cn(typeConfig.bgColorClass, typeConfig.colorClass)
                                      )}
                                    >
                                      <SetNumberMark type={setType} number={setIndex + 1} hasNote={Boolean(note.trim())} />
                                    </button>
                                  }
                                />
                              </FormControl>
                            </FormItem>
                          );
                        }}
                      />

                      <button
                        type="button"
                        disabled={!exerciseHistory?.sets[setIndex]}
                        onClick={() => applyPrevious(setIndex)}
                        aria-label={t('Wpisz wynik z poprzedniego treningu')}
                        className="truncate rounded-lg py-1 text-center text-[11px] font-medium tabular-nums text-muted-foreground active:bg-secondary"
                      >
                        {previousLabel(setIndex)}
                      </button>

                      {/* Conditional fields based on exercise type */}
                      {exerciseType === 'weight' ? (
                        <>
                          <FormField
                            control={control}
                            name={`exerciseSeries.${index}.sets.${setIndex}.weight`}
                            render={({ field }) => (
                              <FormItem className="min-w-0 space-y-0">
                                <FormControl>
                                  <SetStepperInput
                                    value={field.value}
                                    onChange={field.onChange}
                                    onBlur={field.onBlur}
                                    name={field.name}
                                    stepDelta={5}
                                    inputStep="0.5"
                                    inputMode="decimal"
                                    ariaLabel={t('Ciężar w kilogramach')}
                                    decreaseLabel={t('Zmniejsz ciężar o 5 kg')}
                                    increaseLabel={t('Zwiększ ciężar o 5 kg')}
                                    isActive={isActive}
                                    hasError={hasError && (field.value === undefined || field.value === null || (field.value as unknown) === '')}
                                    isCompleted={Boolean(isCompleted)}
                                    onStep={() => clearValidationError(setIndex)}
                                  />
                                </FormControl>
                              </FormItem>
                            )}
                          />

                          <FormField
                            control={control}
                            name={`exerciseSeries.${index}.sets.${setIndex}.reps`}
                            render={({ field }) => (
                              <FormItem className="min-w-0 space-y-0">
                                <FormControl>
                                  <SetStepperInput
                                    value={field.value}
                                    onChange={field.onChange}
                                    onBlur={field.onBlur}
                                    name={field.name}
                                    stepDelta={1}
                                    inputMode="numeric"
                                    ariaLabel={t('Liczba powtórzeń')}
                                    decreaseLabel={t('Zmniejsz liczbę powtórzeń o 1')}
                                    increaseLabel={t('Zwiększ liczbę powtórzeń o 1')}
                                    isActive={isActive}
                                    hasError={hasError && (!field.value || field.value <= 0)}
                                    isCompleted={Boolean(isCompleted)}
                                    onStep={() => clearValidationError(setIndex)}
                                  />
                                </FormControl>
                              </FormItem>
                            )}
                          />
                        </>
                      ) : exerciseType === 'reps' ? (
                        <FormField
                          control={control}
                          name={`exerciseSeries.${index}.sets.${setIndex}.reps`}
                          render={({ field }) => (
                            <FormItem className="min-w-0 space-y-0">
                              <FormControl>
                                <SetStepperInput
                                  value={field.value}
                                  onChange={field.onChange}
                                  onBlur={field.onBlur}
                                  name={field.name}
                                  stepDelta={1}
                                  inputMode="numeric"
                                  ariaLabel={t('Liczba powtórzeń')}
                                  decreaseLabel={t('Zmniejsz liczbę powtórzeń o 1')}
                                  increaseLabel={t('Zwiększ liczbę powtórzeń o 1')}
                                  isActive={isActive}
                                  hasError={hasError && (!field.value || field.value <= 0)}
                                  isCompleted={Boolean(isCompleted)}
                                  onStep={() => clearValidationError(setIndex)}
                                />
                              </FormControl>
                            </FormItem>
                          )}
                        />
                      ) : (
                        <FormField
                          control={control}
                          name={`exerciseSeries.${index}.sets.${setIndex}.duration`}
                          render={({ field }) => (
                            <FormItem className="min-w-0 space-y-0">
                              <FormControl>
                                <Input
                                  type="number"
                                  inputMode="numeric"
                                  placeholder="0"
                                  aria-label={t('Czas w sekundach')}
                                  {...field}
                                  onFocus={selectAllOnFocus}
                                  onChange={(e) => {
                                    field.onChange(e);
                                    clearValidationError(setIndex);
                                  }}
                                  className={inputClass(isActive, hasError && (!field.value || field.value <= 0), Boolean(isCompleted))}
                                />
                              </FormControl>
                            </FormItem>
                          )}
                        />
                      )}

                      <FormField
                        control={control}
                        name={`exerciseSeries.${index}.sets.${setIndex}.rpe`}
                        render={({ field }) => (
                          <FormItem className="space-y-0">
                            <FormControl>
                              <RirButton
                                value={field.value}
                                onChange={field.onChange}
                                isActive={isActive}
                              />
                            </FormControl>
                          </FormItem>
                        )}
                      />

                      <FormField
                        control={control}
                        name={`exerciseSeries.${index}.sets.${setIndex}.completed`}
                        render={({ field }) => (
                          <FormItem className="space-y-0">
                            <FormControl>
                              <button
                                type="button"
                                aria-label={field.value ? t('Cofnij ukończenie serii') : t('Oznacz serię jako ukończoną')}
                                onClick={(e) => {
                                  const btn = e.currentTarget;
                                  if (handleSetCompletion(setIndex, Boolean(field.value))) {
                                    fireSetConfetti(btn);
                                  }
                                }}
                                className={cn(
                                  'grid h-11 w-11 place-items-center rounded-xl transition-[transform,background-color,border-color] press',
                                  field.value
                                    ? 'bg-volt text-volt-foreground'
                                    : hasError
                                      ? 'animate-shake bg-destructive/15 text-destructive'
                                      : isActive
                                        ? 'border-2 border-primary bg-primary/10 active:bg-primary/20'
                                        : 'border border-border/80 bg-secondary active:bg-secondary/70'
                                )}
                              >
                                {field.value ? (
                                  <Check className="h-5 w-5" strokeWidth={3} />
                                ) : hasError ? (
                                  <AlertCircle className="h-5 w-5" />
                                ) : null}
                              </button>
                            </FormControl>
                          </FormItem>
                        )}
                      />
                    </div>
                    {sets?.[setIndex]?.note?.trim() && (
                      <p className="truncate px-2 pb-1.5 text-xs italic text-muted-foreground">
                        {sets[setIndex].note}
                      </p>
                    )}
                  </SwipeableSetRow>
                </motion.div>
              )
            })}
        </AnimatePresence>
      </div>

      <AlertDialog open={pendingDeleteSetIndex !== null} onOpenChange={(open) => !open && setPendingDeleteSetIndex(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Usunąć serię?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('Seria {number} zostanie usunięta z tego ćwiczenia.', { number: (pendingDeleteSetIndex ?? 0) + 1 })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteSet} className="bg-destructive text-destructive-foreground">
              {t('Usuń')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/** "Co mnie czeka": exercises at a glance in a sheet, with the start button under the thumb. */
function WorkoutPreviewSheet({ trigger, title, description, exerciseSeries, actionLabel, onAction, secondaryAction }: {
  trigger: React.ReactNode;
  title: string;
  description: string;
  exerciseSeries: ExerciseSeries[] | undefined;
  actionLabel: string;
  onAction: () => void;
  /** Dodatkowy przycisk nad głównym, np. „Oznacz jako wykonany”. */
  secondaryAction?: { label: string; icon?: React.ReactNode; onClick: () => void };
}) {
  return (
    <Sheet>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent side="bottom" className="template-preview-sheet flex flex-col">
        <SheetHeader>
          <SheetTitle className="font-display text-[2rem] font-bold uppercase leading-none">{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        <div className="no-scrollbar mt-2 min-h-0 flex-1 overflow-y-auto">
          <WorkoutExercisesPreview exerciseSeries={exerciseSeries} />
        </div>
        {secondaryAction && (
          <SheetClose asChild>
            <Button onClick={secondaryAction.onClick} size="lg" variant="secondary" className="mt-3 w-full shrink-0">
              {secondaryAction.icon} {secondaryAction.label}
            </Button>
          </SheetClose>
        )}
        <SheetClose asChild>
          <Button onClick={onAction} size="lg" className={cn('w-full shrink-0', secondaryAction ? 'mt-2' : 'mt-3')}>
            <Play className="fill-current" /> {actionLabel}
          </Button>
        </SheetClose>
      </SheetContent>
    </Sheet>
  );
}

/**
 * Czy plan jest challenge. Plany zapisane przed zmianą mają flagę na dniach zamiast na planie —
 * wtedy też uznajemy je za challenge, dopóki trener ich nie zapisze ponownie.
 */
function isChallengePlan(plan: TrainingPlan) {
  return plan.isChallenge ?? !!plan.stages?.some(stage =>
    stage.weeks?.some(week => week.days?.some(day => typeof day === 'object' && !!day?.isChallenge))
  );
}

/** Ile treningów planu (challenge = wszystkie dni treningowe) sportowiec już wykonał. */
function challengeProgress(plan: TrainingPlan, completedDays?: Set<string>) {
  let total = 0;
  let done = 0;
  if (!isChallengePlan(plan)) return { total, done };
  plan.stages?.forEach((stage, s) => stage.weeks?.forEach((week, w) => week.days?.forEach((day, d) => {
    if (typeof day === 'object' && day) {
      total += 1;
      if (completedDays?.has(planDayKey(s, w, d))) done += 1;
    }
  })));
  return { total, done };
}

/** Sposób oznaczania dni planu: szybkie oznaczenie i jego cofnięcie (tylko w aktywnym planie). */
interface PlanDayActions {
  onStartWorkout: (workout: Workout, planDay: PlanDayRef) => void;
  /** Dni planu już wykonane przez sportowca (`planDayKey`). */
  completedDays?: Set<string>;
  /** Pokazuje ✓ przy wykonanych dniach także poza challenge. */
  trackProgress?: boolean;
  onQuickComplete?: (workout: Workout, planDay: PlanDayRef) => void;
  /** Dni oznaczone bez sesji, które można cofnąć (`planDayKey`). */
  quickDays?: Set<string>;
  onUndoQuick?: (planDay: PlanDayRef) => void;
  /** Wyróżniony dzień — najbliższy trening do zrobienia (`planDayKey`). */
  highlightDay?: string;
  /** Nazwy dni tygodnia zamiast „Dzień N”. */
  weekdayLabels?: string[];
}

/** Dni jednego tygodnia planu; dzień treningowy otwiera podgląd z przyciskiem startu. */
function PlanWeekDays({ plan, stageIndex, weekIndex, days, onStartWorkout, completedDays, trackProgress, onQuickComplete, quickDays, onUndoQuick, highlightDay, weekdayLabels }: PlanDayActions & {
  plan: TrainingPlan;
  stageIndex: number;
  weekIndex: number;
  days: DayPlan[] | undefined;
}) {
  const planIsChallenge = isChallengePlan(plan);
  const dayLabel = (dayIndex: number) => weekdayLabels?.[dayIndex] ?? t('Dzień {number}', { number: dayIndex + 1 });
  return (
    <div className="divide-y divide-border/50 overflow-hidden rounded-xl bg-secondary/50">
      {days?.map((day, dayIndex) => {
        if (day === 'Rest Day') {
          return (
            <div key={dayIndex} className="flex justify-between px-3 py-2.5 text-sm text-muted-foreground">
              <span>{dayLabel(dayIndex)}</span>
              <span>{t('Odpoczynek')}</span>
            </div>
          );
        }
        // It's a Workout object
        const planDay: PlanDayRef = { planId: plan.id, stage: stageIndex, week: weekIndex, day: dayIndex };
        const key = planDayKey(stageIndex, weekIndex, dayIndex);
        const challenge = planIsChallenge;
        const done = (challenge || !!trackProgress) && !!completedDays?.has(key);
        const highlighted = !done && highlightDay === key;
        const exercises = exercisesLabel(day.exerciseSeries?.length || 0);
        const secondaryAction = done
          ? (onUndoQuick && quickDays?.has(key)
            ? { label: t('Cofnij oznaczenie'), icon: <RotateCcw />, onClick: () => onUndoQuick(planDay) }
            : undefined)
          : (onQuickComplete
            ? { label: t('Oznacz jako wykonany'), icon: <CheckCircle2 />, onClick: () => onQuickComplete(day, planDay) }
            : undefined);
        return (
          <WorkoutPreviewSheet
            key={dayIndex}
            title={day.name}
            description={challenge
              ? t('{day} · {exercises} · Challenge', { day: dayLabel(dayIndex), exercises })
              : t('{day} · {exercises}', { day: dayLabel(dayIndex), exercises })}
            exerciseSeries={day.exerciseSeries}
            actionLabel={done ? t('Zrób ponownie') : t('Rozpocznij')}
            onAction={() => onStartWorkout(day, planDay)}
            secondaryAction={secondaryAction}
            trigger={
              <button
                type="button"
                className={cn(
                  'row-tap flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left',
                  challenge && 'bg-primary/10',
                  highlighted && 'bg-primary/10 ring-1 ring-inset ring-primary',
                  done && 'bg-primary/20'
                )}
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="block truncate text-sm font-semibold">{t('{day}: {name}', { day: dayLabel(dayIndex), name: day.name })}</span>
                    {challenge && (
                      <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary-foreground">
                        {t('Challenge')}
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {done ? t('Wykonany') : highlighted ? t('Następny trening · {exercises}', { exercises }) : exercises}
                  </span>
                </span>
                {done
                  ? <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
                  : <Play className="h-4 w-4 shrink-0 text-primary" />}
              </button>
            }
          />
        );
      })}
    </div>
  );
}

/** Etapy → tygodnie → dni planu; dzień można od razu rozpocząć. Challenge jest wyróżniony, a wykonany oznaczony. */
function PlanStagesAccordion({ plan, defaultStage, ...actions }: PlanDayActions & {
  plan: TrainingPlan;
  defaultStage?: string;
}) {
  return (
    <Accordion type="single" collapsible defaultValue={defaultStage} className="w-full">
      {plan.stages?.map((stage, stageIndex) => (
        <AccordionItem value={`stage-${stageIndex}`} key={stageIndex}>
          <AccordionTrigger>{stage.name}</AccordionTrigger>
          <AccordionContent>
            <div className="space-y-4">
              {stage.weeks?.map((week, weekIndex) => (
                <div key={weekIndex}>
                  <h4 className="eyebrow mb-1.5">{t('Tydzień {number}', { number: weekIndex + 1 })}</h4>
                  <PlanWeekDays plan={plan} stageIndex={stageIndex} weekIndex={weekIndex} days={week.days} {...actions} />
                </div>
              ))}
            </div>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

/**
 * Aktywny plan publiczny sportowca: postęp, tygodnie do przełączania (bieżący
 * otwarty), szybkie oznaczanie dni, zmiana kolejności i zakończenie planu.
 */
function ActivePlanCard({ plan, completedDays, quickLogs, onStartWorkout }: {
  plan: TrainingPlan;
  completedDays?: Set<string>;
  /** Logi oznaczone bez sesji, po `planDayKey` — do cofnięcia. */
  quickLogs: Map<string, string>;
  onStartWorkout: (workout: Workout, planDay: PlanDayRef) => void;
}) {
  const { toast } = useToast();
  const { updateDoc } = useUpdateDoc();
  const { deleteDoc } = useDeleteDoc();
  const weeks = plan.stages?.[0]?.weeks ?? [];
  const thisWeek = currentWeekIndex(plan);
  const [selectedWeek, setSelectedWeek] = useState(thisWeek);
  const [quickTarget, setQuickTarget] = useState<{ workout: Workout; planDay: PlanDayRef } | null>(null);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const weekdays = WEEKDAY_LABELS();

  useEffect(() => setSelectedWeek(thisWeek), [plan.id, thisWeek]);

  const progress = planProgress(plan, completedDays);
  const next = nextPendingDay(plan, completedDays, thisWeek);
  const quickDays = useMemo(() => new Set(quickLogs.keys()), [quickLogs]);
  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const finished = progress.total > 0 && progress.done >= progress.total;

  // Kolejność ustawiamy na pierwszym tygodniu (od bieżącego), w którym nic jeszcze nie zrobiono.
  const refWeek = firstEditableWeek(plan, completedDays, thisWeek) ?? firstEditableWeek(plan, completedDays);
  const lockedWeeks = weeks.filter((_, w) => weekHasCompletedDay(completedDays, 0, w)).length;

  const handleUndoQuick = async (planDay: PlanDayRef) => {
    const logId = quickLogs.get(planDayKey(planDay.stage, planDay.week, planDay.day));
    if (!logId) return;
    try {
      await deleteDoc('workoutLogs', logId);
      toast({ title: t('Cofnięto oznaczenie') });
    } catch (error) {
      console.error('Failed to undo plan day:', error);
      toast({ title: t('Błąd'), description: t('Nie udało się cofnąć oznaczenia.'), variant: 'destructive' });
    }
  };

  const handleReorder = async (positions: number[]) => {
    if (refWeek === null) return;
    try {
      await updateDoc('workoutPlans', plan.id, applyDayOrder(plan, positions, refWeek, completedDays));
      toast({ title: t('Zapisano kolejność dni') });
    } catch (error) {
      console.error('Failed to reorder plan days:', error);
      toast({ title: t('Błąd'), description: t('Nie udało się zapisać kolejności dni.'), variant: 'destructive' });
    }
  };

  const handleEnd = async () => {
    try {
      await updateDoc('workoutPlans', plan.id, { isActive: false, completedAt: new Date().toISOString() });
      toast({ title: t('Plan przeniesiony do archiwum') });
    } catch (error) {
      console.error('Failed to end plan:', error);
      toast({ title: t('Błąd'), description: t('Nie udało się zakończyć planu.'), variant: 'destructive' });
    }
  };

  return (
    <section data-tour="log-active-plan" className="overflow-hidden rounded-2xl bg-card">
      <PlanImageBanner imageUrl={plan.imageUrl} planName={plan.name} playGifOnce />
      <div className="bg-primary p-4 text-primary-foreground">
        <p className="text-xs font-semibold opacity-80">{t('Twój aktywny plan')}</p>
        <h2 className="mt-1 font-display text-3xl font-bold uppercase leading-none">{plan.name}</h2>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-primary-foreground/25">
          <div className="h-full rounded-full bg-primary-foreground transition-all" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-1.5 text-sm font-semibold">
          {finished
            ? t('Plan ukończony! {done}/{total} treningów', { done: progress.done, total: progress.total })
            : t('Tydzień {week} z {weeks} · {done}/{total} treningów', { week: thisWeek + 1, weeks: weeks.length, done: progress.done, total: progress.total })}
        </p>
      </div>

      <div className="space-y-3 p-3">
        {weeks.length > 1 && (
          <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3" role="tablist" aria-label={t('Tygodnie planu')}>
            {weeks.map((_, w) => {
              const weekDone = weeks[w].days.every((day, d) => typeof day !== 'object' || !!completedDays?.has(planDayKey(0, w, d)));
              return (
                <button
                  key={w}
                  type="button"
                  role="tab"
                  aria-selected={selectedWeek === w}
                  onClick={() => setSelectedWeek(w)}
                  className={cn(
                    'inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-sm font-semibold transition-colors',
                    selectedWeek === w ? 'bg-foreground text-background' : 'bg-secondary text-muted-foreground',
                    w === thisWeek && selectedWeek !== w && 'ring-1 ring-inset ring-primary'
                  )}
                >
                  {weekDone && <Check className="h-3.5 w-3.5" />}
                  {t('Tydzień {number}', { number: w + 1 })}
                </button>
              );
            })}
          </div>
        )}

        <PlanWeekDays
          plan={plan}
          stageIndex={0}
          weekIndex={selectedWeek}
          days={weeks[selectedWeek]?.days}
          onStartWorkout={onStartWorkout}
          completedDays={completedDays}
          trackProgress
          onQuickComplete={(workout, planDay) => setQuickTarget({ workout, planDay })}
          quickDays={quickDays}
          onUndoQuick={handleUndoQuick}
          highlightDay={next ? planDayKey(next.stage, next.week, next.day) : undefined}
          weekdayLabels={weekdays}
        />

        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" onClick={() => setReorderOpen(true)} disabled={refWeek === null}>
            {t('Zmień kolejność dni')}
          </Button>
          <AlertDialog open={endOpen} onOpenChange={setEndOpen}>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" className="text-destructive">{t('Zakończ plan')}</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('Zakończyć plan?')}</AlertDialogTitle>
                <AlertDialogDescription>{t('Plan trafi do archiwum w zakładce „Mój program” i zniknie ze strony głównej oraz ekranu treningu. Wykonane treningi zostaną w historii.')}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
                <AlertDialogAction onClick={handleEnd}>{t('Zakończ plan')}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <QuickCompleteDialog
        workout={quickTarget?.workout ?? null}
        planDay={quickTarget?.planDay ?? null}
        open={!!quickTarget}
        onOpenChange={open => { if (!open) setQuickTarget(null); }}
      />
      {refWeek !== null && (
        <ReorderPlanDaysSheet
          days={weeks[refWeek]?.days ?? []}
          open={reorderOpen}
          onOpenChange={setReorderOpen}
          onSave={handleReorder}
          lockedWeeks={lockedWeeks}
        />
      )}
    </section>
  );
}

/**
 * Plan przypisany przez trenera: osobista kopia sportowca (żeby mógł przestawiać dni
 * w każdej chwili i oznaczać je jako wykonane), z automatycznym rozpoczęciem
 * kolejnego tygodnia ze skopiowanymi danymi z poprzedniego tygodnia.
 */
function TrainerPlanCard({
  assignedPlan,
  personalCopy,
  myPlansLoading,
  planLogs,
  onStartWorkout,
}: {
  assignedPlan: TrainingPlan;
  personalCopy?: TrainingPlan;
  myPlansLoading: boolean;
  planLogs?: WorkoutLog[] | null;
  onStartWorkout: (workout: Workout, planDay: PlanDayRef) => void;
}) {
  const { user } = useUser();
  const { toast } = useToast();
  const { createDoc } = useCreateDoc();
  const { updateDoc } = useUpdateDoc();
  const { deleteDoc } = useDeleteDoc();

  const isOwnPlan = assignedPlan.trainerId === user?.uid;
  const effectivePlan = isOwnPlan ? assignedPlan : (personalCopy ?? assignedPlan);
  const canEdit = isOwnPlan || Boolean(personalCopy);

  const creatingCopyRef = useRef(false);
  const autoAdvancedKeyRef = useRef<string | null>(null);

  // Tworzy osobistą kopię planu od trenera (jeśli jeszcze nie istnieje), żeby sportowiec mógł zmieniać układ dni.
  useEffect(() => {
    if (isOwnPlan || personalCopy || myPlansLoading || !user?.uid || creatingCopyRef.current) return;
    creatingCopyRef.current = true;
    createDoc('workoutPlans', buildTrainerPlanCopy(assignedPlan, user.uid)).catch(error => {
      console.error('Failed to create trainer plan copy:', error);
      creatingCopyRef.current = false;
    });
  }, [isOwnPlan, personalCopy, myPlansLoading, user?.uid, assignedPlan, createDoc]);

  // Z początkiem nowego tygodnia automatycznie dopisuje kolejny tydzień ze skopiowanymi danymi z poprzedniego.
  useEffect(() => {
    if (!canEdit || effectivePlan.isActive === false) return;
    const nextStages = buildNextWeeksIfNeeded(effectivePlan);
    if (!nextStages) return;
    const nextCount = nextStages.reduce((sum, st) => sum + st.weeks.length, 0);
    const guardKey = `${effectivePlan.id}:${nextCount}`;
    if (autoAdvancedKeyRef.current === guardKey) return;
    autoAdvancedKeyRef.current = guardKey;
    updateDoc('workoutPlans', effectivePlan.id, {
      stages: nextStages,
      ...(!effectivePlan.startedAt ? { startedAt: new Date().toISOString() } : {}),
    }).catch(error => {
      console.error('Failed to auto-start next week:', error);
      autoAdvancedKeyRef.current = null;
    });
  }, [canEdit, effectivePlan, updateDoc]);

  const flatWeeks = useMemo(() => flattenPlanWeeks(effectivePlan), [effectivePlan]);
  const currentPos = currentPlanPosition(effectivePlan);
  const [selectedLinearWeek, setSelectedLinearWeek] = useState(currentPos.linearWeek);
  const [quickTarget, setQuickTarget] = useState<{ workout: Workout; planDay: PlanDayRef } | null>(null);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const weekdays = WEEKDAY_LABELS();

  useEffect(() => {
    setSelectedLinearWeek(currentPos.linearWeek);
  }, [effectivePlan.id, currentPos.linearWeek]);

  const selectedEntry = flatWeeks[selectedLinearWeek] ?? flatWeeks[0];

  // Łączymy logi przypisane do kopii oraz ewentualne wcześniejsze logi z oryginalnego planu trenera.
  const matchingPlanIds = useMemo(() => {
    const ids = new Set<string>([effectivePlan.id, assignedPlan.id]);
    return ids;
  }, [effectivePlan.id, assignedPlan.id]);

  const { completedDays, quickLogs } = useMemo(() => {
    const completed = new Set<string>();
    const quick = new Map<string, string>();
    planLogs?.forEach(log => {
      if (!log.planDay || !matchingPlanIds.has(log.planDay.planId)) return;
      const key = planDayKey(log.planDay.stage, log.planDay.week, log.planDay.day);
      completed.add(key);
      if (log.entryType === 'quick') quick.set(key, log.id);
    });
    return { completedDays: completed, quickLogs: quick };
  }, [planLogs, matchingPlanIds]);

  const quickDays = useMemo(() => new Set(quickLogs.keys()), [quickLogs]);
  const progress = planProgress(effectivePlan, completedDays);
  const next = nextPendingPlanDay(effectivePlan, completedDays, currentPos.linearWeek);
  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const challenge = challengeProgress(effectivePlan, completedDays);

  const handleUndoQuick = async (planDay: PlanDayRef) => {
    const logId = quickLogs.get(planDayKey(planDay.stage, planDay.week, planDay.day));
    if (!logId) return;
    try {
      await deleteDoc('workoutLogs', logId);
      toast({ title: t('Cofnięto oznaczenie') });
    } catch (error) {
      console.error('Failed to undo plan day:', error);
      toast({ title: t('Błąd'), description: t('Nie udało się cofnąć oznaczenia.'), variant: 'destructive' });
    }
  };

  const handleReorder = async (positions: number[]) => {
    if (!selectedEntry || !canEdit) return;
    try {
      const update = applyTrainerDayOrder(
        effectivePlan,
        positions,
        selectedEntry.stage,
        selectedEntry.week,
        completedDays
      );
      await updateDoc('workoutPlans', effectivePlan.id, update);

      // Jeśli w zmienianym tygodniu były już wykonane treningi, przenosimy ich `planDay.day` na nowe pozycje.
      const affectedLogs = (planLogs ?? []).filter(
        log =>
          log.planDay &&
          matchingPlanIds.has(log.planDay.planId) &&
          log.planDay.stage === selectedEntry.stage &&
          log.planDay.week === selectedEntry.week
      );
      await Promise.all(
        affectedLogs.map(log => {
          const oldDay = log.planDay!.day;
          const newDay = positions.indexOf(oldDay);
          if (newDay === -1 || (newDay === oldDay && log.planDay!.planId === effectivePlan.id)) return Promise.resolve();
          return updateDoc('workoutLogs', log.id, {
            planDay: { ...log.planDay!, planId: effectivePlan.id, day: newDay },
          });
        })
      );

      toast({ title: t('Zapisano kolejność dni') });
    } catch (error) {
      console.error('Failed to reorder trainer plan days:', error);
      toast({ title: t('Błąd'), description: t('Nie udało się zapisać kolejności dni.'), variant: 'destructive' });
    }
  };

  const handleEnd = async () => {
    if (!canEdit) return;
    try {
      await updateDoc('workoutPlans', effectivePlan.id, {
        isActive: false,
        completedAt: new Date().toISOString(),
      });
      toast({ title: t('Plan przeniesiony do archiwum') });
    } catch (error) {
      console.error('Failed to end trainer plan:', error);
      toast({ title: t('Błąd'), description: t('Nie udało się zakończyć planu.'), variant: 'destructive' });
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl bg-card">
      <PlanImageBanner imageUrl={effectivePlan.imageUrl} planName={effectivePlan.name} playGifOnce />
      <div className="bg-primary p-4 text-primary-foreground">
        <p className="text-xs font-semibold opacity-80">{t('Twój plan od trenera')}</p>
        <h2 className="mt-1 font-display text-3xl font-bold uppercase leading-none">{effectivePlan.name}</h2>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-primary-foreground/25">
          <div className="h-full rounded-full bg-primary-foreground transition-all" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-1.5 text-sm font-semibold">
          {challenge.total > 0
            ? t('Challenge: {done}/{total} wykonane', { done: challenge.done, total: challenge.total })
            : t('Tydzień {week} z {weeks} · {done}/{total} treningów', {
              week: currentPos.linearWeek + 1,
              weeks: Math.max(1, flatWeeks.length),
              done: progress.done,
              total: progress.total,
            })}
        </p>
      </div>

      <div className="space-y-3 p-3">
        {flatWeeks.length > 1 && (
          <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3" role="tablist" aria-label={t('Tygodnie planu')}>
            {flatWeeks.map((entry, idx) => {
              const weekDone = entry.days.every((day, d) => !isTrainingDay(day) || completedDays.has(planDayKey(entry.stage, entry.week, d)));
              return (
                <button
                  key={`${entry.stage}-${entry.week}`}
                  type="button"
                  role="tab"
                  aria-selected={selectedLinearWeek === idx}
                  onClick={() => setSelectedLinearWeek(idx)}
                  className={cn(
                    'inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-sm font-semibold transition-colors',
                    selectedLinearWeek === idx ? 'bg-foreground text-background' : 'bg-secondary text-muted-foreground',
                    idx === currentPos.linearWeek && selectedLinearWeek !== idx && 'ring-1 ring-inset ring-primary'
                  )}
                >
                  {weekDone && <Check className="h-3.5 w-3.5" />}
                  {t('Tydzień {number}', { number: idx + 1 })}
                </button>
              );
            })}
          </div>
        )}

        {effectivePlan.stages.length > 1 && selectedEntry && (
          <p className="text-xs font-semibold text-muted-foreground">{selectedEntry.stageName}</p>
        )}

        {selectedEntry && (
          <PlanWeekDays
            plan={effectivePlan}
            stageIndex={selectedEntry.stage}
            weekIndex={selectedEntry.week}
            days={selectedEntry.days}
            onStartWorkout={onStartWorkout}
            completedDays={completedDays}
            trackProgress
            onQuickComplete={(workout, planDay) => setQuickTarget({ workout, planDay })}
            quickDays={quickDays}
            onUndoQuick={handleUndoQuick}
            highlightDay={next ? planDayKey(next.stage, next.week, next.day) : undefined}
            weekdayLabels={weekdays}
          />
        )}

        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" size="sm" onClick={() => setReorderOpen(true)} disabled={!canEdit || !selectedEntry}>
            {t('Zmień kolejność dni')}
          </Button>
          <AlertDialog open={endOpen} onOpenChange={setEndOpen}>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="sm" className="text-destructive" disabled={!canEdit}>{t('Zakończ plan')}</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('Zakończyć plan?')}</AlertDialogTitle>
                <AlertDialogDescription>{t('Plan trafi do archiwum w zakładce „Mój program” i zniknie ze strony głównej oraz ekranu treningu. Wykonane treningi zostaną w historii.')}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
                <AlertDialogAction onClick={handleEnd}>{t('Zakończ plan')}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <QuickCompleteDialog
        workout={quickTarget?.workout ?? null}
        planDay={quickTarget?.planDay ?? null}
        open={!!quickTarget}
        onOpenChange={open => { if (!open) setQuickTarget(null); }}
      />
      {selectedEntry && (
        <ReorderPlanDaysSheet
          days={selectedEntry.days ?? []}
          open={reorderOpen}
          onOpenChange={setReorderOpen}
          onSave={handleReorder}
          lockedWeeks={0}
          description={t('Zmiana kolejności dotyczy wybranego tygodnia oraz kolejnych tygodni bez wykonanych treningów.')}
        />
      )}
    </div>
  );
}

function SectionHeader({ title, count, action }: { title: string; count?: number; action?: React.ReactNode }) {
  return (
    <div className="rule mb-3 flex items-end justify-between gap-3 pt-3">
      <h2 className="font-display text-[1.625rem] font-extrabold uppercase leading-none">
        {title}
        {count ? <span className="num ml-2 align-top text-[0.6em] text-muted-foreground">{String(count).padStart(2, '0')}</span> : null}
      </h2>
      {action}
    </div>
  );
}

/**
 * The main way in: a full-bleed photo with the headline on it, like the cover
 * of the training section. The whole picture is the button.
 */
function StartHero({ eyebrow, title, subtitle, onClick }: { eyebrow: string; title: string; subtitle: string; onClick: () => void }) {
  const photo = photos.liftWoman;
  return (
    <button
      type="button"
      onClick={onClick}
      className="on-photo relative isolate -mx-4 block w-[calc(100%+2rem)] overflow-hidden bg-neutral-900 text-left press-card"
    >
      <img
        src={photo}
        alt=""
        decoding="async"
        draggable={false}
        className="absolute inset-0 h-full w-full select-none object-cover"
        style={{ objectPosition: PHOTO_FOCUS[photo] }}
      />
      <span aria-hidden className="photo-scrim absolute inset-0" />
      <span className="relative flex min-h-[16rem] flex-col justify-end px-5 pb-5 pt-16">
        <span className="eyebrow flex items-center gap-1.5">
          <Dumbbell className="h-3.5 w-3.5" /> {eyebrow}
        </span>
        <span className="mt-2 flex items-end justify-between gap-4">
          <span className="font-poster block text-[4rem]">{title}</span>
          <span className="mb-1.5 grid h-12 w-12 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
            <ArrowRight className="h-5 w-5" strokeWidth={2.5} />
          </span>
        </span>
        <span className="font-deck mt-1 block text-[1.125rem] text-foreground/85">{subtitle}</span>
      </span>
    </button>
  );
}

/** A secondary way in, as a row: square photo, title, arrow. */
function StartRow({ image, eyebrow, title, subtitle, onClick }: { image: string; eyebrow: string; title: string; subtitle: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="row-tap flex w-full items-center gap-4 border-b border-border py-3 text-left">
      <span className="relative h-[4.5rem] w-[4.5rem] shrink-0 overflow-hidden rounded-lg bg-neutral-900">
        <img src={image} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: PHOTO_FOCUS[image] }} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="eyebrow block">{eyebrow}</span>
        <span className="mt-0.5 block font-display text-[1.75rem] font-extrabold uppercase leading-none">{title}</span>
        <span className="mt-1 block truncate text-[13px] text-muted-foreground">{subtitle}</span>
      </span>
      <ArrowRight className="h-5 w-5 shrink-0 text-muted-foreground" />
    </button>
  );
}

/** Recent templates shown alongside the "New template" tile. */
const RECENT_TEMPLATES_LIMIT = 3;

// --- SELECTION VIEW COMPONENT ---
function WorkoutSelectionView({ onStartBuilder }: { onStartBuilder: (data: LogFormValues, planDay?: PlanDayRef) => void }) {
  const { user } = useUser();
  const supportsGeolocation = typeof navigator !== 'undefined' && 'geolocation' in navigator;
  const [startRunDialogOpen, setStartRunDialogOpen] = useState(false);

  // Trainer-prepared running programs, offered from the "Bieg" quick-start tile
  const { data: runningPrograms } = useCollection<RunningProgram>(
    supportsGeolocation ? 'runningPrograms' : null,
    { isActive: true }
  );

  // Fetch plans assigned to the athlete
  const { data: assignedPlans, isLoading: assignedPlansLoading } = useCollection<TrainingPlan>(
    user?.uid ? 'workoutPlans' : null,
    user?.uid ? { assignedAthleteIds: { $in: [user.uid] } } : undefined
  );

  // Fetch plans created by the athlete (if they're also a trainer)
  const { data: myPlans, isLoading: myPlansLoading } = useCollection<TrainingPlan>(
    user?.uid ? 'workoutPlans' : null,
    user?.uid ? { trainerId: user.uid } : undefined
  );

  // Fetch workout templates (user's own + public)
  const { data: workoutTemplates, isLoading: templatesLoading } = useCollection<Workout>(
    user?.uid ? 'workouts' : null,
    user?.uid ? { $or: [{ ownerId: 'public' }, { ownerId: user.uid }] } : undefined
  );

  // Fetch history logs
  const { data: historyLogs } = useCollection<WorkoutLog>(
    user?.uid ? 'workoutLogs' : null,
    user?.uid ? { athleteId: user.uid, status: 'completed' } : undefined,
    { sort: { endTime: -1 }, limit: 15 }
  );

  // Plany publiczne trenerów — każdy sportowiec może je rozpocząć jako własną kopię.
  const { data: publicPlans } = useCollection<TrainingPlan>(
    user?.uid ? 'workoutPlans' : null,
    user?.uid ? { isPublic: true } : undefined
  );
  const [planToStart, setPlanToStart] = useState<TrainingPlan | null>(null);

  // Kopie planów publicznych są w `myPlans`; aktywną pokazujemy osobno, resztę (zakończone) pomijamy.
  const activePlan = useMemo(
    () => myPlans?.filter(plan => plan.sourcePlanId && !plan.assignedFromTrainerId && plan.isActive)
      .sort((a, b) => new Date(b.startedAt ?? 0).getTime() - new Date(a.startedAt ?? 0).getTime())[0] ?? null,
    [myPlans]
  );

  // Osobiste kopie planów przypisanych przez trenera (klucz: ID oryginalnego planu trenera).
  const trainerPlanCopies = useMemo(() => {
    const map = new Map<string, TrainingPlan>();
    myPlans?.forEach(plan => {
      if (plan.sourcePlanId && plan.assignedFromTrainerId) {
        map.set(plan.sourcePlanId, plan);
      }
    });
    return map;
  }, [myPlans]);

  const workoutPlans = useMemo(() => {
    const plansMap = new Map<string, TrainingPlan>();
    assignedPlans?.forEach(plan => plansMap.set(plan.id, plan));
    myPlans?.forEach(plan => { if (!plan.sourcePlanId) plansMap.set(plan.id, plan); });
    return Array.from(plansMap.values());
  }, [assignedPlans, myPlans]);

  // Most recently added templates first, fallback to updatedAt then A–Z.
  const templates = useMemo(() => {
    const addedAt = (item: Workout) => {
      const ts = item.createdAt ?? item.updatedAt;
      const ms = ts ? new Date(ts).getTime() : 0;
      return Number.isFinite(ms) ? ms : 0;
    };
    return [...(workoutTemplates ?? [])].sort(
      (a, b) => addedAt(b) - addedAt(a) || a.name.localeCompare(b.name, localeTag())
    );
  }, [workoutTemplates]);

  const recentTemplates = useMemo(() => templates.slice(0, RECENT_TEMPLATES_LIMIT), [templates]);

  const handleStartWorkout = (workout: Workout, planDay?: PlanDayRef) => {
    noteExercises(workout.exerciseSeries.map(series => series.exercise));
    onStartBuilder(workoutToLogValues(workout), planDay);
  };

  const navigate = useNavigate();
  const handleRepeatWorkout = (log: WorkoutLog) => {
    if (log.interval) {
      navigate(intervalRepeatPath(log));
      return;
    }
    noteExercises(log.exercises.map(ex => ex.exercise));
    onStartBuilder(logToLogValues(log));
  }

  const handleStartEmpty = () => {
    onStartBuilder({
      workoutName: t('Trening {date}', { date: formatDate(new Date(), 'd.MM') }),
      exerciseSeries: [],
      level: TrainingLevel.Intermediate
    });
  }

  const plansLoading = assignedPlansLoading || myPlansLoading;
  // Plany przypisane przez trenera są na górze (pomijamy zarchiwizowane przez sportowca); w sekcji „Plany” zostają pozostałe.
  const assignedPlanIds = useMemo(() => new Set((assignedPlans ?? []).map(plan => plan.id)), [assignedPlans]);
  const activeAssignedPlans = useMemo(() => {
    if (!assignedPlans || assignedPlans.length === 0) return [];
    if (myPlansLoading && !myPlans) return [];
    return assignedPlans.filter(plan => plan.isActive !== false && trainerPlanCopies.get(plan.id)?.isActive !== false);
  }, [assignedPlans, trainerPlanCopies, myPlansLoading, myPlans]);
  const otherPlans = workoutPlans.filter(plan => !assignedPlanIds.has(plan.id));

  // Dni planów, które sportowiec już wykonał (z zakończonych treningów zaczętych z planu).
  const { data: planLogs } = useCollection<WorkoutLog>(
    user?.uid ? 'workoutLogs' : null,
    user?.uid ? { athleteId: user.uid, status: 'completed', 'planDay.planId': { $exists: true } } : undefined
  );
  const completedByPlan = useMemo(() => {
    const byPlan = new Map<string, Set<string>>();
    planLogs?.forEach(log => {
      if (!log.planDay) return;
      const days = byPlan.get(log.planDay.planId) ?? new Set<string>();
      days.add(planDayKey(log.planDay.stage, log.planDay.week, log.planDay.day));
      byPlan.set(log.planDay.planId, days);
    });
    return byPlan;
  }, [planLogs]);
  // Dni aktywnego planu oznaczone bez sesji — do cofnięcia (klucz dnia → id logu).
  const activeQuickLogs = useMemo(() => {
    const quick = new Map<string, string>();
    if (!activePlan) return quick;
    planLogs?.forEach(log => {
      if (log.entryType !== 'quick' || log.planDay?.planId !== activePlan.id) return;
      quick.set(planDayKey(log.planDay.stage, log.planDay.week, log.planDay.day), log.id);
    });
    return quick;
  }, [planLogs, activePlan]);
  const templatesPending = templatesLoading && !workoutTemplates;
  const lastLog = historyLogs?.[0];
  const logDate = (log: WorkoutLog) => new Date(log.endTime as unknown as string | number | Date);

  return (
    <div className="stagger-rise space-y-6">

      {activePlan && (
        <ActivePlanCard
          plan={activePlan}
          completedDays={completedByPlan.get(activePlan.id)}
          quickLogs={activeQuickLogs}
          onStartWorkout={handleStartWorkout}
        />
      )}

      {activeAssignedPlans.length > 0 && (
        <section data-tour="log-assigned-plan" className="space-y-3">
          {activeAssignedPlans.map(plan => (
            <TrainerPlanCard
              key={plan.id}
              assignedPlan={plan}
              personalCopy={trainerPlanCopies.get(plan.id)}
              myPlansLoading={myPlansLoading}
              planLogs={planLogs}
              onStartWorkout={handleStartWorkout}
            />
          ))}
        </section>
      )}

      {/* Strength is the main way in, so it gets the cover; the run row only exists with GPS. */}
      <div data-tour="log-quick-start" className="first:-mt-2">
        <StartHero
          eyebrow={t('Siłownia')}
          title={t('Od zera')}
          subtitle={t('Pusty trening, Twoje ćwiczenia')}
          onClick={handleStartEmpty}
        />
        {supportsGeolocation && (
          <StartRow
            image={photos.runStreet}
            eyebrow="GPS"
            title={t('Bieg')}
            subtitle={t('Zapis trasy')}
            onClick={() => setStartRunDialogOpen(true)}
          />
        )}
      </div>
      <StartRunDialog open={startRunDialogOpen} onOpenChange={setStartRunDialogOpen} programs={runningPrograms} />

      <IntervalsSection
        renderHeader={({ count, action }) => <SectionHeader title={t('Interwały')} count={count} action={action} />}
      />

      {publicPlans && publicPlans.length > 0 && (
        <section data-tour="log-public-plans">
          <SectionHeader title={t('Plany publiczne')} count={publicPlans.length} />
          <PublicPlansList plans={publicPlans} onSelect={setPlanToStart} playGifOnce />
        </section>
      )}
      <StartPublicPlanSheet
        plan={planToStart}
        activePlan={activePlan}
        open={!!planToStart}
        onOpenChange={open => { if (!open) setPlanToStart(null); }}
        playGifOnce
      />

      {historyLogs && (
        <TourAnchor name="log-recovery">
          <MuscleRecovery logs={historyLogs} />
        </TourAnchor>
      )}

      {historyLogs && historyLogs.length > 0 && (
        <section data-tour="log-recent">
          <SectionHeader
            title={t('Ostatnie')}
            action={<Link to="/athlete/history" className="pb-0.5 text-sm font-semibold text-primary">{t('Cała historia')}</Link>}
          />
          <div className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-px-4 px-4 pb-1">
            {historyLogs.slice(0, 8).map(log => (
              <WorkoutPreviewSheet
                key={log.id}
                title={log.workoutName}
                description={`${log.interval ? intervalFormula(log.interval.config) : exercisesLabel(log.exercises?.length || 0)} · ${formatDate(logDate(log), 'd MMMM yyyy')}`}
                exerciseSeries={log.exercises}
                actionLabel={log.interval ? t('Powtórz interwały') : t('Powtórz trening')}
                onAction={() => handleRepeatWorkout(log)}
                trigger={
                  <button type="button" className="flex w-[10.5rem] shrink-0 snap-start flex-col rounded-2xl bg-card p-3.5 text-left press">
                    <span className="eyebrow capitalize">{formatDate(logDate(log), 'EEE, d MMM')}</span>
                    <span className="mt-1 line-clamp-2 font-display text-xl font-bold uppercase leading-[1.02]">{log.workoutName}</span>
                    <span className="mt-auto flex items-center justify-between gap-2 pt-2 text-xs text-muted-foreground">
                      <span className="truncate">{log.interval ? intervalFormula(log.interval.config) : exercisesLabel(log.exercises?.length || 0)}</span>
                      <RotateCcw className="h-3.5 w-3.5 shrink-0 text-primary" />
                    </span>
                  </button>
                }
              />
            ))}
          </div>
        </section>
      )}

      <section data-tour="log-templates" className="space-y-3">
        <SectionHeader
          title={t('Szablony')}
          count={templates.length}
          action={
            <Link
              to="/athlete/workouts"
              className="inline-flex items-center gap-1 pb-0.5 text-sm font-semibold text-primary transition-opacity active:opacity-70"
            >
              {templates.length > RECENT_TEMPLATES_LIMIT
                ? t('Wszystkie ({count})', { count: templates.length })
                : t('Zarządzaj')}
              <ChevronRight className="h-4 w-4" />
            </Link>
          }
        />

        {templatesPending ? (
          <div className="grid grid-cols-2 gap-2.5">
            {[1, 2, 3, 4].map(i => (
              <Skeleton key={i} className="h-[12.5rem] rounded-2xl" />
            ))}
          </div>
        ) : templates.length === 0 ? (
          <div className="overflow-hidden rounded-2xl bg-card">
            <img src={FOCUS_META.fullbody.cover} alt="" className="aspect-[2/1] w-full object-cover" />
            <div className="p-5 text-center">
              <p className="text-[15px] font-semibold">{t('Brak szablonów')}</p>
              <p className="mx-auto mt-1 max-w-[17rem] text-sm text-muted-foreground">
                {t('Zapisz swój stały trening, żeby zaczynać go jednym dotknięciem.')}
              </p>
              <Button asChild size="sm" className="mt-4 px-5">
                <Link to="/athlete/workouts/create">
                  <Plus /> {t('Nowy szablon')}
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {recentTemplates.map(template => (
              <TemplateTile
                key={template.id}
                template={template}
                logs={historyLogs}
                onStart={() => handleStartWorkout(template)}
              />
            ))}
            <NewTemplateTile />
          </div>
        )}
      </section>

      {(plansLoading || otherPlans.length > 0) && (
        <section data-tour="log-plans">
          <SectionHeader title={t('Plany')} count={otherPlans.length} />
          {plansLoading && otherPlans.length === 0 ? (
            <div className="space-y-2.5">
              {[1, 2].map(i => <div key={i} className="h-16 animate-pulse rounded-2xl bg-card" />)}
            </div>
          ) : (
            <div className="divide-y divide-border border-y border-border">
              {otherPlans.map(plan => (
                <Sheet key={plan.id}>
                  <SheetTrigger asChild>
                    <button type="button" className="row-tap flex w-full items-center gap-3 px-3.5 py-3 text-left">
                      <PlanImageThumb
                        imageUrl={plan.imageUrl}
                        playGifOnce
                        fallback={
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md text-primary border border-border">
                            <Calendar className="h-5 w-5" />
                          </span>
                        }
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold leading-tight">{plan.name}</span>
                        <span className="block text-xs text-muted-foreground">{plural(plan.stages?.length || 0, 'etap', 'etapy', 'etapów')}</span>
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" />
                    </button>
                  </SheetTrigger>
                  <SheetContent side="bottom" className="h-[85dvh]">
                    <SheetHeader>
                      <SheetTitle>{plan.name}</SheetTitle>
                      <SheetDescription>{t('Wybierz trening z planu.')}</SheetDescription>
                    </SheetHeader>
                    <PlanImageBanner imageUrl={plan.imageUrl} planName={plan.name} className="my-3 rounded-xl" playGifOnce />
                    <PlanStagesAccordion plan={plan} onStartWorkout={handleStartWorkout} completedDays={completedByPlan.get(plan.id)} />
                  </SheetContent>
                </Sheet>
              ))}
            </div>
          )}
        </section>
      )}


    </div>
  );
}

// --- MAIN PAGE COMPONENT ---
export default function LogWorkoutPage() {
  const [view, setView] = useState<'selection' | 'builder' | 'active'>('selection');
  const [builderData, setBuilderData] = useState<LogFormValues | null>(null);
  const [activeLogId, setActiveLogId] = useState<string | null>(null);
  const { user } = useUser();
  // Check for active workout
  const { data: activeWorkouts, isLoading: isLoadingActive } = useCollection<WorkoutLog>(
    user?.uid ? 'workoutLogs' : null,
    user?.uid ? { athleteId: user.uid, status: 'in-progress' } : undefined
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const workoutId = searchParams.get('workoutId');
  const logId = searchParams.get('logId');
  // „Powtórz …” z pulpitu i historii: zakończony trening do rozpoczęcia od nowa.
  const historyId = searchParams.get('historyId');
  // Szablon powtarzanego treningu, żeby nowa sesja została z nim powiązana.
  const [repeatedSourceId, setRepeatedSourceId] = useState<string | null>(null);
  // Ćwiczenie przyjęte z kodu QR na maszynie (/athlete/exercise/:id → /athlete/log?addExercise=)
  const pendingExerciseId = searchParams.get('addExercise');
  const location = useLocation();
  const navigate = useNavigate();
  // Trening z planu przekazany z widoku szczegółów (bez wpisu w bibliotece) i jego miejsce w planie.
  const handOver = location.state as { planWorkout?: Workout; planDay?: PlanDayRef } | null;
  const planWorkout = handOver?.planWorkout;
  const handOverPlanDay = handOver?.planDay;
  // Dzień planu, z którego rozpoczęto bieżący trening.
  const [planDay, setPlanDay] = useState<PlanDayRef | null>(null);
  const { data: preselectedWorkout, isLoading: isLoadingPreselected } = useDoc<Workout>('workouts', workoutId);
  const { data: specificWorkoutLog } = useDoc<WorkoutLog>('workoutLogs', logId);
  const { data: repeatedLog, error: repeatedLogError } = useDoc<WorkoutLog>('workoutLogs', historyId);

  // Older templates may hold an exercise by name only. Those few names are
  // looked up directly; each view loads the exercises it shows by id.
  const namesWithoutId = useMemo(
    () =>
      (preselectedWorkout?.exerciseSeries ?? [])
        .filter(series => !getExerciseId(series.exercise) && series.exercise?.name)
        .map(series => series.exercise.name),
    [preselectedWorkout]
  );
  const { data: exercisesByName, isLoading: isLoadingByName } = useCollection<Exercise>(
    namesWithoutId.length > 0 ? 'exercises' : null,
    namesWithoutId.length > 0 ? { name: { $in: namesWithoutId } } : undefined
  );
  const { toast } = useToast();

  // Handle Active Workout Resume
  useEffect(() => {
    const activeLog = (logId && specificWorkoutLog)
      ? specificWorkoutLog
      : (activeWorkouts && activeWorkouts.length > 0
        ? (logId ? activeWorkouts.find(l => l.id === logId) || activeWorkouts[0] : activeWorkouts[0])
        : null);

    if (activeLog) {
      // The log carries a copy of each exercise: usable at once, and offline.
      noteExercises(activeLog.exercises.map(ex => ex.exercise));

      // If user tried to start a new workout via URL but has an active one
      if ((workoutId && activeLog.id !== workoutId) || historyId) { // Note: workoutId param is a Workout ID, activeLog.id is Log ID. We can't easily compare, but existence of activeLog takes precedence.
        // Ideally we'd check if they are trying to start the SAME workout, but for now strict single-session policy.
        // We can show a toast only if we haven't already set up the view
        if (view !== 'active') {
          toast({
            title: t('Wznowiono trening'),
            description: t('Masz niezakończony trening. Został on przywrócony.'),
          });
        }
      }

      const resumedData: LogFormValues = {
        workoutName: activeLog.workoutName,
        exerciseSeries: activeLog.exercises.map(ex => ({
          exerciseId: getExerciseId(ex.exercise) || ex.exerciseId || '',
          sets: ex.sets.map(s => ({
            number: s.number,
            type: s.type,
            reps: s.reps,
            weight: s.weight,
            restTimeSeconds: s.restTimeSeconds || 60,
            completed: s.completed,
            duration: s.duration
          })),
          tempo: ex.tempo || "2-0-2-0",
          tip: ex.tip
        })),
        level: TrainingLevel.Intermediate, // Default or fetch from somewhere if needed
        // We might want to pass startTime too if we want correct timer
      };
      // Hack to pass start time via the form values or separate prop?
      // Let's add it to LogFormValues temporarily or handle in ActiveWorkoutView
      // For now, let's assume we can pass it via a hidden field or just use the prop in ActiveWorkoutView

      setActiveLogId(activeLog.id);
      setBuilderData({ ...resumedData, startTime: activeLog.startTime } as any); // Type assertion if we don't update schema yet
      setView('active');
    }
  }, [activeWorkouts, specificWorkoutLog, logId, workoutId, historyId, view]);

  // Auto-start builder if workoutId is present and workout is loaded AND NO ACTIVE WORKOUT
  useEffect(() => {
    if (activeWorkouts && activeWorkouts.length > 0) return; // Don't auto-start if active exists

    // The builder starts once; wait for the name lookup rather than start with gaps.
    if (namesWithoutId.length > 0 && isLoadingByName) return;

    if (workoutId && preselectedWorkout && !builderData && view === 'selection') {
      noteExercises(preselectedWorkout.exerciseSeries.map(series => series.exercise));
      const workoutData: LogFormValues = {
        workoutName: preselectedWorkout.name,
        exerciseSeries: preselectedWorkout.exerciseSeries.map(series => {
          let exerciseId = getExerciseId(series.exercise);

          // Try to find by name if ID is missing
          if (!exerciseId && exercisesByName) {
            const found = exercisesByName.find(e => e.name === series.exercise.name);
            if (found) exerciseId = found.id;
          }

          // Log warning if still missing (but don't generate temp ID - let validation catch it)
          if (!exerciseId) {
            console.warn(`Missing ID for exercise: ${series.exercise.name}`);
          }

          return {
            exerciseId: exerciseId || '',
            sets: series.sets.map((s, i) => ({
              number: i + 1,
              type: s.type || SetType.WorkingSet,
              reps: s.reps || 0,
              weight: s.weight || 0,
              restTimeSeconds: s.restTimeSeconds || 60,
              duration: undefined,
              completed: false
            })),
            tempo: series.tempo || "2-0-2-0",
            tip: series.tip
          };
        }),
        level: preselectedWorkout.level || TrainingLevel.Intermediate
      };
      handleStartBuilder(workoutData);
    }
  }, [workoutId, preselectedWorkout, builderData, view, activeWorkouts, exercisesByName, namesWithoutId, isLoadingByName]);

  // Brak trwającego treningu: przygotuj nowy trening z ćwiczeniem z kodu QR.
  useEffect(() => {
    if (isLoadingActive || (activeWorkouts && activeWorkouts.length > 0)) return;
    if (!pendingExerciseId || workoutId || builderData || view !== 'selection') return;

    handleStartBuilder({
      workoutName: t('Nowy trening'),
      exerciseSeries: [{
        exerciseId: pendingExerciseId,
        sets: [1, 2, 3].map(number => ({
          number,
          type: SetType.WorkingSet,
          reps: 0,
          weight: 0,
          restTimeSeconds: 60,
          completed: false
        })),
        tempo: "2-0-2-0"
      }],
      level: TrainingLevel.Intermediate
    });
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.delete('addExercise');
      return next;
    }, { replace: true });
  }, [pendingExerciseId, isLoadingActive, activeWorkouts, workoutId, builderData, view, setSearchParams]);

  useEffect(() => {
    if (!planWorkout || isLoadingActive) return;
    // Konsumujemy przekazanie raz: odświeżenie strony nie może uruchomić treningu ponownie.
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
    if (activeWorkouts && activeWorkouts.length > 0) return; // jedna sesja naraz
    noteExercises(planWorkout.exerciseSeries.map(series => series.exercise));
    handleStartBuilder(workoutToLogValues(planWorkout), handOverPlanDay);
  }, [planWorkout, handOverPlanDay, isLoadingActive, activeWorkouts]);

  // Powtórka startuje od razu do sesji, bez ekranu edycji ćwiczeń.
  useEffect(() => {
    if (!historyId || !repeatedLog || !activeWorkouts || view !== 'selection') return;
    // Parametr działa raz: po nieudanym starcie nie może uruchamiać treningu w kółko.
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      next.delete('historyId');
      return next;
    }, { replace: true });
    // Powtórka interwałów to stoper, nie sesja siłowa.
    if (repeatedLog.interval) {
      navigate(intervalRepeatPath(repeatedLog), { replace: true });
      return;
    }
    if (activeWorkouts.length > 0) return; // jedna sesja naraz
    noteExercises(repeatedLog.exercises.map(ex => ex.exercise));
    setRepeatedSourceId(repeatedLog.sourceWorkoutId ?? null);
    setBuilderData(logToLogValues(repeatedLog));
    setPlanDay(null);
    setView('active');
  }, [historyId, repeatedLog, activeWorkouts, view, setSearchParams]);

  const handleStartBuilder = (data: LogFormValues, startedFromPlanDay?: PlanDayRef) => {
    setRepeatedSourceId(null);
    setBuilderData(data);
    setPlanDay(startedFromPlanDay ?? null);
    // Dzień z planu startuje od razu do sesji, bez ekranu edycji ćwiczeń.
    setView(startedFromPlanDay ? 'active' : 'builder');
  };

  const handleStartActive = (data: LogFormValues) => {
    setBuilderData(data);
    setView('active');
  }

  const handleCancelBuilder = () => {
    setBuilderData(null);
    setPlanDay(null);
    setView('selection');
  }

  const handleFinishWorkout = () => {
    setRepeatedSourceId(null);
    setBuilderData(null);
    setPlanDay(null);
    setView('selection');
  }

  if (view === 'active' && builderData) {
    return (
      <div className="h-full px-2">
        <ActiveWorkoutView
          initialWorkout={builderData}
          onFinishWorkout={handleFinishWorkout}
          initialLogId={activeLogId}
          sourceWorkoutId={workoutId ?? repeatedSourceId} // Pass the workout template ID
          pendingExerciseId={pendingExerciseId}
          planDay={planDay}
        />
      </div>
    )
  }

  if (view === 'builder' && builderData) {
    return (
      <div className="h-full px-2 pb-3">
        <WorkoutBuilderView
          initialData={builderData}
          onStart={handleStartActive}
          onCancel={handleCancelBuilder}
        />
      </div>
    )
  }

  if (historyId && !repeatedLogError) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="page">
      <WorkoutSelectionView
        onStartBuilder={handleStartBuilder}
      />
    </div>
  );
}
