'use client';

import { Fragment } from 'react';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Check, Plus, Trash2 } from '@/components/icons';
import { SupersetBadge, SupersetLinkButton } from '@/components/workout/SupersetMarks';
import { AddExerciseSheet } from '@/components/workout/AddExerciseSheet';
import { cn } from '@/lib/utils';
import { haptic } from '@/lib/haptics';
import { SetType, type Exercise } from '@/lib/types';
import { getSetTypeConfig } from '@/lib/set-type-config';
import { t } from '@/i18n';

export interface WorkoutOverviewExercise {
  exerciseId: string;
  name: string;
  supersetLabel?: string | null;
  linkedWithNext?: boolean;
  sets: {
    number?: number;
    type?: SetType;
    reps?: number;
    weight?: number;
    duration?: number;
    completed?: boolean;
  }[];
}

interface WorkoutOverviewSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exercises: WorkoutOverviewExercise[];
  currentExerciseIndex: number;
  currentSetIndex: number;
  onJumpToSet: (exerciseIndex: number, setIndex: number) => void;
  onAddExercise?: (exerciseId: string, exercise?: Exercise) => void;
  onRemoveExercise?: (exerciseIndex: number) => void;
  onToggleSuperset?: (exerciseIndex: number) => void;
  onFinishWorkout?: () => void;
}

export function WorkoutOverviewSheet({
  open,
  onOpenChange,
  exercises,
  currentExerciseIndex,
  currentSetIndex,
  onJumpToSet,
  onAddExercise,
  onRemoveExercise,
  onToggleSuperset,
  onFinishWorkout,
}: WorkoutOverviewSheetProps) {
  const totalSets = exercises.reduce((acc, ex) => acc + (ex.sets?.length || 0), 0);
  const completedSets = exercises.reduce(
    (acc, ex) => acc + (ex.sets?.filter((s) => s.completed).length || 0),
    0
  );
  const progressPercent = totalSets > 0 ? (completedSets / totalSets) * 100 : 0;

  const handleSelectSet = (exerciseIndex: number, setIndex: number) => {
    haptic('tap');
    onJumpToSet(exerciseIndex, setIndex);
    onOpenChange(false);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="gap-0 p-0">
        {/* Header */}
        <div className="p-4 border-b border-border/60">
          <SheetHeader>
            <div className="flex items-center justify-between">
              <SheetTitle>{t('Przegląd treningu')}</SheetTitle>
              <span className="text-xs font-bold text-primary tabular-nums">
                {t('{done}/{total} serii', { done: completedSets, total: totalSets })}
              </span>
            </div>
            <SheetDescription className="text-xs">
              {t('Wybierz serię, aby natychmiast do niej przejść.')}
            </SheetDescription>
          </SheetHeader>
          <Progress value={progressPercent} className="mt-3" />
        </div>

        {/* Exercises List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5 no-scrollbar">
          {exercises.map((ex, exIndex) => {
            const isCurrentExercise = exIndex === currentExerciseIndex;
            const exCompletedSets = ex.sets.filter((s) => s.completed).length;
            const isAllDone = ex.sets.length > 0 && exCompletedSets === ex.sets.length;

            return (
              <Fragment key={ex.exerciseId || exIndex}>
              <div
                className={cn(
                  'rounded-2xl border p-3.5 transition-colors',
                  isCurrentExercise
                    ? 'border-primary/50 bg-secondary/30'
                    : 'border-border/60 bg-card'
                )}
              >
                {/* Exercise Header */}
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={cn(
                        'grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums',
                        isAllDone
                          ? 'bg-volt/20 text-volt'
                          : isCurrentExercise
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-secondary text-muted-foreground'
                      )}
                    >
                      {isAllDone ? <Check className="h-3.5 w-3.5" /> : exIndex + 1}
                    </span>
                    <SupersetBadge label={ex.supersetLabel} />
                    <h3 className="truncate text-[15px] font-bold leading-snug">
                      {ex.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs font-medium text-muted-foreground tabular-nums">
                      {exCompletedSets}/{ex.sets.length}
                    </span>
                    {onRemoveExercise && exercises.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          haptic('tap');
                          onRemoveExercise(exIndex);
                        }}
                        className="press hit ml-1 grid h-10 w-10 shrink-0 place-items-center text-muted-foreground rounded-full transition-colors"
                        aria-label={t('Usuń {name}', { name: ex.name })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Set Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {ex.sets.map((set, setIdx) => {
                    const isCurrent = isCurrentExercise && setIdx === currentSetIndex;
                    const config = set.type ? getSetTypeConfig(set.type) : null;

                    return (
                      <button
                        key={setIdx}
                        type="button"
                        onClick={() => handleSelectSet(exIndex, setIdx)}
                        className={cn(
                          'flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold tabular-nums press border',
                          set.completed
                            ? 'border-volt/30 bg-volt/15 text-volt'
                            : isCurrent
                              ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary'
                              : 'border-border/60 bg-secondary/50 text-muted-foreground'
                        )}
                      >
                        <span>S{setIdx + 1}</span>
                        {set.completed && <Check className="h-3 w-3" />}
                        {set.weight !== undefined && set.weight > 0 && (
                          <span className="opacity-80">{set.weight}kg</span>
                        )}
                        {set.reps !== undefined && set.reps > 0 && (
                          <span className="opacity-80">×{set.reps}</span>
                        )}
                        {set.duration !== undefined && set.duration > 0 && (
                          <span className="opacity-80">{set.duration}s</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
              {onToggleSuperset && exIndex < exercises.length - 1 && (
                <SupersetLinkButton linked={!!ex.linkedWithNext} onToggle={() => onToggleSuperset(exIndex)} />
              )}
              </Fragment>
            );
          })}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-border/60 bg-background/95 flex items-center gap-2.5">
          {onAddExercise && (
            <AddExerciseSheet
              onAddExercise={onAddExercise}
              trigger={
                <Button type="button" variant="outline" className="flex-1 text-xs">
                  <Plus className="h-4 w-4" />
                  {t('Dodaj ćwiczenie')}
                </Button>
              }
            />
          )}

          {onFinishWorkout && (
            <Button
              type="button"
                            onClick={() => {
                onOpenChange(false);
                onFinishWorkout();
              }}
              className="flex-1 text-xs"
            >
              {t('Zakończ trening')}
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
