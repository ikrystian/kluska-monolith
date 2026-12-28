'use client';

import { useMemo } from 'react';
import useSWR from 'swr';
import useSWRInfinite from 'swr/infinite';
import { Exercise } from '@/lib/types';
import {
  buildExerciseFilter,
  EMPTY_EXERCISE_FILTERS,
  EXERCISE_SORT_QUERY,
  type ExerciseLibraryFilters,
  type ExerciseNonVariantFacets,
  type ExerciseSort,
  countExtraFilters,
  hasActiveExerciseFilters,
  toggleFilterPick,
} from '@/lib/exercise-filters';

export {
  buildExerciseFilter,
  EMPTY_EXERCISE_FILTERS,
  type ExerciseLibraryFilters,
  type ExerciseNonVariantFacets,
  type ExerciseSort,
  countExtraFilters,
  hasActiveExerciseFilters,
  toggleFilterPick,
};

/**
 * Serwerowa biblioteka ćwiczeń: paginacja (50/str.) + filtrowanie w Mongo.
 *
 * - pierwsza strona pobierana od razu, kolejne dokładane przez `loadMore`
 *   (infinite scroll),
 * - wyszukiwanie i filtry trafiają do `/api/db/exercises` jako `query`,
 *   więc filtruje serwer, a przeglądarka trzyma tylko załadowane strony,
 * - osobne lekkie zapytania `count=1` zwracają liczbę wszystkich
 *   i przefiltrowanych ćwiczeń (oraz opcjonalnie niebędących wariantami).
 */

export const EXERCISE_PAGE_SIZE = 50;

interface ExercisePage {
  data: Exercise[];
}

interface CountPayload {
  total: number;
  nonVariantTotal: number;
}

async function pageFetcher(url: string): Promise<ExercisePage> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch: ${res.statusText}`);
  return res.json();
}

async function countFetcher(url: string): Promise<CountPayload> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch: ${res.statusText}`);
  const payload = (await res.json()) as { total?: number; nonVariantTotal?: number };
  return {
    total: payload.total ?? 0,
    nonVariantTotal: payload.nonVariantTotal ?? 0,
  };
}

