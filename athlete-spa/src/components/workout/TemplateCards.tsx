import { useState, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Clock3, Layers, ListOrdered, Play, Plus, Sparkles } from 'lucide-react';
import type { Exercise, ExerciseSeries, Workout, WorkoutLog, WorkoutSet } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { exercisesLabel } from '@/lib/plural';
import { t, tv, plural, pluralForm } from '@/i18n';
import { cn } from '@/lib/utils';
import { useUser, useDoc } from '@/lib/db-hooks';
import { useFavoriteExercises } from '@/hooks/useFavoriteExercises';
import { ExerciseDetailDialog } from '@/components/shared/exercises/ExerciseDetailDialog';
import { ProgressDialog } from '@/components/shared/exercises/ProgressDialog';
import {
  FOCUS_META,
  lastSessionOf,
  relativeDay,
  templateAreaLabels,
  templateCover,
  templateFocus,
  totalSetCount,
} from './template-meta';

// --- EXERCISE LIST ------------------------------------------------------------
// Short "what's inside" list shown before the athlete commits to a training,
// so they can peek at the exercises without entering the builder first.

const summarizeSets = (sets: WorkoutSet[] | undefined): string | null => {
  if (!sets || sets.length === 0) return null;
  const count = sets.length;
  const reps = sets.map(s => Number(s.reps)).filter(r => Number.isFinite(r) && r > 0);
  const durations = sets.map(s => Number(s.duration)).filter(d => Number.isFinite(d) && d > 0);

  let detail = '';
  if (reps.length) {
    const min = Math.min(...reps);
    const max = Math.max(...reps);
    detail = ` × ${min === max ? min : `${min}-${max}`}`;
  } else if (durations.length) {
    const min = Math.min(...durations);
    const max = Math.max(...durations);
    detail = ` × ${min === max ? `${min}s` : `${min}-${max}s`}`;
  }
  return `${plural(count, 'seria', 'serie', 'serii')}${detail}`;
};

const normalizeExercise = (exerciseInput: any): Exercise | null => {
  if (!exerciseInput) return null;
  const id = exerciseInput.id || exerciseInput._id || exerciseInput.exerciseId || '';
  return {
    ...exerciseInput,
    id: typeof id === 'object' && id.toString ? id.toString() : String(id),
  };
};

export function WorkoutExercisesPreview({
  exerciseSeries,
  onExerciseClick,
}: {
  exerciseSeries: ExerciseSeries[] | undefined;
  onExerciseClick?: (exercise: Exercise) => void;
}) {
  const [internalSelectedExercise, setInternalSelectedExercise] = useState<Exercise | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const { user } = useUser();
  const { favoriteSet, toggleFavorite } = useFavoriteExercises();

  const handleItemClick = (exercise: Exercise) => {
    if (onExerciseClick) {
      onExerciseClick(exercise);
    } else {
      setInternalSelectedExercise(exercise);
      setDetailOpen(true);
    }
  };

  const exerciseId = internalSelectedExercise?.id || (internalSelectedExercise as any)?._id;
  const { data: latestExercise } = useDoc<Exercise>('exercises', exerciseId || null);
  const activeExercise = useMemo(() => {
    if (latestExercise) return latestExercise;
    if (!internalSelectedExercise) return null;
    return normalizeExercise(internalSelectedExercise);
  }, [latestExercise, internalSelectedExercise]);

  if (!exerciseSeries || exerciseSeries.length === 0) {
    return <p className="font-deck rule py-4 text-[1rem] text-muted-foreground">{t('Ten trening nie ma jeszcze żadnych ćwiczeń.')}</p>;
  }

  return (
    <>
      <ol className="divide-y divide-border/50">
        {exerciseSeries.map((series, i) => {
          const rawExercise = series.exercise || ((series as any).exerciseId ? { id: (series as any).exerciseId, name: t('Ćwiczenie') } : null);
          const exercise = normalizeExercise(rawExercise);
          const muscles = exercise?.mainMuscleGroups?.map(mg => tv(mg.name)).filter(Boolean).join(', ');
          const summary = summarizeSets(series.sets);
          const meta = [summary, muscles].filter(Boolean).join(' · ');
          return (
            <li key={i}>
              <button
                type="button"
                disabled={!exercise}
                onClick={() => exercise && handleItemClick(exercise)}
                className="row-tap group -mx-1.5 flex w-[calc(100%+0.75rem)] items-center gap-3 rounded-xl px-1.5 py-2.5 text-left transition-colors hover:bg-secondary/40 active:bg-secondary/60 disabled:pointer-events-none"
              >
                <span className="w-5 shrink-0 text-center font-display text-xl font-bold tabular-nums text-muted-foreground">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold leading-tight transition-colors group-hover:text-primary">
                    {exercise?.name || t('Nieznane ćwiczenie')}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">{meta || t('Ogólnorozwojowe')}</p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/40 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
              </button>
            </li>
          );
        })}
      </ol>

      <ExerciseDetailDialog
        exercise={activeExercise}
        open={detailOpen}
        onOpenChange={setDetailOpen}
        onShowProgress={() => {
          setDetailOpen(false);
          setProgressOpen(true);
        }}
        isFavorite={!!activeExercise && favoriteSet.has(activeExercise.id)}
        onToggleFavorite={activeExercise ? () => toggleFavorite(activeExercise.id) : undefined}
      />

      <ProgressDialog
        exercise={activeExercise}
        userId={user?.uid}
        open={progressOpen}
        onOpenChange={setProgressOpen}
      />
    </>
  );
}

