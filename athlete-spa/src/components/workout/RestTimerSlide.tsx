'use client';

import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Pause, Play, ArrowRight, Trophy, Dumbbell } from '@/components/icons';
import { useRestTimer } from '@/hooks/useRestTimer';
import { haptic } from '@/lib/haptics';
import { t, tc } from '@/i18n';
import { RestRing } from '@/components/ui/rest-ring';
import { DoneMark } from '@/components/ui/done-mark';

export interface RestTimerSlideProps {
  restTimeSeconds: number;
  nextSetInfo: {
    exerciseName: string;
    setNumber: number;
    totalSetsInExercise?: number;
    isNewExercise: boolean;
    targetWeight?: number;
    targetReps?: number;
    targetDuration?: number;
  } | null; // null means this was the last set of the workout
  isActive: boolean;
  onComplete: () => void;
  onSkip: () => void;
  onFinishWorkout?: () => void;
}

export function RestTimerSlide({
  restTimeSeconds,
  nextSetInfo,
  isActive,
  onComplete,
  onSkip,
  onFinishWorkout,
}: RestTimerSlideProps) {
  const hasStartedRef = useRef(false);

  const {
    timeRemaining,
    isRunning,
    isComplete,
    progress,
    start,
    pause,
    resume,
    skip,
    addTime,
  } = useRestTimer(onComplete);

  // Auto-start timer when slide becomes active
  useEffect(() => {
    if (isActive && !hasStartedRef.current && !isComplete) {
      hasStartedRef.current = true;
      start(restTimeSeconds);
    }

    if (!isActive) {
      hasStartedRef.current = false;
    }
  }, [isActive, restTimeSeconds, start, isComplete]);

  // Format time as MM:SS
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleSkip = () => {
    haptic('tap');
    skip();
    onSkip();
  };

  const handlePauseResume = () => {
    haptic('tap');
    if (isRunning) {
      pause();
    } else {
      resume();
    }
  };

  const handleAddTime = (seconds: number) => {
    haptic('tap');
    if (seconds < 0 && timeRemaining <= Math.abs(seconds)) {
      handleSkip();
      return;
    }
    addTime(seconds);
  };

  const isWorkoutEnd = nextSetInfo === null;

  return (
    <div className="flex h-full flex-col justify-between overflow-hidden rounded-2xl bg-card p-4">
      {/* Header */}
      <div className="text-center pt-1">
        <p className="eyebrow">{isWorkoutEnd ? t('Trening zakończony!') : t('Przerwa między seriami')}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {isWorkoutEnd
            ? t('Wszystkie serie dzisiejszego treningu zrobione!')
            : t('Zregeneruj siły, napij się wody i przygotuj do kolejnej serii')}
        </p>
      </div>

      {/* Break ring */}
      <div className="relative flex flex-col items-center justify-center my-auto py-2">
        {isWorkoutEnd ? (
          <div className="flex flex-col items-center gap-3">
            <DoneMark size="lg" />
            <span className="font-poster text-4xl">{t('Gotowe!')}</span>
          </div>
        ) : (
          <RestRing progress={isComplete ? 1 : progress} closing={isComplete || timeRemaining <= 5}>
            <p className="num text-[4.5rem]">{formatTime(timeRemaining)}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {isComplete ? t('Gotowy do serii!') : isRunning ? t('Przerwa') : tc('stan licznika', 'Pauza')}
            </p>
          </RestRing>
        )}

        {/* Quick timer adjustment controls */}
        {!isWorkoutEnd && (
          <div className="flex items-center justify-center gap-2 mt-4">
            <Button size="sm"
              type="button"
              variant="secondary"
              className="px-3 text-xs tabular-nums press"
              onClick={() => handleAddTime(-15)}
              disabled={isComplete}
            >
              −15 s
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-11 w-11 rounded-2xl shrink-0 shadow-xs press"
              onClick={handlePauseResume}
              disabled={isComplete}
              aria-label={isRunning ? t('Pauza') : t('Wznów')}
            >
              {isRunning ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 fill-current " />}
            </Button>
            <Button size="sm"
              type="button"
              variant="secondary"
              className="px-3 text-xs tabular-nums press"
              onClick={() => handleAddTime(15)}
              disabled={isComplete}
            >
              +15 s
            </Button>
            <Button size="sm"
              type="button"
              variant="secondary"
              className="px-3 text-xs tabular-nums press"
              onClick={() => handleAddTime(30)}
              disabled={isComplete}
            >
              +30 s
            </Button>
          </div>
        )}
      </div>

      {/* Next Set Preview Card */}
      <div className="pt-2">
        {nextSetInfo ? (
          <div className="rounded-xl bg-secondary p-3.5 transition-colors">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="eyebrow flex items-center gap-1">
                <Dumbbell className="h-3.5 w-3.5 text-primary" />
                {nextSetInfo.isNewExercise ? t('Następne ćwiczenie') : t('Następna seria')}
              </span>
              <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                {nextSetInfo.totalSetsInExercise
                  ? t('Seria {number}/{total}', { number: nextSetInfo.setNumber, total: nextSetInfo.totalSetsInExercise })
                  : t('Seria {number}', { number: nextSetInfo.setNumber })}
              </span>
            </div>
            <p className="font-display text-base font-bold uppercase tracking-tight text-foreground truncate">
              {nextSetInfo.exerciseName}
            </p>
            <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
              {nextSetInfo.targetWeight !== undefined && nextSetInfo.targetWeight > 0 && (
                <span className="font-semibold text-foreground tabular-nums">
                  {nextSetInfo.targetWeight} kg
                </span>
              )}
              {nextSetInfo.targetWeight !== undefined && nextSetInfo.targetWeight > 0 && nextSetInfo.targetReps !== undefined && (
                <span>×</span>
              )}
              {nextSetInfo.targetReps !== undefined && nextSetInfo.targetReps > 0 && (
                <span className="font-semibold text-foreground tabular-nums">
                  {t('{count} powt.', { count: nextSetInfo.targetReps })}
                </span>
              )}
              {nextSetInfo.targetDuration !== undefined && nextSetInfo.targetDuration > 0 && (
                <span className="font-semibold text-foreground tabular-nums">
                  {nextSetInfo.targetDuration} s
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-volt/30 bg-volt/10 p-3.5 text-center">
            <p className="font-semibold text-sm text-volt">
              {t('Wszystkie zaplanowane ćwiczenia ukończone!')}
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t('Możesz teraz przejść do podsumowania i zapisać sesję.')}
            </p>
          </div>
        )}
      </div>

      {/* Primary Action Button */}
      <div className="pt-3 border-t border-border/50">
        {isWorkoutEnd ? (
          <Button
            type="button"
            size="lg"
            className="w-full"
            onClick={onFinishWorkout || handleSkip}
          >
            <span className="flex items-center gap-2">
              <Trophy className="h-5 w-5" />
              {t('Zakończ i podsumuj trening')}
            </span>
          </Button>
        ) : (
          <Button
            type="button"
            size="lg"
            className="w-full"
            onClick={handleSkip}
          >
            <span className="flex items-center gap-2">
              {t('Zacznij kolejną serię')}
              <ArrowRight className="h-5 w-5" />
            </span>
          </Button>
        )}
      </div>
    </div>
  );
}
