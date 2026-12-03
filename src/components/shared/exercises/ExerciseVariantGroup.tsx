'use client';

import type { ReactNode } from 'react';
import { useCollection } from '@/lib/db-hooks';
import { Exercise } from '@/lib/types';
import { ExerciseVariantsToggle } from '@/components/workout/ExerciseVariantsToggle';
import type { ExerciseListRowOptions } from './ExerciseListRow';

interface ExerciseVariantGroupProps {
  /** Ćwiczenie główne z listy. */
  exercise: Exercise;
  /** Ile ma wariantów (z API, `groupVariants=1`). */
  variantCount: number;
  /** Ile wariantów pasuje do wyszukiwania — pokazywane tylko przy wpisanym tekście. */
  matchingCount?: number;
  /** Wpisany tekst wyszukiwania (do podświetlenia pasujących wariantów). */
  searchTerm: string;
  expanded: boolean;
  onToggle: () => void;
  /** Rysuje wiersz ćwiczenia (ten sam co na liście). */
  renderRow: (exercise: Exercise, options?: ExerciseListRowOptions) => ReactNode;
}

/**
 * Ćwiczenie główne z przyciskiem "Pokaż warianty (N)" i — po rozwinięciu —
 * jego warianty pod spodem. Układ jak w oknie wyboru ćwiczenia w logu treningu.
 */
export function ExerciseVariantGroup({
  exercise,
  variantCount,
  matchingCount,
  searchTerm,
  expanded,
  onToggle,
  renderRow,
}: ExerciseVariantGroupProps) {
  const toggle = variantCount > 0 ? (
    <ExerciseVariantsToggle
      className="mt-1.5"
      count={variantCount}
      expanded={expanded}
      onToggle={onToggle}
      matchingCount={matchingCount}
    />
  ) : undefined;

  return (
    <div className="space-y-2">
      {renderRow(exercise, { toggle })}
      {expanded && variantCount > 0 && (
        <ExerciseVariantsList mainId={exercise.id} searchTerm={searchTerm} renderRow={renderRow} />
      )}
    </div>
  );
}

/** Warianty jednego ćwiczenia głównego, pobierane dopiero po rozwinięciu. */
function ExerciseVariantsList({
  mainId,
  searchTerm,
  renderRow,
}: {
  mainId: string;
  searchTerm: string;
  renderRow: (exercise: Exercise, options?: ExerciseListRowOptions) => ReactNode;
}) {
  const { data: variants, isLoading } = useCollection<Exercise>('exercises', { variantOf: mainId }, { sort: { name: 1 } });
  const term = searchTerm.trim().toLowerCase();

  if (isLoading) {
    return <p className="ml-4 border-l pl-3 text-sm text-muted-foreground">Ładowanie wariantów...</p>;
  }
  if (!variants?.length) return null;

  return (
    <div className="ml-4 space-y-2 border-l pl-3">
      {variants.map(variant => (
        <div key={variant.id}>
          {renderRow(variant, {
            variant: true,
            highlight: Boolean(term) && variant.name.toLowerCase().includes(term),
          })}
        </div>
      ))}
    </div>
  );
}
