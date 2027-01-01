'use client';

import { useState, useMemo } from 'react';
import { useUser, useCollection, useDeleteDoc, useCreateDoc, useUpdateDoc } from '@/lib/db-hooks';
import { Workout, TrainingPlan } from '@/lib/types';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { PlusCircle, Edit, Trash2, Dumbbell, Calendar } from 'lucide-react';
import { WorkoutForm } from '@/components/admin/workout-form';
import { PlanForm } from '@/components/admin/plan-form';
import { PlanImageBanner } from '@/components/workout/PlanImage';
import { useToast } from '@/hooks/use-toast';
import { AnimatePresence, motion, cardItemMotion } from '@/components/motion';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState, SectionAction, SectionHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { levelLabel } from '@/components/workouts/workout-format';
import { plural, t } from '@/i18n';

export default function AthleteTemplatesPage() {
  const { user } = useUser();
  const { toast } = useToast();
  const { deleteDoc } = useDeleteDoc();
  const { createDoc } = useCreateDoc();
  const { updateDoc } = useUpdateDoc();

  const [activeTab, setActiveTab] = useState('workouts');
  const [view, setView] = useState<'list' | 'new-workout' | 'edit-workout' | 'new-plan' | 'edit-plan'>('list');
  const [editingItem, setEditingItem] = useState<any>(null);

  // Fetch Workouts (Own)
  const { data: workouts, isLoading: workoutsLoading, refetch: refetchWorkouts } = useCollection<Workout>(
    'workouts',
    user?.uid ? { ownerId: user.uid } : undefined
  );

  // Fetch Plans (Created by athlete)
  const { data: myPlans, isLoading: myPlansLoading, refetch: refetchMyPlans } = useCollection<TrainingPlan>(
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

  const handleCreateWorkout = async (data: Workout) => {
    try {
      await createDoc('workouts', { ...data, ownerId: user?.uid });
      toast({ title: t('Sukces'), description: t('Trening utworzony.') });
      setView('list');
      refetchWorkouts();
    } catch (e) {
      toast({ title: t('Błąd'), description: t('Nie udało się utworzyć treningu.'), variant: 'destructive' });
    }
  };

  const handleUpdateWorkout = async (data: Workout) => {
    if (!editingItem) return;
    try {
      await updateDoc('workouts', editingItem.id, data);
      toast({ title: t('Sukces'), description: t('Trening zaktualizowany.') });
      setView('list');
      setEditingItem(null);
      refetchWorkouts();
    } catch (e) {
      toast({ title: t('Błąd'), description: t('Nie udało się zaktualizować treningu.'), variant: 'destructive' });
    }
  };

  const handleDeleteWorkout = async (id: string) => {
    try {
      await deleteDoc('workouts', id);
      toast({ title: t('Sukces'), description: t('Trening usunięty.') });
      refetchWorkouts();
    } catch (e) {
      toast({ title: t('Błąd'), description: t('Nie udało się usunąć treningu.'), variant: 'destructive' });
    }
  };

  const handleCreatePlan = async (data: TrainingPlan) => {
    try {
      // When athlete creates a plan, they are the trainerId
      await createDoc('workoutPlans', { ...data, trainerId: user?.uid });
      toast({ title: t('Sukces'), description: t('Plan utworzony.') });
      setView('list');
      refetchMyPlans();
    } catch (e) {
      toast({ title: t('Błąd'), description: t('Nie udało się utworzyć planu.'), variant: 'destructive' });
    }
  };

  const handleUpdatePlan = async (data: TrainingPlan) => {
    if (!editingItem) return;
    try {
      await updateDoc('workoutPlans', editingItem.id, data);
      toast({ title: t('Sukces'), description: t('Plan zaktualizowany.') });
      setView('list');
      setEditingItem(null);
      refetchMyPlans();
    } catch (e) {
      toast({ title: t('Błąd'), description: t('Nie udało się zaktualizować planu.'), variant: 'destructive' });
    }
  };

  const handleDeletePlan = async (id: string) => {
    try {
      await deleteDoc('workoutPlans', id);
      toast({ title: t('Sukces'), description: t('Plan usunięty.') });
      refetchMyPlans();
    } catch (e) {
      toast({ title: t('Błąd'), description: t('Nie udało się usunąć planu.'), variant: 'destructive' });
    }
  };

  if (view === 'new-workout') {
    return (
      <div className="page space-y-6">
        <SectionHeader
          title={t('Nowy Trening')}
          action={<SectionAction onClick={() => setView('list')}>{t('Powrót')}</SectionAction>}
        />
        <WorkoutForm onSubmit={handleCreateWorkout} />
      </div>
    )
  }

  if (view === 'edit-workout') {
    return (
      <div className="page space-y-6">
        <SectionHeader
          title={t('Edytuj Trening')}
          action={<SectionAction onClick={() => { setView('list'); setEditingItem(null); }}>{t('Powrót')}</SectionAction>}
        />
        <WorkoutForm initialData={editingItem} onSubmit={handleUpdateWorkout} />
      </div>
    )
  }

  if (view === 'new-plan') {
    return (
      <div className="page space-y-6">
        <SectionHeader
          title={t('Nowy Plan Treningowy')}
          action={<SectionAction onClick={() => setView('list')}>{t('Powrót')}</SectionAction>}
        />
        <PlanForm onSubmit={handleCreatePlan} />
      </div>
    )
  }

  if (view === 'edit-plan') {
    return (
      <div className="page space-y-6">
        <SectionHeader
          title={t('Edytuj Plan Treningowy')}
          action={<SectionAction onClick={() => { setView('list'); setEditingItem(null); }}>{t('Powrót')}</SectionAction>}
        />
        <PlanForm initialData={editingItem} onSubmit={handleUpdatePlan} />
      </div>
    )
  }

  return (
    <div className="page space-y-4">

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList data-tour="templates-tabs" className="grid w-full grid-cols-2">
          <TabsTrigger value="workouts">{t('Treningi')}</TabsTrigger>
          <TabsTrigger value="plans">{t('Plany')}</TabsTrigger>
        </TabsList>

        <TabsContent value="workouts" className="space-y-4">
          <Button data-tour="templates-new-workout" className="w-full" onClick={() => setView('new-workout')}>
            <PlusCircle /> {t('Nowy Trening')}
          </Button>
          <div data-tour="templates-list" className="space-y-3">
            {workoutsLoading ? <Skeleton className="h-32 w-full rounded-2xl" /> : (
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
                      <Button variant="ghost" size="icon" aria-label={t('Edytuj')} onClick={() => { setEditingItem(workout); setView('edit-workout'); }}>
                        <Edit />
                      </Button>
                      <ConfirmDialog
                        trigger={
                          <Button variant="ghost" size="icon" className="text-destructive" aria-label={t('Usuń')}>
                            <Trash2 />
                          </Button>
                        }
                        title={t('Usuń trening')}
                        description={t('Czy na pewno chcesz usunąć ten trening?')}
                        confirmLabel={t('Usuń')}
                        onConfirm={() => handleDeleteWorkout(workout.id)}
                      />
                    </article>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
            {!workoutsLoading && workouts?.length === 0 && (
              <EmptyState icon={Dumbbell} description={t('Brak własnych treningów. Stwórz pierwszy trening!')} />
            )}
          </div>
        </TabsContent>

        <TabsContent value="plans" className="space-y-4">
          <Button data-tour="templates-new-plan" className="w-full" onClick={() => setView('new-plan')}>
            <PlusCircle /> {t('Nowy Plan')}
          </Button>
          <div className="space-y-3">
            {(myPlansLoading || assignedPlansLoading) ? <Skeleton className="h-32 w-full rounded-2xl" /> : (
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
                              <Button variant="ghost" size="icon" aria-label={t('Edytuj')} onClick={() => { setEditingItem(plan); setView('edit-plan'); }}>
                                <Edit />
                              </Button>
                              <ConfirmDialog
                                trigger={
                                  <Button variant="ghost" size="icon" className="text-destructive" aria-label={t('Usuń')}>
                                    <Trash2 />
                                  </Button>
                                }
                                title={t('Usuń plan')}
                                description={t('Czy na pewno chcesz usunąć ten plan?')}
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
              <EmptyState icon={Calendar} description={t('Brak planów treningowych.')} />
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
