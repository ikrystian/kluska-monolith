'use client';

import { useMemo, type ReactNode } from 'react';
import { useCollection } from '@/lib/db-hooks';
import { Exercise } from '@/lib/types';
import { buildExerciseFilter, EMPTY_EXERCISE_FILTERS, type ExerciseSort } from '@/lib/exercise-filters';
import { ExerciseVariantsToggle } from '@/components/workout/ExerciseVariantsToggle';

interface ExerciseVariantGroupProps {
  /** Ćwiczenie główne z listy. */
  exercise: Exercise;
  /** Ile ma wariantów (z API, `groupVariants=1`). */
  variantCount: number;
  /** Ile wariantów pasuje do aktywnych filtrów lub wyszukiwania. */
  matchingCount?: number;
  /** Wpisany tekst wyszukiwania (do wysunięcia i podświetlenia pasujących wariantów). */
  searchTerm: string;
  /** Wybrana partia mięśniowa (jeśli inna niż `'all'`, pokazuje tylko warianty z tą partią jako główną). */
  muscleGroup?: string;
  /** Pokazuje tylko warianty nieoznaczone jako kompletne. */
  onlyIncomplete?: boolean;
  /** Pokazuje tylko warianty oznaczone jako kompletne. */
  onlyComplete?: boolean;
  /** Kolejność wariantów zgodna z listą główną. */
  sort?: ExerciseSort;
  /** Czy pobierać też liczniki użyć w treningach dla rozwiniętych wariantów. */
  showUsageCount?: boolean;
  expanded: boolean;
  onToggle: () => void;
  /** Rysuje kartę ćwiczenia (tę samą co na liście głównej). */
  renderCard: (exercise: Exercise) => ReactNode;
}

function matchesSearchTerm(exercise: Exercise, term: string): boolean {
  return (
    exercise.name.toLowerCase().includes(term) ||
    !!exercise.original_name?.toLowerCase().includes(term) ||
    !!exercise.openGymId?.toLowerCase().includes(term) ||
    !!exercise.translations?.pl?.name?.toLowerCase().includes(term) ||
    !!exercise.translations?.en?.name?.toLowerCase().includes(term) ||
    !!exercise.translations?.de?.name?.toLowerCase().includes(term)
  );
}

/**
 * Ćwiczenie główne z przyciskiem "Pokaż warianty (N)" pod kartą i — po rozwinięciu —
 * jego wariantami wciętymi poniżej. Układ jak w oknie wyboru ćwiczenia w logu treningu.
 */
export function ExerciseVariantGroup({
  exercise,
  variantCount,
  matchingCount,
  searchTerm,
  muscleGroup,
  onlyIncomplete,
  onlyComplete,
  sort = 'name',
  showUsageCount = false,
  expanded,
  onToggle,
  renderCard,
}: ExerciseVariantGroupProps) {
  const shouldFetch = expanded && variantCount > 0;
  // Te same warunki co `extractStrictFilter` na serwerze, żeby lista zgadzała się z `variantCount`.
  const variantQuery = {
    $and: [
      { variantOf: exercise.id },
      buildExerciseFilter({
        ...EMPTY_EXERCISE_FILTERS,
        muscleGroup: muscleGroup ?? 'all',
        onlyIncomplete,
        onlyComplete,
      }),
    ],
  };
  const variantSort: Record<string, 1 | -1> =
    sort === 'updatedAt'
      ? { updatedAt: -1, _id: -1 }
      : sort === 'popularity'
        ? { popularity: -1, name: 1, _id: 1 }
        : sort === 'workoutUsage'
          ? { workoutUsage: -1, popularity: -1, name: 1, _id: 1 }
          : { name: 1, _id: 1 };
  const variantParams: Record<string, string> | undefined =
    showUsageCount || sort === 'workoutUsage'
      ? { usageCounts: '1', ...(sort === 'workoutUsage' ? { sortBy: 'workoutUsage' } : {}) }
      : undefined;
  const { data: variants, isLoading, error, refetch } = useCollection<Exercise>(
    shouldFetch ? 'exercises' : null,
    variantQuery,
    { sort: variantSort, ...(variantParams ? { params: variantParams } : {}) }
  );

  const term = searchTerm.trim().toLowerCase();
  const { orderedVariants, matchingIds } = useMemo(() => {
    if (!variants?.length) return { orderedVariants: [] as Exercise[], matchingIds: new Set<string>() };
    if (!term) return { orderedVariants: variants, matchingIds: new Set<string>() };
    const matching = variants.filter((variant) => matchesSearchTerm(variant, term));
    const ids = new Set(matching.map((variant) => variant.id));
    const ordered = matching.length
      ? [...matching, ...variants.filter((variant) => !ids.has(variant.id))]
      : variants;
    return { orderedVariants: ordered, matchingIds: ids };
  }, [variants, term]);

  if (variantCount === 0) {
    return <>{renderCard(exercise)}</>;
  }

  return (
    <div>
      {renderCard(exercise)}
      <div className="flex pl-3 pt-1.5">
        <ExerciseVariantsToggle
          size="md"
          count={variants?.length ?? variantCount}
          expanded={expanded}
          loading={expanded && isLoading}
          error={expanded && Boolean(error)}
          onToggle={() => (expanded && error ? void refetch() : onToggle())}
          matchingCount={matchingCount}
        />
      </div>
      {expanded && orderedVariants.length > 0 && (
        <div className="relative space-y-2 pl-6 pt-2">
          <span aria-hidden className="absolute bottom-0 left-3 top-0 w-px bg-border" />
          {orderedVariants.map((variant) => {
            const card = renderCard(variant);
            return matchingIds.has(variant.id) ? (
              <div key={variant.id} className="rounded-[10px] bg-primary p-0.5">
                {card}
              </div>
            ) : (
              <div key={variant.id}>{card}</div>
            );
          })}
        </div>
      )}
    </div>
  );
}
