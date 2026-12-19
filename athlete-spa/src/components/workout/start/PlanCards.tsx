import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, ChevronRight, Play } from 'lucide-react';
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
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { PlanCover, PlanImageBanner } from '@/components/workout/PlanImage';
import { QuickCompleteDialog, ReorderPlanDaysSheet, WEEKDAY_LABELS } from '@/components/workout/PublicPlans';
import { useToast } from '@/hooks/use-toast';
import { useCreateDoc, useDeleteDoc, useUpdateDoc, useUser } from '@/lib/db-hooks';
import { exercisesLabel } from '@/lib/plural';
import {
  applyDayOrder,
  applyTrainerDayOrder,
  buildNextWeeksIfNeeded,
  buildTrainerPlanCopy,
  currentPlanPosition,
  firstEditableWeek,
  flattenPlanWeeks,
  isTrainingDay,
  nextPendingPlanDay,
  planDayKey,
  planProgress,
  weekHasCompletedDay,
  type PlanWeekEntry,
} from '@/lib/public-plan';
import type { DayPlan, PlanDayRef, TrainingPlan, Workout, WorkoutLog } from '@/lib/types';
import { cn } from '@/lib/utils';
import { formatDate, t } from '@/i18n';
import { PlanWeekDays, challengeProgress } from './PlanWeekDays';
import { WorkoutPreviewSheet } from './WorkoutPreviewSheet';

type StartPlanWorkout = (workout: Workout, planDay: PlanDayRef) => void;

/** What "change the order of days" works on, for the week picked in the sheet. */
interface ReorderTarget {
  days: readonly DayPlan[];
  lockedWeeks: number;
  description?: string;
  save: (positions: number[]) => Promise<void>;
}

/** 1 January 2024 was a Monday. */
const shortWeekday = (day: number) => formatDate(new Date(2024, 0, day + 1), 'EEEEEE');

