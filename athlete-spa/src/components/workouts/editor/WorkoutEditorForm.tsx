import { useState, type ReactNode } from 'react';
import { useFieldArray, type FieldErrors } from 'react-hook-form';
import { ChevronDown, Dumbbell, Loader2, Plus, Timer } from 'lucide-react';
import { AnimatePresence, listItemMotion, motion } from '@/components/motion';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import { SegmentedControl } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { StatRow } from '@/components/ui/stat';
import { Textarea } from '@/components/ui/textarea';
import { AddExerciseSheet } from '@/components/workout/AddExerciseSheet';
import { FormFieldWithValidation } from '@/components/workout/FormFieldWithValidation';
import { SupersetLinkButton } from '@/components/workout/SupersetMarks';
import { useToast } from '@/hooks/use-toast';
import {
  isLinkedWithNext,
  orderWithMove,
  orderWithout,
  prepareSupersetsForOrder,
  supersetLabels,
  toggleSupersetInForm,
} from '@/lib/superset';
import { TrainingLevel, type Exercise } from '@/lib/types';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { levelLabel } from '../workout-format';
import { ExerciseSeriesItem, type ConfirmRequest } from './ExerciseSeriesItem';
import { firstSet, type WorkoutForm, type WorkoutFormValues } from './schema';

const LEVELS = Object.values(TrainingLevel).map(level => ({ value: level, label: levelLabel(level) }));

interface WorkoutEditorFormProps {
  form: WorkoutForm;
  /** Details of the exercises used in the workout. */
  exercises: Exercise[];
  onExerciseSelected: (exercise: Exercise) => void;
  onSubmit: (values: WorkoutFormValues) => Promise<void>;
  submitLabel: string;
  isSaving: boolean;
  /** Above the form: state of the draft. */
  banner?: ReactNode;
  /** Under the main button: other ways to save. */
  secondaryAction?: ReactNode;
  /** A finished workout log: no level, estimated length or description; `detailsExtra` goes under the name. */
  log?: boolean;
  detailsExtra?: ReactNode;
}

