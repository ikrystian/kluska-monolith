import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, ChevronRight, Dumbbell, Footprints, Play, Plus, RotateCcw, type LucideIcon } from 'lucide-react';
import { IntervalsSection, UnfinishedIntervalBanner } from '@/components/intervals/IntervalsSection';
import { StartRunDialog } from '@/components/running/StartRunDialog';
import { TourAnchor } from '@/components/tour/TourAnchor';
import { Button } from '@/components/ui/button';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { MuscleRecovery } from '@/components/workout/MuscleRecovery';
import { PlanImageBanner, PlanImageThumb } from '@/components/workout/PlanImage';
import { PublicPlansList, StartPublicPlanSheet } from '@/components/workout/PublicPlans';
import { TemplateCover, TemplatePreviewSheet } from '@/components/workout/TemplateCards';
import { lastSessionOf, relativeDay } from '@/components/workout/template-meta';
import { useCollection, useUser } from '@/lib/db-hooks';
import { intervalFormula } from '@/lib/intervals/timeline';
import { exercisesLabel, plural } from '@/lib/plural';
import { planDayKey } from '@/lib/public-plan';
import type { PlanDayRef, RunningProgram, TrainingPlan, Workout, WorkoutLog } from '@/lib/types';
import { cn } from '@/lib/utils';
import { formatDate, localeTag, t } from '@/i18n';
import { ActivePlanCard, TrainerPlanCard } from './PlanCards';
import { PlanStagesAccordion } from './PlanWeekDays';
import { RowAction, RowButton, RowList } from './TrainingRow';
import { WorkoutPreviewSheet } from './WorkoutPreviewSheet';

/** The screen shows a few of each; the rest is one tap away on its own screen. */
const TEMPLATES_LIMIT = 3;
const RECENT_LIMIT = 3;
const PUBLIC_PLANS_LIMIT = 3;

/** One of the ways to start without any preparation. */
function QuickStartTile({ icon: Icon, iconClass, title, subtitle, onClick }: { icon: LucideIcon; iconClass: string; title: string; subtitle: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press-card flex min-w-0 flex-1 flex-col rounded-2xl bg-card p-4 text-left">
      <Icon className={cn('h-6 w-6', iconClass)} />
      <span className="mt-3 block font-display text-[1.375rem] font-extrabold uppercase leading-none">{title}</span>
      <span className="mt-1.5 block text-[13px] leading-snug text-muted-foreground">{subtitle}</span>
    </button>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-2">
      {[1, 2, 3].map(i => <Skeleton key={i} className="h-[4.5rem] rounded-2xl" />)}
    </div>
  );
}

/**
 * The training screen before a session, in this order: a start without
 * preparation (empty workout or run), training plans, recent sessions,
 * templates, recovery, intervals. Every list is the same kind of row.
 */