async function facetsFetcher(url: string): Promise<ExerciseNonVariantFacets> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch: ${res.statusText}`);
  const payload = (await res.json()) as { data: ExerciseNonVariantFacets };
  return payload.data;
}

function collectionUrl(
  query: Record<string, unknown>,
  sort: ExerciseSort,
  params: Record<string, string> = {}
): string {
  const qs = new URLSearchParams({
    query: JSON.stringify(query),
    sort: JSON.stringify(EXERCISE_SORT_QUERY[sort]),
    ...(sort === 'workoutUsage' ? { sortBy: 'workoutUsage' } : {}),
    ...params,
  });
  return `/api/db/exercises?${qs.toString()}`;
}

function facetsUrl(filters: ExerciseLibraryFilters): string {
  const qs = new URLSearchParams({
    search: filters.search,
    muscleGroup: filters.muscleGroup,
    type: JSON.stringify(filters.type),
    equipment: JSON.stringify(filters.equipment),
    category: JSON.stringify(filters.category),
    ...(filters.onlyIncomplete ? { onlyIncomplete: '1' } : {}),
    ...(filters.onlyComplete ? { onlyComplete: '1' } : {}),
    ...(filters.onlyPublished ? { onlyPublished: '1' } : {}),
  });
  return `/api/admin/exercises/facets?${qs.toString()}`;
}

export interface ExerciseLibraryOptions {
  /** Pobiera dodatkowo liczbę pozycji niebędących wariantami (`variantOf` puste). */
  includeNonVariantCount?: boolean;
  /** Dopisuje `workoutUsageCount` (liczba użyć w ukończonych treningach). */
  includeUsageCounts?: boolean;
  /** Pobiera liczniki niebędących wariantami pozycji dla każdej opcji filtrów. */
  includeNonVariantFacets?: boolean;
}

export interface ExerciseLibraryResult {
  exercises: Exercise[];
  isLoading: boolean;
  isLoadingMore: boolean;
  /** Trwa pobieranie (np. po zmianie filtrów), a na ekranie są poprzednie wyniki. */
  isRefreshing: boolean;
  error: Error | null;
  hasMore: boolean;
  totalAll: number;
  totalFiltered: number;
  nonVariantAll: number;
  nonVariantFiltered: number;
  nonVariantFacets?: ExerciseNonVariantFacets;
  /** Klucz bieżącego filtra — zmienia się razem z wynikami. */
  queryKey: string;
  loadMore: () => void;
  refetch: () => Promise<void>;
}

/** `enabled=false` odracza wszystkie zapytania (np. przed zalogowaniem). */
export function useExerciseLibrary(
  filters: ExerciseLibraryFilters,
  enabled = true,
  sort: ExerciseSort = 'name',
  /** Lista z ćwiczeniami głównymi i wariantami (jak okno wyboru) — liczniki dalej liczą wszystkie ćwiczenia. */
  groupVariants = false,
  options: ExerciseLibraryOptions = {}
): ExerciseLibraryResult {
  const {
    includeNonVariantCount = false,
    includeUsageCounts = false,
    includeNonVariantFacets = false,
  } = options;

  const queryKey = useMemo(() => JSON.stringify(buildExerciseFilter(filters)), [filters]);
  const listParams = useMemo<Record<string, string>>(
    () => ({
      ...(groupVariants ? { groupVariants: '1' } : {}),
      ...(includeUsageCounts || sort === 'workoutUsage' ? { usageCounts: '1' } : {}),
    }),
    [groupVariants, includeUsageCounts, sort]
  );

  const getKey = (pageIndex: number, previousPageData: ExercisePage | null): string | null => {
    if (!enabled) return null;
    if (previousPageData && previousPageData.data.length < EXERCISE_PAGE_SIZE) return null;
    return collectionUrl(JSON.parse(queryKey), sort, {
      ...listParams,
      limit: String(EXERCISE_PAGE_SIZE),
      skip: String(pageIndex * EXERCISE_PAGE_SIZE),
    });
  };

  const { data, size, setSize, isLoading, isValidating, error, mutate } = useSWRInfinite<ExercisePage>(
    getKey,
    pageFetcher,
    { keepPreviousData: true, revalidateFirstPage: false }
  );

  const exercises = useMemo(() => (data ?? []).flatMap((page) => page.data ?? []), [data]);

  const lastPage = data?.[data.length - 1];
  const hasMore = Boolean(lastPage) && (lastPage!.data?.length ?? 0) >= EXERCISE_PAGE_SIZE;
  const isLoadingMore = size > 0 && data !== undefined && typeof data[size - 1] === 'undefined';

  const countParams: Record<string, string> = includeNonVariantCount
    ? { count: '1', nonVariantCount: '1' }
    : { count: '1' };

  const filteredKey = enabled ? collectionUrl(JSON.parse(queryKey), sort, countParams) : null;
  const { data: filteredCounts, mutate: mutateFiltered } = useSWR<CountPayload>(filteredKey, countFetcher, {
    keepPreviousData: true,
  });

  const allKey = enabled ? collectionUrl({}, sort, countParams) : null;
  const { data: allCounts, mutate: mutateAll } = useSWR<CountPayload>(allKey, countFetcher);

  const facetsKey = enabled && includeNonVariantFacets ? facetsUrl(filters) : null;
  const { data: nonVariantFacets, mutate: mutateFacets } = useSWR<ExerciseNonVariantFacets>(
    facetsKey,
    facetsFetcher,
    { keepPreviousData: true }
  );

  const loadMore = () => {
    if (!hasMore || isLoadingMore) return;
    void setSize((s) => s + 1);
  };

  const refetch = async () => {
    await Promise.all([
      mutate(),
      mutateFiltered(),
      mutateAll(),
      ...(facetsKey ? [mutateFacets()] : []),
    ]);
  };

  return {
    exercises,
    isLoading: isLoading && data === undefined,
    isLoadingMore,
    isRefreshing: isValidating && !isLoadingMore && data !== undefined,
    error: error ? (error instanceof Error ? error : new Error('Unknown error')) : null,
    hasMore,
    totalAll: allCounts?.total ?? 0,
    totalFiltered: filteredCounts?.total ?? 0,
    nonVariantAll: allCounts?.nonVariantTotal ?? 0,
    nonVariantFiltered: filteredCounts?.nonVariantTotal ?? 0,
    nonVariantFacets,
    queryKey,
    loadMore,
    refetch,
  };
}
