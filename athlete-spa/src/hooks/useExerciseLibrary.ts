import { useMemo, useRef } from 'react';
import useSWRInfinite from 'swr/infinite';
import useSWR from 'swr';
import { apiFetch } from '@/lib/api-client';
import { Exercise } from '@/lib/types';
import { SETUP_GROUPS } from '@/components/shared/exercises/setup';
import { getExerciseName } from '@/lib/exercise-localization';
import { getLanguage } from '@/i18n';

/**
 * Serwerowa biblioteka ćwiczeń z paginacją (30/str.) + filtrowaniem na serwerze.
 *
 * - pierwsze 30 pozycji pobierane od razu,
 * - kolejne strony dokładane przy scrollowaniu (infinite scroll),
 * - wyszukiwanie i filtry (partia, typ, część ciała, sprzęt, kategoria) idą
 *   w parametrze `query` Mongo do `/api/db/exercises`, więc filtruje serwer,
 *   nie klient,
 * - zwraca też liczby: wszystkich ćwiczeń (`totalAll`) i przefiltrowanych
 *   (`totalFiltered`),
 * - kolejność: najpierw ulubione (gwiazdka), potem reszta od najpopularniejszych
 *   (`popularity` malejąco, przy remisie alfabetycznie) — tak samo przy
 *   przeglądaniu, jak i w wynikach wyszukiwania,
 * - ulubione (`favoriteIds`) pasujące do filtrów idą osobnym zapytaniem na
 *   początek listy, a z kolejnych stron są pomijane.
 */

export const EXERCISE_PAGE_SIZE = 30;

/** Wartość "all" oznacza brak filtra; pola wielokrotnego wyboru są tablicami (puste = bez filtra). */
export interface ExerciseLibraryFilters {
  search: string;
  muscleGroup: string;
  type: string[];
  bodyPart: string;
  equipment: string[];
  category: string[];
}

export const EMPTY_EXERCISE_FILTERS: ExerciseLibraryFilters = {
  search: '',
  muscleGroup: 'all',
  type: [],
  bodyPart: 'all',
  equipment: [],
  category: [],
};

/** Kolejność listy: najpopularniejsze (+ ulubione na górze), alfabetycznie albo ostatnio edytowane. */
export type ExerciseSort = 'popularity' | 'name' | 'updatedAt';

/** Liczba aktywnych wyborów z arkusza filtrów (typ, kategoria, sprzęt). */
export function countExtraFilters(filters: ExerciseLibraryFilters): number {
  return filters.type.length + filters.category.length + filters.equipment.length;
}

/** Czy jakikolwiek filtr lub fraza wyszukiwania zawęża listę. */
export function hasActiveExerciseFilters(filters: ExerciseLibraryFilters): boolean {
  return (
    filters.search.trim() !== '' ||
    isSet(filters.muscleGroup) ||
    isSet(filters.bodyPart) ||
    countExtraFilters(filters) > 0
  );
}

export function toggleFilterPick(picks: string[], value: string): string[] {
  return picks.includes(value) ? picks.filter((item) => item !== value) : [...picks, value];
}

const isSet = (value: string) => Boolean(value) && value !== 'all';

/** Wpisane w wyszukiwarkę ID dokumentu (ObjectId) — szukamy wtedy też po `_id`. */
const OBJECT_ID = /^[a-f0-9]{24}$/i;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Ćwiczenia widoczne dla sportowca: publiczne, własne i trenera (`ownerIds`)
 * oraz starsze rekordy bez właściciela. API zwraca całą bibliotekę, więc
 * ekran, który ma pokazać tylko te, zawęża zapytanie tym warunkiem.
 */
export function visibleExercisesScope(ownerIds: string[]): Record<string, unknown> {
  return {
    $or: [{ ownerId: { $in: ownerIds } }, { ownerId: { $exists: false } }, { ownerId: null }],
  };
}

/**
 * Buduje filtr Mongo na podstawie pól dokumentu ćwiczenia. `scope` to dodatkowy
 * warunek łączony z filtrami (np. `visibleExercisesScope`).
 */
