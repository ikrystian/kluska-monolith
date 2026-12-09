'use client';

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Calendar, ChevronDown, Clock, Dumbbell, Layers, MessageSquare, Play, Users } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useCollection, useDoc, useUser } from '@/lib/db-hooks';
import type { PlanDayRef, TrainingPlan, UserProfile, Workout } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { tint } from '@/components/profile/profile-ui';
import { TrainerAvatar } from '@/components/trainers/TrainerAvatar';
import { PlanImageBanner, PlanImageThumb } from '@/components/workout/PlanImage';
import { exerciseCount, levelColor, levelLabel, seriesTarget, topWeight } from '@/components/workouts/workout-format';
import { pluralForm, t, tc } from '@/i18n';

const DAY_LABELS = [t('Pn'), t('Wt'), t('Śr'), t('Cz'), t('Pt'), t('So'), t('Nd')];

const isWorkout = (day: unknown): day is Workout => typeof day === 'object' && day !== null;

/** Prefix of workouts the trainer built directly inside a plan (mirrors the trainer app). */
const PLAN_DAY_ID_PREFIX = 'plan-day-';

/** Such a workout has no library page, so it is opened from the plan itself. */
const isPlanOwnWorkout = (workout: Workout) =>
  !!workout.id?.startsWith(PLAN_DAY_ID_PREFIX) || (!workout.id && (workout.exerciseSeries?.length ?? 0) > 0);

function planStats(plan: TrainingPlan) {
  const weeks = plan.stages.reduce((n, s) => n + s.weeks.length, 0);
  const workouts = plan.stages.reduce(
    (n, s) => n + s.weeks.reduce((m, w) => m + w.days.filter(isWorkout).length, 0),
    0
  );
  return { stages: plan.stages.length, weeks, workouts };
}

function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold', className)}>
      {children}
    </span>
  );
}

