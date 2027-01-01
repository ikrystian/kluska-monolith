import { useEffect, useState } from 'react';
import { differenceInMinutes, format } from 'date-fns';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { FormFieldWithValidation } from '@/components/workout/FormFieldWithValidation';
import { WorkoutEditorForm, WorkoutEditorSkeleton } from '@/components/workouts/editor/WorkoutEditorForm';
import {
  logToFormValues,
  seriesExerciseId,
  toLogExerciseSeries,
  type WorkoutFormValues,
} from '@/components/workouts/editor/schema';
import { useWorkoutForm } from '@/components/workouts/editor/useWorkoutForm';
import { useToast } from '@/hooks/use-toast';
import { useUpdateDoc } from '@/lib/db-hooks';
import type { Exercise, WorkoutLog } from '@/lib/types';
import { t } from '@/i18n';

/** `yyyy-MM-ddTHH:mm` in local time: the value a datetime-local input works with. */
function toInputValue(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : format(date, "yyyy-MM-dd'T'HH:mm");
}

function fromInputValue(value: string): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

interface WorkoutLogEditorProps {
  log: WorkoutLog;
  /** Back to the workout's summary, whether or not it was saved. */
  onDone: () => void;
}

/**
 * Full edit of a finished workout: name, start and end, every exercise with its
 * sets (weight, reps, RPE, type, rest, note), adding and removing exercises and
 * supersets. Photo, feedback, gym and the rewards are not touched here.
 */
export function WorkoutLogEditor({ log, onDone }: WorkoutLogEditorProps) {
  const { toast } = useToast();
  const { updateDoc, isLoading: isSaving } = useUpdateDoc();
  const { form, exercises, exercisesLoading, rememberExercise } = useWorkoutForm({ log: true });
  const [isReady, setIsReady] = useState(false);

  const initialStart = toInputValue(log.startTime);
  const initialEnd = toInputValue(log.endTime);
  const [startInput, setStartInput] = useState(initialStart);
  const [endInput, setEndInput] = useState(initialEnd);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const start = fromInputValue(startInput);
  const end = fromInputValue(endInput);
  const minutes = start && end && end > start ? differenceInMinutes(end, start) : null;

  // Once: a later refetch must not overwrite what is being edited.
  useEffect(() => {
    if (isReady) return;
    for (const series of log.exercises ?? []) {
      rememberExercise({ ...series.exercise, id: seriesExerciseId(series) } as Exercise);
    }
    form.reset(logToFormValues(log));
    setIsReady(true);
  }, [log, isReady, form, rememberExercise]);

  // The length of the session follows its start and end.
  useEffect(() => {
    if (isReady && minutes !== null) form.setValue('durationMinutes', minutes, { shouldDirty: true });
  }, [isReady, minutes, form]);

  const isDirty = form.formState.isDirty || startInput !== initialStart || endInput !== initialEnd;

  const save = async (values: WorkoutFormValues) => {
    if (!start) {
      toast({ title: t('Błąd'), description: t('Podaj początek treningu.'), variant: 'destructive' });
      return;
    }
    if (!end || end <= start) {
      toast({ title: t('Błąd'), description: t('Koniec treningu musi być późniejszy niż jego początek.'), variant: 'destructive' });
      return;
    }
    try {
      await updateDoc('workoutLogs', log.id, {
        workoutName: values.name,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
        duration: differenceInMinutes(end, start),
        exercises: toLogExerciseSeries(values.exerciseSeries, exercises),
      });
      toast({ title: t('Sukces'), description: t('Trening został zaktualizowany.') });
      onDone();
    } catch (error) {
      console.error(error);
      toast({ title: t('Błąd'), description: t('Nie udało się zaktualizować treningu.'), variant: 'destructive' });
    }
  };

  if (!isReady || exercisesLoading) return <WorkoutEditorSkeleton />;

  const startError = start ? undefined : t('Podaj początek treningu.');
  const endError = !end
    ? t('Podaj koniec treningu.')
    : start && end <= start
      ? t('Koniec musi być później niż początek.')
      : undefined;

  return (
    <>
      <WorkoutEditorForm
        form={form}
        exercises={exercises}
        onExerciseSelected={rememberExercise}
        onSubmit={save}
        submitLabel={t('Zapisz zmiany')}
        isSaving={isSaving}
        log
        detailsExtra={
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormFieldWithValidation label={t('Początek')} error={startError} required>
                <Input type="datetime-local" value={startInput} onChange={event => setStartInput(event.target.value)} />
              </FormFieldWithValidation>
              <FormFieldWithValidation label={t('Koniec')} error={endError} required>
                <Input type="datetime-local" value={endInput} onChange={event => setEndInput(event.target.value)} />
              </FormFieldWithValidation>
            </div>
            <p className="text-sm tabular-nums text-muted-foreground">
              {minutes !== null ? t('Czas trwania: {minutes} min', { minutes }) : t('Czas trwania: —')}
            </p>
          </div>
        }
        secondaryAction={
          <Button type="button" variant="ghost" className="w-full" onClick={() => (isDirty ? setConfirmDiscard(true) : onDone())}>
            {t('Anuluj')}
          </Button>
        }
      />

      <ConfirmDialog
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title={t('Odrzucić zmiany?')}
        description={t('Zmiany w tym treningu nie zostaną zapisane.')}
        confirmLabel={t('Odrzuć zmiany')}
        onConfirm={onDone}
      />
    </>
  );
}
