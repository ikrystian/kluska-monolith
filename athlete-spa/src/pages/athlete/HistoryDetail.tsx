'use client';

import { useState, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { differenceInMinutes } from 'date-fns';
import {
  Activity,
  Aperture,
  Award,
  CheckCircle2,
  Clock,
  Copy,
  Dumbbell,
  Flame,
  Layers,
  Lightbulb,
  MapPin,
  MessageSquare,
  Play,
  Repeat,
  RotateCcw,
  Share2,
  Sparkles,
  Timer,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import { useDoc, useUser, useCreateDoc } from '@/lib/db-hooks';
import { resolveMediaUrl } from '@/lib/api-client';
import { WorkoutRewards } from '@/components/rewards/WorkoutRewards';
import { IntervalLogDetail } from '@/components/intervals/IntervalLogDetail';
import { isIntervalLog } from '@/lib/intervals/session-log';
import { PetCheer } from '@/components/pet/PetCheer';
import type { WorkoutLog, Workout, UserProfile } from '@/lib/types';
import { TrainingLevel } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { CoachSummaryDialog } from '@/components/workout/CoachSummaryDialog';
import { ShareWorkoutDialog } from '@/components/workout/ShareWorkoutDialog';
import type { WorkoutShareData } from '@/lib/workout-share-image';
import { SetTypeBadge } from '@/components/workout/SetTypeModal';
import { rpeToRir } from '@/components/workout/RpeSelector';
import { useHeaderTitle } from '@/contexts/HeaderTitleContext';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { formatDate, localeTag, plural, pluralForm, t, tv } from '@/i18n';

/**
 * Calculates estimated 1 Rep Max using the Epley formula:
 * 1RM = weight * (1 + reps / 30)
 */
function calculate1RM(weight?: number, reps?: number): number | null {
  if (!weight || weight <= 0 || !reps || reps <= 0) return null;
  if (reps === 1) return Math.round(weight);
  if (reps > 15) return null; // Epley formula loses accuracy above 15 reps
  return Math.round(weight * (1 + reps / 30));
}

/** Formats duration into a readable Polish string like "1h 15m" or "45 min". */
function formatDuration(minutes?: number): string {
  if (!minutes || minutes <= 0) return '-';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs > 0) {
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  }
  return `${mins} min`;
}

export default function HistoryDetailPage() {
  const { user } = useUser();
  const navigate = useNavigate();
  const params = useParams();
  const sessionId = params.sessionId as string;
  const { createDoc } = useCreateDoc();

  const [isPhotoOpen, setIsPhotoOpen] = useState(false);
  const [isStoryOpen, setIsStoryOpen] = useState(false);
  const [isSavingTemplate, setIsSavingTemplate] = useState(false);
  // Finishing a workout lands here with ?summary=1 so the coach's take opens straight away.
  const [searchParams] = useSearchParams();
  const [isSummaryOpen, setIsSummaryOpen] = useState(() => searchParams.get('summary') === '1');

  const handleSummaryOpenChange = (open: boolean) => {
    setIsSummaryOpen(open);
    if (!open && searchParams.has('summary')) navigate(`/athlete/history/${sessionId}`, { replace: true });
  };

  const { data: workoutLog, isLoading } = useDoc<WorkoutLog>('workoutLogs', sessionId);

  // A trainer opens an athlete's workout from a notification: same details, minus the owner's own actions.
  const isOwn = !workoutLog || !user || workoutLog.athleteId === user.uid;
  const { data: athlete } = useDoc<UserProfile>('users', isOwn ? null : workoutLog?.athleteId ?? null);

  useHeaderTitle(workoutLog?.workoutName);

  // Derived metrics and statistics
  const stats = useMemo(() => {
    if (!workoutLog) return null;

    let totalVolume = 0;
    let totalSets = 0;
    let totalReps = 0;
    let weightSetsCount = 0;
    let maxWeight = 0;
    let peakEstimated1RM = 0;
    let rpeSum = 0;
    let rpeCount = 0;

    // Per-exercise volume and muscle group distribution
    const exerciseVolumes: { name: string; volume: number; sets: number }[] = [];
    const muscleMap = new Map<string, number>();

    workoutLog.exercises.forEach((series) => {
      const exercise = series.exercise;
      const isWeight = !exercise?.type || exercise.type === 'weight';
      let exVol = 0;

      (series.sets || []).forEach((set) => {
        totalSets += 1;
        if (set.reps) totalReps += set.reps;

        if (isWeight) {
          const w = set.weight || 0;
          const r = set.reps || 0;
          const vol = w * r;
          exVol += vol;
          totalVolume += vol;
          if (w > maxWeight) maxWeight = w;

          const est1RM = calculate1RM(w, r);
          if (est1RM && est1RM > peakEstimated1RM) peakEstimated1RM = est1RM;
          weightSetsCount += 1;
        }

        if (set.rpe !== undefined && set.rpe > 0) {
          rpeSum += set.rpe;
          rpeCount += 1;
        }
      });

      exerciseVolumes.push({
        name: exercise?.name || t('Ćwiczenie'),
        volume: exVol,
        sets: series.sets?.length || 0,
      });

      // Muscle groups counting
      const muscles = exercise?.mainMuscleGroups || [];
      muscles.forEach((mg) => {
        if (mg?.name) {
          muscleMap.set(mg.name, (muscleMap.get(mg.name) || 0) + (series.sets?.length || 1));
        }
      });
    });

    // Duration fallback from start/end time if not set
    let duration = workoutLog.duration;
    if ((!duration || duration <= 0) && workoutLog.startTime && workoutLog.endTime) {
      duration = Math.max(1, differenceInMinutes(new Date(workoutLog.endTime), new Date(workoutLog.startTime)));
    }

    const avgRpe = rpeCount > 0 ? (rpeSum / rpeCount).toFixed(1) : null;
    const density = duration && duration > 0 && totalVolume > 0 ? Math.round(totalVolume / duration) : null;

    // Muscle groups list sorted by set frequency
    const totalMuscleSets = Array.from(muscleMap.values()).reduce((a, b) => a + b, 0);
    const muscleGroups = Array.from(muscleMap.entries())
      .map(([name, count]) => ({
        name,
        count,
        percent: totalMuscleSets > 0 ? Math.round((count / totalMuscleSets) * 100) : 0,
      }))
      .sort((a, b) => b.count - a.count);

    return {
      totalVolume,
      totalSets,
      totalReps,
      weightSetsCount,
      maxWeight,
      peakEstimated1RM,
      avgRpe,
      density,
      duration,
      exerciseVolumes,
      muscleGroups,
    };
  }, [workoutLog]);

  // What the Instagram story card prints over the photo.
  const storyData = useMemo<WorkoutShareData | null>(() => {
    if (!workoutLog || !stats) return null;
    return {
      workoutName: workoutLog.workoutName,
      completedAt: workoutLog.endTime ? new Date(workoutLog.endTime) : null,
      gymName: workoutLog.gymName,
      recordsCount: workoutLog.newRecords?.length ?? 0,
      stats: {
        totalVolume: stats.totalVolume,
        totalReps: stats.totalReps,
        totalSets: stats.totalSets,
        exerciseCount: workoutLog.exercises.length,
        durationMinutes: stats.duration,
      },
    };
  }, [workoutLog, stats]);

  const handleShare = async () => {
    if (!workoutLog) return;
    const dateFormatted = workoutLog.endTime ? formatDate(new Date(workoutLog.endTime), 'd MMMM yyyy') : '';
    const shareText = t('Ukończony trening: {name}\nData: {date}\nTonaż: {volume} kg | Serie: {sets} | Czas: {duration}', {
      name: workoutLog.workoutName,
      date: dateFormatted,
      volume: (stats?.totalVolume || 0).toLocaleString(localeTag()),
      sets: stats?.totalSets || 0,
      duration: formatDuration(stats?.duration),
    });

    if (navigator.share) {
      try {
        await navigator.share({
          title: workoutLog.workoutName,
          text: shareText,
          url: window.location.href,
        });
        return;
      } catch {
        // User dismissed share dialog
      }
    }

    try {
      await navigator.clipboard.writeText(`${shareText}\n${window.location.href}`);
      toast({
        title: t('Skopiowano podsumowanie'),
        description: t('Tekst podsumowania treningu trafił do schowka.'),
      });
    } catch {
      toast({
        title: t('Błąd'),
        description: t('Nie udało się skopiować linku do schowka.'),
        variant: 'destructive',
      });
    }
  };

  const handleRepeatWorkout = () => {
    if (!workoutLog) return;
    if (workoutLog.sourceWorkoutId) {
      navigate(`/athlete/log?workoutId=${workoutLog.sourceWorkoutId}`);
    } else {
      navigate(`/athlete/log?historyId=${workoutLog.id}`);
    }
  };

  const handleSaveAsTemplate = async () => {
    if (!workoutLog || !user) return;
    setIsSavingTemplate(true);
    try {
      const template: Omit<Workout, 'id'> = {
        name: t('{name} (z historii)', { name: workoutLog.workoutName }),
        level: TrainingLevel.Intermediate,
        durationMinutes: stats?.duration || 60,
        ownerId: user.uid,
        description: t('Szablon utworzony z treningu ukończonego {date}', {
          date: workoutLog.endTime ? formatDate(new Date(workoutLog.endTime), 'd.MM.yyyy') : '',
        }),
        exerciseSeries: workoutLog.exercises.map((ex) => ({
          exercise: ex.exercise,
          tempo: ex.tempo || '2-0-2-0',
          tip: ex.tip || '',
          sets: (ex.sets || []).map((s, idx) => ({
            number: idx + 1,
            type: s.type,
            reps: s.reps || 10,
            weight: s.weight || 0,
            restTimeSeconds: s.restTimeSeconds || 90,
            completed: false,
          })),
        })),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const result = await createDoc('workouts', template);
      toast({
        title: t('Zapisano szablon'),
        description: t('Utworzono nowy trening "{name}" na liście Twoich treningów.', { name: template.name }),
      });
      navigate(`/athlete/workouts/${result.id}`);
    } catch (err) {
      console.error('Error creating workout template:', err);
      toast({
        title: t('Błąd'),
        description: t('Nie udało się zapisać szablonu.'),
        variant: 'destructive',
      });
    } finally {
      setIsSavingTemplate(false);
    }
  };

  if (isLoading) {
    return (
      <div className="page space-y-6">
        <div className="flex items-center gap-3">
          <Skeleton className="h-10 w-10 rounded-full" />
          <Skeleton className="h-6 w-48 rounded-lg" />
        </div>
        <Skeleton className="h-64 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  if (!workoutLog) {
    return (
      <div className="page py-24 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-secondary">
          <Dumbbell className="h-8 w-8 text-muted-foreground" />
        </span>
        <h2 className="mt-4 font-headline text-2xl font-bold">{t('Nie znaleziono sesji')}</h2>
        <p className="mb-6 mt-1 text-muted-foreground">{t('Nie można załadować podsumowania treningu lub zostało ono usunięte.')}</p>
        <Button className="px-6" onClick={() => navigate('/athlete/history')}>
          {t('Wróć do historii')}
        </Button>
      </div>
    );
  }

  // Interval sessions have no exercises: their own summary (timer, progress, rewards).
  if (isIntervalLog(workoutLog)) {
    return <IntervalLogDetail log={workoutLog} isOwn={isOwn} athleteName={athlete?.name} />;
  }

  const rawPhoto = workoutLog.photoURL || (workoutLog as unknown as { photoUrl?: string }).photoUrl;
  const photoUrl = rawPhoto ? resolveMediaUrl(rawPhoto) : null;
  // A trainer opens their athletes' workouts here too; what acts on one's own training is the owner's only.
  const completedDate = workoutLog.endTime ? new Date(workoutLog.endTime) : null;

  return (
    <div className="page space-y-4">
      {/* Summary */}
      <section className="rounded-2xl bg-card p-4">
        {/* Details on the left, workout photo (when there is one) on the right */}
        <div className="flex items-stretch gap-3">
          <div className="flex min-w-0 flex-1 flex-col">
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-volt">
              <CheckCircle2 className="h-4 w-4" /> {t('Ukończono')}
              {workoutLog.entryType === 'quick' ? ` · ${t('Oznaczono bez sesji')}` : ''}
              {!isOwn && athlete?.name ? ` · ${athlete.name}` : ''}
            </p>

            {completedDate && (
              <p className="mt-2 text-sm capitalize text-muted-foreground">
                {formatDate(completedDate, 'EEEE, d MMMM yyyy · HH:mm')}
              </p>
            )}
            {workoutLog.gymName && (
              <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{workoutLog.gymName}</span>
              </p>
            )}

            <div className="-ml-2.5 mt-auto flex pt-2">
              {isOwn && (
                <Button onClick={handleShare} variant="ghost" size="icon" aria-label={t('Udostępnij trening')}>
                  <Share2 className="h-4 w-4" />
                </Button>
              )}
              <Button onClick={handleSaveAsTemplate} disabled={isSavingTemplate} variant="ghost" size="icon" aria-label={t('Zapisz jako szablon treningu')}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Workout Photo */}
          {photoUrl && (
            <div className="relative aspect-[3/4] w-36 shrink-0 self-start overflow-hidden rounded-xl bg-secondary">
              <button
                type="button"
                onClick={() => setIsPhotoOpen(true)}
                aria-label={t('Powiększ zdjęcie')}
                className="absolute inset-0 block"
              >
                <img
                  src={photoUrl}
                  alt={t('Zdjęcie z treningu {name}', { name: workoutLog.workoutName })}
                  className="absolute inset-0 h-full w-full object-cover"
                  loading="lazy"
                />
              </button>
              {isOwn && (
                <button
                  type="button"
                  onClick={() => setIsStoryOpen(true)}
                  aria-label={t('Udostępnij zdjęcie jako Story na Instagramie')}
                  className="absolute inset-x-2 bottom-2 flex h-9 items-center justify-center gap-1.5 rounded-full bg-black/60 text-xs font-semibold text-white backdrop-blur-md press"
                >
                  <Aperture className="h-3.5 w-3.5" /> {t('Story')}
                </button>
              )}
            </div>
          )}
        </div>

        {isOwn && (
          <Button variant="secondary" className="mt-3 w-full gap-2" onClick={() => setIsSummaryOpen(true)}>
            <Sparkles className="h-4 w-4" /> {t('Zobacz podsumowanie')}
          </Button>
        )}
      </section>

      {/* Key Performance Indicators (KPIs) 4-tile grid */}
      <section className="grid grid-cols-2 gap-2.5">
        {/* Total Volume */}
        <div className="rounded-2xl bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold text-muted-foreground">{t('Tonaż')}</span>
            <Flame className="h-4 w-4" />
          </div>
          <p className="mt-2 font-display text-[2.25rem] font-bold leading-none tabular-nums">
            {(stats?.totalVolume || 0).toLocaleString(localeTag())}
            <span className="ml-1 font-body text-sm font-semibold text-muted-foreground">kg</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('{count} {sets} siłowych', {
              count: stats?.weightSetsCount || 0,
              sets: pluralForm(stats?.weightSetsCount || 0, 'seria', 'serie', 'serii'),
            })}
          </p>
        </div>

        {/* Duration */}
        <div className="rounded-2xl bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold text-muted-foreground">{t('Czas')}</span>
            <Clock className="h-4 w-4" />
          </div>
          <p className="mt-2 font-display text-[2.25rem] font-bold leading-none tabular-nums">
            {formatDuration(stats?.duration)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {stats?.density ? `${stats.density} kg/min` : t('Łączny czas sesji')}
          </p>
        </div>

        {/* Exercises & Sets */}
        <div className="rounded-2xl bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold text-muted-foreground">{t('Ćwiczenia')}</span>
            <Dumbbell className="h-4 w-4" />
          </div>
          <p className="mt-2 font-display text-[2.25rem] font-bold leading-none tabular-nums">
            {workoutLog.exercises.length}
            <span className="ml-1 font-body text-sm font-semibold text-muted-foreground">{t('ćw.')}</span>
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('{sets} ({reps} powt.)', {
              sets: plural(stats?.totalSets || 0, 'seria', 'serie', 'serii'),
              reps: stats?.totalReps || 0,
            })}
          </p>
        </div>

        {/* Max Weight / Intensity */}
        <div className="rounded-2xl bg-card p-4">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-semibold text-muted-foreground">{t('Szczyt')}</span>
            {stats?.maxWeight && stats.maxWeight > 0 ? (
              <TrendingUp className="h-4 w-4" />
            ) : (
              <Zap className="h-4 w-4" />
            )}
          </div>
          <p className="mt-2 font-display text-[2.25rem] font-bold leading-none tabular-nums">
            {stats?.maxWeight && stats.maxWeight > 0 ? (
              <>
                {stats.maxWeight}
                <span className="ml-1 font-body text-sm font-semibold text-muted-foreground">kg</span>
              </>
            ) : stats?.avgRpe ? (
              `RPE ${stats.avgRpe}`
            ) : (
              '-'
            )}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {stats?.peakEstimated1RM && stats.peakEstimated1RM > 0
              ? t('Szac. 1RM: ~{weight} kg', { weight: stats.peakEstimated1RM })
              : stats?.avgRpe
                ? t('Średnie RPE: {rpe}', { rpe: stats.avgRpe })
                : t('Maks. obciążenie')}
          </p>
        </div>
      </section>

      {isOwn && workoutLog.rewards && workoutLog.rewards.xp > 0 && <WorkoutRewards rewards={workoutLog.rewards} />}

      {isOwn && workoutLog.rewards?.coins !== undefined && (
        <PetCheer
          pet={workoutLog.rewards.pet ?? null}
          coins={workoutLog.rewards.coins}
          multiplier={workoutLog.rewards.multiplier}
          weekStreak={workoutLog.rewards.weekStreak}
          chest={workoutLog.rewards.chest}
          effort={workoutLog.rewards.volumeKg ? t('{volume} kg tonażu', { volume: workoutLog.rewards.volumeKg.toLocaleString(localeTag()) }) : undefined}
        />
      )}

      {/* Personal Records Celebration Banner (Peak Moment) */}
      {workoutLog.newRecords && workoutLog.newRecords.length > 0 && (
        <section className="rounded-2xl bg-food/15 p-4">
          <div className="flex items-center gap-2.5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-food text-black">
              <Trophy className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-[15px] font-bold">{t('Nowy rekord życiowy')}</h3>
              </div>
              <p className="text-xs text-muted-foreground">
                {t('Świetna forma! W tym treningu pobiłeś {records}.', {
                  records: plural(workoutLog.newRecords.length, 'rekord', 'rekordy', 'rekordów'),
                })}
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-2.5">
            {workoutLog.newRecords.map((record, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-3 rounded-xl border border-food/30 bg-background/80 p-3 shadow-xs backdrop-blur-xs"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">{record.exerciseName}</p>
                  <p className="text-xs text-food font-semibold">
                    {record.type === 'max_weight' && t('Maksymalny ciężar')}
                    {record.type === 'max_reps' && t('Maksymalna liczba powtórzeń')}
                    {record.type === 'max_duration' && t('Czas maksymalny')}
                  </p>
                </div>
                <Badge className="shrink-0 bg-food/20 text-food font-mono text-xs font-bold border-food/30">
                  {record.type === 'max_weight' &&
                    (record.reps === undefined
                      ? `${record.value} kg`
                      : t('{value} kg @ {count} powt.', { value: record.value, count: record.reps }))}
                  {record.type === 'max_reps' && t('{count} powt.', { count: record.value })}
                  {record.type === 'max_duration' && `${record.value} s`}
                </Badge>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Muscle Groups Distribution */}
      {stats?.muscleGroups && stats.muscleGroups.length > 0 && (
        <section className="rounded-2xl border border-border/70 bg-card/70 p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-muted-foreground">
              {t('Zaangażowane partie mięśniowe')}
            </h3>
            <span className="text-xs text-muted-foreground">
              {plural(stats.muscleGroups.length, 'partia', 'partie', 'partii')}
            </span>
          </div>

          {/* Progress bar split */}
          <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-secondary">
            {stats.muscleGroups.map((mg, i) => {
              const colors = ['bg-primary', 'bg-run', 'bg-food', 'bg-volt', 'bg-social', 'bg-social'];
              const color = colors[i % colors.length];
              return (
                <div
                  key={mg.name}
                  style={{ width: `${mg.percent}%` }}
                  className={cn(color, 'transition-all')}
                  title={`${tv(mg.name)}: ${mg.percent}% (${plural(mg.count, 'seria', 'serie', 'serii')})`}
                />
              );
            })}
          </div>

          {/* Muscle chips */}
          <div className="mt-3.5 flex flex-wrap gap-2">
            {stats.muscleGroups.map((mg, i) => {
              const dotColors = ['bg-primary', 'bg-run', 'bg-food', 'bg-volt', 'bg-social', 'bg-social'];
              const dot = dotColors[i % dotColors.length];
              return (
                <div
                  key={mg.name}
                  className="flex items-center gap-1.5 rounded-full border border-border/60 bg-secondary/50 px-3 py-1 text-xs"
                >
                  <span className={cn('h-2 w-2 rounded-full', dot)} />
                  <span className="font-medium text-foreground">{tv(mg.name)}</span>
                  <span className="text-muted-foreground">
                    · {plural(mg.count, 'seria', 'serie', 'serii')} ({mg.percent}%)
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Exercise List & Sets Breakdown */}
      <section className="space-y-4">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold text-muted-foreground">
            {t('Ćwiczenia')} · {workoutLog.exercises.length}
          </h2>
          <span className="text-xs text-muted-foreground">
            {t('Łącznie {sets}', { sets: plural(stats?.totalSets || 0, 'seria', 'serie', 'serii') })}
          </span>
        </div>

        <div className="space-y-4">
          {workoutLog.exercises.map((series, exIndex) => {
            const exercise = series.exercise;
            const exType = exercise?.type || 'weight';
            const sets = series.sets || [];
            const exVolume = exType === 'weight'
              ? sets.reduce((acc, s) => acc + (s.reps || 0) * (s.weight || 0), 0)
              : 0;

            const mediaUrl = exercise?.mediaUrl || exercise?.image;
            const resolvedImg = mediaUrl ? resolveMediaUrl(mediaUrl) : null;

            return (
              <article
                key={exIndex}
                className="overflow-hidden rounded-2xl border border-border/70 bg-card/80"
              >
                {/* Exercise Header */}
                <div className="flex flex-col gap-3 border-b border-border/50 bg-secondary/25 p-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md font-headline text-xs font-bold text-primary border border-border">
                      {exIndex + 1}
                    </span>

                    {resolvedImg && (
                      <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-border/60 bg-secondary">
                        <img
                          src={resolvedImg}
                          alt={exercise?.name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                          onError={(e) => {
                            // Hide broken image placeholder
                            (e.target as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      </div>
                    )}

                    <div className="min-w-0">
                      <h4 className="truncate font-semibold text-foreground text-sm">
                        {exercise?.name || t('Nieznane ćwiczenie')}
                      </h4>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <Badge variant="outline" className="h-5 px-1.5 text-[11px] gap-1">
                          {exType === 'weight' && <Dumbbell className="h-2.5 w-2.5" />}
                          {exType === 'reps' && <Repeat className="h-2.5 w-2.5" />}
                          {exType === 'duration' && <Timer className="h-2.5 w-2.5" />}
                          {exType === 'weight' ? t('Ciężar') : exType === 'reps' ? t('Powt.') : t('Czas')}
                        </Badge>
                        {series.tempo && (
                          <span className="font-mono text-[11px] text-muted-foreground bg-secondary px-1.5 py-0.5 rounded-sm">
                            {t('Tempo {tempo}', { tempo: series.tempo })}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 self-end">
                    {exVolume > 0 && (
                      <div className="text-right">
                        <p className="font-mono text-sm font-bold tabular-nums text-foreground">
                          {exVolume.toLocaleString(localeTag())} kg
                        </p>
                        <p className="text-xs text-muted-foreground">{t('Objętość')}</p>
                      </div>
                    )}
                    <Badge variant="secondary" className="h-6 text-xs font-semibold px-2.5">
                      {plural(sets.length, 'seria', 'serie', 'serii')}
                    </Badge>
                  </div>
                </div>

                {/* Coach Tip or Note */}
                {series.tip && (
                  <div className="flex items-start gap-2.5 border-b border-border/40 bg-primary/5 px-4 py-2.5 text-xs text-muted-foreground">
                    <Lightbulb className="h-4 w-4 shrink-0 text-primary mt-0.5" />
                    <p className="leading-relaxed">{series.tip}</p>
                  </div>
                )}

                {/* Sets List */}
                <div className="divide-y divide-border/40">
                  {sets.map((set, setIndex) => {
                    const est1RM = exType === 'weight' ? calculate1RM(set.weight, set.reps) : null;

                    return (
                      <div
                        key={setIndex}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-secondary/15 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md font-mono text-xs font-semibold text-muted-foreground border border-border">
                            {setIndex + 1}
                          </span>
                          <SetTypeBadge type={set.type} showLabel={false} />
                        </div>

                        <div className="flex items-center gap-3 font-mono">
                          {/* 1RM chip */}
                          {est1RM && (
                            <span
                              title={t('Szacowane 1RM wg wzoru Epleya')}
                              className="hidden items-center rounded-md bg-secondary/60 px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground"
                            >
                              {/* i18n-ignore */}
                              ~{est1RM} kg 1RM
                            </span>
                          )}

                          {/* RPE pill */}
                          {set.rpe !== undefined && set.rpe > 0 && (
                            <span
                              title={rpeToRir(set.rpe)}
                              className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-bold tabular-nums text-primary"
                            >
                              RPE {set.rpe}
                            </span>
                          )}

                          {/* Rest time */}
                          {set.restTimeSeconds && set.restTimeSeconds > 0 ? (
                            <span className="hidden text-[11px] text-muted-foreground">
                              {t('{seconds}s pauzy', { seconds: set.restTimeSeconds })}
                            </span>
                          ) : null}

                          {/* Primary set readout */}
                          <div className="min-w-[80px] text-right font-bold text-foreground text-sm">
                            {exType === 'duration' ? (
                              `${set.duration || 0} s`
                            ) : exType === 'weight' ? (
                              <>
                                <span className="text-foreground">{set.weight || 0} kg</span>
                                <span className="mx-1 text-muted-foreground">×</span>
                                <span className="text-foreground">{set.reps || 0}</span>
                              </>
                            ) : (
                              t('{count} powt.', { count: set.reps || 0 })
                            )}
                          </div>
                        </div>
                        {set.note?.trim() && (
                          <p className="basis-full pl-[2.125rem] text-xs italic text-muted-foreground">{set.note}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Trainer Feedback Section */}
      {workoutLog.feedback && (
        <section className="rounded-2xl border border-primary/30 bg-primary/5 p-5">
          <div className="flex items-center gap-2 text-primary font-semibold text-sm">
            <MessageSquare className="h-4 w-4" />
            <span>{isOwn ? t('Komentarz od Twojego Trenera') : t('Komentarz trenera')}</span>
          </div>
          <div className="mt-3 rounded-2xl bg-background/80 p-4 border border-border/60">
            <p className="italic text-foreground text-sm leading-relaxed">
              "{workoutLog.feedback}"
            </p>
          </div>
        </section>
      )}

      {/* Bottom Actions Card / Thumb Zone. #outlet reserves room for the tab
          bar, so when the bar slides away the card follows it down instead of
          leaving an empty strip. */}
      {isOwn && <section
        id="thumb-zone"
        className="sticky bottom-4 z-20 rounded-2xl border border-border/80 bg-background/90 p-3 backdrop-blur-md transition-transform duration-300 ease-out group-data-[chrome=hidden]/chrome:translate-y-[var(--tabbar-h)]"
      >
        <div className="flex items-center gap-2.5">
          <Button
            onClick={handleRepeatWorkout}
            className="flex-1 h-12 gap-2 text-sm font-bold"
          >
            <RotateCcw className="h-4 w-4" />
            {t('Powtórz ten trening')}
          </Button>

          <Button
            onClick={handleSaveAsTemplate}
            disabled={isSavingTemplate}
            variant="outline"
            className="h-12 gap-2 text-sm font-medium border-border/70"
          >
            <Copy className="h-4 w-4" />
            <span className="sr-only">{t('Zapisz jako szablon')}</span>
            <span >{t('Szablon')}</span>
          </Button>
        </div>
      </section>}

      {isOwn && (
        <CoachSummaryDialog
          workoutLogId={workoutLog.id}
          savedSummary={workoutLog.aiSummary}
          open={isSummaryOpen}
          onOpenChange={handleSummaryOpenChange}
        />
      )}

      {photoUrl && storyData && (
        <ShareWorkoutDialog
          open={isStoryOpen}
          onClose={() => setIsStoryOpen(false)}
          photoUrl={photoUrl}
          workout={storyData}
        />
      )}

      {/* Photo Lightbox Dialog */}
      <Dialog open={isPhotoOpen} onOpenChange={setIsPhotoOpen}>
        <DialogContent className="max-w-3xl overflow-hidden p-0 border-border/60 bg-black/95">
          <DialogTitle className="sr-only">{t('Zdjęcie z treningu {name}', { name: workoutLog.workoutName })}</DialogTitle>
          <DialogDescription className="sr-only">{t('Podgląd pełnoekranowy zdjęcia z treningu')}</DialogDescription>
          {photoUrl && (
            <div className="relative flex max-h-[85vh] w-full items-center justify-center p-2">
              <img
                src={photoUrl}
                alt={t('Zdjęcie z treningu {name}', { name: workoutLog.workoutName })}
                className="max-h-[80vh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