export function TrainingStart({ onStartWorkout, onRepeatWorkout, onStartEmpty }: {
  onStartWorkout: (workout: Workout, planDay?: PlanDayRef) => void;
  onRepeatWorkout: (log: WorkoutLog) => void;
  onStartEmpty: () => void;
}) {
  const { user } = useUser();
  const supportsGeolocation = typeof navigator !== 'undefined' && 'geolocation' in navigator;
  const [startRunDialogOpen, setStartRunDialogOpen] = useState(false);
  const [planToStart, setPlanToStart] = useState<TrainingPlan | null>(null);
  const [showAllPublic, setShowAllPublic] = useState(false);

  // Trainer-prepared running programs, offered from the "Bieg" quick-start tile
  const { data: runningPrograms } = useCollection<RunningProgram>(
    supportsGeolocation ? 'runningPrograms' : null,
    { isActive: true }
  );

  // Plans assigned to the athlete
  const { data: assignedPlans, isLoading: assignedPlansLoading } = useCollection<TrainingPlan>(
    user?.uid ? 'workoutPlans' : null,
    user?.uid ? { assignedAthleteIds: { $in: [user.uid] } } : undefined
  );

  // Plans created by the athlete, and the athlete's copies of public and trainer plans
  const { data: myPlans, isLoading: myPlansLoading } = useCollection<TrainingPlan>(
    user?.uid ? 'workoutPlans' : null,
    user?.uid ? { trainerId: user.uid } : undefined
  );

  // Workout templates (user's own + public)
  const { data: workoutTemplates, isLoading: templatesLoading } = useCollection<Workout>(
    user?.uid ? 'workouts' : null,
    user?.uid ? { $or: [{ ownerId: 'public' }, { ownerId: user.uid }] } : undefined
  );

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

  // Dni planów, które sportowiec już wykonał (z zakończonych treningów zaczętych z planu).
  const { data: planLogs, isLoading: planLogsLoading } = useCollection<WorkoutLog>(
    user?.uid ? 'workoutLogs' : null,
    user?.uid ? { athleteId: user.uid, status: 'completed', 'planDay.planId': { $exists: true } } : undefined
  );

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
      if (plan.sourcePlanId && plan.assignedFromTrainerId) map.set(plan.sourcePlanId, plan);
    });
    return map;
  }, [myPlans]);

  // Plany przypisane przez trenera są na górze (pomijamy zarchiwizowane przez sportowca); w sekcji „Plany” zostają pozostałe.
  const activeAssignedPlans = useMemo(() => {
    if (!assignedPlans || (myPlansLoading && !myPlans)) return [];
    return assignedPlans.filter(plan => plan.isActive !== false && trainerPlanCopies.get(plan.id)?.isActive !== false);
  }, [assignedPlans, trainerPlanCopies, myPlansLoading, myPlans]);

  const otherPlans = useMemo(() => {
    const assignedIds = new Set(assignedPlans?.map(plan => plan.id));
    return (myPlans ?? []).filter(plan => !plan.sourcePlanId && !assignedIds.has(plan.id));
  }, [assignedPlans, myPlans]);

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

  const plansPending = (assignedPlansLoading && !assignedPlans) || (myPlansLoading && !myPlans);
  const hasRunningPlan = !!activePlan || activeAssignedPlans.length > 0;
  const templatesPending = templatesLoading && !workoutTemplates;

  const listedTemplates = templates.slice(0, TEMPLATES_LIMIT);
  // Only one public plan can run at a time: with one under way the others stay folded.
  const publicLimit = activePlan ? 0 : PUBLIC_PLANS_LIMIT;
  const shownPublicPlans = showAllPublic ? publicPlans ?? [] : (publicPlans ?? []).slice(0, publicLimit);

  const logDate = (log: WorkoutLog) => new Date(log.endTime as unknown as string | number | Date);
  const logSize = (log: WorkoutLog) => (log.interval ? intervalFormula(log.interval.config) : exercisesLabel(log.exercises?.length || 0));

  return (
    <div className="stagger-rise space-y-8">
      <div className="space-y-3">
        <div data-tour="log-quick-start" className="flex gap-3">
          <QuickStartTile
            icon={Dumbbell}
            iconClass="text-primary"
            title={t('Pusty trening')}
            subtitle={t('Ćwiczenia dodajesz w trakcie')}
            onClick={onStartEmpty}
          />
          {supportsGeolocation && (
            <QuickStartTile
              icon={Footprints}
              iconClass="text-run"
              title={t('Bieg')}
              subtitle={t('Zapis trasy')}
              onClick={() => setStartRunDialogOpen(true)}
            />
          )}
        </div>
        <UnfinishedIntervalBanner />
        <StartRunDialog open={startRunDialogOpen} onOpenChange={setStartRunDialogOpen} programs={runningPrograms} />
      </div>

      {(plansPending || hasRunningPlan || otherPlans.length > 0 || (publicPlans?.length ?? 0) > 0) && (
        <section data-tour="log-plans">
          <SectionHeader title={t('Plany treningowe')} href="/athlete/workout-plans" linkLabel={t('Mój program')} />
          <div className="space-y-5">
            {/* Days done decide which workout is next, so a running plan waits for them instead of swapping it. */}
            {plansPending || (hasRunningPlan && planLogsLoading && !planLogs) ? (
              <Skeleton className="h-[14rem] rounded-2xl" />
            ) : hasRunningPlan && (
              <div className="space-y-3">
                {activePlan && <ActivePlanCard plan={activePlan} planLogs={planLogs} onStartWorkout={onStartWorkout} />}
                {activeAssignedPlans.map(plan => (
                  <TrainerPlanCard
                    key={plan.id}
                    assignedPlan={plan}
                    personalCopy={trainerPlanCopies.get(plan.id)}
                    myPlansLoading={myPlansLoading}
                    planLogs={planLogs}
                    onStartWorkout={onStartWorkout}
                  />
                ))}
              </div>
            )}
            {otherPlans.length > 0 && (
              <div>
                <h3 className="eyebrow mb-2">{t('Twoje')}</h3>
                <RowList>
                  {otherPlans.map(plan => (
                    <li key={plan.id}>
                      <Sheet>
                        <SheetTrigger asChild>
                          <button type="button" className="row-tap flex w-full items-center gap-3 px-3 py-3 text-left">
                            <PlanImageThumb
                              imageUrl={plan.imageUrl}
                              className="h-12 w-12 rounded-lg"
                              playGifOnce
                              fallback={
                                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-md border border-border text-primary">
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
                          <PlanStagesAccordion plan={plan} onStartWorkout={onStartWorkout} completedDays={completedByPlan.get(plan.id)} />
                        </SheetContent>
                      </Sheet>
                    </li>
                  ))}
                </RowList>
              </div>
            )}
            {publicPlans && publicPlans.length > 0 && (
              <div data-tour="log-public-plans">
                <h3 className="eyebrow mb-2">{t('Plany publiczne')}</h3>
                {shownPublicPlans.length > 0 && <PublicPlansList plans={shownPublicPlans} onSelect={setPlanToStart} playGifOnce />}
                {publicPlans.length > shownPublicPlans.length && (
                  <Button variant="secondary" className={cn('w-full', shownPublicPlans.length > 0 && 'mt-3')} onClick={() => setShowAllPublic(true)}>
                    {t('Pokaż wszystkie ({count})', { count: publicPlans.length })}
                  </Button>
                )}
              </div>
            )}
          </div>
        </section>
      )}
      {historyLogs && historyLogs.length > 0 && (
        <section data-tour="log-recent">
          <SectionHeader title={t('Ostatnie')} href="/athlete/history" linkLabel={t('Cała historia')} />
          <RowList>
            {historyLogs.slice(0, RECENT_LIMIT).map(log => {
              const repeatLabel = log.interval ? t('Powtórz interwały') : t('Powtórz trening');
              return (
                <li key={log.id} className="flex items-center">
                  <WorkoutPreviewSheet
                    title={log.workoutName}
                    description={`${logSize(log)} · ${formatDate(logDate(log), 'd MMMM yyyy')}`}
                    exerciseSeries={log.exercises}
                    actionLabel={repeatLabel}
                    onAction={() => onRepeatWorkout(log)}
                    trigger={
                      <RowButton
                        leading={
                          <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-lg bg-secondary">
                            <span className="num text-[1.25rem]">{formatDate(logDate(log), 'd')}</span>
                            <span className="mt-0.5 text-[10px] font-semibold uppercase leading-none text-muted-foreground">{formatDate(logDate(log), 'LLL')}</span>
                          </span>
                        }
                        name={log.workoutName}
                        meta={`${relativeDay(logDate(log))} · ${logSize(log)}`}
                      />
                    }
                  />
                  <RowAction label={`${repeatLabel}: ${log.workoutName}`} onClick={() => onRepeatWorkout(log)}>
                    <RotateCcw className="h-4 w-4" />
                  </RowAction>
                </li>
              );
            })}
          </RowList>
        </section>
      )}

      <section data-tour="log-templates">
        <SectionHeader
          title={t('Szablony')}
          href="/athlete/workouts"
          linkLabel={templates.length > listedTemplates.length ? t('Wszystkie ({count})', { count: templates.length }) : t('Zarządzaj')}
        />
        {templatesPending ? (
          <ListSkeleton />
        ) : templates.length === 0 ? (
          <EmptyState
            className="border-t-0 pt-0"
            title={t('Brak szablonów')}
            description={t('Zapisz swój stały trening, żeby zaczynać go jednym dotknięciem.')}
            action={
              <Button asChild>
                <Link to="/athlete/workouts/create"><Plus /> {t('Nowy szablon')}</Link>
              </Button>
            }
          />
        ) : (
          <RowList>
            {listedTemplates.map(template => {
              const last = lastSessionOf(template, historyLogs);
              const start = () => onStartWorkout(template);
              return (
                <li key={template.id} className="flex items-center">
                  <TemplatePreviewSheet
                    template={template}
                    onStart={start}
                    lastSession={last}
                    trigger={
                      <RowButton
                        leading={<TemplateCover workout={template} className="h-12 w-12 shrink-0 rounded-lg" />}
                        name={template.name}
                        meta={[
                          template.durationMinutes > 0 && `${template.durationMinutes} min`,
                          exercisesLabel(template.exerciseSeries?.length ?? 0),
                          last && relativeDay(new Date(last.endTime)),
                        ].filter(Boolean).join(' · ')}
                      />
                    }
                  />
                  <RowAction
                    label={t('Rozpocznij: {name}', { name: template.name })}
                    onClick={start}
                    disabled={(template.exerciseSeries?.length ?? 0) === 0}
                  >
                    <Play className="h-4 w-4 fill-current" />
                  </RowAction>
                </li>
              );
            })}
            <li>
              <Link to="/athlete/workouts/create" className="row-tap flex items-center gap-3 px-3 py-3 text-[15px] font-semibold text-primary">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg border border-dashed border-border">
                  <Plus className="h-5 w-5" />
                </span>
                {t('Nowy szablon')}
              </Link>
            </li>
          </RowList>
        )}
      </section>

      {historyLogs && (
        <TourAnchor name="log-recovery">
          <MuscleRecovery logs={historyLogs} />
        </TourAnchor>
      )}

      <IntervalsSection renderHeader={({ action }) => <SectionHeader title={t('Interwały')} action={action} />} />

      <StartPublicPlanSheet
        plan={planToStart}
        activePlan={activePlan}
        open={!!planToStart}
        onOpenChange={open => { if (!open) setPlanToStart(null); }}
        playGifOnce
      />
    </div>
  );
}
