import { useState, type ComponentProps, type ReactNode } from 'react';
import { useFieldArray } from 'react-hook-form';
import { ArrowDown, ArrowUp, ChevronDown, Copy, Flame, MoreVertical, NotebookPen, Plus, Search, Trash2 } from '@/components/icons';
import { AnimatePresence, listItemMotion, motion } from '@/components/motion';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented';
import { AddExerciseSheet } from '@/components/workout/AddExerciseSheet';
import { FormFieldWithValidation } from '@/components/workout/FormFieldWithValidation';
import { SetActionsSheet, SetNumberMark } from '@/components/workout/SetActionsSheet';
import { useToast } from '@/hooks/use-toast';
import { describeSet, dropSetFrom } from '@/lib/set-actions';
import { SET_TEMPLATES, type SetTemplate } from '@/lib/set-templates';
import { getSetTypeConfig, type ExerciseType } from '@/lib/set-type-config';
import { SetType, type Exercise } from '@/lib/types';
import { cn } from '@/lib/utils';
import { plural, t } from '@/i18n';
import type { SetFormValues, WorkoutForm } from './schema';
import { Disclosure } from '@/components/ui/disclosure';
import { rpeToRir } from '@/components/workout/RirPicker';

type WeightUnit = 'kg' | 'rpe';

const WEIGHT_UNITS = [
  { value: 'kg', label: 'KG' },
  { value: 'rpe', label: 'RIR' },
] as const;

/** Shared by the labels row and every set row: number, type, then the values. */
const SET_GRID = {
  weight: 'grid grid-cols-[1.5rem_2.75rem_1fr_1fr_1fr] items-center gap-1.5',
  other: 'grid grid-cols-[1.5rem_2.75rem_1fr_1fr] items-center gap-1.5',
};

export interface ConfirmRequest {
  title: string;
  description: string;
  onConfirm: () => void;
}

interface ExerciseSeriesItemProps {
  index: number;
  form: WorkoutForm;
  exercises: Exercise[];
  /** Position inside a superset (A1, A2), shown instead of the number. */
  supersetLabel: string | null;
  isFirst: boolean;
  isLast: boolean;
  isOpen: boolean;
  onToggle: () => void;
  onMove: (from: number, to: number) => void;
  onRemove: (index: number) => void;
  onExerciseSelected: (exercise: Exercise) => void;
  onConfirmRequest: (request: ConfirmRequest) => void;
}

/** One number of a set. The value is selected on focus, so typing replaces it. */
function SetInput({ className, ...props }: ComponentProps<typeof Input>) {
  return (
    <Input
      type="number"
      inputMode="numeric"
      placeholder="0"
      onFocus={event => event.currentTarget.select()}
      className={cn('h-11 rounded-lg px-1 text-center font-medium tabular-nums', className)}
      {...props}
    />
  );
}

