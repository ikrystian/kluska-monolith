import type { ReactNode } from 'react';
import { ChevronDown, LoaderCircle, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { t, plural } from '@/i18n';
import { getExerciseName } from '@/lib/exercise-localization';
import type { Exercise } from '@/lib/types';
import type { ExerciseViewMode } from '@/components/shared/exercises/ExerciseResults';
import type { useExerciseVariants } from '@/hooks/useExerciseVariants';

interface ExerciseVariantsToggleProps {
  count: number;
  expanded: boolean;
  onToggle: () => void;
  loading?: boolean;
  /** Pobranie wariantów nie powiodło się — przycisk ponawia. */
  error?: boolean;
  /** Ile wariantów pasuje do wyszukiwania i filtrów (pokazywane, gdy są aktywne). */
  matchingCount?: number;
  className?: string;
}

/** Przycisk "Pokaż warianty (N)" pod ćwiczeniem głównym w oknie wyboru ćwiczenia. */
export function ExerciseVariantsToggle({ count, expanded, onToggle, loading, error, matchingCount, className }: ExerciseVariantsToggleProps) {
  const active = expanded && !error;
  return (
    <button
      type="button"
      aria-expanded={active}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={cn(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors active:scale-95',
        error
          ? 'border-destructive/50 text-destructive'
          : active
            ? 'border-primary bg-primary/10 text-primary'
            : 'border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground',
        className
      )}
    >
      {loading ? (
        <>
          <LoaderCircle className="h-3.5 w-3.5 animate-spin" />
          {t('Ładowanie wariantów…')}
        </>
      ) : error ? (
        <>
          <RotateCcw className="h-3.5 w-3.5" />
          {t('Nie udało się — spróbuj ponownie')}
        </>
      ) : (
        <>
          <span className="whitespace-nowrap">{expanded ? t('Ukryj warianty') : t('Pokaż warianty ({count})', { count })}</span>
          {!expanded && matchingCount ? (
            <span className="whitespace-nowrap text-primary">
              · {plural(matchingCount, 'pasuje', 'pasują', 'pasuje')}
            </span>
          ) : null}
          <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', expanded && 'rotate-180')} />
        </>
      )}
    </button>
  );
}

/** Zwraca predykat dopasowania ćwiczenia do wpisanej frazy wyszukiwania (nazwa, oryginał, tłumaczenia, openGymId). */
export function createExerciseSearchMatcher(search: string): ((exercise: Exercise) => boolean) | undefined {
  const term = search.trim().toLowerCase();
  if (!term) return undefined;
  return (exercise: Exercise) =>
    getExerciseName(exercise).toLowerCase().includes(term) ||
    exercise.name.toLowerCase().includes(term) ||
    !!exercise.original_name?.toLowerCase().includes(term) ||
    !!exercise.openGymId?.toLowerCase().includes(term) ||
    !!exercise.translations?.pl?.name?.toLowerCase().includes(term) ||
    !!exercise.translations?.en?.name?.toLowerCase().includes(term) ||
    !!exercise.translations?.de?.name?.toLowerCase().includes(term);
}

export interface WrapExerciseVariantCardOptions {
  card: ReactNode;
  exercise: Exercise;
  viewMode: ExerciseViewMode;
  variantParent: Map<string, Exercise>;
  matchingVariantIds: Set<string>;
  variants: Pick<ReturnType<typeof useExerciseVariants>, 'variantsState' | 'isExpanded' | 'retry' | 'toggle'>;
  isFiltering: boolean;
}

/**
 * Opakowuje kartę ćwiczenia w liście/siatce: dla ćwiczenia głównego z wariantami
 * dodaje przycisk "Pokaż warianty", a dla rozwiniętych wariantów — wcięcie i wyróżnienie.
 */
export function wrapExerciseVariantCard({
  card,
  exercise,
  viewMode,
  variantParent,
  matchingVariantIds,
  variants,
  isFiltering,
}: WrapExerciseVariantCardOptions): ReactNode {
  const parent = variantParent.get(exercise.id);
  if (parent) {
    // A variant, indented under its main exercise.
    const matching = matchingVariantIds.has(exercise.id);
    // Frames are padding, not rings: a ring paints outside the card and the list clips it at the edges.
    return viewMode === 'grid' ? (
      <div className="flex h-full flex-col gap-1">
        <div className={cn('min-h-0 flex-1 rounded-[18px] p-0.5', matching ? 'bg-primary' : 'bg-primary/30')}>
          {card}
        </div>
        <p className="truncate px-1 text-[11px] text-muted-foreground">
          {t('Wariant: {name}', { name: getExerciseName(parent) })}
        </p>
      </div>
    ) : (
      <div className="relative pl-6">
        <span aria-hidden className="absolute -top-2 bottom-0 left-3 w-px bg-border" />
        {matching ? <div className="rounded-[18px] bg-primary p-0.5">{card}</div> : card}
      </div>
    );
  }

  const count = exercise.variantCount ?? 0;
  if (count === 0) return card;
  const state = variants.variantsState(exercise.id);
  const expanded = variants.isExpanded(exercise.id);
  const toggle = (
    <ExerciseVariantsToggle
      count={state?.status === 'ready' ? state.data.length : count}
      expanded={expanded}
      loading={expanded && state?.status === 'loading'}
      error={expanded && state?.status === 'error'}
      onToggle={() => (expanded && state?.status === 'error' ? variants.retry(exercise.id) : variants.toggle(exercise.id))}
      matchingCount={isFiltering ? exercise.matchingVariantCount : undefined}
      // A grid column is narrow: full width, wrapping into two lines when needed.
      className={
        viewMode === 'grid'
          ? 'h-auto min-h-9 w-full flex-wrap justify-center gap-x-1 gap-y-0 py-1 leading-tight'
          : undefined
      }
    />
  );
  return viewMode === 'grid' ? (
    <div className="flex h-full flex-col gap-1.5">
      <div className="min-h-0 flex-1">{card}</div>
      {toggle}
    </div>
  ) : (
    <div>
      {card}
      <div className="flex pl-3 pt-1.5">{toggle}</div>
    </div>
  );
}
