'use client';

import { useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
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
import { cn } from '@/lib/utils';
import { ArrowUpDown, Search, SlidersHorizontal, X } from 'lucide-react';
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

function Chip({
  active,
  onClick,
  children,
  revealWhenActive = false,
  className,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  /** W przewijanym rzędzie: aktywny chip (np. wybrany z zewnątrz) ma być widoczny. */
  revealWhenActive?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (active && revealWhenActive) ref.current?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [active, revealWhenActive]);

  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-[transform,colors] press',
        active
          ? 'border-foreground/20 bg-secondary text-foreground font-semibold'
          : 'border-border bg-card text-muted-foreground hover:border-foreground/20 hover:text-foreground',
        className,
      )}
    >
      {children}
    </button>
  );
}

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
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            inputMode="search"
            aria-label={t('Szukaj ćwiczeń…')}
            placeholder={
              countInPlaceholder && resultCount !== undefined
                ? t('Szukaj ({count})…', { count: resultCount })
                : t('Szukaj ćwiczeń…')
            }
            className={cn(
              'h-11 rounded-full bg-card pl-10',
              showCount && hasSearch ? 'pr-24' : showCount ? 'pr-16' : hasSearch ? 'pr-10' : 'pr-4',
            )}
            value={filters.search}
            onChange={(e) => set({ search: e.target.value })}
          />
          {showCount && (
            <span
              role="status"
              aria-label={plural(resultCount, 'ćwiczenie', 'ćwiczenia', 'ćwiczeń')}
              className={cn(
                'pointer-events-none absolute top-1/2 -translate-y-1/2 select-none rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground',
                hasSearch ? 'right-10' : 'right-2.5',
              )}
            >
              {resultCount}
            </span>
          )}
          {hasSearch && (
            <button
              type="button"
              onClick={() => set({ search: '' })}
              className="press absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
              <span className="sr-only">{t('Wyczyść wyszukiwanie')}</span>
            </button>
          )}
        </div>
        {trailing}
      </div>

      {/* Jedna przewijana linia chipów jak w openGym: Filtry -> Sortowanie -> aktywne filtry -> partie mięśniowe */}
      <div className="no-scrollbar -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-haspopup="dialog"
          aria-label={extraCount > 0 ? t('Filtry (aktywne: {count})', { count: extraCount }) : t('Filtry')}
          className={cn(
            'inline-flex h-8 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-[transform,colors] press',
            extraCount > 0
              ? 'border-foreground/20 bg-secondary font-semibold text-foreground'
              : 'border-border bg-card text-foreground hover:border-foreground/20',
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={2.2} />
          {t('Filtry')}
          {extraCount > 0 && (
            <span className="inline-grid h-[18px] min-w-[18px] place-items-center rounded-full bg-foreground px-1 text-[11px] font-semibold tabular-nums text-background">
              {extraCount}
            </span>
          )}
        </button>

        {sort && onSortChange && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label={t('Sortuj')}
                className={cn(
                  'inline-flex h-8 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-[transform,colors] press',
                  sort !== 'popularity'
                    ? 'border-foreground/20 bg-secondary font-semibold text-foreground'
                    : 'border-border bg-card text-muted-foreground hover:border-foreground/20 hover:text-foreground',
                )}
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                {sort === 'popularity' ? t('Sortuj') : currentSortMeta?.shortLabel}
              </button>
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
            <X className="h-3.5 w-3.5 text-muted-foreground" />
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
              {active && <X className="h-3.5 w-3.5 text-muted-foreground" />}
            </Chip>
          );
        })}
      </div>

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
                  <h3 className="text-xs font-semibold text-muted-foreground">{label}</h3>
                  <div className="flex flex-wrap gap-2">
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
                  </div>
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
