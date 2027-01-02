import { useMemo } from 'react';
import { useUser, useCollection, useDeleteDoc, useCreateDoc, useUpdateDoc } from '@/lib/db-hooks';
import { Workout, TrainingPlan } from '@/lib/types';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Trash2, Dumbbell, Calendar, Plus, Pencil } from '@/components/icons';
import { PlanForm } from '@/components/admin/plan-form';
import { PlanImageBanner } from '@/components/workout/PlanImage';
import { useToast } from '@/hooks/use-toast';
import { AnimatePresence, motion, cardItemMotion } from '@/components/motion';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { levelLabel } from '@/components/workouts/workout-format';
import { plural, t } from '@/i18n';
import { failedReads, ScreenLoadError, NotFound } from '@/components/ui/states';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

const TEMPLATES = '/athlete/templates';

export default function AthleteTemplatesPage() {
  const { user } = useUser();
  const { toast } = useToast();
  const { deleteDoc } = useDeleteDoc();
  const { createDoc } = useCreateDoc();
  const { updateDoc } = useUpdateDoc();

  const navigate = useNavigate();
  // In the address, so the back button of the header closes the editor.
  const [params, setParams] = useSearchParams();
  const planParam = params.get('plan');
  const activeTab = params.get('tab') === 'plans' ? 'plans' : 'workouts';
  const editPlan = (id: string) => setParams({ tab: 'plans', plan: id });

  // Fetch Workouts (Own)
  const { data: workouts, isLoading: workoutsLoading, error: workoutsError, refetch: refetchWorkouts } = useCollection<Workout>(
    'workouts',
    user?.uid ? { ownerId: user.uid } : undefined
  );

  // Fetch Plans (Created by athlete)
  const { data: myPlans, isLoading: myPlansLoading, error: myPlansError, refetch: refetchMyPlans } = useCollection<TrainingPlan>(
    'workoutPlans',
    user?.uid ? { trainerId: user.uid } : undefined
  );

  // Fetch Plans (Assigned to athlete)
  const { data: assignedPlans, isLoading: assignedPlansLoading } = useCollection<TrainingPlan>(
    'workoutPlans',
    user?.uid ? { assignedAthleteIds: { $in: [user.uid] } } : undefined
  );

  const allPlans = useMemo(() => {
    const plansMap = new Map<string, TrainingPlan>();
    assignedPlans?.forEach(plan => plansMap.set(plan.id, plan));
    // Kopie planów publicznych prowadzi się z ekranu treningu, nie edytuje tutaj.
    myPlans?.forEach(plan => { if (!plan.sourcePlanId) plansMap.set(plan.id, plan); });
    return Array.from(plansMap.values());
  }, [assignedPlans, myPlans]);

  const handleDeleteWorkout = async (id: string) => {
    try {
      await deleteDoc('workouts', id);
      toast({ title: t('Trening usunięty'), variant: 'success' });
      refetchWorkouts();
    } catch {
      toast({ title: t('Nie udało się usunąć treningu'), variant: 'destructive' });
    }
  };

  const savePlan = async (data: TrainingPlan, id?: string) => {
    try {
      // A plan the athlete writes has the athlete as its trainer.
      if (id) await updateDoc('workoutPlans', id, data);
      else await createDoc('workoutPlans', { ...data, trainerId: user?.uid });
      toast({ title: id ? t('Plan zaktualizowany') : t('Plan utworzony'), variant: 'success' });
      refetchMyPlans();
      navigate(-1);
    } catch {
      toast({ title: id ? t('Nie udało się zaktualizować planu') : t('Nie udało się utworzyć planu'), variant: 'destructive' });
    }
  };

  const handleDeletePlan = async (id: string) => {
    try {
      await deleteDoc('workoutPlans', id);
      toast({ title: t('Plan usunięty'), variant: 'success' });
      refetchMyPlans();
    } catch {
      toast({ title: t('Nie udało się usunąć planu'), variant: 'destructive' });
    }
  };

  if (planParam) {
    const plan = myPlans?.find(item => item.id === planParam);
    if (planParam !== 'new' && !plan) {
      if (myPlansLoading) return <div className="page space-y-3"><Skeleton className="h-72 rounded-2xl" /><Skeleton className="h-40 rounded-2xl" /></div>;
      return <NotFound icon={Calendar} title={t('Nie znaleziono planu')} backTo={TEMPLATES} backLabel={t('Szablony')} />;
    }
    return (
      <div className="page">
        <PlanForm key={planParam} initialData={plan} onSubmit={data => savePlan(data, plan?.id)} />
      </div>
    );
  }

  const retry = failedReads({ data: workouts, error: workoutsError, refetch: refetchWorkouts }, { data: myPlans, error: myPlansError, refetch: refetchMyPlans });
  if (retry) return <ScreenLoadError onRetry={retry} />;

  return (
    <div className="page space-y-4">

      <Tabs value={activeTab} onValueChange={tab => setParams({ tab }, { replace: true })} className="w-full">
        <TabsList data-tour="templates-tabs" className="w-full">
          <TabsTrigger value="workouts">{t('Treningi')}</TabsTrigger>
          <TabsTrigger value="plans">{t('Plany')}</TabsTrigger>
        </TabsList>

        <TabsContent value="workouts" className="space-y-4">
          <Button asChild data-tour="templates-new-workout" className="w-full">
            <Link to="/athlete/workouts/create" state={{ from: TEMPLATES }}>
              <Plus /> {t('Nowy trening')}
            </Link>
          </Button>
          <div data-tour="templates-list" className="space-y-3">
            {workoutsLoading ? [0, 1, 2].map(i => <Skeleton key={i} className="h-[4.5rem] w-full rounded-2xl" />) : (
              <AnimatePresence>
                {workouts?.map((workout, index) => (
                  <motion.div key={workout.id} custom={index} {...cardItemMotion}>
                    <article className="flex items-center gap-1 rounded-2xl bg-card py-3 pl-4 pr-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-display text-[1.375rem] font-extrabold uppercase leading-none">{workout.name}</p>
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {levelLabel(workout.level)} · {workout.durationMinutes} min · {plural(workout.exerciseSeries.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}
                        </p>
                      </div>
                      <Button asChild variant="ghost" size="icon">
                        <Link to={`/athlete/workouts/${workout.id}/edit`} state={{ from: TEMPLATES }} aria-label={t('Edytuj: {name}', { name: workout.name })}>
                          <Pencil />
                        </Link>
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button variant="ghost" size="icon" className="text-destructive" aria-label={t('Usuń')}>
                            <Trash2 />
                          </Button>
                        }
                        title={t('Usunąć szablon?')}
                        description={t('Zniknie z Twoich szablonów. Zapisane treningi zostaną w historii.')}
                        confirmLabel={t('Usuń')}
                        onConfirm={() => handleDeleteWorkout(workout.id)}
                      />
                    </article>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
            {!workoutsLoading && workouts?.length === 0 && (
              <EmptyState icon={Dumbbell} title={t('Brak szablonów')} description={t('Zapisz trening raz, a potem zaczynaj go jednym dotknięciem.')} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="plans" className="space-y-4">
          <Button data-tour="templates-new-plan" className="w-full" onClick={() => editPlan('new')}>
            <Plus /> {t('Nowy plan')}
          </Button>
          <div className="space-y-3">
            {(myPlansLoading || assignedPlansLoading) ? [0, 1, 2].map(i => <Skeleton key={i} className="h-[4.5rem] w-full rounded-2xl" />) : (
              <AnimatePresence>
                {allPlans?.map((plan, index) => {
                  const isMyPlan = plan.trainerId === user?.uid;
                  return (
                    <motion.div key={plan.id} custom={index} {...cardItemMotion}>
                      <article className="overflow-hidden rounded-2xl bg-card">
                        <PlanImageBanner imageUrl={plan.imageUrl} planName={plan.name} />
                        <div className="flex items-center gap-1 py-3 pl-4 pr-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-display text-[1.375rem] font-extrabold uppercase leading-none">{plan.name}</p>
                            <p className="mt-1.5 text-xs text-muted-foreground">
                              {levelLabel(plan.level)} · {plural(plan.stages.length, 'etap', 'etapy', 'etapów')}
                              {!isMyPlan && ` · ${t('Od trenera')}`}
                            </p>
                          </div>
                          {isMyPlan && (
                            <>
                              <Button variant="ghost" size="icon" aria-label={t('Edytuj: {name}', { name: plan.name })} onClick={() => editPlan(plan.id)}>
                                <Pencil />
                              </Button>
                              <ConfirmDialog
                                trigger={
                                  <Button variant="ghost" size="icon" className="text-destructive" aria-label={t('Usuń')}>
                                    <Trash2 />
                                  </Button>
                                }
                                title={t('Usunąć plan?')}
                                description={t('Tego nie da się cofnąć.')}
                                confirmLabel={t('Usuń')}
                                onConfirm={() => handleDeletePlan(plan.id)}
                              />
                            </>
                          )}
                        </div>
                      </article>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}
            {(!myPlansLoading && !assignedPlansLoading) && allPlans?.length === 0 && (
              <EmptyState icon={Calendar} title={t('Brak planów')} description={t('Ułóż plan z własnych szablonów, tydzień po tygodniu.')} />
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
