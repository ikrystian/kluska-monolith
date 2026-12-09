import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api-client';
import type { Exercise } from '@/lib/types';
import { collectionUrl, type ExerciseSort } from '@/hooks/useExerciseLibrary';

type VariantsState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: Exercise[] };

/**
 * Rozwijane warianty ćwiczeń głównych w oknie wyboru ćwiczenia
 * (`useExerciseLibrary` z `groupVariants`). Warianty jednego ćwiczenia
 * pobierane są przy pierwszym rozwinięciu i trzymane do `reset()`.
 *
 * `scope` (widoczność, jak w bibliotece) musi być stabilną referencją.
 * Gdy podano `muscleGroup` (inną niż `'all'`), dociągane są tylko warianty
 * mające tę partię jako główną.
 */
export function useExerciseVariants(
  scope?: Record<string, unknown>,
  muscleGroup?: string,
  sort: ExerciseSort = 'popularity'
) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [variants, setVariants] = useState<ReadonlyMap<string, VariantsState>>(() => new Map());
  // Pobrania w toku/zakończone — bez czekania na kolejny render stanu.
  const requested = useRef(new Set<string>());
  // Odpowiedź sprzed `reset()` nie może wrócić do świeżego stanu.
  const generation = useRef(0);

  const activeMuscle = muscleGroup && muscleGroup !== 'all' ? muscleGroup : undefined;

  const load = useCallback(
    async (mainId: string) => {
      const gen = generation.current;
      setVariants((current) => new Map(current).set(mainId, { status: 'loading' }));
      const conds: Record<string, unknown>[] = [{ variantOf: mainId }];
      if (scope) conds.push(scope);
      if (activeMuscle) {
        conds.push({ $or: [{ 'mainMuscleGroups.name': activeMuscle }, { muscleGroup: activeMuscle }] });
      }
      const query = conds.length === 1 ? conds[0] : { $and: conds };
      let next: VariantsState;
      try {
        const res = await apiFetch(collectionUrl(query, {}, sort));
        if (!res.ok) throw new Error(res.statusText);
        next = { status: 'ready', data: ((await res.json()) as { data?: Exercise[] }).data ?? [] };
      } catch {
        requested.current.delete(mainId);
        next = { status: 'error' };
      }
      if (gen === generation.current) setVariants((current) => new Map(current).set(mainId, next));
    },
    [scope, activeMuscle, sort]
  );

  const reset = useCallback(() => {
    generation.current += 1;
    requested.current.clear();
    setExpanded(new Set());
    setVariants(new Map());
  }, []);

  const prevContext = useRef(`${activeMuscle ?? ''}:${sort}`);
  useEffect(() => {
    const nextKey = `${activeMuscle ?? ''}:${sort}`;
    if (prevContext.current === nextKey) return;
    prevContext.current = nextKey;
    reset();
  }, [activeMuscle, sort, reset]);

  const toggle = useCallback(
    (mainId: string) => {
      setExpanded((current) => {
        const next = new Set(current);
        if (!next.delete(mainId)) next.add(mainId);
        return next;
      });
      if (!requested.current.has(mainId)) {
        requested.current.add(mainId);
        void load(mainId);
      }
    },
    [load]
  );

  /** Ponowne pobranie po błędzie. */
  const retry = useCallback(
    (mainId: string) => {
      requested.current.add(mainId);
      void load(mainId);
    },
    [load]
  );

  /**
   * Lista z wstawionymi wariantami pod rozwiniętymi ćwiczeniami głównymi.
   * `variantParent` wskazuje ćwiczenie główne każdego wstawionego wariantu.
   * Warianty spełniające `isMatch` (np. wpisane wyszukiwanie) idą na początek
   * swojej grupy i trafiają do `matchingVariantIds`.
   */
  const withExpandedVariants = useCallback(
    (exercises: Exercise[], isMatch?: (exercise: Exercise) => boolean) => {
      const rows: Exercise[] = [];
      const variantParent = new Map<string, Exercise>();
      const matchingVariantIds = new Set<string>();
      const seen = new Set<string>();
      for (const exercise of exercises) {
        if (seen.has(exercise.id)) continue;
        seen.add(exercise.id);
        rows.push(exercise);
        const state = expanded.has(exercise.id) ? variants.get(exercise.id) : undefined;
        if (state?.status !== 'ready') continue;
        const matching = isMatch ? state.data.filter(isMatch) : [];
        for (const variant of matching) matchingVariantIds.add(variant.id);
        const ordered = matching.length ? [...matching, ...state.data.filter((v) => !matchingVariantIds.has(v.id))] : state.data;
        for (const variant of ordered) {
          if (seen.has(variant.id)) continue;
          seen.add(variant.id);
          rows.push(variant);
          variantParent.set(variant.id, exercise);
        }
      }
      return { rows, variantParent, matchingVariantIds };
    },
    [expanded, variants]
  );

  return useMemo(
    () => ({
      isExpanded: (mainId: string) => expanded.has(mainId),
      variantsState: (mainId: string) => variants.get(mainId),
      toggle,
      retry,
      reset,
      withExpandedVariants,
    }),
    [expanded, variants, toggle, retry, reset, withExpandedVariants]
  );
}