export function buildExerciseFilter(
  filters: ExerciseLibraryFilters,
  scope?: Record<string, unknown>
): Record<string, unknown> {
  const conds: Record<string, unknown>[] = [];

  if (scope && Object.keys(scope).length > 0) conds.push(scope);

  const term = filters.search.trim();
  if (term) {
    // RegExp nie przechodzi przez JSON (serializuje się do `{}`) — wysyłamy $regex jako string.
    const rx = { $regex: escapeRegExp(term), $options: 'i' };
    conds.push({
      $or: [
        { name: rx },
        { original_name: rx },
        { openGymId: rx },
        { 'translations.en.name': rx },
        { 'translations.pl.name': rx },
        { 'translations.de.name': rx },
        { muscleGroup: rx },
        { 'mainMuscleGroups.name': rx },
        { 'secondaryMuscleGroups.name': rx },
        { setup: { $elemMatch: { group: { $ne: SETUP_GROUPS.animation }, value: rx } } },
        ...(OBJECT_ID.test(term) ? [{ _id: term }] : []),
      ],
    });
  }

  if (isSet(filters.muscleGroup)) {
    conds.push({
      $or: [{ 'mainMuscleGroups.name': filters.muscleGroup }, { muscleGroup: filters.muscleGroup }],
    });
  }

  if (filters.type.length > 0) {
    conds.push({
      type: filters.type.length === 1 ? filters.type[0] : { $in: filters.type },
    });
  }

  if (isSet(filters.bodyPart)) {
    conds.push({ setup: { $elemMatch: { group: SETUP_GROUPS.bodyPart, value: filters.bodyPart } } });
  }

  const setupMultiFilters: [string, string[]][] = [
    [SETUP_GROUPS.equipment, filters.equipment],
    [SETUP_GROUPS.category, filters.category],
  ];
  for (const [group, values] of setupMultiFilters) {
    if (values.length > 0) {
      conds.push({
        setup: {
          $elemMatch: {
            group,
            value: values.length === 1 ? values[0] : { $in: values },
          },
        },
      });
    }
  }

  return conds.length ? { $and: conds } : {};
}

interface ExercisePage {
  data: Exercise[];
}

/** Kolejność zapytania w Mongo dla wybranego sortowania. */
const SORT_QUERY: Record<ExerciseSort, Record<string, 1 | -1>> = {
  popularity: { popularity: -1, name: 1, _id: 1 },
  name: { name: 1, _id: 1 },
  updatedAt: { updatedAt: -1, _id: -1 },
};

/** Ta sama kolejność co `SORT_QUERY.popularity`, po stronie klienta (dla listy ulubionych). */
function byPopularity(a: Exercise, b: Exercise): number {
  return (b.popularity ?? -1) - (a.popularity ?? -1) || getExerciseName(a).localeCompare(getExerciseName(b), getLanguage());
}

function pageFetcher(url: string): Promise<ExercisePage> {
  return apiFetch(url).then((res) => {
    if (!res.ok) throw new Error(`Failed to fetch: ${res.statusText}`);
    return res.json();
  });
}

async function countFetcher(url: string): Promise<number> {
  const res = await apiFetch(url);
  if (!res.ok) throw new Error(`Failed to fetch: ${res.statusText}`);
  const payload = (await res.json()) as { total?: number };
  return payload.total ?? 0;
}

export function collectionUrl(
  query: Record<string, unknown>,
  params: Record<string, string> = {},
  sort: ExerciseSort = 'popularity'
): string {
  const qs = new URLSearchParams({
    query: JSON.stringify(query),
    sort: JSON.stringify(SORT_QUERY[sort]),
    ...params,
  });
  return `/api/db/exercises?${qs.toString()}`;
}

export interface ExerciseLibraryResult {
  /** Ulubione, potem reszta w kolejności stron — obie części od najpopularniejszych. */
  exercises: Exercise[];
  isLoading: boolean;
  isLoadingMore: boolean;
  error: Error | null;
  hasMore: boolean;
  totalAll: number;
  totalFiltered: number;
  /** Klucz bieżącego filtra — zmienia się razem z wynikami. */
  queryKey: string;
  loadMore: () => void;
  refetch: () => void;
}

export interface ExerciseLibraryOptions {
  /**
   * Okno wyboru ćwiczenia: strony i liczby obejmują tylko ćwiczenia główne
   * (pasujące same albo przez któryś wariant), każde z `variantCount`;
   * warianty dociąga `useExerciseVariants`. Ulubione zostają płaskie — także
   * ulubiony wariant jest na górze listy.
   */
  groupVariants?: boolean;
  /** Kolejność listy (domyślnie `popularity`, czyli ulubione i najpopularniejsze). */
  sort?: ExerciseSort;
}

/**
 * `enabled=false` odracza wszystkie zapytania (np. przed zalogowaniem albo
 * zanim użytkownik wybierze partię). `scope` musi być stabilną referencją
 * (useMemo) — zmienia klucz zapytania.
 */
