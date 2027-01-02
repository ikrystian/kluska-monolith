import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { Check, Footprints, Play, RotateCcw } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { exercisesLabel } from '@/lib/plural';
import { repeatWorkoutPath } from '@/lib/intervals/session-log';
import { useDoc } from '@/lib/db-hooks';
import type { PlannedWorkout, Workout, WorkoutLog } from '@/lib/types';
import { formatDate, localeTag, t } from '@/i18n';
import { useSnow } from '@/hooks/useSnow';
import { CardFrostHighlight, SnowflakeMark } from '@/components/winter/WinterAccents';
import { gymPhotosFrom, photos } from '@/lib/photos';
import { PhotoSlideshow } from '@/components/dashboard/PhotoSlideshow';
import type { ReactNode } from 'react';
import { resolveWorkoutImageUrl } from '@/components/workout/template-meta';
import { Progress } from '@/components/ui/progress';
import { RowChevron } from '@/components/ui/pill';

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

/** Full-bleed photo (or a slow slideshow of several) with the day's headline on it; the shared frame of every hero state. */
function HeroFrame({ photo, children, snow, href, state }: { photo: string | readonly string[]; children: ReactNode; snow: boolean; href?: string; state?: unknown }) {
  const inner = (
    <>
      <PhotoSlideshow photos={typeof photo === 'string' ? [photo] : photo} />
      <span aria-hidden className="photo-scrim absolute inset-0" />
      {snow && (
        <>
          <CardFrostHighlight />
          <SnowflakeMark className="absolute -bottom-6 -right-4 h-28 w-28 text-white/10" />
        </>
      )}
      <div className="relative flex flex-col justify-end px-5 pb-5 pt-20">{children}</div>
    </>
  );
  const classes = 'on-photo relative isolate -mx-4 -mt-2 block overflow-hidden bg-neutral-900';
  return href ? (
    <Link to={href} state={state} className={classes}>
      {inner}
    </Link>
  ) : (
    <section className={classes}>{inner}</section>
  );
}

/** "Piątek · 18 grudnia": the masthead line every hero state opens with. */
function Dateline({ children, withWeekday = true }: { children?: ReactNode; withWeekday?: boolean }) {
  const now = new Date();
  return (
    <p className="eyebrow flex items-center gap-2">
      <span>{formatDate(now, withWeekday ? 'EEEE · d MMMM' : 'd MMMM yyyy')}</span>
      {children && (
        <>
          <span aria-hidden className="h-px w-5 bg-current opacity-60" />
          <span className="text-foreground">{children}</span>
        </>
      )}
    </p>
  );
}

const heroTitle = 'font-poster mt-2 line-clamp-3 text-[3rem]';
const onPhotoPrimary = 'h-12 flex-1 min-w-0';
const onPhotoGhost = 'h-12 border border-white/35 bg-white/10 px-4 text-white backdrop-blur-sm active:bg-white/20 active:text-white';

