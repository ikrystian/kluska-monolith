'use client';

import { useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import { Check, ChevronsUpDown, GitBranch, Loader2, Plus, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { FormDescription, FormLabel } from '@/components/ui/form';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { EMPTY_EXERCISE_FILTERS, buildExerciseFilter } from '@/hooks/useExerciseLibrary';
import { useDoc } from '@/lib/db-hooks';
import type { Exercise } from '@/lib/types';
import { cn } from '@/lib/utils';

const PICKER_LIMIT = 20;
const PICKER_SORT = JSON.stringify({ popularity: -1, name: 1, _id: 1 });

function useDebounced<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

async function exercisesFetcher(url: string): Promise<Exercise[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch exercises: ${res.statusText}`);
  const payload = (await res.json()) as { data?: Exercise[] };
  return payload.data ?? [];
}

function useExerciseSearch(
  search: string,
  enabled: boolean,
  extraConds: Record<string, unknown>[],
  extraParams: Record<string, string> = {}
) {
  const debounced = useDebounced(search.trim());
  const query = useMemo(() => {
    const conds: Record<string, unknown>[] = [...extraConds];
    if (debounced) {
      conds.push(buildExerciseFilter({ ...EMPTY_EXERCISE_FILTERS, search: debounced }));
    }
    return conds.length === 1 ? conds[0] : conds.length > 1 ? { $and: conds } : {};
  }, [debounced, extraConds]);

  const url = useMemo(() => {
    if (!enabled) return null;
    const qs = new URLSearchParams({
      query: JSON.stringify(query),
      sort: PICKER_SORT,
      limit: String(PICKER_LIMIT),
      ...extraParams,
    });
    return `/api/db/exercises?${qs.toString()}`;
  }, [enabled, query, extraParams]);

  const { data, isLoading } = useSWR<Exercise[]>(url, exercisesFetcher, { keepPreviousData: true });
  return { options: data ?? [], isLoading };
}

function exerciseMusclesLabel(exercise: Pick<Exercise, 'mainMuscleGroups' | 'muscleGroup'>): string {
  const names = exercise.mainMuscleGroups?.map((mg) => mg.name).filter(Boolean);
  if (names?.length) return names.join(', ');
  return exercise.muscleGroup || 'Ogólnorozwojowe';
}

interface MainExercisePickerProps {
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  excludeId?: string;
  disabled?: boolean;
  disabledReason?: string;
}

/** Wybór ćwiczenia głównego, pod które podpięte jest bieżące ćwiczenie jako wariant. */
function MainExercisePicker({ value, onChange, excludeId, disabled, disabledReason }: MainExercisePickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const { data: selectedExercise } = useDoc<Exercise>('exercises', value || null);
  const extraConds = useMemo(() => {
    const conds: Record<string, unknown>[] = [{ variantOf: { $in: [null, ''] } }];
    if (excludeId) conds.push({ _id: { $ne: excludeId } });
    return conds;
  }, [excludeId]);
  const { options, isLoading } = useExerciseSearch(search, open && !disabled, extraConds);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="outline"
              role="combobox"
              aria-expanded={open}
              disabled={disabled}
              className="h-auto min-h-9 w-full justify-between gap-2 whitespace-normal text-left font-normal"
            >
              <span className={cn('min-w-0 flex-1 truncate', !value && 'text-muted-foreground')}>
                {value
                  ? selectedExercise
                    ? `${selectedExercise.name} (${exerciseMusclesLabel(selectedExercise)})`
                    : 'Ładowanie…'
                  : 'Brak — to jest ćwiczenie główne'}
              </span>
              <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-72 p-0" align="start">
            <Command shouldFilter={false}>
              <CommandInput value={search} onValueChange={setSearch} placeholder="Szukaj ćwiczenia głównego…" />
              <CommandList onWheel={(e) => e.stopPropagation()}>
                {isLoading && (
                  <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Szukam…
                  </div>
                )}
                {!isLoading && options.length === 0 && <CommandEmpty>Brak pasujących ćwiczeń głównych.</CommandEmpty>}
                <CommandGroup>
                  {options.map((option) => (
                    <CommandItem
                      key={option.id}
                      value={option.id}
                      onSelect={() => {
                        onChange(value === option.id ? null : option.id);
                        setOpen(false);
                      }}
                    >
                      <Check className={cn('mr-2 h-4 w-4 shrink-0', value === option.id ? 'opacity-100' : 'opacity-0')} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{option.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{exerciseMusclesLabel(option)}</p>
                      </div>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>

        {value && !disabled && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0"
            onClick={() => onChange(null)}
            title="Odłącz od ćwiczenia głównego"
            aria-label="Odłącz od ćwiczenia głównego"
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {disabledReason && <p className="text-xs text-muted-foreground">{disabledReason}</p>}
    </div>
  );
}

interface ChildVariantsPickerProps {
  exerciseId?: string;
  selectedVariants: Exercise[];
  isLoadingInitial: boolean;
  onAdd: (variant: Exercise) => void;
  onRemove: (variantId: string) => void;
  disabled?: boolean;
}

/** Lista i wybór ćwiczeń podpiętych jako warianty do bieżącego ćwiczenia głównego. */
function ChildVariantsPicker({
  exerciseId,
  selectedVariants,
  isLoadingInitial,
  onAdd,
  onRemove,
  disabled,
}: ChildVariantsPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const excludedIds = useMemo(() => {
    const ids = selectedVariants.map((v) => v.id);
    if (exerciseId) ids.push(exerciseId);
    return ids;
  }, [exerciseId, selectedVariants]);

  const extraConds = useMemo(
    () => (excludedIds.length ? [{ _id: { $nin: excludedIds } }] : []),
    [excludedIds]
  );
  const variantCountParams = useMemo(() => ({ variantCounts: '1' }), []);
  const { options, isLoading } = useExerciseSearch(search, open && !disabled, extraConds, variantCountParams);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <FormLabel className="text-xs font-medium text-muted-foreground">
          Warianty tego ćwiczenia ({selectedVariants.length})
        </FormLabel>
      </div>

      {isLoadingInitial ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Ładowanie przypisanych wariantów…
        </div>
      ) : selectedVariants.length > 0 ? (
        <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
          {selectedVariants.map((variant) => (
            <div
              key={variant.id}
              className="flex items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-1.5 text-sm"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{variant.name}</p>
                <p className="truncate text-xs text-muted-foreground">{exerciseMusclesLabel(variant)}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                disabled={disabled}
                onClick={() => onRemove(variant.id)}
                title="Odłącz wariant"
                aria-label={`Odłącz wariant ${variant.name}`}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">Brak przypisanych wariantów.</p>
      )}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="sm" className="w-full justify-start gap-2" disabled={disabled}>
            <Plus className="h-3.5 w-3.5" />
            Przypisz ćwiczenie jako wariant…
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-72 p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput value={search} onValueChange={setSearch} placeholder="Szukaj ćwiczenia do podpięcia…" />
            <CommandList onWheel={(e) => e.stopPropagation()}>
              {isLoading && (
                <div className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Szukam…
                </div>
              )}
              {!isLoading && options.length === 0 && <CommandEmpty>Brak pasujących ćwiczeń.</CommandEmpty>}
              <CommandGroup>
                {options.map((option) => {
                  const hasOwnVariants = (option.variantCount ?? 0) > 0;
                  return (
                    <CommandItem
                      key={option.id}
                      value={option.id}
                      disabled={hasOwnVariants}
                      onSelect={() => {
                        if (hasOwnVariants) return;
                        onAdd(option);
                        setOpen(false);
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm">{option.name}</span>
                          {hasOwnVariants && (
                            <Badge variant="secondary" className="shrink-0 text-[10px]">
                              Ma warianty ({option.variantCount})
                            </Badge>
                          )}
                          {!hasOwnVariants && option.variantOf && (
                            <Badge variant="outline" className="shrink-0 text-[10px]">
                              Inny wariant
                            </Badge>
                          )}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">{exerciseMusclesLabel(option)}</p>
                      </div>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

interface ExerciseVariantRelationsSectionProps {
  exerciseId?: string;
  variantOf: string | null | undefined;
  onVariantOfChange: (next: string | null) => void;
  selectedVariants: Exercise[];
  isLoadingVariants: boolean;
  onAddVariant: (variant: Exercise) => void;
  onRemoveVariant: (variantId: string) => void;
  disabled?: boolean;
}

/**
 * Sekcja formularza ćwiczenia łącząca warianty z ćwiczeniem głównym:
 * pozwala ustawić ćwiczenie główne (`variantOf`) albo — dla ćwiczenia głównego —
 * zarządzać listą podpiętych pod nie wariantów.
 */
export function ExerciseVariantRelationsSection({
  exerciseId,
  variantOf,
  onVariantOfChange,
  selectedVariants,
  isLoadingVariants,
  onAddVariant,
  onRemoveVariant,
  disabled,
}: ExerciseVariantRelationsSectionProps) {
  const hasChildVariants = selectedVariants.length > 0;

  return (
    <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
      <div className="space-y-1">
        <div className="flex items-center gap-1.5">
          <GitBranch className="h-4 w-4 text-muted-foreground" />
          <FormLabel>Powiązanie z wariantami</FormLabel>
        </div>
        <FormDescription className="text-xs">
          Powiąż to ćwiczenie jako wariant ćwiczenia głównego albo przypisz mu warianty podrzędne.
        </FormDescription>
      </div>

      <div className="space-y-1.5">
        <FormLabel className="text-xs font-medium text-muted-foreground">Ćwiczenie główne (jeśli to wariant)</FormLabel>
        <MainExercisePicker
          value={variantOf}
          onChange={onVariantOfChange}
          excludeId={exerciseId}
          disabled={disabled || hasChildVariants}
          disabledReason={
            hasChildVariants
              ? 'Odłącz przypisane warianty poniżej, aby ustawić to ćwiczenie jako wariant innego.'
              : undefined
          }
        />
      </div>

      {!variantOf && (
        <div className="border-t pt-2.5">
          <ChildVariantsPicker
            exerciseId={exerciseId}
            selectedVariants={selectedVariants}
            isLoadingInitial={isLoadingVariants}
            onAdd={onAddVariant}
            onRemove={onRemoveVariant}
            disabled={disabled}
          />
        </div>
      )}
    </div>
  );
}