export function useExerciseLibrary(
  filters: ExerciseLibraryFilters,
  enabled = true,
  scope?: Record<string, unknown>,
  favoriteIds: string[] = [],
  { groupVariants = false, sort = 'popularity' }: ExerciseLibraryOptions = {}
): ExerciseLibraryResult {
  const listParams: Record<string, string> = groupVariants ? { groupVariants: '1' } : {};

  const query = useMemo(
    () => (enabled ? buildExerciseFilter(filters, scope) : null),
    [filters, enabled, scope]
  );
  const queryJson = useMemo(() => (query ? JSON.stringify(query) : ''), [query]);

  // Stronicowanie: klucz zmienia się z każdą przewiniętą stroną.
  const getKey = (pageIndex: number, previousPageData: ExercisePage | null): string | null => {
    if (!query) return null;
    if (pageIndex > 0 && (!previousPageData?.data || previousPageData.data.length === 0)) return null;
    return collectionUrl(
      query,
      {
        ...listParams,
        limit: String(EXERCISE_PAGE_SIZE),
        skip: String(pageIndex * EXERCISE_PAGE_SIZE),
      },
      sort
    );
  };

  const { data, size, setSize, isLoading, isValidating, error, mutate } = useSWRInfinite<ExercisePage>(
    getKey,
    pageFetcher
  );

  const pagedExercises = useMemo(
    () => (data ? ([] as Exercise[]).concat(...data.map((p) => p.data ?? [])) : []),
    [data]
  );

  // Ulubione pasujące do filtrów — w trybie `popularity` lądują na początku listy.
  const pinFavorites = sort === 'popularity' && favoriteIds.length > 0;
  const favoriteKey = useMemo(() => {
    if (!query || !pinFavorites) return null;
    const ids = [...favoriteIds].sort();
    return collectionUrl(
      { $and: [query, { _id: { $in: ids } }] },
      groupVariants ? { variantCounts: '1' } : {},
      sort
    );
  }, [query, favoriteIds, pinFavorites, groupVariants, sort]);
  const { data: favoritePage } = useSWR<ExercisePage>(favoriteKey, pageFetcher);
  // Zmiana samych ulubionych (nie filtrów) zostawia poprzedni wynik do czasu nowego,
  // żeby gwiazdka nie powodowała mignięcia listy.
  const lastFavoritesRef = useRef<{ queryJson: string; data: Exercise[] }>({ queryJson: '', data: [] });
  if (favoritePage) lastFavoritesRef.current = { queryJson, data: favoritePage.data ?? [] };
  const favoriteDocs =
    favoriteKey && lastFavoritesRef.current.queryJson === queryJson ? lastFavoritesRef.current.data : [];

  const exercises = useMemo(() => {
    if (!pinFavorites) return pagedExercises;
    const favoriteSet = new Set(favoriteIds);
    // Świeżo oznaczone mogą jeszcze nie wrócić z zapytania o ulubione — bierzemy je z już pobranych stron.
    const favorites = new Map<string, Exercise>();
    for (const ex of [...favoriteDocs, ...pagedExercises]) {
      if (favoriteSet.has(ex.id) && !favorites.has(ex.id)) favorites.set(ex.id, ex);
    }
    const sortedFavorites = [...favorites.values()].sort(byPopularity);
    return [...sortedFavorites, ...pagedExercises.filter((ex) => !favoriteSet.has(ex.id))];
  }, [pagedExercises, favoriteDocs, favoriteIds, pinFavorites]);

  const hasMore = useMemo(() => {
    if (!query || !data) return false;
    const last = data[data.length - 1];
    return !last || (last.data?.length ?? 0) >= EXERCISE_PAGE_SIZE;
  }, [data, query]);

  const isLoadingMore = Boolean(isValidating) && data !== undefined && data.length > 0;

  // Liczba przefiltrowanych ćwiczeń (osobne lekkie zapytanie count=1).
  const filteredKey = query ? collectionUrl(query, { ...listParams, count: '1' }) : null;
  const { data: totalFilteredData } = useSWR<number>(filteredKey, countFetcher);

  // Liczba wszystkich ćwiczeń – zawsze z pustym filtrem.
  const allKey = enabled ? collectionUrl({}, { ...listParams, count: '1' }) : null;
  const { data: totalAllData } = useSWR<number>(allKey, countFetcher);

  const loadMore = () => {
    if (!hasMore || isLoadingMore) return;
    setSize((s) => s + 1);
  };

  return {
    exercises,
    isLoading: isLoading && data === undefined,
    isLoadingMore,
    error: error ? (error instanceof Error ? error : new Error('Unknown error')) : null,
    hasMore,
    totalAll: totalAllData ?? 0,
    totalFiltered: totalFilteredData ?? 0,
    queryKey: `${sort}:${queryJson}`,
    loadMore,
    refetch: () => {
      void mutate();
    },
  };
}