/** The one thing to do today. Everything else on the screen is secondary to this. */
export function TodayHero({ active, planned, doneToday, lastWorkout }: TodayHeroProps) {
  const snow = useSnow();
  // A workout started from a template wears that template's picture.
  const { data: template } = useDoc<Workout>('workouts', doneToday?.sourceWorkoutId ?? null);
  const doneImage = doneToday?.sourceWorkoutId ? resolveWorkoutImageUrl(template?.imageUrl) : undefined;

  if (active) {
    const total = active.exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
    const done = setCountOf(active);
    const fraction = total > 0 ? done / total : 0;
    return (
      <HeroFrame photo={photos.liftSetup} snow={snow}>
        <Dateline>{t('Trening w toku · {done}/{total} serii', { done, total })}</Dateline>
        <h2 className={heroTitle}>{active.workoutName}</h2>
        <Progress aria-hidden size="sm" className="mt-4" indicatorClassName="bg-primary" value={fraction * 100} />
        <Button asChild className={`${onPhotoPrimary} mt-4 w-full`}>
          <Link to={`/athlete/log?logId=${active.id}`}>
            <Play className="fill-current" /> {t('Wróć do treningu')}
          </Link>
        </Button>
      </HeroFrame>
    );
  }

  if (doneToday) {
    return (
      <HeroFrame photo={doneImage ?? photos.gym} snow={snow} href={`/athlete/history/${doneToday.id}`} state={{ title: doneToday.workoutName }}>
        <p className="eyebrow flex items-center gap-1.5 !text-lime">
          <Check className="h-3.5 w-3.5" strokeWidth={3} /> {t('Dzisiejszy trening zrobiony')}
        </p>
        <h2 className={heroTitle}>{doneToday.workoutName}</h2>
        <dl className="mt-4 grid grid-cols-3 border-t border-white/25 pt-3">
          <div>
            <dt className="eyebrow">min</dt>
            <dd className="num mt-1 text-[1.75rem]">{doneToday.duration ?? '–'}</dd>
          </div>
          <div>
            <dt className="eyebrow">{t('Serie')}</dt>
            <dd className="num mt-1 text-[1.75rem]">{setCountOf(doneToday)}</dd>
          </div>
          <div>
            <dt className="eyebrow">kg</dt>
            <dd className="num mt-1 text-[1.75rem]">{Math.round(volumeOf(doneToday)).toLocaleString(localeTag())}</dd>
          </div>
        </dl>
        <span className="mt-4 flex items-center justify-between border-t border-white/25 pt-3 text-[13px] font-semibold">
          {t('Szczegóły treningu')}
          <RowChevron className="text-current" />
        </span>
      </HeroFrame>
    );
  }

  if (planned) {
    const workoutId = (planned as PlannedWithTemplate).workoutId;
    return (
      <HeroFrame photo={photos.plateLoad} snow={snow}>
        <Dateline>{t('Dziś o {time}', { time: format(new Date(planned.date), 'HH:mm') })}</Dateline>
        <h2 className={heroTitle}>{planned.workoutName}</h2>
        <p className="font-deck mt-2 line-clamp-2 text-[1.125rem] leading-snug text-foreground/85">
          {planned.exercises[0]?.name
            ? t('{exercises} · zaczynasz od: {name}', { exercises: exercisesLabel(planned.exercises.length), name: planned.exercises[0].name })
            : exercisesLabel(planned.exercises.length)}
        </p>
        <div className="mt-5 flex gap-2">
          <Button asChild className={onPhotoPrimary}>
            <Link to={workoutId ? `/athlete/log?workoutId=${workoutId}` : '/athlete/log'}>
              <Play className="fill-current" /> {t('Rozpocznij trening')}
            </Link>
          </Button>
          {workoutId && (
            <Button asChild variant="ghost" className={onPhotoGhost}>
              <Link to={`/athlete/workouts/${workoutId}`}>{t('Podgląd')}</Link>
            </Button>
          )}
        </div>
      </HeroFrame>
    );
  }

  const repeatHref = lastWorkout ? repeatWorkoutPath(lastWorkout) : '/athlete/log';
  const today = new Date();
  return (
    <HeroFrame photo={gymPhotosFrom(today)} snow={snow}>
      <Dateline withWeekday={false} />
      <h2 className={heroTitle}>{formatDate(today, 'EEEE')}</h2>
      <p className="font-deck mt-2 max-w-[19rem] text-[1.1875rem] leading-snug text-foreground/90">
        {t('Rusz dupę na trening albo bądź leniwą kluską. Wybór należy do Ciebie.')}
      </p>
      <div className="mt-5 flex gap-2">
        <Button asChild className={onPhotoPrimary}>
          <Link to={repeatHref}>
            {lastWorkout ? <RotateCcw /> : <Play className="fill-current" />}
            <span className="truncate">{lastWorkout ? t('Powtórz {name}', { name: lastWorkout.workoutName }) : t('Rozpocznij trening')}</span>
          </Link>
        </Button>
        <Button asChild variant="ghost" className={onPhotoGhost}>
          <Link to="/athlete/running">
            <Footprints /> {t('Bieg')}
          </Link>
        </Button>
      </div>
    </HeroFrame>
  );
}