/** The current week at a glance: done, next, still to do, rest. */
function WeekStrip({ entry, completedDays, nextKey }: { entry: PlanWeekEntry; completedDays: Set<string>; nextKey?: string }) {
  return (
    <span aria-hidden className="grid grid-cols-7 gap-1">
      {entry.days.map((day, index) => {
        const key = planDayKey(entry.stage, entry.week, index);
        const training = isTrainingDay(day);
        const done = training && completedDays.has(key);
        return (
          <span key={index} className="flex flex-col items-center gap-1.5">
            <span className={cn('text-[11px] font-semibold uppercase', key === nextKey ? 'text-foreground' : 'text-muted-foreground')}>{shortWeekday(index)}</span>
            <span
              className={cn(
                'grid h-7 w-7 place-items-center rounded-full',
                done ? 'bg-lime text-lime-foreground' : key === nextKey ? 'bg-primary text-primary-foreground' : training && 'border-2 border-border'
              )}
            >
              {done ? <Check className="h-4 w-4" strokeWidth={3} /> : key === nextKey ? <Play className="h-3 w-3 fill-current" /> : !training && <span className="h-0.5 w-2.5 rounded-full bg-border" />}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * A plan in progress, as the poster that opens the training screen: the plan's
 * picture fills the card, on it how far it is, the current week and the next
 * workout with its start button.
 * Every other week, changing the order of days and ending the plan are in the
 * sheet behind "Cały plan".
 */
function PlanCard({ plan, label, completedDays, quickLogs, canEdit, reorder, onStartWorkout }: {
  plan: TrainingPlan;
  label: string;
  completedDays: Set<string>;
  /** Logi oznaczone bez sesji, po `planDayKey` — do cofnięcia. */
  quickLogs: Map<string, string>;
  canEdit: boolean;
  reorder: (selected: PlanWeekEntry) => ReorderTarget | null;
  onStartWorkout: StartPlanWorkout;
}) {
  const { toast } = useToast();
  const { updateDoc } = useUpdateDoc();
  const { deleteDoc } = useDeleteDoc();
  const weeks = useMemo(() => flattenPlanWeeks(plan), [plan]);
  const current = currentPlanPosition(plan).linearWeek;
  const [selectedWeek, setSelectedWeek] = useState(current);
  const [quickTarget, setQuickTarget] = useState<{ workout: Workout; planDay: PlanDayRef } | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [reorderOpen, setReorderOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const weekdays = WEEKDAY_LABELS();

  // Each opening starts from the week that is on now.
  useEffect(() => setSelectedWeek(current), [plan.id, current, planOpen]);

  const currentEntry = weeks[current];
  const selected = weeks[selectedWeek] ?? weeks[0];
  const reorderTarget = selected ? reorder(selected) : null;
  const quickDays = useMemo(() => new Set(quickLogs.keys()), [quickLogs]);

  const progress = planProgress(plan, completedDays);
  const challenge = challengeProgress(plan, completedDays);
  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const finished = progress.total > 0 && progress.done >= progress.total;
  const progressText = finished
    ? t('Plan ukończony! {done}/{total} treningów', { done: progress.done, total: progress.total })
    : challenge.total > 0
      ? t('Challenge: {done}/{total} wykonane', { done: challenge.done, total: challenge.total })
      : t('Tydzień {week} z {weeks} · {done}/{total} treningów', { week: current + 1, weeks: Math.max(1, weeks.length), done: progress.done, total: progress.total });

  const next = nextPendingPlanDay(plan, completedDays, current);
  const nextKey = next ? planDayKey(next.stage, next.week, next.day) : undefined;
  const nextWeek = next ? weeks.findIndex(entry => entry.stage === next.stage && entry.week === next.week) : -1;
  const nextDay = next ? weeks[nextWeek]?.days[next.day] : undefined;
  const workout = isTrainingDay(nextDay) ? nextDay : null;
  const when = next ? [weekdays[next.day], nextWeek !== current && t('Tydzień {number}', { number: nextWeek + 1 })].filter(Boolean).join(' · ') : '';
  const facts = workout
    ? [workout.durationMinutes ? `${workout.durationMinutes} min` : null, exercisesLabel(workout.exerciseSeries?.length ?? 0)].filter(Boolean).join(' · ')
    : '';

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
    if (!reorderTarget) return;
    try {
      await reorderTarget.save(positions);
      toast({ title: t('Zapisano kolejność dni') });
    } catch (error) {
      console.error('Failed to reorder plan days:', error);
      toast({ title: t('Błąd'), description: t('Nie udało się zapisać kolejności dni.'), variant: 'destructive' });
    }
  };

  const handleEnd = async () => {
    if (!canEdit) return;
    try {
      await updateDoc('workoutPlans', plan.id, { isActive: false, completedAt: new Date().toISOString() });
      toast({ title: t('Plan przeniesiony do archiwum') });
    } catch (error) {
      console.error('Failed to end plan:', error);
      toast({ title: t('Błąd'), description: t('Nie udało się zakończyć planu.'), variant: 'destructive' });
    }
  };

  const planSheet = (
    <SheetContent side="bottom" className="flex h-[90dvh] flex-col">
      <SheetHeader>
        <p className="eyebrow">{label}</p>
        <SheetTitle className="font-display text-[2rem] font-extrabold uppercase leading-none">{plan.name}</SheetTitle>
        <SheetDescription>{progressText}</SheetDescription>
      </SheetHeader>
      <div className="h-1.5 shrink-0 overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-volt transition-[width]" style={{ width: `${percent}%` }} />
      </div>

      <div className="no-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto pt-3">
        {weeks.length > 1 && (
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto" role="tablist" aria-label={t('Tygodnie planu')}>
            {weeks.map((entry, index) => {
              const weekDone = entry.days.every((day, d) => !isTrainingDay(day) || completedDays.has(planDayKey(entry.stage, entry.week, d)));
              return (
                <button
                  key={`${entry.stage}-${entry.week}`}
                  type="button"
                  role="tab"
                  aria-selected={selectedWeek === index}
                  onClick={() => setSelectedWeek(index)}
                  className={cn(
                    'press inline-flex h-10 shrink-0 items-center gap-1 rounded-full px-3.5 text-sm font-semibold transition-colors',
                    selectedWeek === index ? 'bg-foreground text-background' : 'bg-secondary text-muted-foreground',
                    index === current && selectedWeek !== index && 'ring-1 ring-inset ring-primary'
                  )}
                >
                  {weekDone && <Check className="h-3.5 w-3.5" />}
                  {t('Tydzień {number}', { number: index + 1 })}
                </button>
              );
            })}
          </div>
        )}

        {plan.stages.length > 1 && selected && <p className="text-xs font-semibold text-muted-foreground">{selected.stageName}</p>}

        {selected && (
          <PlanWeekDays
            plan={plan}
            stageIndex={selected.stage}
            weekIndex={selected.week}
            days={selected.days}
            onStartWorkout={onStartWorkout}
            completedDays={completedDays}
            trackProgress
            onQuickComplete={(item, planDay) => setQuickTarget({ workout: item, planDay })}
            quickDays={quickDays}
            onUndoQuick={handleUndoQuick}
            highlightDay={nextKey}
            weekdayLabels={weekdays}
          />
        )}

        <PlanImageBanner imageUrl={plan.imageUrl} planName={plan.name} className="rounded-xl" playGifOnce />
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-2 pt-3">
        <Button variant="secondary" onClick={() => setReorderOpen(true)} disabled={!canEdit || !reorderTarget}>
          {t('Zmień kolejność dni')}
        </Button>
        <AlertDialog open={endOpen} onOpenChange={setEndOpen}>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" className="text-destructive" disabled={!canEdit}>{t('Zakończ plan')}</Button>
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
    </SheetContent>
  );

  return (
    <article className="on-photo relative isolate overflow-hidden rounded-2xl bg-neutral-900">
      <PlanCover imageUrl={plan.imageUrl} planName={plan.name} />
      <Sheet open={planOpen} onOpenChange={setPlanOpen}>
        <SheetTrigger asChild>
          <button type="button" className={cn('relative flex min-h-[25rem] w-full flex-col justify-between gap-16 p-5 text-left', !workout && 'min-h-[30rem]')}>
            <span className="flex w-full items-center justify-between gap-3">
              <span className="eyebrow min-w-0 truncate !text-foreground">{label}</span>
              <span className="flex h-9 shrink-0 items-center gap-0.5 rounded-full bg-black/45 pl-3.5 pr-2.5 text-[13px] font-semibold backdrop-blur-sm">
                {t('Cały plan')} <ChevronRight className="h-4 w-4" />
              </span>
            </span>
            <span className="block w-full">
              <span className="font-poster line-clamp-3 pt-[0.15em] text-[3rem]">{plan.name}</span>
              <span className="mt-3 block text-[13px] font-semibold text-foreground/85">{progressText}</span>
              <span aria-hidden className="mt-2 block h-1 overflow-hidden rounded-full bg-white/25">
                <span className="block h-full rounded-full bg-lime transition-[width] duration-300" style={{ width: `${percent}%` }} />
              </span>
              {currentEntry && (
                <span className="mt-5 block">
                  <WeekStrip entry={currentEntry} completedDays={completedDays} nextKey={nextKey} />
                </span>
              )}
            </span>
          </button>
        </SheetTrigger>
        {planSheet}
      </Sheet>

      {workout && next && (
        <div className="relative px-5 pb-5">
          <WorkoutPreviewSheet
            title={workout.name}
            description={`${when} · ${facts}`}
            exerciseSeries={workout.exerciseSeries}
            actionLabel={t('Rozpocznij')}
            onAction={() => onStartWorkout(workout, next)}
            secondaryAction={{ label: t('Oznacz jako wykonany'), icon: <CheckCircle2 />, onClick: () => setQuickTarget({ workout, planDay: next }) }}
            trigger={
              <button type="button" className="flex w-full items-center justify-between gap-3 border-t border-white/25 py-4 text-left active:opacity-70">
                <span className="min-w-0">
                  <span className="eyebrow block">{t('Następny trening')}</span>
                  <span className="mt-1 line-clamp-2 text-[17px] font-semibold leading-tight">{workout.name}</span>
                  <span className="mt-1 block truncate text-[13px] text-muted-foreground">{`${when} · ${facts}`}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
              </button>
            }
          />
          <Button size="lg" className="w-full" onClick={() => onStartWorkout(workout, next)}>
            <Play className="fill-current" /> {t('Rozpocznij trening')}
          </Button>
        </div>
      )}

      <QuickCompleteDialog
        workout={quickTarget?.workout ?? null}
        planDay={quickTarget?.planDay ?? null}
        open={!!quickTarget}
        onOpenChange={open => { if (!open) setQuickTarget(null); }}
      />
      {reorderTarget && (
        <ReorderPlanDaysSheet
          days={reorderTarget.days}
          open={reorderOpen}
          onOpenChange={setReorderOpen}
          onSave={handleReorder}
          lockedWeeks={reorderTarget.lockedWeeks}
          description={reorderTarget.description}
        />
      )}
    </article>
  );
}

/** Completed days and quick marks (day key → log id) of the plans with the given ids. */
function usePlanDays(planLogs: WorkoutLog[] | null | undefined, planIds: string[]) {
  const idsKey = planIds.join(',');
  return useMemo(() => {
    const ids = new Set(idsKey.split(','));
    const completedDays = new Set<string>();
    const quickLogs = new Map<string, string>();
    planLogs?.forEach(log => {
      if (!log.planDay || !ids.has(log.planDay.planId)) return;
      const key = planDayKey(log.planDay.stage, log.planDay.week, log.planDay.day);
      completedDays.add(key);
      if (log.entryType === 'quick') quickLogs.set(key, log.id);
    });
    return { completedDays, quickLogs };
  }, [planLogs, idsKey]);
}

/** Aktywny plan publiczny sportowca (jego własna kopia). */
export function ActivePlanCard({ plan, planLogs, onStartWorkout }: {
  plan: TrainingPlan;
  planLogs?: WorkoutLog[] | null;
  onStartWorkout: StartPlanWorkout;
}) {
  const { updateDoc } = useUpdateDoc();
  const { completedDays, quickLogs } = usePlanDays(planLogs, [plan.id]);

  // Kolejność ustawiamy na pierwszym tygodniu (od bieżącego), w którym nic jeszcze nie zrobiono.
  const reorder = (): ReorderTarget | null => {
    const weeks = plan.stages?.[0]?.weeks ?? [];
    const refWeek = firstEditableWeek(plan, completedDays, currentPlanPosition(plan).linearWeek) ?? firstEditableWeek(plan, completedDays);
    if (refWeek === null) return null;
    return {
      days: weeks[refWeek]?.days ?? [],
      lockedWeeks: weeks.filter((_, w) => weekHasCompletedDay(completedDays, 0, w)).length,
      save: async positions => {
        await updateDoc('workoutPlans', plan.id, applyDayOrder(plan, positions, refWeek, completedDays));
      },
    };
  };

  return (
    <PlanCard
      plan={plan}
      label={t('Twój aktywny plan')}
      completedDays={completedDays}
      quickLogs={quickLogs}
      canEdit
      reorder={reorder}
      onStartWorkout={onStartWorkout}
    />
  );
}

/**
 * Plan przypisany przez trenera: osobista kopia sportowca (żeby mógł przestawiać dni
 * w każdej chwili i oznaczać je jako wykonane), z automatycznym rozpoczęciem
 * kolejnego tygodnia ze skopiowanymi danymi z poprzedniego tygodnia.
 */
export function TrainerPlanCard({ assignedPlan, personalCopy, myPlansLoading, planLogs, onStartWorkout }: {
  assignedPlan: TrainingPlan;
  personalCopy?: TrainingPlan;
  myPlansLoading: boolean;
  planLogs?: WorkoutLog[] | null;
  onStartWorkout: StartPlanWorkout;
}) {
  const { user } = useUser();
  const { createDoc } = useCreateDoc();
  const { updateDoc } = useUpdateDoc();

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

  // Łączymy logi przypisane do kopii oraz ewentualne wcześniejsze logi z oryginalnego planu trenera.
  const planIds = [effectivePlan.id, assignedPlan.id];
  const { completedDays, quickLogs } = usePlanDays(planLogs, planIds);

  const reorder = (selected: PlanWeekEntry): ReorderTarget | null => {
    if (!canEdit) return null;
    return {
      days: selected.days ?? [],
      lockedWeeks: 0,
      description: t('Zmiana kolejności dotyczy wybranego tygodnia oraz kolejnych tygodni bez wykonanych treningów.'),
      save: async positions => {
        await updateDoc('workoutPlans', effectivePlan.id, applyTrainerDayOrder(effectivePlan, positions, selected.stage, selected.week, completedDays));

        // Jeśli w zmienianym tygodniu były już wykonane treningi, przenosimy ich `planDay.day` na nowe pozycje.
        const affectedLogs = (planLogs ?? []).filter(
          log =>
            log.planDay &&
            planIds.includes(log.planDay.planId) &&
            log.planDay.stage === selected.stage &&
            log.planDay.week === selected.week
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
      },
    };
  };

  return (
    <PlanCard
      plan={effectivePlan}
      label={t('Twój plan od trenera')}
      completedDays={completedDays}
      quickLogs={quickLogs}
      canEdit={canEdit}
      reorder={reorder}
      onStartWorkout={onStartWorkout}
    />
  );
}
