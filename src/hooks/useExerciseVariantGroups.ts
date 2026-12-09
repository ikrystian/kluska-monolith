'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Exercise } from '@/lib/types';
import { groupExercisesForPicker, indexExerciseVariants } from '@/lib/exercise-variants';

/**
 * Lista okna wyboru ćwiczenia pogrupowana w "ćwiczenie główne + warianty"
 * (lib/exercise-variants) i to, które grupy są rozwinięte.
 *
 * `matches` to warunek wyszukiwania i filtrów — musi być stabilną referencją
 * (useCallback), bo od niej liczy się lista. Grupa wybranego wariantu
 * (`selectedId`) rozwija się sama, żeby wybór było widać.
 */
export function useExerciseVariantGroups(
  exercises: Exercise[],
  matches: (exercise: Exercise) => boolean,
  selectedId?: string,
  matchesGroup?: (exercise: Exercise) => boolean
) {
  const index = useMemo(() => indexExerciseVariants(exercises), [exercises]);
  const groups = useMemo(
    () => groupExercisesForPicker(exercises, index, matches, matchesGroup),
    [exercises, index, matches, matchesGroup]
  );

  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());

  const selectedMainId = selectedId ? index.mainOf.get(selectedId) : undefined;
  useEffect(() => {
    if (!selectedMainId) return;
    setExpanded((current) => (current.has(selectedMainId) ? current : new Set(current).add(selectedMainId)));
  }, [selectedMainId]);

  const toggle = useCallback((mainId: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(mainId)) next.add(mainId);
      return next;
    });
  }, []);

  const isExpanded = useCallback((mainId: string) => expanded.has(mainId), [expanded]);

  return { groups, isExpanded, toggle };
}
