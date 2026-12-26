'use client';

import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Archive,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Dumbbell,
  Layers,
  MessageSquare,
  Play,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCollection, useCreateDoc, useDeleteDoc, useDoc, useUpdateDoc, useUser } from '@/lib/db-hooks';
import { gymPhotoForName } from '@/lib/photos';
import { workoutsLabel } from '@/lib/plural';
import { buildTrainerPlanCopy, planDayKey, planProgress, publicPlanWeek } from '@/lib/public-plan';
import type { PlanDayRef, TrainingPlan, UserProfile, Workout, WorkoutLog } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { supersetLabels } from '@/lib/superset';
import { SupersetBadge } from '@/components/workout/SupersetMarks';
import { cn } from '@/lib/utils';
import { TrainerAvatar } from '@/components/trainers/TrainerAvatar';
import { PlanImageBanner, PlanImageThumb } from '@/components/workout/PlanImage';
import { StartPublicPlanSheet, trainingDaysCount } from '@/components/workout/PublicPlans';
import { RowButton, RowList } from '@/components/workout/start/TrainingRow';
import { exerciseCount, levelColor, levelLabel, seriesTarget, topWeight } from '@/components/workouts/workout-format';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { StatRow } from '@/components/ui/stat';
import { Progress } from '@/components/ui/progress';
import { Pill } from '@/components/ui/pill';
import { formatDate, pluralForm, t, tc } from '@/i18n';

const DAY_LABELS = [t('Pn'), t('Wt'), t('Śr'), t('Cz'), t('Pt'), t('So'), t('Nd')];

const isWorkout = (day: unknown): day is Workout => typeof day === 'object' && day !== null;

/** Prefix of workouts the trainer built directly inside a plan (mirrors the trainer app). */
const PLAN_DAY_ID_PREFIX = 'plan-day-';

/** Such a workout has no library page, so it is opened from the plan itself. */
const isPlanOwnWorkout = (workout: Workout) =>
  !!workout.id?.startsWith(PLAN_DAY_ID_PREFIX) || (!workout.id && (workout.exerciseSeries?.length ?? 0) > 0);

function planStats(plan: TrainingPlan) {
  const stages = plan.stages?.length ?? 0;
  const weeks = (plan.stages ?? []).reduce((n, s) => n + (s.weeks?.length ?? 0), 0);
  const workouts = (plan.stages ?? []).reduce(
    (n, s) => n + (s.weeks ?? []).reduce((m, w) => m + (w.days ?? []).filter(isWorkout).length, 0),
    0
  );
  return { stages, weeks, workouts };
}

function collectCompletedDays(planLogs: WorkoutLog[] | null, planIds: string[]): Set<string> {
  const ids = new Set(planIds.filter(Boolean));
  const completed = new Set<string>();
  planLogs?.forEach(log => {
    if (!log.planDay || !ids.has(log.planDay.planId)) return;
    completed.add(planDayKey(log.planDay.stage, log.planDay.week, log.planDay.day));
  });
  return completed;
}


function TrainerStrip({ trainer }: { trainer: UserProfile }) {
  return (
    <section className="flex items-center gap-3 rounded-2xl bg-card p-4">
      <TrainerAvatar trainer={trainer} className="h-14 w-14 text-lg" />
      <div className="min-w-0 flex-1">
        <p className="eyebrow">{t('Twój trener')}</p>
        <p className="truncate font-headline text-lg font-bold">{trainer.name}</p>
        {trainer.location && <p className="truncate text-xs text-muted-foreground">{trainer.location}</p>}
      </div>
      <Button asChild size="icon" className="h-11 w-11 shrink-0 rounded-full" aria-label={t('Napisz do trenera')}>
        <Link to="/athlete/chat">
          <MessageSquare className="h-4 w-4" />
        </Link>
      </Button>
    </section>
  );
}

