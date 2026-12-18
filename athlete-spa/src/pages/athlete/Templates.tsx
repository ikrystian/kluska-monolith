'use client';

import { useState, useMemo } from 'react';
import { useUser, useCollection, useDeleteDoc, useCreateDoc, useUpdateDoc } from '@/lib/db-hooks';
import { Workout, TrainingPlan, TrainingLevel } from '@/lib/types';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { PlusCircle, Edit, Trash2, Loader2, Dumbbell, Calendar } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { WorkoutForm } from '@/components/admin/workout-form';
import { PlanForm } from '@/components/admin/plan-form';
import { PlanImageBanner } from '@/components/workout/PlanImage';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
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
import { AnimatePresence, motion, cardItemMotion } from '@/components/motion';
import { plural, t } from '@/i18n';

// The enum values are stored data; this is only what the user reads.
const LEVEL_LABELS: Record<TrainingLevel, string> = {
  [TrainingLevel.Beginner]: t('Początkujący'),
  [TrainingLevel.Intermediate]: t('Średniozaawansowany'),
  [TrainingLevel.Advanced]: t('Zaawansowany'),
};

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
      <div className="page">
        <Button variant="ghost" onClick={() => setView('list')} className="mb-4">{t('← Powrót')}</Button>
        <h1 className="text-2xl font-bold mb-6">{t('Nowy Trening')}</h1>
        <WorkoutForm onSubmit={handleCreateWorkout} />
      </div>
    )
  }

  if (view === 'edit-workout') {
    return (
      <div className="page">
        <Button variant="ghost" onClick={() => { setView('list'); setEditingItem(null); }} className="mb-4">{t('← Powrót')}</Button>
        <h1 className="text-2xl font-bold mb-6">{t('Edytuj Trening')}</h1>
        <WorkoutForm initialData={editingItem} onSubmit={handleUpdateWorkout} />
      </div>
    )
  }

  if (view === 'new-plan') {
    return (
      <div className="page">
        <Button variant="ghost" onClick={() => setView('list')} className="mb-4">{t('← Powrót')}</Button>
        <h1 className="text-2xl font-bold mb-6">{t('Nowy Plan Treningowy')}</h1>
        <PlanForm onSubmit={handleCreatePlan} />
      </div>
    )
  }

  if (view === 'edit-plan') {
    return (
      <div className="page">
        <Button variant="ghost" onClick={() => { setView('list'); setEditingItem(null); }} className="mb-4">{t('← Powrót')}</Button>
        <h1 className="text-2xl font-bold mb-6">{t('Edytuj Plan Treningowy')}</h1>
        <PlanForm initialData={editingItem} onSubmit={handleUpdatePlan} />
      </div>
    )
  }

  return (
    <div className="page">
      <div className="flex flex-col justify-between items-start mb-8 gap-4">
        <div>
          <h2 className="text-lg font-bold">{t('Baza treningowa')}</h2>
          <p className="text-muted-foreground">{t('Zarządzaj swoimi treningami i planami treningowymi.')}</p>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-2 mb-8">
          <TabsTrigger value="workouts">{t('Treningi (Jednostki)')}</TabsTrigger>
          <TabsTrigger value="plans">{t('Plany Treningowe (Harmonogramy)')}</TabsTrigger>
        </TabsList>

        <TabsContent value="workouts">
          <div className="flex justify-end mb-4">
            <Button onClick={() => setView('new-workout')}>
              <PlusCircle className="mr-2 h-4 w-4" /> {t('Nowy Trening')}
            </Button>
          </div>
          <div className="grid gap-4">
            {workoutsLoading ? <p>{t('Ładowanie...')}</p> : (
              <AnimatePresence>
                {workouts?.map((workout, index) => (
                  <motion.div key={workout.id} custom={index} {...cardItemMotion}>
              <Card>
                <CardHeader>
                  <CardTitle className="flex justify-between items-start">
                    <span>{workout.name}</span>
                    <Badge variant="outline">{LEVEL_LABELS[workout.level] ?? workout.level}</Badge>
                  </CardTitle>
                  <CardDescription>{workout.durationMinutes} min • {plural(workout.exerciseSeries.length, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex justify-end gap-2">
                    <Button variant="ghost" size="sm" onClick={() => { setEditingItem(workout); setView('edit-workout'); }}>
                      <Edit className="h-4 w-4" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{t('Usuń trening')}</AlertDialogTitle>
                          <AlertDialogDescription>{t('Czy na pewno chcesz usunąć ten trening?')}</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDeleteWorkout(workout.id)}>{t('Usuń')}</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </CardContent>
              </Card>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
            {!workoutsLoading && workouts?.length === 0 && (
              <div className="col-span-full text-center py-12 text-muted-foreground border-2 border-dashed rounded-lg">
                <Dumbbell className="mx-auto h-12 w-12 mb-4" />
                <p>{t('Brak własnych treningów. Stwórz pierwszy trening!')}</p>
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="plans">
          <div className="flex justify-end mb-4">
            <Button onClick={() => setView('new-plan')}>
              <PlusCircle className="mr-2 h-4 w-4" /> {t('Nowy Plan')}
            </Button>
          </div>
          <div className="grid gap-4">
            {(myPlansLoading || assignedPlansLoading) ? <p>{t('Ładowanie...')}</p> : (
              <AnimatePresence>
                {allPlans?.map((plan, index) => {
                  const isMyPlan = plan.trainerId === user?.uid;
                  return (
                    <motion.div key={plan.id} custom={index} {...cardItemMotion}>
                    <Card className="overflow-hidden">
                      <PlanImageBanner imageUrl={plan.imageUrl} planName={plan.name} />
                      <CardHeader>
                        <CardTitle className="flex justify-between items-start">
                          <span>{plan.name}</span>
                          <div className="flex gap-2">
                            <Badge variant="outline">{LEVEL_LABELS[plan.level] ?? plan.level}</Badge>
                            {!isMyPlan && <Badge variant="secondary">{t('Od trenera')}</Badge>}
                          </div>
                        </CardTitle>
                        <CardDescription>{plural(plan.stages.length, 'etap', 'etapy', 'etapów')}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="flex justify-end gap-2">
                          {isMyPlan && (
                            <>
                              <Button variant="ghost" size="sm" onClick={() => { setEditingItem(plan); setView('edit-plan'); }}>
                                <Edit className="h-4 w-4" />
                              </Button>
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive">
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>{t('Usuń plan')}</AlertDialogTitle>
                                    <AlertDialogDescription>{t('Czy na pewno chcesz usunąć ten plan?')}</AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
                                    <AlertDialogAction onClick={() => handleDeletePlan(plan.id)}>{t('Usuń')}</AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            </>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}
            {(!myPlansLoading && !assignedPlansLoading) && allPlans?.length === 0 && (
              <div className="col-span-full text-center py-12 text-muted-foreground border-2 border-dashed rounded-lg">
                <Calendar className="mx-auto h-12 w-12 mb-4" />
                <p>{t('Brak planów treningowych.')}</p>
              </div>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
