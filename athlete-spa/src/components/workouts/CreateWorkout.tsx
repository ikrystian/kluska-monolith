import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { UnsavedChangesDialog } from '@/components/workout/UnsavedChangesDialog';
import { useToast } from '@/hooks/use-toast';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';
import { useWorkoutDraft } from '@/hooks/useWorkoutDraft';
import { useCreateDoc, useUser } from '@/lib/db-hooks';
import { dateLocale, t } from '@/i18n';
import { EMPTY_WORKOUT, toExerciseSeries, type WorkoutFormValues } from './editor/schema';
import { useWorkoutForm } from './editor/useWorkoutForm';
import { WorkoutEditorForm, WorkoutEditorSkeleton } from './editor/WorkoutEditorForm';

/** New workout: the shared editor plus a draft kept on the device while it is being written. */
export function CreateWorkout({ redirectPath }: { redirectPath: string }) {
  const { user } = useUser();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { createDoc, isLoading: isSaving } = useCreateDoc();
  const { form, exercises, exercisesLoading, rememberExercise } = useWorkoutForm();
  const { draft, lastAutoSave, saveToLocal, clearDraft } = useWorkoutDraft<WorkoutFormValues>('create-workout-draft');
  const [discardOpen, setDiscardOpen] = useState(false);

  useUnsavedChanges(form.formState.isDirty);

  useEffect(() => {
    if (draft && !form.formState.isDirty) {
      form.reset(draft.data);
      toast({ title: t('Przywrócono szkic'), description: t('Twoja ostatnia praca została przywrócona.') });
    }
  }, [draft, form, toast]);

  // Only once something was actually changed, so opening the screen never
  // overwrites a stored draft before it gets restored.
  useEffect(() => {
    const subscription = form.watch(values => {
      if (form.formState.isDirty) saveToLocal(values as WorkoutFormValues);
    });
    return () => subscription.unsubscribe();
  }, [form, saveToLocal]);

  const save = async (values: WorkoutFormValues, status: 'draft' | 'published') => {
    if (!user) return;
    try {
      await createDoc('workouts', {
        name: values.name,
        imageUrl: values.imageUrl,
        level: values.level,
        durationMinutes: values.durationMinutes,
        exerciseSeries: toExerciseSeries(values.exerciseSeries, exercises),
        ownerId: user.uid,
        description: values.description,
        status,
      });
      if (status === 'published') {
        clearDraft();
        toast({ title: t('Sukces'), description: t('Trening został opublikowany.') });
        navigate(redirectPath);
      } else {
        toast({ title: t('Zapisano szkic'), description: t('Trening został zapisany jako szkic.') });
      }
    } catch (error) {
      console.error(error);
      toast({ title: t('Błąd'), description: t('Nie udało się zapisać treningu.'), variant: 'destructive' });
    }
  };

  const saveAsDraft = async () => {
    await save(form.getValues(), 'draft');
    setDiscardOpen(false);
  };

  const discardDraft = () => {
    clearDraft();
    form.reset(EMPTY_WORKOUT);
    toast({ title: t('Szkic odrzucony'), description: t('Formularz został wyczyszczony.') });
    setDiscardOpen(false);
  };

  if (exercisesLoading) return <WorkoutEditorSkeleton />;

  const hasDraft = Boolean(draft || lastAutoSave);
  const DraftIcon = isSaving ? Loader2 : Save;

  return (
    <>
      <WorkoutEditorForm
        form={form}
        exercises={exercises}
        onExerciseSelected={rememberExercise}
        onSubmit={values => save(values, 'published')}
        submitLabel={t('Utwórz trening')}
        isSaving={isSaving}
        banner={
          hasDraft && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <DraftIcon className={isSaving ? 'h-3.5 w-3.5 shrink-0 animate-spin' : 'h-3.5 w-3.5 shrink-0'} />
              <span className="min-w-0 flex-1 truncate">
                {isSaving
                  ? t('Zapisywanie…')
                  : lastAutoSave
                    ? t('Autozapis {time}', { time: formatDistanceToNow(lastAutoSave, { addSuffix: true, locale: dateLocale() }) })
                    : t('Przywrócono szkic')}
              </span>
              <button
                type="button"
                onClick={() => setDiscardOpen(true)}
                className="press -my-2 shrink-0 py-2 font-semibold text-destructive active:opacity-70"
              >
                {t('Odrzuć szkic')}
              </button>
            </div>
          )
        }
        secondaryAction={
          <Button type="button" variant="outline" disabled={isSaving} onClick={saveAsDraft} className="w-full">
            <Save /> {t('Zapisz jako szkic')}
          </Button>
        }
      />
      <UnsavedChangesDialog
        open={discardOpen}
        onConfirm={discardDraft}
        onCancel={() => setDiscardOpen(false)}
        onSaveDraft={saveAsDraft}
      />
    </>
  );
}
