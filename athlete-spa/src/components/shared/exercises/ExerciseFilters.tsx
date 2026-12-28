'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Chip, ChipRow } from '@/components/ui/filter-chips';
import { SearchField } from '@/components/ui/search-field';
import { ArrowUpDown, SlidersHorizontal, X } from 'lucide-react';
import {
  EMPTY_EXERCISE_FILTERS,
  ExerciseLibraryFilters,
  ExerciseSort,
  countExtraFilters,
  hasActiveExerciseFilters,
  toggleFilterPick,
} from '@/hooks/useExerciseLibrary';
import { SETUP_GROUPS, SETUP_SUGGESTIONS } from './setup';
import { ExerciseFiltersProps } from './types';
import { plural, t, tv } from '@/i18n';

const TYPE_OPTIONS = [
  { value: 'weight', label: t('Na ciężar') },
  { value: 'reps', label: t('Na powtórzenia') },
  { value: 'duration', label: t('Na czas') },
];

const SORT_OPTIONS: { value: ExerciseSort; label: string; shortLabel: string }[] = [
  { value: 'popularity', label: t('Najpopularniejsze'), shortLabel: t('Popularne') },
  { value: 'name', label: t('Nazwa (A–Z)'), shortLabel: t('A–Z') },
  { value: 'updatedAt', label: t('Ostatnio edytowane'), shortLabel: t('Ostatnie') },
];

const toOptions = (values: string[]) => values.map((value) => ({ value, label: tv(value) }));

type MultiFilterKey = 'category' | 'type' | 'equipment';

type SheetGroup = {
  key: MultiFilterKey;
  label: string;
  anyLabel: string;
  options: { value: string; label: string }[];
};

const SHEET_GROUPS: SheetGroup[] = [
  {
    key: 'category',
    label: tv(SETUP_GROUPS.category),
    anyLabel: t('Dowolna kategoria'),
    options: toOptions(SETUP_SUGGESTIONS.category),
  },
  {
    key: 'type',
    label: t('Typ ćwiczenia'),
    anyLabel: t('Dowolny typ'),
    options: TYPE_OPTIONS,
  },
  {
    key: 'equipment',
    label: tv(SETUP_GROUPS.equipment),
    anyLabel: t('Dowolny sprzęt'),
    options: toOptions(SETUP_SUGGESTIONS.equipment),
  },
];