// --- COVER ----------------------------------------------------------------------

/** Template artwork: its own photo when the coach set one, else the illustration for its focus. */
export function TemplateCover({ workout, className, children }: { workout: Pick<Workout, 'imageUrl' | 'exerciseSeries'>; className?: string; children?: ReactNode }) {
  const src = templateCover(workout);
  return (
    <div className={cn('relative overflow-hidden bg-[#202329]', className)}>
      <img src={src} alt="" loading="lazy" decoding="async" draggable={false} className="absolute inset-0 h-full w-full select-none object-cover" />
      {children}
    </div>
  );
}

function FocusBadge({ workout, className }: { workout: Pick<Workout, 'exerciseSeries'>; className?: string }) {
  const meta = FOCUS_META[templateFocus(workout.exerciseSeries)];
  return (
    <span className={cn('font-label inline-flex items-center gap-1.5 rounded-sm bg-black/60 px-1.5 py-[3px] text-[10px] font-bold text-white backdrop-blur-sm', className)}>
      <span className="h-2 w-[3px]" style={{ backgroundColor: meta.accent }} />
      {meta.label}
    </span>
  );
}

// --- PREVIEW SHEET ----------------------------------------------------------------

function Stat({ icon: Icon, value, label }: { icon: typeof Clock3; value: ReactNode; label: string }) {
  return (
    <div className="border-l border-border pl-3 first:border-l-0 first:pl-0">
      <p className="eyebrow flex items-center gap-1.5 truncate"><Icon className="h-3 w-3" />{label}</p>
      <p className="num mt-1 text-[2rem]">{value}</p>
    </div>
  );
}

