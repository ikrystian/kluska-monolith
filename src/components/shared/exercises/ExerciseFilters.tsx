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
import { ArrowUpDown, CircleCheck, CircleDashed, Eye, Search, SlidersHorizontal, X } from 'lucide-react';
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

const TYPE_OPTIONS = [
  { value: 'weight', label: 'Na ciężar' },
  { value: 'reps', label: 'Na powtórzenia' },
  { value: 'duration', label: 'Na czas' },
];

const SORT_OPTIONS: { value: ExerciseSort; label: string; shortLabel: string; usageOnly?: boolean }[] = [
  { value: 'popularity', label: 'Najpopularniejsze', shortLabel: 'Popularne' },
  { value: 'workoutUsage', label: 'Najczęściej w treningach', shortLabel: 'W treningach', usageOnly: true },
  { value: 'name', label: 'Nazwa (A–Z)', shortLabel: 'A–Z' },
  { value: 'updatedAt', label: 'Ostatnio edytowane', shortLabel: 'Ostatnie' },
];

const toOptions = (values: string[]) => values.map((value) => ({ value, label: value }));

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
    label: SETUP_GROUPS.category,
    anyLabel: 'Dowolna kategoria',
    options: toOptions(SETUP_SUGGESTIONS.category),
  },
  {
    key: 'type',
    label: 'Typ ćwiczenia',
    anyLabel: 'Dowolny typ',
    options: TYPE_OPTIONS,
  },
  {
    key: 'equipment',
    label: SETUP_GROUPS.equipment,
    anyLabel: 'Dowolny sprzęt',
    options: toOptions(SETUP_SUGGESTIONS.equipment),
  },
];

function ChipCount({ count, active }: { count: number; active: boolean }) {
  return (
    <span
      className={cn(
        'rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums leading-none',
        active ? 'bg-background/80 text-foreground' : 'bg-secondary text-muted-foreground',
      )}
    >
      {count}
    </span>
  );
}