function PlanDayDialog({
  selected,
  onClose,
}: {
  selected: { workout: Workout; planDay?: PlanDayRef; archived?: boolean } | null;
  onClose: () => void;
}) {
  const workout = selected?.workout ?? null;
  const navigate = useNavigate();
  const startWorkout = () => {
    if (!workout) return;
    // W archiwum powtarzamy trening bez `planDay`, żeby nie zmieniać archiwalnego postępu.
    navigate('/athlete/log', {
      state: selected?.archived
        ? { planWorkout: workout }
        : { planWorkout: workout, planDay: selected?.planDay },
    });
  };
  return (
    <Dialog open={!!workout} onOpenChange={open => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        {workout && (
          <>
            <DialogHeader>
              <DialogTitle className="font-headline">{workout.name}</DialogTitle>
              <DialogDescription>
                {levelLabel(workout.level)} · {workout.durationMinutes} min · {exerciseCount(workout.exerciseSeries?.length ?? 0)}
              </DialogDescription>
            </DialogHeader>
            <ul className="space-y-2">
              {(workout.exerciseSeries ?? []).map((series, i, all) => {
                const target = seriesTarget(series);
                const weight = topWeight(series);
                return (
                  <li key={i} className="rounded-xl bg-secondary/40 p-3">
                    <p className="flex items-center gap-2 text-sm font-semibold">
                      <SupersetBadge label={supersetLabels(all)[i]} />
                      <span className="min-w-0">{series.exercise.name}</span>
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {target.sets} × {target.value} {target.unit}
                      {weight !== null && ` · ${t('do {weight} kg', { weight })}`}
                      {series.tempo && ` · ${t('tempo {tempo}', { tempo: series.tempo })}`}
                    </p>
                    {series.tip && <p className="mt-1 text-xs italic text-muted-foreground">{series.tip}</p>}
                  </li>
                );
              })}
            </ul>
            <Button className="mt-2 h-11 w-full" onClick={startWorkout}>
              {selected?.archived ? (
                <>
                  <RotateCcw className="h-4 w-4" /> {t('Powtórz trening')}
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" /> {t('Rozpocznij trening')}
                </>
              )}
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function StageBlock({
  stage,
  index,
  color,
  defaultOpen,
  completedDays,
  onOpenWorkout,
}: {
  stage: TrainingPlan['stages'][number];
  index: number;
  color: string;
  defaultOpen: boolean;
  completedDays?: Set<string>;
  onOpenWorkout: (workout: Workout, position: { stage: number; week: number; day: number }) => void;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="overflow-hidden rounded-xl bg-secondary">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 p-3 text-left"
      >
        <span
          className="grid h-8 w-8 shrink-0 place-items-center font-display text-lg font-bold tabular-nums"
          style={{ color }}
        >
          {index + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">{stage.name}</span>
          <span className="block text-xs text-muted-foreground">{t('{count} tyg.', { count: stage.weeks.length })}</span>
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="space-y-2 border-t border-border/60 p-3">
          {stage.weeks.map((week, wi) => (
            <div key={wi}>
              <p className="mb-1.5 eyebrow">{t('Tydzień {n}', { n: wi + 1 })}</p>
              <div className="grid grid-cols-7 gap-1">
                {week.days.map((day, di) => {
                  const workout = isWorkout(day) ? day : null;
                  const done = !!workout && !!completedDays?.has(planDayKey(index, wi, di));
                  const cell = (
                    <span
                      className={cn(
                        'flex h-12 flex-col items-center justify-center rounded-xl text-[11px] font-bold',
                        workout ? 'text-primary-foreground' : 'bg-secondary/60 text-muted-foreground',
                        done && 'ring-2 ring-inset ring-white/50'
                      )}
                      style={workout ? { backgroundColor: color } : undefined}
                      title={workout?.name ?? tc('dzień w planie', 'Odpoczynek')}
                    >
                      <span className="opacity-80">{DAY_LABELS[di]}</span>
                      {workout ? (
                        done ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5" /> : <Dumbbell className="mt-0.5 h-3.5 w-3.5" />
                      ) : (
                        <span className="mt-0.5">–</span>
                      )}
                    </span>
                  );
                  if (workout && isPlanOwnWorkout(workout)) {
                    return (
                      <button
                        key={di}
                        type="button"
                        onClick={() => onOpenWorkout(workout, { stage: index, week: wi, day: di })}
                        aria-label={t('Otwórz trening: {name}', { name: workout.name })}
                        className="press"
                      >
                        {cell}
                      </button>
                    );
                  }
                  return workout?.id ? (
                    <Link key={di} to={`/athlete/workouts/${workout.id}`} className="press">
                      {cell}
                    </Link>
                  ) : (
                    <span key={di}>{cell}</span>
                  );
                })}
              </div>
              <ul className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
                {week.days.map((day, di) => {
                  if (!isWorkout(day)) return null;
                  const done = !!completedDays?.has(planDayKey(index, wi, di));
                  return (
                    <li key={di} className="flex items-center gap-1.5 truncate">
                      {done && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />}
                      <span className="truncate">
                        <span className="font-semibold text-foreground">{DAY_LABELS[di]}</span> · {day.name}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PlanStatsStrip({ plan }: { plan: TrainingPlan }) {
  const { stages, weeks, workouts } = planStats(plan);
  return (
    <StatRow
      className="mx-4 border-t-0"
      items={[
        { icon: Layers, value: stages, label: pluralForm(stages, 'Etap', 'Etapy', 'Etapów') },
        { icon: Calendar, value: weeks, label: pluralForm(weeks, 'Tydzień', 'Tygodnie', 'Tygodni') },
        { icon: Dumbbell, value: workouts, label: pluralForm(workouts, 'Trening', 'Treningi', 'Treningów') },
      ]}
    />
  );
}

function EndPlanButton({
  planName,
  busy,
  onConfirm,
  className,
}: {
  planName: string;
  busy: boolean;
  onConfirm: () => Promise<void>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button type="button" variant="ghost" size="sm" className={cn('text-destructive', className)} disabled={busy}>
          {t('Zakończ plan')}
        </Button>
      }
      title={t('Zakończyć plan?')}
      description={t('Plan „{name}” trafi do archiwum w zakładce „Mój program” i zniknie ze strony głównej oraz ekranu treningu. Wykonane treningi zostaną w historii.', {
        name: planName,
      })}
      confirmLabel={t('Zakończ plan')}
      onConfirm={() => void onConfirm()}
    />
  );
}

function PlanCard({
  plan,
  completedDays,
  archiving,
  onArchive,
}: {
  plan: TrainingPlan;
  completedDays: Set<string>;
  archiving: boolean;
  onArchive: () => Promise<void>;
}) {
  const color = levelColor(plan.level);
  const progress = planProgress(plan, completedDays);
  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const [openWorkout, setOpenWorkout] = useState<{ workout: Workout; planDay: PlanDayRef } | null>(null);

  return (
    <article className="overflow-hidden rounded-2xl bg-card">
      <PlanImageBanner imageUrl={plan.imageUrl} planName={plan.name} />
      <header className="relative overflow-hidden bg-primary p-5 text-primary-foreground">
        <div className="relative">
          <Pill className="bg-primary-foreground/20 backdrop-blur-sm">{levelLabel(plan.level)}</Pill>
          <h2 className="mt-3 font-display text-4xl font-bold uppercase leading-tight">{plan.name}</h2>
          {plan.description && <p className="mt-1 line-clamp-2 text-sm text-primary-foreground/80">{plan.description}</p>}
          {progress.total > 0 && (
            <div className="mt-3">
              <Progress aria-hidden className="bg-primary-foreground/25" indicatorClassName="bg-primary-foreground" value={percent} />
              <p className="mt-1.5 text-xs font-semibold opacity-90">
                {t('Wykonano {done} z {total} treningów', { done: progress.done, total: progress.total })}
              </p>
            </div>
          )}
        </div>
      </header>

      <PlanStatsStrip plan={plan} />

      <div className="space-y-2 p-3">
        {plan.stages.map((stage, i) => (
          <StageBlock
            key={i}
            stage={stage}
            index={i}
            color={color}
            defaultOpen={plan.stages.length === 1 && i === 0}
            completedDays={completedDays}
            onOpenWorkout={(workout, position) => setOpenWorkout({ workout, planDay: { planId: plan.id, ...position } })}
          />
        ))}
        <div className="pt-1">
          <EndPlanButton planName={plan.name} busy={archiving} onConfirm={onArchive} className="w-full" />
        </div>
      </div>
      <PlanDayDialog selected={openWorkout} onClose={() => setOpenWorkout(null)} />
    </article>
  );
}

/** Plan publiczny rozpoczęty przez sportowca — prowadzi się go z ekranu treningu. */
function ActivePublicPlanCard({
  plan,
  completedDays,
  archiving,
  onArchive,
}: {
  plan: TrainingPlan;
  completedDays: Set<string>;
  archiving: boolean;
  onArchive: () => Promise<void>;
}) {
  const progress = planProgress(plan, completedDays);
  return (
    <div className="overflow-hidden rounded-2xl bg-card">
      <Link to="/athlete/log" className="row-tap flex items-center gap-3 px-3.5 py-3">
        <PlanImageThumb
          imageUrl={plan.imageUrl}
          fallback={
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
              <Calendar className="h-5 w-5" />
            </span>
          }
        />
        <span className="min-w-0 flex-1">
          <span className="block eyebrow">{t('Twój aktywny plan')}</span>
          <span className="block truncate text-[15px] font-semibold leading-tight">{plan.name}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {t('Wykonano {done} z {total} treningów', { done: progress.done, total: progress.total })}
          </span>
        </span>
        <Play className="h-4 w-4 shrink-0 text-primary" />
      </Link>
      <div className="border-t border-border/50 px-3 py-1.5">
        <EndPlanButton planName={plan.name} busy={archiving} onConfirm={onArchive} className="w-full" />
      </div>
    </div>
  );
}

function ArchivedPlanCard({
  plan,
  completedDays,
  deleting,
  onDelete,
}: {
  plan: TrainingPlan;
  completedDays: Set<string>;
  deleting: boolean;
  onDelete: () => Promise<void>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [openWorkout, setOpenWorkout] = useState<{ workout: Workout; archived: true } | null>(null);

  const color = levelColor(plan.level);
  const progress = planProgress(plan, completedDays);
  const percent = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const finishedDateRaw = plan.completedAt ?? plan.updatedAt;
  const startedLabel = plan.startedAt ? formatDate(new Date(plan.startedAt), 'd MMM yyyy') : null;
  const finishedLabel = finishedDateRaw ? formatDate(new Date(finishedDateRaw), 'd MMM yyyy') : null;

  return (
    <article className="overflow-hidden rounded-2xl bg-card">
      <PlanImageBanner imageUrl={plan.imageUrl} planName={plan.name} />
      <header className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Pill>
            {plan.assignedFromTrainerId ? t('Plan od trenera') : t('Plan publiczny')}
          </Pill>
          <Pill className="text-muted-foreground">{levelLabel(plan.level)}</Pill>
        </div>

        <h2 className="mt-2.5 font-display text-3xl font-bold uppercase leading-tight">{plan.name}</h2>
        {plan.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{plan.description}</p>}

        {(startedLabel || finishedLabel) && (
          <p className="mt-2 text-xs text-muted-foreground">
            {startedLabel && t('Rozpoczęto {date}', { date: startedLabel })}
            {startedLabel && finishedLabel && ' · '}
            {finishedLabel && t('Zakończono {date}', { date: finishedLabel })}
          </p>
        )}

        <div className="mt-3">
          <Progress aria-hidden value={percent} />
          <p className="mt-1.5 text-xs font-semibold text-muted-foreground">
            {t('Ukończono {done} z {total} treningów ({percent}%)', {
              done: progress.done,
              total: progress.total,
              percent,
            })}
          </p>
        </div>
      </header>

      <div className="border-t border-border/60">
        <PlanStatsStrip plan={plan} />
      </div>

      <div className="space-y-2 p-3">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="w-full justify-between"
          onClick={() => setExpanded(prev => !prev)}
          aria-expanded={expanded}
        >
          <span>{expanded ? t('Ukryj etapy i treningi') : t('Zobacz etapy i treningi')}</span>
          <ChevronDown className={cn('h-4 w-4 transition-transform', expanded && 'rotate-180')} />
        </Button>

        {expanded && (
          <div className="space-y-2 pt-1">
            {(plan.stages ?? []).map((stage, i) => (
              <StageBlock
                key={i}
                stage={stage}
                index={i}
                color={color}
                defaultOpen={plan.stages.length === 1 && i === 0}
                completedDays={completedDays}
                onOpenWorkout={workout => setOpenWorkout({ workout, archived: true })}
              />
            ))}
          </div>
        )}

        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          trigger={
            <Button type="button" variant="ghost" size="sm" className="w-full text-destructive" disabled={deleting}>
              <Trash2 className="h-4 w-4" /> {t('Usuń z archiwum')}
            </Button>
          }
          title={t('Usunąć plan z archiwum?')}
          description={t('Plan „{name}” zniknie z archiwum. Historia wykonanych treningów zostanie zachowana.', {
            name: plan.name,
          })}
          confirmLabel={t('Usuń')}
          onConfirm={() => void onDelete()}
        />
      </div>

      <PlanDayDialog selected={openWorkout} onClose={() => setOpenWorkout(null)} />
    </article>
  );
}

/** Every public plan, offered when the athlete has no plan of their own under way. */
function PublicPlansSection({ plans, onSelect }: { plans: TrainingPlan[]; onSelect: (plan: TrainingPlan) => void }) {
  return (
    <section>
      <SectionHeader title={t('Plany publiczne')} count={plans.length} />
      <RowList>
        {plans.map(plan => (
          <li key={plan.id} className="flex items-center">
            <RowButton
              leading={
                <PlanImageThumb
                  imageUrl={plan.imageUrl}
                  className="h-16 w-16"
                  playGifOnce
                  fallback={
                    <img src={gymPhotoForName(plan.name)} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                  }
                />
              }
              name={plan.name}
              meta={[
                plan.level && levelLabel(plan.level),
                t('{workouts} w tygodniu', { workouts: workoutsLabel(trainingDaysCount(publicPlanWeek(plan)?.days)) }),
              ].filter(Boolean).join(' · ')}
              onClick={() => onSelect(plan)}
            />
          </li>
        ))}
      </RowList>
    </section>
  );
}

const SHELL = 'page space-y-6';

export default function AthleteWorkoutPlansPage() {
  const { user } = useUser();
  const { toast } = useToast();
  const { createDoc } = useCreateDoc();
  const { updateDoc } = useUpdateDoc();
  const { deleteDoc } = useDeleteDoc();
  const [searchParams, setSearchParams] = useSearchParams();
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const [planToStart, setPlanToStart] = useState<TrainingPlan | null>(null);

  const tab = searchParams.get('tab') === 'archived' ? 'archived' : 'active';
  const setTab = (next: string) => {
    setSearchParams(next === 'archived' ? { tab: 'archived' } : {}, { replace: true });
  };

  const { data: userProfile, isLoading: profileLoading } = useDoc<UserProfile>(user ? 'users' : null, user?.uid || null);
  const { data: trainer, isLoading: trainerLoading } = useDoc<UserProfile>(
    userProfile?.trainerId ? 'users' : null,
    userProfile?.trainerId || null
  );
  const { data: plans, isLoading: plansLoading } = useCollection<TrainingPlan>(
    user?.uid ? 'workoutPlans' : null,
    { assignedAthleteIds: { $in: [user?.uid] } }
  );
  const { data: myPlanCopies, isLoading: copiesLoading } = useCollection<TrainingPlan>(
    user?.uid ? 'workoutPlans' : null,
    { trainerId: user?.uid, sourcePlanId: { $exists: true } }
  );
  const { data: planLogs } = useCollection<WorkoutLog>(
    user?.uid ? 'workoutLogs' : null,
    { athleteId: user?.uid, status: 'completed', 'planDay.planId': { $exists: true } },
    { omit: ['exercises', 'aiSummary'] }
  );

  const activePublicPlan = useMemo(
    () =>
      (myPlanCopies ?? [])
        .filter(plan => !plan.assignedFromTrainerId && plan.isActive === true)
        .sort((a, b) => new Date(b.startedAt ?? 0).getTime() - new Date(a.startedAt ?? 0).getTime())[0] ?? null,
    [myPlanCopies]
  );

  const trainerCopyBySource = useMemo(() => {
    const map = new Map<string, TrainingPlan>();
    myPlanCopies?.forEach(copy => {
      if (copy.assignedFromTrainerId && copy.sourcePlanId) {
        map.set(copy.sourcePlanId, copy);
      }
    });
    return map;
  }, [myPlanCopies]);

  const activeAssignedPlans = useMemo(() => {
    if (!plans || plans.length === 0) return [];
    if (copiesLoading && !myPlanCopies) return [];
    return plans
      .filter(plan => plan.isActive !== false && trainerCopyBySource.get(plan.id)?.isActive !== false)
      .map(plan => {
        const personalCopy = trainerCopyBySource.get(plan.id);
        return {
          assignedPlan: plan,
          personalCopy,
          displayPlan: personalCopy ?? plan,
        };
      });
  }, [plans, copiesLoading, myPlanCopies, trainerCopyBySource]);

  const ownPlansLoading =
    profileLoading || (!!userProfile?.trainerId && trainerLoading) || plansLoading || copiesLoading;
  // Plany od trenera widać tylko u sportowca z trenerem, więc tylko wtedy liczą się jako jego plan.
  const hasActivePlan = !!activePublicPlan || (!!trainer && activeAssignedPlans.length > 0);
  const { data: publicPlans, isLoading: publicPlansLoading } = useCollection<TrainingPlan>(
    user?.uid && !ownPlansLoading && !hasActivePlan ? 'workoutPlans' : null,
    { isPublic: true }
  );

  const archivedPlans = useMemo(
    () =>
      (myPlanCopies ?? [])
        .filter(plan => plan.isActive === false)
        .sort(
          (a, b) =>
            new Date(b.completedAt ?? b.updatedAt ?? b.startedAt ?? 0).getTime() -
            new Date(a.completedAt ?? a.updatedAt ?? a.startedAt ?? 0).getTime()
        ),
    [myPlanCopies]
  );

  const archivePublicPlan = async (plan: TrainingPlan) => {
    setBusyPlanId(plan.id);
    try {
      await updateDoc('workoutPlans', plan.id, {
        isActive: false,
        completedAt: new Date().toISOString(),
      });
      toast({ title: t('Plan przeniesiony do archiwum') });
    } catch (error) {
      console.error('Failed to archive public plan:', error);
      toast({ title: t('Błąd'), description: t('Nie udało się zakończyć planu.'), variant: 'destructive' });
    } finally {
      setBusyPlanId(null);
    }
  };

  const archiveAssignedPlan = async (assignedPlan: TrainingPlan, personalCopy?: TrainingPlan) => {
    if (!user?.uid) return;
    setBusyPlanId(assignedPlan.id);
    const completedAt = new Date().toISOString();
    try {
      if (personalCopy) {
        await updateDoc('workoutPlans', personalCopy.id, { isActive: false, completedAt });
      } else if (assignedPlan.trainerId === user.uid) {
        await updateDoc('workoutPlans', assignedPlan.id, { isActive: false, completedAt });
      } else {
        await createDoc('workoutPlans', {
          ...buildTrainerPlanCopy(assignedPlan, user.uid),
          isActive: false,
          completedAt,
        });
      }
      toast({ title: t('Plan przeniesiony do archiwum') });
    } catch (error) {
      console.error('Failed to archive assigned plan:', error);
      toast({ title: t('Błąd'), description: t('Nie udało się zakończyć planu.'), variant: 'destructive' });
    } finally {
      setBusyPlanId(null);
    }
  };

  const deleteArchivedPlan = async (plan: TrainingPlan) => {
    setBusyPlanId(plan.id);
    try {
      await deleteDoc('workoutPlans', plan.id);
      toast({ title: t('Usunięto z archiwum') });
    } catch (error) {
      console.error('Failed to delete archived plan:', error);
      toast({ title: t('Błąd'), description: t('Nie udało się usunąć planu z archiwum.'), variant: 'destructive' });
    } finally {
      setBusyPlanId(null);
    }
  };

  if (ownPlansLoading) {
    return (
      <div className={SHELL}>
        <Skeleton className="h-11 rounded-xl" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  const activePublicCard = activePublicPlan ? (
    <ActivePublicPlanCard
      plan={activePublicPlan}
      completedDays={collectCompletedDays(planLogs, [activePublicPlan.id])}
      archiving={busyPlanId === activePublicPlan.id}
      onArchive={() => archivePublicPlan(activePublicPlan)}
    />
  ) : null;

  const publicPlansSection = hasActivePlan ? null : publicPlansLoading && !publicPlans ? (
    <Skeleton className="h-72 rounded-2xl" />
  ) : publicPlans && publicPlans.length > 0 ? (
    <PublicPlansSection plans={publicPlans} onSelect={setPlanToStart} />
  ) : null;

  return (
    <div className={SHELL}>
      <Tabs value={tab} onValueChange={setTab} className="space-y-5">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="active">{t('Aktywne')}</TabsTrigger>
          <TabsTrigger value="archived">
            {archivedPlans.length > 0
              ? t('Archiwalne programy ({count})', { count: archivedPlans.length })
              : t('Archiwalne programy')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="active" className="mt-0 space-y-6">
          {!userProfile?.trainerId || !trainer ? (
            <>
              {activePublicCard}
              {publicPlansSection}
              <section className="relative overflow-hidden rounded-2xl bg-primary p-6 text-primary-foreground ring-1 ring-inset ring-white/10">
                <div className="relative">
                  <p className="text-xs font-semibold text-primary-foreground/75">{t('Profesjonalne wsparcie')}</p>
                  <h2 className="mt-2 font-display text-5xl font-bold uppercase leading-[1.05]">{t('Plan szyty na miarę')}</h2>
                  <p className="mt-2 max-w-sm text-sm text-primary-foreground/85">
                    {t('Programy przygotowują certyfikowani trenerzy. Wybierz trenera, a plan pojawi się tutaj.')}
                  </p>
                  <Button asChild className="mt-5 h-11 bg-primary-foreground px-6 font-bold text-primary hover:bg-white/90">
                    <Link to="/athlete/trainers">
                      <Users className="h-4 w-4" /> {t('Znajdź trenera')}
                    </Link>
                  </Button>
                </div>
              </section>
              <ul className="stagger-rise grid gap-3">
                {[
                  [t('Indywidualne podejście'), t('Plan dopasowany do celów i możliwości.')],
                  [t('Stały kontakt'), t('Konsultacje i korekta planu w czacie.')],
                  [t('Skuteczność'), t('Sprawdzone metody i mierzalny progres.')],
                ].map(([title, text]) => (
                  <li key={title} className="rounded-2xl bg-card p-4">
                    <p className="text-sm font-bold">{title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{text}</p>
                  </li>
                ))}
              </ul>
            </>
          ) : activeAssignedPlans.length === 0 ? (
            <>
              <TrainerStrip trainer={trainer} />
              {activePublicCard}
              <EmptyState
                icon={Clock}
                title={archivedPlans.length > 0 ? t('Brak aktywnego programu') : t('Trener przygotowuje Twój plan')}
                description={
                  archivedPlans.length > 0
                    ? t('Poprzednie programy znajdziesz w zakładce „Archiwalne programy”. Gdy {name} przypisze kolejny plan, pojawi się tutaj.', {
                        name: trainer.name,
                      })
                    : t('Gdy {name} przypisze Ci program, zobaczysz tu etapy, tygodnie i poszczególne treningi.', {
                        name: trainer.name,
                      })
                }
                action={
                  <div className="flex flex-wrap gap-2">
                    <Button asChild size="sm">
                      <Link to="/athlete/chat">{t('Napisz do trenera')}</Link>
                    </Button>
                    {archivedPlans.length > 0 && (
                      <Button type="button" size="sm" variant="outline" onClick={() => setTab('archived')}>
                        {t('Zobacz archiwum')}
                      </Button>
                    )}
                  </div>
                }
              />
              {publicPlansSection}
            </>
          ) : (
            <>
              <TrainerStrip trainer={trainer} />
              {activePublicCard}
              <div className="space-y-5">
                {activeAssignedPlans.map(({ assignedPlan, personalCopy, displayPlan }) => (
                  <PlanCard
                    key={assignedPlan.id}
                    plan={displayPlan}
                    completedDays={collectCompletedDays(planLogs, [displayPlan.id, assignedPlan.id])}
                    archiving={busyPlanId === assignedPlan.id}
                    onArchive={() => archiveAssignedPlan(assignedPlan, personalCopy)}
                  />
                ))}
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="archived" className="mt-0 space-y-5">
          {archivedPlans.length === 0 ? (
            <EmptyState
              icon={Archive}
              title={t('Brak archiwalnych programów')}
              description={t('Zakończone programy od trenera i ukończone plany publiczne pojawią się tutaj.')}
            />
          ) : (
            archivedPlans.map(plan => (
              <ArchivedPlanCard
                key={plan.id}
                plan={plan}
                completedDays={collectCompletedDays(planLogs, [plan.id, plan.sourcePlanId ?? ''])}
                deleting={busyPlanId === plan.id}
                onDelete={() => deleteArchivedPlan(plan)}
              />
            ))
          )}
        </TabsContent>
      </Tabs>

      <StartPublicPlanSheet
        plan={planToStart}
        activePlan={activePublicPlan}
        open={!!planToStart}
        onOpenChange={open => { if (!open) setPlanToStart(null); }}
        playGifOnce
      />
    </div>
  );
}