/** The workout editor: details, exercises with their sets, summary and save. Used for a new workout and an existing one. */
export function WorkoutEditorForm({
  form,
  exercises,
  onExerciseSelected,
  onSubmit,
  submitLabel,
  isSaving,
  banner,
  secondaryAction,
  log = false,
  detailsExtra,
}: WorkoutEditorFormProps) {
  const { toast } = useToast();
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

  const { fields, append, remove, move } = useFieldArray({ control: form.control, name: 'exerciseSeries' });
  const series = form.watch('exerciseSeries') ?? [];
  const labels = supersetLabels(series);
  const durationMinutes = form.watch('durationMinutes');
  const { errors } = form.formState;

  const addExercise = (exerciseId: string, picked?: Exercise) => {
    if (picked) onExerciseSelected(picked);
    const exercise = picked ?? exercises.find(item => item.id === exerciseId);
    append({ exerciseId, sets: [firstSet(exercise?.type)], tempo: '', tip: '' });
    setOpenIndex(fields.length);
  };

  const moveExercise = (from: number, to: number) => {
    prepareSupersetsForOrder(form, orderWithMove(fields.length, from, to));
    move(from, to);
  };

  const removeExercise = (index: number) =>
    setConfirm({
      title: t('Usunąć ćwiczenie?'),
      description: t('Stracisz wszystkie serie dodane do tego ćwiczenia.'),
      onConfirm: () => {
        prepareSupersetsForOrder(form, orderWithout(fields.length, index));
        remove(index);
        if (openIndex === index) setOpenIndex(null);
      },
    });

  // Open what holds the first error: on a small screen it would stay hidden in a closed card.
  const showErrors = (found: FieldErrors<WorkoutFormValues>) => {
    if (found.description || found.imageUrl) setExtrasOpen(true);
    const seriesErrors = found.exerciseSeries;
    if (Array.isArray(seriesErrors)) {
      const first = seriesErrors.findIndex(Boolean);
      if (first >= 0) setOpenIndex(first);
    }
    toast({
      title: t('Uzupełnij formularz'),
      description:
        seriesErrors?.message ?? seriesErrors?.root?.message ?? t('Popraw zaznaczone pola przed zapisaniem treningu.'),
      variant: 'destructive',
    });
  };

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit, showErrors)}
      onKeyDown={event => {
        // "Enter/Go" on a phone keyboard must not save a half-finished workout.
        if (event.key === 'Enter' && (event.target as HTMLElement).tagName === 'INPUT') event.preventDefault();
      }}
      className="page space-y-6"
    >
      {banner}

      <section data-tour="editor-details">
        <SectionHeader title={t('Szczegóły treningu')} />
        <div className="space-y-4 rounded-2xl bg-card p-4">
          <FormFieldWithValidation label={t('Nazwa treningu')} error={errors.name?.message} required>
            <Input {...form.register('name')} placeholder={t('np. Full Body A')} />
          </FormFieldWithValidation>

          {detailsExtra}

          {!log && (
            <>
              <FormFieldWithValidation label={t('Poziom')} error={errors.level?.message} required>
                <SegmentedControl
                  label={t('Poziom')}
                  options={LEVELS}
                  value={form.watch('level')}
                  onChange={level => form.setValue('level', level, { shouldValidate: true, shouldDirty: true })}
                />
              </FormFieldWithValidation>

              <div className="flex items-center gap-3">
                <Timer className="h-5 w-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold tabular-nums">≈ {durationMinutes} min</p>
                  <p className="text-xs text-muted-foreground">{t('Szacowany czas — liczony automatycznie z serii i przerw')}</p>
                </div>
              </div>

              <Collapsible open={extrasOpen} onOpenChange={setExtrasOpen}>
                <CollapsibleTrigger asChild>
                  <button type="button" className="press flex min-h-10 w-full items-center justify-between text-left text-sm text-muted-foreground">
                    {t('Opis i zdjęcie (opcjonalne)')}
                    <ChevronDown className={cn('h-4 w-4 transition-transform', extrasOpen && 'rotate-180')} />
                  </button>
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-4 pt-2">
                  <FormFieldWithValidation label={t('Opis')} error={errors.description?.message}>
                    <Textarea {...form.register('description')} placeholder={t('Krótki opis treningu...')} />
                  </FormFieldWithValidation>
                  <FormFieldWithValidation label={t('URL obrazka')} error={errors.imageUrl?.message}>
                    <Input {...form.register('imageUrl')} placeholder="https://..." inputMode="url" />
                  </FormFieldWithValidation>
                </CollapsibleContent>
              </Collapsible>
            </>
          )}
        </div>
      </section>

      <section data-tour="editor-exercises">
        <SectionHeader title={t('Ćwiczenia')} count={fields.length} />
        {fields.length === 0 ? (
          <EmptyState
            icon={Dumbbell}
            title={t('Brak ćwiczeń')}
            description={t('Dodaj pierwsze ćwiczenie, aby ułożyć trening.')}
            action={
              <AddExerciseSheet
                onAddExercise={addExercise}
                trigger={
                  <Button type="button">
                    <Plus /> {t('Dodaj ćwiczenie')}
                  </Button>
                }
              />
            }
          />
        ) : (
          <div className="space-y-3">
            <AnimatePresence initial={false}>
              {fields.map((field, index) => (
                <motion.div key={field.id} {...listItemMotion}>
                  <ExerciseSeriesItem
                    index={index}
                    form={form}
                    exercises={exercises}
                    supersetLabel={labels[index]}
                    isFirst={index === 0}
                    isLast={index === fields.length - 1}
                    isOpen={openIndex === index}
                    onToggle={() => setOpenIndex(openIndex === index ? null : index)}
                    onMove={moveExercise}
                    onRemove={removeExercise}
                    onExerciseSelected={onExerciseSelected}
                    onConfirmRequest={setConfirm}
                  />
                  {index < fields.length - 1 && (
                    <SupersetLinkButton
                      linked={isLinkedWithNext(series, index)}
                      onToggle={() => toggleSupersetInForm(form, index)}
                      className="mt-3"
                    />
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
            <AddExerciseSheet
              onAddExercise={addExercise}
              trigger={
                <Button type="button" variant="outline" className="w-full">
                  <Plus /> {t('Dodaj ćwiczenie')}
                </Button>
              }
            />
          </div>
        )}
      </section>

      <section data-tour="editor-save" className="space-y-4">
        <StatRow
          items={[
            { label: t('Ćwiczenia'), value: fields.length },
            { label: t('Serie'), value: series.reduce((sum, item) => sum + (item.sets?.length ?? 0), 0) },
            { label: t('Minut'), value: `≈${durationMinutes}` },
          ]}
        />
        <div className="space-y-2.5">
          <Button type="submit" size="lg" disabled={isSaving} className="w-full">
            {isSaving && <Loader2 className="animate-spin" />}
            {submitLabel}
          </Button>
          {secondaryAction}
        </div>
      </section>

      <ConfirmDialog
        open={!!confirm}
        onOpenChange={open => !open && setConfirm(null)}
        title={confirm?.title}
        description={confirm?.description}
        confirmLabel={t('Usuń')}
        onConfirm={() => {
          confirm?.onConfirm();
          setConfirm(null);
        }}
      />
    </form>
  );
}

export function WorkoutEditorSkeleton() {
  return (
    <div className="page space-y-6" aria-busy="true">
      <Skeleton className="h-72 rounded-2xl" />
      <Skeleton className="h-20 rounded-2xl" />
      <Skeleton className="h-20 rounded-2xl" />
    </div>
  );
}
