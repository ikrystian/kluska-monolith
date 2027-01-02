import { useState } from 'react';
import { useFieldArray, useForm, type UseFormReturn } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, Trash2 } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { ChipRow, Chip } from '@/components/ui/filter-chips';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { SectionHeader } from '@/components/ui/section';
import { SegmentedControl } from '@/components/ui/segmented';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { FormFieldWithValidation } from '@/components/workout/FormFieldWithValidation';
import { levelLabel } from '@/components/workouts/workout-format';
import { useCollection } from '@/lib/db-hooks';
import { TrainingLevel, type DayPlan, type TrainingPlan, type Workout } from '@/lib/types';
import { t, tc } from '@/i18n';

const REST = 'Rest Day';
const LEVELS = Object.values(TrainingLevel).map(level => ({ value: level, label: levelLabel(level) }));
const DAYS = [t('Poniedziałek'), t('Wtorek'), t('Środa'), t('Czwartek'), t('Piątek'), t('Sobota'), t('Niedziela')];
const emptyWeek = () => ({ days: Array<string>(7).fill(REST) });

const planSchema = z.object({
  name: z.string().min(1, t('Nazwa jest wymagana.')),
  level: z.nativeEnum(TrainingLevel, { error: t('Poziom jest wymagany.') }),
  description: z.string().optional(),
  stages: z
    .array(
      z.object({
        name: z.string().min(1, t('Nazwa etapu jest wymagana.')),
        // Workout ids, or `REST` for a day off.
        weeks: z.array(z.object({ days: z.array(z.string()).length(7) })).min(1, t('Przynajmniej jeden tydzień jest wymagany.')),
      })
    )
    .min(1, t('Przynajmniej jeden etap jest wymagany.')),
});

type PlanFormValues = z.infer<typeof planSchema>;

interface PlanFormProps {
  initialData?: TrainingPlan;
  onSubmit: (data: TrainingPlan) => Promise<void>;
}

/** The plan editor, built of the same parts as the workout editor: details, then stages with a workout for every day. */
export function PlanForm({ initialData, onSubmit }: PlanFormProps) {
  const { data: workouts } = useCollection<Workout>('workouts');
  const form = useForm<PlanFormValues>({
    resolver: zodResolver(planSchema),
    defaultValues: {
      name: initialData?.name || '',
      level: initialData?.level || TrainingLevel.Beginner,
      description: initialData?.description || '',
      stages: initialData?.stages?.map(stage => ({
        name: stage.name,
        weeks: stage.weeks.map(week => ({ days: week.days.map(day => (typeof day === 'string' ? day : day.id)) })),
      })) || [{ name: t('Etap {n}', { n: 1 }), weeks: [emptyWeek()] }],
    },
  });
  const { fields: stages, append, remove } = useFieldArray({ control: form.control, name: 'stages' });
  const { errors, isSubmitting } = form.formState;

  const submit = async (values: PlanFormValues) => {
    if (!workouts) return;
    const saved = (initialData?.stages ?? []).flatMap(stage => stage.weeks.flatMap(week => week.days)).filter((day): day is Workout => typeof day !== 'string');
    const known = [...workouts, ...saved];
    // The plan keeps whole workouts, so later changes to a template do not alter it.
    const withWorkouts = values.stages.map(stage => ({
      name: stage.name,
      weeks: stage.weeks.map(week => ({
        days: week.days.map(id => (id === REST ? REST : known.find(workout => workout.id === id) || REST)) as [
          DayPlan, DayPlan, DayPlan, DayPlan, DayPlan, DayPlan, DayPlan,
        ],
      })),
    }));
    await onSubmit({ ...initialData, name: values.name, level: values.level, description: values.description, stages: withWorkouts } as TrainingPlan);
  };

  return (
    <form onSubmit={form.handleSubmit(submit)} className="space-y-6">
      <section>
        <SectionHeader title={t('Szczegóły planu')} />
        <div className="space-y-4 rounded-2xl bg-card p-4">
          <FormFieldWithValidation label={t('Nazwa planu')} error={errors.name?.message} required>
            <Input {...form.register('name')} />
          </FormFieldWithValidation>
          <FormFieldWithValidation label={t('Poziom')} error={errors.level?.message} required>
            <SegmentedControl
              label={t('Poziom')}
              options={LEVELS}
              value={form.watch('level')}
              onChange={level => form.setValue('level', level, { shouldValidate: true, shouldDirty: true })}
            />
          </FormFieldWithValidation>
          <FormFieldWithValidation label={t('Opis')} error={errors.description?.message}>
            <Textarea {...form.register('description')} />
          </FormFieldWithValidation>
        </div>
      </section>

      <section>
        <SectionHeader title={t('Etapy')} count={stages.length} />
        <div className="space-y-3">
          {stages.map((stage, index) => (
            <StageFields key={stage.id} form={form} index={index} workouts={workouts ?? []} onRemove={stages.length > 1 ? () => remove(index) : undefined} />
          ))}
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => append({ name: t('Etap {n}', { n: stages.length + 1 }), weeks: [emptyWeek()] })}
          >
            <Plus /> {t('Dodaj etap')}
          </Button>
        </div>
      </section>

      <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
        {t('Zapisz plan')}
      </Button>
    </form>
  );
}

