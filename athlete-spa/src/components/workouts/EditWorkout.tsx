import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { NotFound, ScreenLoadError } from '@/components/ui/states';
import { useToast } from '@/hooks/use-toast';
import { useDoc, useUpdateDoc } from '@/lib/db-hooks';
import type { Workout } from '@/lib/types';
import { t } from '@/i18n';
import { toExerciseSeries, toFormValues, type WorkoutFormValues } from './editor/schema';
import { useWorkoutForm } from './editor/useWorkoutForm';
import { WorkoutEditorForm, WorkoutEditorSkeleton } from './editor/WorkoutEditorForm';

/** Existing workout in the shared editor. */
export function EditWorkout({ workoutId, redirectPath }: { workoutId: string; redirectPath: string }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { updateDoc, isLoading: isSaving } = useUpdateDoc();
  const { data: workout, isLoading, error, refetch } = useDoc<Workout>('workouts', workoutId);
  const { form, exercises, exercisesLoading, rememberExercise } = useWorkoutForm();
  const [isReady, setIsReady] = useState(false);

  // Once: a later refetch must not overwrite what is being edited.
  useEffect(() => {
    if (!workout || isReady) return;
    for (const { exercise } of workout.exerciseSeries ?? []) {
      if (exercise?.id) rememberExercise(exercise);
    }
    form.reset(toFormValues(workout));
    setIsReady(true);
  }, [workout, isReady, form, rememberExercise]);

  const save = async (values: WorkoutFormValues) => {
    try {
      await updateDoc('workouts', workoutId, {
        name: values.name,
        imageUrl: values.imageUrl || undefined,
        level: values.level,
        durationMinutes: values.durationMinutes,
        exerciseSeries: toExerciseSeries(values.exerciseSeries, exercises),
        description: values.description,
      });
      toast({ title: t('Trening został zaktualizowany'), variant: 'success' });
      navigate(redirectPath);
    } catch (error) {
      console.error(error);
      toast({ title: t('Nie udało się zaktualizować treningu'), variant: 'destructive' });
    }
  };

  if (error && !workout) return <ScreenLoadError onRetry={() => void refetch()} />;
  if (!isLoading && !workout) {
    return (
      <NotFound
        title={t('Nie znaleziono treningu')}
        description={t('Trening o podanym ID nie istnieje lub został usunięty.')}
        backTo={redirectPath}
        backLabel={t('Wróć do treningów')}
      />
    );
  }
  if (!isReady || exercisesLoading) return <WorkoutEditorSkeleton />;

  return (
    <WorkoutEditorForm
      form={form}
      exercises={exercises}
      onExerciseSelected={rememberExercise}
      onSubmit={save}
      submitLabel={t('Zapisz zmiany')}
      isSaving={isSaving}
    />
  );
}
