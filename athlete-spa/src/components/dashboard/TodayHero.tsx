import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { Check, ChevronRight, Footprints, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { exercisesLabel, setsLabel } from '@/lib/plural';
import { cn } from '@/lib/utils';
import { useDoc } from '@/lib/db-hooks';
import type { PlannedWorkout, Workout, WorkoutLog } from '@/lib/types';
import { localeTag, t } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { CardCornerSnow, CardFrostHighlight, SnowflakeMark } from '@/components/winter/WinterAccents';
import { resolveWorkoutImageUrl } from '@/components/workout/template-meta';

const volumeOf = (log: WorkoutLog) =>
  log.exercises.reduce(
    (sum, ex) => (ex.exercise?.type === 'weight' ? sum + ex.sets.reduce((acc, set) => acc + (set.reps || 0) * (set.weight || 0), 0) : sum),
    0
  );

const setCountOf = (log: WorkoutLog) => log.exercises.reduce((sum, ex) => sum + ex.sets.filter(set => set.completed).length, 0);

type PlannedWithTemplate = PlannedWorkout & { workoutId?: string };

interface TodayHeroProps {
  active: WorkoutLog | null;
  planned: PlannedWorkout | undefined;
  doneToday: WorkoutLog | undefined;
  lastWorkout: WorkoutLog | undefined;
}

/** The one thing to do today. Everything else on the screen is secondary to this. */
export function TodayHero({ active, planned, doneToday, lastWorkout }: TodayHeroProps) {
  const snow = useSnow();
  // A workout started from a template wears that template's picture.
  const { data: template } = useDoc<Workout>('workouts', doneToday?.sourceWorkoutId ?? null);
  const doneImage = doneToday?.sourceWorkoutId ? resolveWorkoutImageUrl(template?.imageUrl) : undefined;

  if (active) {
    const total = active.exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
    const done = setCountOf(active);
    return (
      <section className={cn('tile-gradient-accent relative overflow-hidden rounded-2xl bg-primary p-4 text-primary-foreground shadow-lifted ring-1 ring-inset ring-white/10', snow && 'ring-sky-200/35')}>
        {snow && (
          <>
            <CardFrostHighlight />
            <CardCornerSnow className="absolute left-0 top-0 w-16 opacity-85" />
            <SnowflakeMark className="absolute -bottom-5 -right-4 h-24 w-24 text-primary-foreground/15" />
          </>
        )}
        <p className="relative text-[13px] font-semibold opacity-80">{t('Trening w toku · {done}/{total} serii', { done, total })}</p>
        <h2 className="relative mt-1 line-clamp-2 font-display text-[3.25rem] font-bold uppercase leading-[0.95]">{active.workoutName}</h2>
        <Button asChild className="relative mt-4 w-full bg-primary-foreground text-primary active:bg-primary-foreground/85">
          <Link to={`/athlete/log?logId=${active.id}`}>
            <Play className="fill-current" /> {t('Wróć do treningu')}
          </Link>
        </Button>
      </section>
    );
  }

  if (doneToday) {
    return (
      <Link
        to={`/athlete/history/${doneToday.id}`}
        state={{ title: doneToday.workoutName }}
        className={cn(
          'relative block overflow-hidden rounded-2xl p-4 transition-transform active:scale-[0.99]',
          doneImage ? 'text-white' : 'tile-gradient-accent bg-lime text-lime-foreground ring-1 ring-inset ring-white/10',
          snow && 'ring-1 ring-inset ring-sky-200/35'
        )}
      >
        {doneImage && (
          <>
            <img src={doneImage} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
            {/* Scrim keeps the title and stats readable on any picture. */}
            <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/50 to-black/30" />
          </>
        )}
        {snow && (
          <>
            <CardFrostHighlight />
            <SnowflakeMark className={cn('absolute -bottom-5 -right-4 h-24 w-24', doneImage ? 'text-white/15' : 'text-lime-foreground/15')} />
          </>
        )}
        <div className="relative">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold opacity-80">
          <Check className="h-4 w-4" strokeWidth={3} /> {t('Dzisiejszy trening zrobiony')}
        </p>
        <div className="mt-1 flex items-end justify-between gap-3">
          <h2 className="line-clamp-2 min-w-0 font-display text-[2.75rem] font-bold uppercase leading-[0.95]">{doneToday.workoutName}</h2>
          <ChevronRight className="mb-1 h-5 w-5 shrink-0 opacity-60" />
        </div>
        <p className="mt-2 text-sm font-medium opacity-75">
          {doneToday.duration ? `${doneToday.duration} min · ` : ''}
          {setsLabel(setCountOf(doneToday))} · {Math.round(volumeOf(doneToday)).toLocaleString(localeTag())} kg
        </p>
        </div>
      </Link>
    );
  }

  if (planned) {
    const workoutId = (planned as PlannedWithTemplate).workoutId;
    return (
      <section className={cn('tile-gradient-accent relative overflow-hidden rounded-2xl bg-primary p-4 text-primary-foreground shadow-lifted ring-1 ring-inset ring-white/10', snow && 'ring-sky-200/35')}>
        {snow && (
          <>
            <CardFrostHighlight />
            <CardCornerSnow className="absolute left-0 top-0 w-16 opacity-85" />
            <SnowflakeMark className="absolute -bottom-5 -right-4 h-24 w-24 text-primary-foreground/15" />
          </>
        )}
        <p className="relative text-[13px] font-semibold opacity-80">{t('Dziś o {time}', { time: format(new Date(planned.date), 'HH:mm') })}</p>
        <h2 className="relative mt-1 line-clamp-2 font-display text-[3.25rem] font-bold uppercase leading-[0.95]">{planned.workoutName}</h2>
        <p className="relative mt-1.5 line-clamp-1 text-sm font-medium opacity-80">
          {planned.exercises[0]?.name
            ? t('{exercises} · zaczynasz od: {name}', { exercises: exercisesLabel(planned.exercises.length), name: planned.exercises[0].name })
            : exercisesLabel(planned.exercises.length)}
        </p>
        <div className="relative mt-4 flex gap-2">
          <Button asChild className="flex-1 bg-primary-foreground text-primary active:bg-primary-foreground/85">
            <Link to={workoutId ? `/athlete/log?workoutId=${workoutId}` : '/athlete/log'}>
              <Play className="fill-current" /> {t('Zacznij trening')}
            </Link>
          </Button>
          {workoutId && (
            <Button asChild variant="ghost" className="bg-black/10 px-4 text-primary-foreground active:bg-black/20 active:text-primary-foreground">
              <Link to={`/athlete/workouts/${workoutId}`}>{t('Podgląd')}</Link>
            </Button>
          )}
        </div>
      </section>
    );
  }

  const repeatHref = lastWorkout ? `/athlete/log?historyId=${lastWorkout.id}` : '/athlete/log';
  return (
    <section className={cn('relative overflow-hidden rounded-2xl border border-border/50 bg-card p-4 shadow-[inset_0_1px_0_0_hsl(0_0%_100%/0.04)]', snow && 'ring-1 ring-inset ring-sky-300/30 dark:ring-sky-200/15')}>
      {snow && (
        <>
          <CardFrostHighlight />
          <CardCornerSnow className="absolute right-0 top-0 w-20 -scale-x-100 opacity-90" />
          <SnowflakeMark className="absolute -bottom-6 -right-4 h-24 w-24 text-sky-500/10 dark:text-sky-200/10" />
        </>
      )}
      <p className="relative mt-1.5 text-sm text-muted-foreground">{t('Odpocznij albo wejdź na salę. Wybór należy do Ciebie.')}</p>
      <div className="relative mt-4 flex gap-2">
        <Button asChild className="min-w-0 flex-1">
          <Link to={repeatHref}>
            {lastWorkout ? <RotateCcw /> : <Play className="fill-current" />}
            <span className="truncate">{lastWorkout ? t('Powtórz {name}', { name: lastWorkout.workoutName }) : t('Zacznij trening')}</span>
          </Link>
        </Button>
        <Button asChild variant="secondary" className="px-4">
          <Link to="/athlete/running">
            <Footprints /> {t('Bieg')}
          </Link>
        </Button>
      </div>
    </section>
  );
}
