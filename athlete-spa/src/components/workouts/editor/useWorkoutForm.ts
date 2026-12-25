import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { Exercise } from '@/lib/types';
import { useExercisesByIds } from '@/hooks/useExercisesByIds';
import { EMPTY_WORKOUT, workoutSchema, type WorkoutFormValues } from './schema';
import { useAutoDuration } from './useAutoDuration';

const NO_EXERCISES: Exercise[] = [];

/** State of the workout editor: the form and the details of the exercises used in it. */
export function useWorkoutForm() {
  const form = useForm<WorkoutFormValues>({
    resolver: zodResolver(workoutSchema) as unknown as Resolver<WorkoutFormValues>,
    defaultValues: EMPTY_WORKOUT,
  });

  // Only the exercises in this workout — never the whole library (12 MB).
  // Ones picked in the library sheet are handed over, so they show at once.
  const { exercises, remember } = useExercisesByIds(
    (form.watch('exerciseSeries') ?? []).map(series => series.exerciseId)
  );
  useAutoDuration(form);

  return { form, exercises: exercises ?? NO_EXERCISES, exercisesLoading: exercises === null, rememberExercise: remember };
}