/** One exercise of the edited workout: which one, its sets, tempo and a tip. */
export function ExerciseSeriesItem({
  index,
  form,
  exercises,
  supersetLabel,
  isFirst,
  isLast,
  isOpen,
  onToggle,
  onMove,
  onRemove,
  onExerciseSelected,
  onConfirmRequest,
}: ExerciseSeriesItemProps) {
  const { toast } = useToast();
  const path = `exerciseSeries.${index}` as const;
  const {
    fields: setFields,
    append: appendSet,
    insert: insertSet,
    remove: removeSet,
  } = useFieldArray({ control: form.control, name: `${path}.sets` });

  const exerciseId = form.watch(`${path}.exerciseId`);
  const exercise = exercises.find(item => item.id === exerciseId);
  const exerciseType: ExerciseType = exercise?.type || 'weight';
  const isWeighted = exerciseType === 'weight';

  const [weightUnit, setWeightUnit] = useState<WeightUnit>(() =>
    form.getValues(`${path}.sets.0.weightUnit`) === 'rpe' ? 'rpe' : 'kg'
  );
  const [notesOpen, setNotesOpen] = useState(() => Boolean(form.getValues(`${path}.tempo`) || form.getValues(`${path}.tip`)));

  const errors = form.formState.errors.exerciseSeries?.[index];
  const exerciseError = errors?.exerciseId?.message;
  const setsError =
    errors?.sets?.message ?? errors?.sets?.root?.message ?? (errors?.sets ? t('Sprawdź wartości serii.') : undefined);

  const changeWeightUnit = (unit: WeightUnit) => {
    setWeightUnit(unit);
    form.getValues(`${path}.sets`).forEach((_, setIndex) => {
      form.setValue(`${path}.sets.${setIndex}.weightUnit`, unit, { shouldDirty: true });
    });
  };

  // A new set starts from the previous one.
  const addSet = (type: SetType) => {
    const last = form.getValues(`${path}.sets`).at(-1);
    if (last) {
      appendSet({ ...last, type });
      return;
    }
    const load: Partial<SetFormValues> = weightUnit === 'kg' ? { weight: 0 } : { rpe: 7 };
    appendSet({ type, reps: 10, restTimeSeconds: 60, weightUnit, ...load });
  };

  const duplicateLastSet = () => {
    const last = form.getValues(`${path}.sets`).at(-1);
    if (last) appendSet({ ...last });
  };

  // From the menu of a set: the copy and the drop set land right after it.
  const copySet = (setIndex: number) => {
    const source = form.getValues(`${path}.sets.${setIndex}`);
    if (source) insertSet(setIndex + 1, { ...source, note: undefined });
  };

  const addDropSet = (setIndex: number) => {
    const source = form.getValues(`${path}.sets.${setIndex}`);
    if (source) insertSet(setIndex + 1, dropSetFrom(source));
  };

  const clearSets = () =>
    onConfirmRequest({
      title: t('Usunąć wszystkie serie?'),
      description: t('Wszystkie serie tego ćwiczenia zostaną usunięte.'),
      onConfirm: () => removeSet(),
    });

  const applyTemplate = (template: SetTemplate) => {
    removeSet();
    appendSet(
      template.sets.map(set => ({
        ...set,
        reps: set.reps ?? 0,
        weight: set.weight ?? 0,
        restTimeSeconds: set.restTimeSeconds ?? 60,
        duration: 0,
      }))
    );
    toast({ title: t('Szablon zastosowany'), description: t('Zastosowano szablon: {name}', { name: template.name }) });
  };

  const columns = [
    '#',
    t('Typ'),
    ...(isWeighted
      ? [weightUnit === 'kg' ? 'Kg' : 'RIR', t('Powt.')]
      : [exerciseType === 'reps' ? t('Powt.') : t('Czas (s)')]),
    t('Przerwa (s)'),
  ];
  const grid = isWeighted ? SET_GRID.weight : SET_GRID.other;

  return (
    <Collapsible
      open={isOpen}
      onOpenChange={onToggle}
      className={cn('overflow-hidden rounded-2xl bg-card', exerciseError && 'ring-1 ring-destructive/50')}
    >
      <div className="flex items-center gap-1 p-2 pl-4">
        <CollapsibleTrigger asChild>
          <button type="button" className="flex min-h-12 min-w-0 flex-1 items-center gap-3 text-left">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-foreground">
              {supersetLabel ?? index + 1}
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn('block truncate text-[15px] font-semibold', !exercise && 'text-muted-foreground')}>
                {exercise ? exercise.name : t('Wybierz ćwiczenie')}
              </span>
              <span className="block text-xs text-muted-foreground">{plural(setFields.length, 'seria', 'serie', 'serii')}</span>
            </span>
            <ChevronDown className={cn('h-5 w-5 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-180')} />
          </button>
        </CollapsibleTrigger>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={t('Opcje ćwiczenia')}>
              <MoreVertical />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem disabled={isFirst} onClick={() => onMove(index, index - 1)}>
              <ArrowUp className="h-4 w-4" /> {t('Przesuń w górę')}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={isLast} onClick={() => onMove(index, index + 1)}>
              <ArrowDown className="h-4 w-4" /> {t('Przesuń w dół')}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => onRemove(index)}>
              <Trash2 className="h-4 w-4" /> {t('Usuń ćwiczenie')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <CollapsibleContent className="space-y-4 p-4 pt-1">
        <div>
          <AddExerciseSheet
            onAddExercise={(newExerciseId, picked) => {
              if (picked) onExerciseSelected(picked);
              form.setValue(`${path}.exerciseId`, newExerciseId, { shouldValidate: true, shouldDirty: true });
            }}
            title={t('Zmień ćwiczenie')}
            trigger={
              <Button
                type="button"
                variant="secondary"
                className={cn('w-full justify-between font-normal', !exercise && 'text-muted-foreground')}
              >
                <span className="truncate">{exercise ? exercise.name : t('Wybierz ćwiczenie…')}</span>
                <Search className="opacity-60" />
              </Button>
            }
          />
          {exerciseError && <p className="mt-1.5 text-xs text-destructive">{exerciseError}</p>}
        </div>

        {exerciseId && isWeighted && (
          <div className="flex items-center justify-between gap-3">
            <span className="eyebrow">{t('Obciążenie')}</span>
            <SegmentedControl size="sm" label={t('Obciążenie')} options={WEIGHT_UNITS} value={weightUnit} onChange={changeWeightUnit} />
          </div>
        )}

        {exerciseId && (
          <div className="space-y-1.5">
            <div className={grid}>
              {columns.map(column => (
                <span key={column} className="text-center text-xs font-semibold text-muted-foreground">
                  {column}
                </span>
              ))}
            </div>

            <AnimatePresence initial={false}>
              {setFields.map((field, setIndex) => {
                const setPath = `${path}.sets.${setIndex}` as const;
                const values = form.watch(setPath);
                const type = values?.type || SetType.WorkingSet;
                const typeConfig = getSetTypeConfig(type);
                const TypeIcon = typeConfig.icon;
                const note = values?.note ?? '';
                const setMenu = (trigger: ReactNode) => (
                  <SetActionsSheet
                    setNumber={setIndex + 1}
                    subtitle={values ? describeSet(values, exerciseType, t('powt.')) : undefined}
                    type={type}
                    onTypeChange={value => form.setValue(`${setPath}.type`, value, { shouldDirty: true })}
                    onAddDropSet={isWeighted ? () => addDropSet(setIndex) : undefined}
                    onCopy={() => copySet(setIndex)}
                    note={note}
                    onNoteChange={value => form.setValue(`${setPath}.note`, value || undefined, { shouldDirty: true })}
                    restSeconds={Number(values?.restTimeSeconds) || 0}
                    onRestChange={seconds => form.setValue(`${setPath}.restTimeSeconds`, seconds, { shouldDirty: true })}
                    onDelete={() => removeSet(setIndex)}
                    canDelete={setFields.length > 1}
                    renderTrigger={trigger}
                  />
                );

                return (
                  <motion.div key={field.id} {...listItemMotion}>
                    <div className={grid}>
                      {setMenu(
                        <button
                          type="button"
                          aria-label={t('Seria {number}: {type}. Otwórz menu serii', { number: setIndex + 1, type: typeConfig.name })}
                          className="press grid h-11 place-items-center rounded-lg text-sm font-semibold tabular-nums text-muted-foreground active:bg-secondary"
                        >
                          <SetNumberMark type={SetType.WorkingSet} number={setIndex + 1} hasNote={Boolean(note.trim())} />
                        </button>
                      )}
                      {setMenu(
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label={t('Typ serii: {name}. Dotknij, aby otworzyć menu serii.', { name: typeConfig.name })}
                          className={cn('h-11 w-11 rounded-lg', typeConfig.bgColorClass, typeConfig.borderColorClass, typeConfig.colorClass)}
                        >
                          <TypeIcon />
                        </Button>
                      )}

                      {isWeighted && weightUnit === 'kg' && (
                        <SetInput inputMode="decimal" step="0.5" aria-label={t('Ciężar (kg)')} {...form.register(`${setPath}.weight`)} />
                      )}
                      {isWeighted && weightUnit === 'rpe' && (
                        <SetInput
                          inputMode="decimal"
                          step="0.5"
                          min="0"
                          max="9"
                          placeholder="3"
                          aria-label={t('RIR · zapas powtórzeń')}
                          // Stored as RPE, shown as reps in reserve like everywhere else.
                          value={form.watch(`${setPath}.rpe`) ? rpeToRir(Number(form.watch(`${setPath}.rpe`))) : ''}
                          onChange={event => {
                            const rir = event.target.value;
                            form.setValue(`${setPath}.rpe`, rir === '' ? undefined : 10 - Math.min(9, Math.max(0, Number(rir))), { shouldDirty: true, shouldValidate: true });
                          }}
                        />
                      )}
                      {exerciseType === 'duration' ? (
                        <SetInput aria-label={t('Czas (s)')} {...form.register(`${setPath}.duration`)} />
                      ) : (
                        <SetInput aria-label={t('Powt.')} {...form.register(`${setPath}.reps`)} />
                      )}
                      <SetInput placeholder="60" aria-label={t('Przerwa (s)')} {...form.register(`${setPath}.restTimeSeconds`)} />
                    </div>
                    {note.trim() && <p className="truncate pl-8 pt-0.5 text-xs italic text-muted-foreground">{note}</p>}
                  </motion.div>
                );
              })}
            </AnimatePresence>

            {setsError && <p className="text-xs text-destructive">{setsError}</p>}

            <div className="flex gap-1.5 pt-1">
              <Button type="button" variant="secondary" className="flex-1" onClick={() => addSet(SetType.WorkingSet)}>
                <Plus /> {t('Dodaj serię')}
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="secondary" size="icon" className="h-12 w-12" aria-label={t('Więcej opcji serii')}>
                    <MoreVertical />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuItem onClick={() => addSet(SetType.WarmUpSet)}>
                    <Flame className="h-4 w-4" /> {t('Dodaj rozgrzewkę')}
                  </DropdownMenuItem>
                  <DropdownMenuItem disabled={setFields.length === 0} onClick={duplicateLastSet}>
                    <Copy className="h-4 w-4" /> {t('Duplikuj ostatnią serię')}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-xs text-muted-foreground">{t('Szablony serii')}</DropdownMenuLabel>
                  {SET_TEMPLATES.map(template => (
                    <DropdownMenuItem key={template.id} onClick={() => applyTemplate(template)} className="flex-col items-start py-2">
                      <span className="font-medium">{template.name}</span>
                      <span className="text-xs text-muted-foreground">{template.description}</span>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    disabled={setFields.length === 0}
                    className="text-destructive focus:text-destructive"
                    onClick={clearSets}
                  >
                    <Trash2 className="h-4 w-4" /> {t('Usuń wszystkie serie')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        )}

        {exerciseId && (
          <Disclosure
            open={notesOpen}
            onOpenChange={setNotesOpen}
            label={<><NotebookPen /> {t('Tempo i wskazówka')}</>}
            contentClassName="space-y-4"
          >
              <FormFieldWithValidation label={t('Tempo (np. 3-0-1-0)')} error={errors?.tempo?.message}>
                <Input {...form.register(`${path}.tempo`)} placeholder="3-0-1-0" />
              </FormFieldWithValidation>
              <FormFieldWithValidation label={t('Wskazówka (Tip)')} error={errors?.tip?.message}>
                <Input {...form.register(`${path}.tip`)} placeholder={t('Wskazówki dla ćwiczącego…')} />
              </FormFieldWithValidation>
          </Disclosure>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
