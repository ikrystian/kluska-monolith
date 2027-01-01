import { z } from 'zod';
import type { UseFormReturn } from 'react-hook-form';
import {
  SetType,
  TrainingLevel,
  type Exercise,
  type ExerciseSeries,
  type Workout,
  type WorkoutExerciseLog,
  type WorkoutLog,
} from '@/lib/types';
import { SET_NOTE_MAX_LENGTH } from '@/lib/set-actions';
import { t } from '@/i18n';

const setSchema = z
  .object({
    type: z.nativeEnum(SetType),
    reps: z.coerce.number().min(0, t('Minimum 0 powtórzeń')).max(100, t('Maksymalnie 100 powtórzeń')).optional(),
    weight: z.coerce.number().min(0, t('Ciężar nie może być ujemny')).max(500, t('Maksymalnie 500 kg')).optional(),
    weightUnit: z.enum(['kg', 'rpe']).optional(),
    // An RPE field left empty is "not given", not zero: a set switched to RPE and back to kg keeps one.
    rpe: z.preprocess(
      value => (value === '' || value === null ? undefined : value),
      z.coerce.number().min(1, t('RIR: najwyżej 9')).max(10, t('RIR: najmniej 0')).optional()
    ),
    duration: z.coerce.number().min(0, t('Minimum 0 sekund')).max(3600, t('Maksymalnie 1 godzina')).optional(),
    restTimeSeconds: z.coerce.number().min(0, t('Przerwa nie może być ujemna')).max(600, t('Maksymalnie 10 minut przerwy')),
    note: z.string().max(SET_NOTE_MAX_LENGTH).optional(),
  })
  .refine(
    set => !(set.weightUnit === 'rpe' && !set.rpe) && !(set.weightUnit === 'kg' && set.weight === undefined),
    { message: t('Podaj wartość dla wybranej jednostki (kg lub RIR)') }
  );

export const seriesSchema = z.object({
  exerciseId: z.string().min(1, t('Wybierz ćwiczenie')),
  tempo: z.string().max(20, t('Tempo zbyt długie')).optional(),
  tip: z.string().max(100, t('Wskazówka zbyt długa')).optional(),
  supersetId: z.string().optional(),
  sets: z.array(setSchema).min(1, t('Dodaj przynajmniej jedną serię')),
});

export const workoutSchema = z.object({
  name: z.string().min(3, t('Nazwa musi mieć minimum 3 znaki')).max(100, t('Nazwa może mieć maksymalnie 100 znaków')),
  description: z.string().max(500, t('Opis może mieć maksymalnie 500 znaków')).optional(),
  imageUrl: z.string().url(t('Nieprawidłowy format URL')).optional().or(z.literal('')),
  level: z.nativeEnum(TrainingLevel),
  durationMinutes: z.coerce.number().min(5, t('Minimalny czas to 5 minut')).max(300, t('Maksymalny czas to 300 minut')),
  exerciseSeries: z
    .array(seriesSchema)
    .min(1, t('Dodaj przynajmniej jedno ćwiczenie'))
    .max(20, t('Maksymalnie 20 ćwiczeń w treningu')),
});

/**
 * A finished workout: the same fields, but its length comes from the real start and end
 * (so it can be any length) and it may have no exercises at all (a quick entry).
 */
export const workoutLogSchema = workoutSchema.extend({
  durationMinutes: z.coerce.number().min(0, t('Czas nie może być ujemny')).max(1440, t('Maksymalnie 24 godziny')),
  exerciseSeries: z.array(seriesSchema).max(20, t('Maksymalnie 20 ćwiczeń w treningu')),
});

export type WorkoutFormValues = z.infer<typeof workoutSchema>;
export type SeriesFormValues = WorkoutFormValues['exerciseSeries'][number];
export type SetFormValues = SeriesFormValues['sets'][number];
export type WorkoutForm = UseFormReturn<WorkoutFormValues>;

export const EMPTY_WORKOUT: WorkoutFormValues = {
  name: '',
  imageUrl: '',
  level: TrainingLevel.Beginner,
  durationMinutes: 60,
  exerciseSeries: [],
};

/** First set of a newly added exercise, with the fields its type uses. */
export function firstSet(type: Exercise['type']): SetFormValues {
  if (type === 'duration') return { type: SetType.WorkingSet, duration: 30, restTimeSeconds: 60 };
  if (type === 'reps') return { type: SetType.WorkingSet, reps: 10, restTimeSeconds: 60 };
  return { type: SetType.WorkingSet, reps: 10, weight: 0, weightUnit: 'kg', restTimeSeconds: 60 };
}

/** Exercise id of a series, whether it is a template's or a log's (which carries it as `_id`). */
export function seriesExerciseId(series: WorkoutExerciseLog): string {
  return series.exerciseId ?? series.exercise.id ?? String((series.exercise as { _id?: unknown })._id ?? '');
}

/** One exercise of a stored workout or log, as the form sees it. */
function seriesToFormValues(series: WorkoutExerciseLog): SeriesFormValues {
  const weighted = (series.exercise.type ?? 'weight') === 'weight';
  return {
    exerciseId: seriesExerciseId(series),
    tempo: series.tempo || '',
    tip: series.tip || '',
    supersetId: series.supersetId,
    sets: series.sets.map(set => {
      // Only a weighted set has a unit: asking a plank for kilograms would block the save.
      const weightUnit = set.weightUnit || (weighted ? 'kg' : undefined);
      return {
        type: set.type || SetType.WorkingSet,
        reps: set.reps,
        weight: set.weight ?? (weightUnit === 'kg' ? 0 : undefined),
        duration: set.duration,
        restTimeSeconds: set.restTimeSeconds ?? 60,
        weightUnit,
        rpe: set.rpe,
        ...(set.note ? { note: set.note } : {}),
      };
    }),
  };
}

/** A stored workout as the form sees it. */
export function toFormValues(workout: Workout): WorkoutFormValues {
  return {
    name: workout.name,
    description: workout.description || '',
    imageUrl: workout.imageUrl || '',
    level: workout.level,
    durationMinutes: workout.durationMinutes,
    exerciseSeries: (workout.exerciseSeries ?? []).map(seriesToFormValues),
  };
}

/** A finished workout log as the form sees it. Its level and description are not edited, so they stay as they are. */
export function logToFormValues(log: WorkoutLog): WorkoutFormValues {
  return {
    name: log.workoutName,
    description: '',
    imageUrl: '',
    level: TrainingLevel.Beginner,
    durationMinutes: log.duration ?? 0,
    exerciseSeries: (log.exercises ?? []).map(seriesToFormValues),
  };
}

/** The exercises of a finished log as they are stored: every set was done. */
export function toLogExerciseSeries(series: SeriesFormValues[], exercises: Exercise[]): WorkoutExerciseLog[] {
  return toExerciseSeries(series, exercises).map((item, index) => ({
    ...item,
    exerciseId: series[index].exerciseId,
    sets: item.sets.map(set => ({ ...set, completed: true })),
  }));
}

/** The exercises of the form as they are stored: each with its full document and numbered sets. */
export function toExerciseSeries(series: SeriesFormValues[], exercises: Exercise[]): ExerciseSeries[] {
  return series.map(({ exerciseId, tempo, tip, supersetId, sets }) => {
    const exercise = exercises.find(item => item.id === exerciseId);
    if (!exercise) throw new Error(`Exercise not found: ${exerciseId}`);
    return {
      exercise,
      tempo: tempo || '',
      tip,
      supersetId,
      sets: sets.map((set, index) => ({ ...set, number: index + 1 })),
    };
  });
}
