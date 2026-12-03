'use client';

import type { ReactNode } from 'react';
import { useCollection } from '@/lib/db-hooks';
import { Exercise } from '@/lib/types';
import { ExerciseVariantsToggle } from '@/components/workout/ExerciseVariantsToggle';

interface ExerciseVariantGroupProps {
  /** Ćwiczenie główne z listy. */
  exercise: Exercise;
  /** Ile ma wariantów (z API, `groupVariants=1`). */
  variantCount: number;
  /** Ile wariantów pasuje do wyszukiwania — pokazywane tylko przy wpisanym tekście. */
  matchingCount?: number;
  expanded: boolean;
  onToggle: () => void;
  /** Rysuje kartę ćwiczenia (ta sama co na liście). */
  renderCard: (exercise: Exercise) => ReactNode;
}

/**
 * Wiersz listy: ćwiczenie główne, przycisk "Pokaż warianty (N)" i — po rozwinięciu —
 * jego warianty. Ten sam układ co w oknie wyboru ćwiczenia w logu treningu.
 */
export function ExerciseVariantGroup({
  exercise,
  variantCount,
  matchingCount,
  expanded,
  onToggle,
  renderCard,
}: ExerciseVariantGroupProps) {
  return (
    <div className="pb-2">
      {renderCard(exercise)}
      {variantCount > 0 && (
        <ExerciseVariantsToggle
          className="mt-1.5 ml-1"
          count={variantCount}
          expanded={expanded}
          onToggle={onToggle}
          matchingCount={matchingCount}
        />
      )}
      {expanded && variantCount > 0 && <ExerciseVariantsList mainId={exercise.id} renderCard={renderCard} />}
    </div>
  );
}

/** Warianty jednego ćwiczenia głównego, pobierane dopiero po rozwinięciu. */
function ExerciseVariantsList({ mainId, renderCard }: { mainId: string; renderCard: (exercise: Exercise) => ReactNode }) {
  const { data: variants, isLoading } = useCollection<Exercise>('exercises', { variantOf: mainId }, { sort: { name: 1 } });

  if (isLoading) {
    return <p className="ml-6 mt-2 border-l pl-3 text-sm text-muted-foreground">Ładowanie wariantów...</p>;
  }
  if (!variants?.length) return null;

  return (
    <div className="ml-6 mt-2 space-y-2 border-l pl-3">
      {variants.map(variant => (
        <div key={variant.id}>{renderCard(variant)}</div>
      ))}
    </div>
  );
}