function Chip({
  active,
  onClick,
  children,
  revealWhenActive = false,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  revealWhenActive?: boolean;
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
        'inline-flex h-8 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-[transform,colors] active:scale-[0.97]',
        active
          ? 'border-foreground/20 bg-secondary font-semibold text-foreground'
          : 'border-border bg-card text-muted-foreground hover:border-foreground/20 hover:text-foreground',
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
  nonVariantCount,
  nonVariantFacets,
  sort,
  onSortChange,
  showUsageSort = false,
  showStatusFilters = false,
}: ExerciseFiltersProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const extraCount = countExtraFilters(filters);
  const narrowed = hasActiveExerciseFilters(filters);
  const hasSearch = filters.search.length > 0;
  const showCount = narrowed && resultCount !== undefined;
  const hasDualCount = showCount && nonVariantCount !== undefined;

  const set = (patch: Partial<ExerciseLibraryFilters>) => onChange({ ...filters, ...patch });

  const activeMultiChips = SHEET_GROUPS.flatMap(({ key, options }) =>
    filters[key].map((value) => ({
      key,
      value,
      label: options.find((o) => o.value === value)?.label ?? value,
    }))
  );

  const visibleSortOptions = SORT_OPTIONS.filter((opt) => showUsageSort || !opt.usageOnly);
  const currentSortMeta = visibleSortOptions.find((opt) => opt.value === sort);

  return (
    <div className="flex w-full flex-col gap-2.5">
      {/* Pasek wyszukiwania (z licznikiem wyników i przyciskiem wyczyść) */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="text"
          inputMode="search"
          placeholder="Szukaj po nazwie, partii, sprzęcie…"
          className={cn(
            'h-10 rounded-full bg-card pl-10',
            hasDualCount && hasSearch
              ? 'pr-32'
              : hasDualCount
                ? 'pr-24'
                : showCount && hasSearch
                  ? 'pr-24'
                  : showCount
                    ? 'pr-16'
                    : hasSearch
                      ? 'pr-10'
                      : 'pr-4',
          )}
          value={filters.search}
          onChange={(e) => set({ search: e.target.value })}
        />
        {showCount && (
          <span
            role="status"
            title={
              nonVariantCount !== undefined
                ? `Znaleziono: ${resultCount} (niebędących wariantami: ${nonVariantCount})`
                : undefined
            }
            className={cn(
              'pointer-events-none absolute top-1/2 -translate-y-1/2 select-none rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground',
              hasSearch ? 'right-10' : 'right-2.5',
            )}
          >
            {nonVariantCount !== undefined ? `${resultCount} (${nonVariantCount})` : resultCount}
          </span>
        )}
        {hasSearch && (
          <button
            type="button"
            onClick={() => set({ search: '' })}
            className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
            <span className="sr-only">Wyczyść wyszukiwanie</span>
          </button>
        )}
      </div>

      {/* Jedna linia chipów jak w openGym: Filtry -> Sortowanie -> aktywne filtry -> partie mięśniowe */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-haspopup="dialog"
          aria-label={extraCount > 0 ? `Filtry (aktywne: ${extraCount})` : 'Filtry'}
          className={cn(
            'inline-flex h-8 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-[transform,colors] active:scale-[0.97]',
            extraCount > 0
              ? 'border-foreground/20 bg-secondary font-semibold text-foreground'
              : 'border-border bg-card text-foreground hover:border-foreground/20',
          )}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={2.2} />
          Filtry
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
                aria-label="Sortowanie"
                className={cn(
                  'inline-flex h-8 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-[transform,colors] active:scale-[0.97]',
                  sort !== 'popularity'
                    ? 'border-foreground/20 bg-secondary font-semibold text-foreground'
                    : 'border-border bg-card text-muted-foreground hover:border-foreground/20 hover:text-foreground',
                )}
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                {sort === 'popularity' ? 'Sortuj' : currentSortMeta?.shortLabel}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuRadioGroup value={sort} onValueChange={(val) => onSortChange(val as ExerciseSort)}>
                {visibleSortOptions.map((opt) => (
                  <DropdownMenuRadioItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {showStatusFilters && (
          <>
            <Chip active={Boolean(filters.onlyIncomplete)} onClick={() => set({ onlyIncomplete: !filters.onlyIncomplete, onlyComplete: false })}>
              <CircleDashed className="h-3.5 w-3.5" />
              <span>Niekompletne</span>
              {filters.onlyIncomplete && <X className="h-3.5 w-3.5 text-muted-foreground" />}
            </Chip>
            <Chip active={Boolean(filters.onlyComplete)} onClick={() => set({ onlyComplete: !filters.onlyComplete, onlyIncomplete: false })}>
              <CircleCheck className="h-3.5 w-3.5" />
              <span>Kompletne</span>
              {filters.onlyComplete && <X className="h-3.5 w-3.5 text-muted-foreground" />}
            </Chip>
            <Chip active={Boolean(filters.onlyPublished)} onClick={() => set({ onlyPublished: !filters.onlyPublished })}>
              <Eye className="h-3.5 w-3.5" />
              <span>Tylko opublikowane</span>
              {filters.onlyPublished && <X className="h-3.5 w-3.5 text-muted-foreground" />}
            </Chip>
          </>
        )}

        {activeMultiChips.map(({ key, value, label }) => {
          const count = nonVariantFacets ? (nonVariantFacets[key][value] ?? 0) : undefined;
          return (
            <Chip
              key={`${key}:${value}`}
              active
              onClick={() => set({ [key]: filters[key].filter((item) => item !== value) })}
            >
              <span>{label}</span>
              {count !== undefined && <ChipCount count={count} active />}
              <X className="h-3.5 w-3.5 text-muted-foreground" />
            </Chip>
          );
        })}

        {muscleGroupOptions.map((option) => {
          const active = filters.muscleGroup === option.value;
          const count = nonVariantFacets ? (nonVariantFacets.muscleGroup[option.value] ?? 0) : undefined;
          return (
            <Chip
              key={option.value}
              active={active}
              revealWhenActive
              onClick={() => set({ muscleGroup: active ? 'all' : option.value })}
            >
              <span>{option.label}</span>
              {count !== undefined && <ChipCount count={count} active={active} />}
              {active && <X className="h-3.5 w-3.5 text-muted-foreground" />}
            </Chip>
          );
        })}
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="mx-auto flex max-h-[85vh] w-full max-w-2xl flex-col gap-0 rounded-t-2xl px-0 pb-4 pt-5">
          <SheetHeader className="mb-2 px-6 text-left">
            <SheetTitle className="font-headline text-xl">Filtry</SheetTitle>
            <SheetDescription>Zawęź bibliotekę po kategorii, typie i sprzęcie.</SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-3">
            {SHEET_GROUPS.map(({ key, label, anyLabel, options }) => {
              const selected = filters[key];
              return (
                <section key={key} className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground">{label}</h3>
                  <div className="flex flex-wrap gap-2">
                    <Chip active={selected.length === 0} onClick={() => set({ [key]: [] })}>
                      <span>{anyLabel}</span>
                      {nonVariantFacets?.totals?.[key] !== undefined && (
                        <ChipCount count={nonVariantFacets.totals[key]} active={selected.length === 0} />
                      )}
                    </Chip>
                    {options.map((option) => {
                      const active = selected.includes(option.value);
                      const count = nonVariantFacets ? (nonVariantFacets[key][option.value] ?? 0) : undefined;
                      return (
                        <Chip
                          key={option.value}
                          active={active}
                          onClick={() => set({ [key]: toggleFilterPick(selected, option.value) })}
                        >
                          <span>{option.label}</span>
                          {count !== undefined && <ChipCount count={count} active={active} />}
                        </Chip>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          <div className="flex gap-2 border-t px-6 pt-4">
            <Button
              type="button"
              variant="outline"
              className="h-10 flex-1 rounded-full"
              disabled={extraCount === 0}
              onClick={() =>
                set({
                  type: EMPTY_EXERCISE_FILTERS.type,
                  equipment: EMPTY_EXERCISE_FILTERS.equipment,
                  category: EMPTY_EXERCISE_FILTERS.category,
                })
              }
            >
              Wyczyść filtry
            </Button>
            <Button type="button" className="h-10 flex-[2] rounded-full" onClick={() => setSheetOpen(false)}>
              {resultCount === undefined
                ? 'Gotowe'
                : nonVariantCount !== undefined
                  ? `Pokaż wyniki (${resultCount} · nie wariantów: ${nonVariantCount})`
                  : `Pokaż wyniki (${resultCount})`}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