/** Full look at a template — cover, size, exercises — with the start button under the thumb. */
export function TemplatePreviewSheet({ template, trigger, onStart, lastSession }: { template: Workout; trigger: ReactNode; onStart: () => void; lastSession?: WorkoutLog | null }) {
  const areas = templateAreaLabels(template.exerciseSeries);
  const sets = totalSetCount(template.exerciseSeries);
  const description = template.description || (areas.length ? areas.join(' · ') : t('Trening ogólnorozwojowy'));

  return (
    <Sheet>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent side="bottom" className="template-preview-sheet flex flex-col gap-0 px-0 pt-0">
        <TemplateCover workout={template} className="h-52 shrink-0">
          <div className="absolute inset-0 bg-gradient-to-t from-popover via-popover/20 to-transparent" />
        </TemplateCover>
        <div className="relative -mt-12 shrink-0 px-5">
          <FocusBadge workout={template} />
          <SheetTitle className="font-poster mt-2 text-[2.75rem]">{template.name}</SheetTitle>
          <SheetDescription className="mt-1 line-clamp-2">{description}</SheetDescription>
          <div className="mt-4 grid grid-cols-3 border-y border-border py-3">
            <Stat icon={Clock3} value={template.durationMinutes || '–'} label={pluralForm(template.durationMinutes || 0, 'minuta', 'minuty', 'minut')} />
            <Stat icon={ListOrdered} value={template.exerciseSeries?.length ?? 0} label={pluralForm(template.exerciseSeries?.length ?? 0, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')} />
            <Stat icon={Layers} value={sets} label={pluralForm(sets, 'seria', 'serie', 'serii')} />
          </div>
          {lastSession && (
            <p className="mt-2.5 text-xs text-muted-foreground">
              {t('Ostatnio robiony {day}', { day: relativeDay(new Date(lastSession.endTime)) })}
            </p>
          )}
        </div>
        <div className="no-scrollbar mt-2 min-h-0 flex-1 overflow-y-auto px-5">
          <WorkoutExercisesPreview exerciseSeries={template.exerciseSeries} />
        </div>
        <div className="flex shrink-0 gap-2 px-5 pt-3">
          <Button asChild variant="secondary" size="lg" className="px-5">
            <Link to={`/athlete/workouts/${template.id}`}>{t('Szczegóły')}</Link>
          </Button>
          <SheetClose asChild>
            <Button onClick={onStart} size="lg" className="flex-1" disabled={(template.exerciseSeries?.length ?? 0) === 0}>
              <Play className="fill-current" /> {t('Rozpocznij')}
            </Button>
          </SheetClose>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// --- CARDS --------------------------------------------------------------------------

/** "Na dziś": the recommended template, big, with a one-tap start. */
export function FeaturedTemplate({ template, reason, onStart, lastSession }: { template: Workout; reason: string; onStart: () => void; lastSession?: WorkoutLog | null }) {
  const count = template.exerciseSeries?.length ?? 0;
  const sets = totalSetCount(template.exerciseSeries);
  return (
    <section className="on-photo relative overflow-hidden rounded-2xl bg-neutral-900">
      <TemplateCover workout={template} className="h-[19rem]">
        <div className="photo-scrim absolute inset-0" />
      </TemplateCover>
      <div className="absolute left-3.5 top-3.5 flex items-center gap-1.5">
        <span className="font-label inline-flex items-center gap-1 rounded-sm bg-primary px-1.5 py-1 text-[10px] font-bold text-primary-foreground">
          <Sparkles className="h-3 w-3" /> {t('Na dziś')}
        </span>
        <FocusBadge workout={template} className="py-1" />
      </div>
      <div className="absolute inset-x-0 bottom-0 p-4">
        <p className="eyebrow truncate">{reason}</p>
        <h2 className="font-poster mt-1.5 line-clamp-2 text-[2.75rem]">{template.name}</h2>
        <p className="font-deck mt-1.5 truncate text-[1.0625rem] text-white/80">
          {template.durationMinutes ? `${template.durationMinutes} min · ` : ''}
          {exercisesLabel(count)}
          {sets > 0 ? ` · ${plural(sets, 'seria', 'serie', 'serii')}` : ''}
        </p>
        <div className="mt-3 flex gap-2">
          <Button onClick={onStart} className="flex-1">
            <Play className="fill-current" /> {t('Rozpocznij')}
          </Button>
          <TemplatePreviewSheet
            template={template}
            onStart={onStart}
            lastSession={lastSession}
            trigger={
              <Button variant="ghost" className="border border-white/35 bg-white/10 px-4 text-white backdrop-blur-sm active:bg-white/20 active:text-white">
                {t('Podgląd')}
              </Button>
            }
          />
        </div>
      </div>
    </section>
  );
}

/** Grid tile: cover on top, name and size underneath. Opens the preview sheet. */
export function TemplateTile({ template, logs, onStart }: { template: Workout; logs: WorkoutLog[] | null | undefined; onStart: () => void }) {
  const last = lastSessionOf(template, logs);
  const count = template.exerciseSeries?.length ?? 0;
  const isOwn = Boolean(template.ownerId && template.ownerId !== 'public');

  return (
    <TemplatePreviewSheet
      template={template}
      onStart={onStart}
      lastSession={last}
      trigger={
        <button
          type="button"
          className="group flex min-w-0 flex-col text-left transition-transform duration-150 active:scale-[0.98]"
        >
          <TemplateCover workout={template} className="aspect-[4/5] w-full overflow-hidden rounded-lg">
            <div className="photo-scrim-soft absolute inset-0" />
            <FocusBadge workout={template} className="absolute left-2 top-2" />
            {isOwn && (
              <span className="font-label absolute right-2 top-2 rounded-sm bg-white px-1.5 py-[3px] text-[10px] font-bold text-black">
                {t('Mój')}
              </span>
            )}
            <div className="absolute inset-x-2.5 bottom-2 flex items-center gap-2 text-[11px] font-semibold tabular-nums text-white/90">
              {template.durationMinutes > 0 && (
                <span className="inline-flex items-center gap-1">
                  <Clock3 className="h-3 w-3 text-white/75" />
                  {template.durationMinutes} min
                </span>
              )}
              {template.durationMinutes > 0 && count > 0 && <span className="text-white/45">·</span>}
              {count > 0 && <span className="truncate">{exercisesLabel(count)}</span>}
            </div>
          </TemplateCover>

          <span className="flex flex-1 flex-col justify-between gap-2 pt-2.5">
            <span className="line-clamp-2 font-display text-[1.375rem] font-extrabold uppercase leading-[0.95]">
              {template.name}
            </span>
            <span className="flex items-center justify-between gap-2 pt-0.5">
              <span className="min-w-0 truncate text-[11px] font-medium text-muted-foreground">
                {last ? t('Ostatnio {day}', { day: relativeDay(new Date(last.endTime)) }) : t('Jeszcze nie robiony')}
              </span>
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
                <Play className="h-3.5 w-3.5 fill-current" />
              </span>
            </span>
          </span>
        </button>
      }
    />
  );
}

/** Last tile in the grid: make a new template. */
export function NewTemplateTile() {
  return (
    <Link
      to="/athlete/workouts/create"
      className="group flex min-h-[12.5rem] flex-col justify-end gap-2.5 rounded-lg border border-dashed border-foreground/30 p-4 text-left transition-colors hover:border-foreground/60 active:scale-[0.98]"
    >
      <span className="grid h-11 w-11 place-items-center rounded-md bg-primary text-primary-foreground">
        <Plus className="h-6 w-6" strokeWidth={2.5} />
      </span>
      <div>
        <span className="block font-display text-[1.5rem] font-extrabold uppercase leading-none text-foreground">{t('Nowy szablon')}</span>
        <span className="font-deck mt-1 block text-[0.9375rem] text-muted-foreground">{t('Zapisz swój stały trening')}</span>
      </div>
    </Link>
  );
}