function StageFields({ form, index, workouts, onRemove }: { form: UseFormReturn<PlanFormValues>; index: number; workouts: Workout[]; onRemove?: () => void }) {
  const { fields: weeks, append, remove } = useFieldArray({ control: form.control, name: `stages.${index}.weeks` });
  const [openWeek, setOpenWeek] = useState(0);
  const week = Math.min(openWeek, weeks.length - 1);

  return (
    <div className="space-y-4 rounded-2xl bg-card p-4">
      <div className="flex items-end gap-2">
        <FormFieldWithValidation
          label={t('Nazwa etapu')}
          error={form.formState.errors.stages?.[index]?.name?.message}
          required
          className="min-w-0 flex-1"
        >
          <Input {...form.register(`stages.${index}.name`)} />
        </FormFieldWithValidation>
        {onRemove && (
          <ConfirmDialog
            trigger={
              <Button type="button" variant="ghost" size="icon" className="text-destructive" aria-label={t('Usuń etap')}>
                <Trash2 />
              </Button>
            }
            title={t('Usunąć etap?')}
            description={t('Znikną wszystkie jego tygodnie.')}
            confirmLabel={t('Usuń')}
            onConfirm={onRemove}
          />
        )}
      </div>

      <ChipRow label={t('Tygodnie')}>
        {weeks.map((field, i) => (
          <Chip key={field.id} active={i === week} onClick={() => setOpenWeek(i)}>
            {t('Tydzień {n}', { n: i + 1 })}
          </Chip>
        ))}
        <Chip
          active={false}
          icon={Plus}
          onClick={() => {
            append(emptyWeek());
            setOpenWeek(weeks.length);
          }}
        >
          {t('Dodaj tydzień')}
        </Chip>
      </ChipRow>

      <div className="divide-y divide-border border-y border-border">
        {DAYS.map((day, dayIndex) => {
          const path = `stages.${index}.weeks.${week}.days.${dayIndex}` as const;
          return (
            <div key={`${weeks[week]?.id}-${dayIndex}`} className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-3 py-2">
              <span className="text-sm font-semibold">{day}</span>
              <Select value={form.watch(path)} onValueChange={value => form.setValue(path, value, { shouldDirty: true })}>
                <SelectTrigger aria-label={day}>
                  <SelectValue placeholder={t('Wybierz trening')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={REST}>{tc('dzień w planie', 'Odpoczynek')}</SelectItem>
                  {workouts.map(workout => (
                    <SelectItem key={workout.id} value={workout.id}>{workout.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          );
        })}
      </div>

      {weeks.length > 1 && (
        <ConfirmDialog
          trigger={
            <Button type="button" variant="ghost" size="sm" className="text-destructive">
              <Trash2 /> {t('Usuń tydzień {n}', { n: week + 1 })}
            </Button>
          }
          title={t('Usunąć tydzień?')}
          description={t('Zniknie jego rozkład treningów.')}
          confirmLabel={t('Usuń')}
          onConfirm={() => remove(week)}
        />
      )}
    </div>
  );
}