export function ExerciseFilters({
  filters,
  onChange,
  muscleGroupOptions,
  resultCount,
  countInPlaceholder = false,
  sort,
  onSortChange,
  trailing,
}: ExerciseFiltersProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const extraCount = countExtraFilters(filters);
  const narrowed = hasActiveExerciseFilters(filters);
  const hasSearch = filters.search.length > 0;
  const showCount = narrowed && resultCount !== undefined && (hasSearch || !countInPlaceholder);

  const set = (patch: Partial<ExerciseLibraryFilters>) => onChange({ ...filters, ...patch });

  const activeMultiChips = SHEET_GROUPS.flatMap(({ key, options }) =>
    filters[key].map((value) => ({
      key,
      value,
      label: options.find((o) => o.value === value)?.label ?? tv(value),
    }))
  );

  const currentSortMeta = SORT_OPTIONS.find((opt) => opt.value === sort);

  return (
    <div className="flex w-full flex-col gap-2.5">
      {/* Pasek wyszukiwania (z licznikiem wyników i przyciskiem wyczyść) + opcjonalny przełącznik widoku */}
      <div className="flex items-center gap-2">
        <SearchField
          className="min-w-0 flex-1"
          value={filters.search}
          onChange={(search) => set({ search })}
          aria-label={t('Szukaj ćwiczeń…')}
          placeholder={
            countInPlaceholder && resultCount !== undefined
              ? t('Szukaj ({count})…', { count: resultCount })
              : t('Szukaj ćwiczeń…')
          }
          trailing={
            showCount && (
              <span
                role="status"
                aria-label={plural(resultCount, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}
                className="pointer-events-none select-none px-2 text-xs font-semibold tabular-nums text-muted-foreground"
              >
                {resultCount}
              </span>
            )
          }
        />
        {trailing}
      </div>

      {/* Jedna przewijana linia chipów jak w openGym: Filtry -> Sortowanie -> aktywne filtry -> partie mięśniowe */}
      <ChipRow label={t('Filtry')}>
        <Chip
          icon={SlidersHorizontal}
          active={extraCount > 0 || undefined}
          count={extraCount || undefined}
          onClick={() => setSheetOpen(true)}
          aria-haspopup="dialog"
          aria-label={extraCount > 0 ? t('Filtry (aktywne: {count})', { count: extraCount }) : t('Filtry')}
        >
          {t('Filtry')}
        </Chip>

        {sort && onSortChange && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Chip icon={ArrowUpDown} active={sort !== 'popularity' || undefined} aria-label={t('Sortuj')}>
                {sort === 'popularity' ? t('Sortuj') : currentSortMeta?.shortLabel}
              </Chip>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuRadioGroup value={sort} onValueChange={(val) => onSortChange(val as ExerciseSort)}>
                {SORT_OPTIONS.map((opt) => (
                  <DropdownMenuRadioItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {activeMultiChips.map(({ key, value, label }) => (
          <Chip
            key={`${key}:${value}`}
            active
            onClick={() => set({ [key]: filters[key].filter((item) => item !== value) })}
          >
            {label}
            <X className="h-3.5 w-3.5 opacity-70" />
          </Chip>
        ))}

        {muscleGroupOptions.map((option) => {
          const active = filters.muscleGroup === option.value;
          return (
            <Chip
              key={option.value}
              active={active}
              revealWhenActive
              onClick={() => set({ muscleGroup: active ? 'all' : option.value })}
            >
              {option.label}
              {active && <X className="h-3.5 w-3.5 opacity-70" />}
            </Chip>
          );
        })}
      </ChipRow>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent
          side="bottom"
          className="mx-auto flex max-h-[85vh] w-full max-w-lg flex-col gap-0 rounded-t-3xl px-0 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-5"
        >
          <SheetHeader className="mb-2 px-5 text-left">
            <SheetTitle className="font-headline text-xl">{t('Filtry')}</SheetTitle>
            <SheetDescription>{t('Zawęź bibliotekę po kategorii, typie i sprzęcie.')}</SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-3">
            {SHEET_GROUPS.map(({ key, label, anyLabel, options }) => {
              const selected = filters[key];
              return (
                <section key={key} className="space-y-2">
                  <h3 className="eyebrow">{label}</h3>
                  <ChipRow wrap label={label}>
                    <Chip active={selected.length === 0} onClick={() => set({ [key]: [] })}>
                      {anyLabel}
                    </Chip>
                    {options.map((option) => (
                      <Chip
                        key={option.value}
                        active={selected.includes(option.value)}
                        onClick={() => set({ [key]: toggleFilterPick(selected, option.value) })}
                      >
                        {option.label}
                      </Chip>
                    ))}
                  </ChipRow>
                </section>
              );
            })}
          </div>

          <div className="flex gap-2 border-t px-5 pt-4">
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1"
              disabled={extraCount === 0}
              onClick={() =>
                set({
                  type: EMPTY_EXERCISE_FILTERS.type,
                  equipment: EMPTY_EXERCISE_FILTERS.equipment,
                  category: EMPTY_EXERCISE_FILTERS.category,
                })
              }
            >
              {t('Wyczyść filtry')}
            </Button>
            <Button type="button" className="h-11 flex-[2]" onClick={() => setSheetOpen(false)}>
              {resultCount === undefined
                ? t('Gotowe')
                : t('Pokaż {exercises}', { exercises: plural(resultCount, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń') })}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