function TrainerStrip({ trainer }: { trainer: UserProfile }) {
  return (
    <section className="flex items-center gap-3 rounded-2xl bg-card p-4">
      <TrainerAvatar trainer={trainer} className="h-14 w-14 text-lg" />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-muted-foreground">{t('Twój trener')}</p>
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

function PlanDayDialog({ selected, onClose }: { selected: { workout: Workout; planDay: PlanDayRef } | null; onClose: () => void }) {
  const workout = selected?.workout ?? null;
  const navigate = useNavigate();
  const startWorkout = () => {
    if (!workout) return;
    // Trening z planu nie ma wpisu w bibliotece, więc przekazujemy go do dziennika w stanie nawigacji.
    navigate('/athlete/log', { state: { planWorkout: workout, planDay: selected?.planDay } });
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
              {(workout.exerciseSeries ?? []).map((series, i) => {
                const target = seriesTarget(series);
                const weight = topWeight(series);
                return (
                  <li key={i} className="rounded-xl bg-secondary/40 p-3">
                    <p className="text-sm font-semibold">{series.exercise.name}</p>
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
              <Play className="mr-2 h-4 w-4 fill-current" /> {t('Rozpocznij trening')}
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function StageBlock({ stage, index, color, defaultOpen, onOpenWorkout }: { stage: TrainingPlan['stages'][number]; index: number; color: string; defaultOpen: boolean; onOpenWorkout: (workout: Workout, position: { stage: number; week: number; day: number }) => void }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="overflow-hidden rounded-2xl border border-border/60 bg-background/60">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-3 p-3 text-left"
      >
        <span
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-lg font-bold tabular-nums"
          style={{ backgroundColor: tint(color, 15), color }}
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
              <p className="mb-1.5 text-xs font-semibold text-muted-foreground">{t('Tydzień {n}', { n: wi + 1 })}</p>
              <div className="grid grid-cols-7 gap-1">
                {week.days.map((day, di) => {
                  const workout = isWorkout(day) ? day : null;
                  const cell = (
                    <span
                      className={cn(
                        'flex h-12 flex-col items-center justify-center rounded-xl text-[11px] font-bold',
                        workout ? 'text-primary-foreground' : 'bg-secondary/60 text-muted-foreground'
                      )}
                      style={workout ? { backgroundColor: color } : undefined}
                      title={workout?.name ?? tc('dzień w planie', 'Odpoczynek')}
                    >
                      <span className="opacity-80">{DAY_LABELS[di]}</span>
                      {workout ? <Dumbbell className="mt-0.5 h-3.5 w-3.5" /> : <span className="mt-0.5">–</span>}
                    </span>
                  );
                  if (workout && isPlanOwnWorkout(workout)) {
                    return (
                      <button
                        key={di}
                        type="button"
                        onClick={() => onOpenWorkout(workout, { stage: index, week: wi, day: di })}
                        aria-label={t('Otwórz trening: {name}', { name: workout.name })}
                        className="transition-transform active:scale-90"
                      >
                        {cell}
                      </button>
                    );
                  }
                  return workout?.id ? (
                    <Link key={di} to={`/athlete/workouts/${workout.id}`} className="transition-transform active:scale-90">
                      {cell}
                    </Link>
                  ) : (
                    <span key={di}>{cell}</span>
                  );
                })}
              </div>
              <ul className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
                {week.days.map((day, di) =>
                  isWorkout(day) ? (
                    <li key={di} className="truncate">
                      <span className="font-semibold text-foreground">{DAY_LABELS[di]}</span> · {day.name}
                    </li>
                  ) : null
                )}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PlanCard({ plan }: { plan: TrainingPlan }) {
  const { stages, weeks, workouts } = planStats(plan);
  const color = levelColor(plan.level);
  const [openWorkout, setOpenWorkout] = useState<{ workout: Workout; planDay: PlanDayRef } | null>(null);

  return (
    <article className="overflow-hidden rounded-2xl bg-card">
      <PlanImageBanner imageUrl={plan.imageUrl} planName={plan.name} />
      <header className="bg-primary text-primary-foreground relative overflow-hidden p-5">
        <div className="relative">
          <Pill className="bg-primary-foreground/20 backdrop-blur-sm">{levelLabel(plan.level)}</Pill>
          <h2 className="mt-3 font-display text-4xl font-bold uppercase leading-tight">{plan.name}</h2>
          {plan.description && <p className="mt-1 line-clamp-2 text-sm text-primary-foreground/80">{plan.description}</p>}
        </div>
      </header>

      <div className="grid grid-cols-3 divide-x divide-border/60 border-b border-border/60 py-3 text-center">
        {[
          { icon: Layers, value: stages, label: pluralForm(stages, 'Etap', 'Etapy', 'Etapów') },
          { icon: Calendar, value: weeks, label: pluralForm(weeks, 'Tydzień', 'Tygodnie', 'Tygodni') },
          { icon: Dumbbell, value: workouts, label: pluralForm(workouts, 'Trening', 'Treningi', 'Treningów') },
        ].map(({ icon: Icon, value, label }) => (
          <div key={label} className="flex flex-col items-center gap-0.5">
            <Icon className="h-4 w-4 text-primary" />
            <p className="font-display text-3xl font-bold tabular-nums leading-none">{value}</p>
            <p className="text-xs font-semibold text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>

      <div className="space-y-2 p-3">
        {plan.stages.map((stage, i) => (
          <StageBlock
            key={i}
            stage={stage}
            index={i}
            color={color}
            defaultOpen={plan.stages.length === 1 && i === 0}
            onOpenWorkout={(workout, position) => setOpenWorkout({ workout, planDay: { planId: plan.id, ...position } })}
          />
        ))}
      </div>
      <PlanDayDialog selected={openWorkout} onClose={() => setOpenWorkout(null)} />
    </article>
  );
}

const SHELL = 'page space-y-6';

/** Plan publiczny rozpoczęty przez sportowca — prowadzi się go z ekranu treningu. */
function ActivePublicPlanLink({ plan }: { plan: TrainingPlan }) {
  const { workouts } = planStats(plan);
  return (
    <Link to="/athlete/log" className="row-tap flex items-center gap-3 rounded-2xl bg-card px-3.5 py-3">
      <PlanImageThumb
        imageUrl={plan.imageUrl}
        fallback={
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
            <Calendar className="h-5 w-5" />
          </span>
        }
      />
      <span className="min-w-0 flex-1">
        <span className="block text-xs font-semibold text-muted-foreground">{t('Twój aktywny plan')}</span>
        <span className="block truncate text-[15px] font-semibold leading-tight">{plan.name}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {workouts} {pluralForm(workouts, 'trening', 'treningi', 'treningów')}
        </span>
      </span>
      <Play className="h-4 w-4 shrink-0 text-primary" />
    </Link>
  );
}

export default function AthleteWorkoutPlansPage() {
  const { user } = useUser();

  const { data: userProfile, isLoading: profileLoading } = useDoc<UserProfile>(user ? 'users' : null, user?.uid || null);
  const { data: trainer, isLoading: trainerLoading } = useDoc<UserProfile>(
    userProfile?.trainerId ? 'users' : null,
    userProfile?.trainerId || null
  );
  const { data: plans, isLoading: plansLoading } = useCollection<TrainingPlan>(
    user?.uid ? 'workoutPlans' : null,
    { assignedAthleteIds: { $in: [user?.uid] } }
  );
  const { data: trainerPlanCopies } = useCollection<TrainingPlan>(
    user?.uid ? 'workoutPlans' : null,
    { trainerId: user?.uid, assignedFromTrainerId: { $exists: true } }
  );
  const { data: activePlans } = useCollection<TrainingPlan>(
    user?.uid ? 'workoutPlans' : null,
    { trainerId: user?.uid, isActive: true, sourcePlanId: { $exists: true }, assignedFromTrainerId: { $exists: false } }
  );
  const resolvedPlans = (plans ?? []).map(
    plan => trainerPlanCopies?.find(copy => copy.sourcePlanId === plan.id) ?? plan
  );
  const activePlan = activePlans?.[0];
  const activePlanLink = activePlan ? <ActivePublicPlanLink plan={activePlan} /> : null;

  if (profileLoading || (userProfile?.trainerId && trainerLoading) || plansLoading) {
    return (
      <div className={SHELL}>
        <Skeleton className="h-16 w-48" />
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  // No trainer yet: point to the trainer directory.
  if (!userProfile?.trainerId || !trainer) {
    return (
      <div className={SHELL}>
        {activePlanLink}
        <section className="bg-primary text-primary-foreground relative overflow-hidden rounded-2xl p-6">
          <div className="relative">
            <p className="text-xs font-semibold text-primary-foreground/75">{t('Profesjonalne wsparcie')}</p>
            <h2 className="mt-2 font-display text-5xl font-bold uppercase leading-[1.05]">{t('Plan szyty na miarę')}</h2>
            <p className="mt-2 max-w-sm text-sm text-primary-foreground/85">
              {t('Programy przygotowują certyfikowani trenerzy. Wybierz trenera, a plan pojawi się tutaj.')}
            </p>
            <Button asChild className="mt-5 h-11 bg-primary-foreground px-6 font-bold text-primary hover:bg-white/90">
              <Link to="/athlete/trainers">
                <Users className="mr-2 h-4 w-4" /> {t('Znajdź trenera')}
              </Link>
            </Button>
          </div>
        </section>
        <ul className="grid gap-3">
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
      </div>
    );
  }

  // Trainer assigned, no plan yet.
  if (!plans || plans.length === 0) {
    return (
      <div className={SHELL}>
        <TrainerStrip trainer={trainer} />
        {activePlanLink}
        <div className="rounded-2xl border-2 border-dashed border-border/70 px-6 py-14 text-center">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-secondary">
            <Clock className="h-6 w-6 text-muted-foreground" />
          </span>
          <h2 className="mt-4 font-headline text-lg font-bold">{t('Trener przygotowuje Twój plan')}</h2>
          <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
            {t('Gdy {name} przypisze Ci program, zobaczysz tu etapy, tygodnie i poszczególne treningi.', { name: trainer.name })}
          </p>
          <Button asChild className="mt-5">
            <Link to="/athlete/chat">{t('Napisz do trenera')}</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={SHELL}>
      <TrainerStrip trainer={trainer} />
      {activePlanLink}
      <div className="space-y-5">
        {resolvedPlans.map(plan => (
          <PlanCard key={plan.id} plan={plan} />
        ))}
      </div>
    </div>
  );
}
