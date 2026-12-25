import { useState, useCallback, useMemo } from 'react';
import useSWR from 'swr';
import { apiFetch } from '@/lib/api-client';
import { expireFreshness } from '@/lib/cache-freshness';
import { enqueueMutation } from '@/lib/offline-queue';
import { useFrozenDuringTransition } from '@/lib/page-transition';

/**
 * A rejected fetch means the request never reached the server, which is the
 * only failure worth queueing — an HTTP error is a decision the server made.
 */
function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError;
}

export { useUser } from '@/contexts/AuthContext';

export interface UseCollectionResult<T> {
  data: T[] | null;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

export interface UseDocResult<T> {
  data: T | null;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

export interface CollectionOptions {
  sort?: Record<string, 1 | -1>;
  limit?: number;
  /**
   * Fields the server leaves out of every document. Use it on list screens for
   * heavy fields they never show — e.g. a run's per-second GPS `points`, which
   * is most of the document and only the run's own detail screen draws.
   */
  omit?: string[];
}

/** For every list of runs: the GPS track belongs to the run's detail screen only. */
export const RUN_LIST_OMIT = ['points'];
/** Same for rides: GPS samples are only needed on the detail screen. */
export const RIDE_LIST_OMIT = ['points'];
/**
 * For lists of workout logs. Every log carries a full copy of each exercise;
 * lists need its type, main muscles and sets, not the texts and pictures.
 */
export const WORKOUT_LOG_LIST_OMIT = [
  'instructions',
  'description',
  'original_name',
  'translations',
  'mediaUrl',
  'setup',
  'muscleMap',
  'secondaryMuscleGroups',
  'mainMuscleGroups.imageUrl',
].map((field) => `exercises.exercise.${field}`);

export async function swrFetcher(url: string) {
  const response = await apiFetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch: ${response.statusText}`);
  }
  const result = await response.json();
  return result.data;
}

/** For endpoints that return the payload directly rather than wrapped in `{ data }`. */
export async function jsonFetcher<T = unknown>(url: string): Promise<T> {
  const response = await apiFetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch: ${response.statusText}`);
  }
  return response.json();
}

/**
 * Hook to fetch a collection from MongoDB via API
 *
 * Backed by SWR: results are cached globally, so returning to a page renders
 * its content immediately (stale-while-revalidate) instead of re-showing
 * skeletons on every navigation. During a route transition animation the
 * returned snapshot is frozen so data never pops in mid-slide.
 *
 * @param collection - Collection name or null to skip fetching
 * @param query - MongoDB query filter (optional)
 * @param options - Sort, limit and omitted fields (optional)
 *
 * IMPORTANT: Pass `null` as collection to skip fetching entirely.
 * This is useful when you need to wait for other data before fetching.
 */
export function useCollection<T>(
  collection: string | null,
  query?: Record<string, any>,
  options?: CollectionOptions
): UseCollectionResult<T> {
  // Serialize query and options for a stable cache key
  const queryString = query && Object.keys(query).length > 0 ? JSON.stringify(query) : '';
  const sortString = options?.sort ? JSON.stringify(options.sort) : '';
  const limitString = options?.limit ? options.limit.toString() : '';
  const omitString = options?.omit?.join(',') ?? '';

  const key = useMemo(() => {
    if (!collection) return null;
    const params = new URLSearchParams();
    if (queryString) params.append('query', queryString);
    if (sortString) params.append('sort', sortString);
    if (limitString) params.append('limit', limitString);
    if (omitString) params.append('omit', omitString);
    return `/api/db/${collection}?${params.toString()}`;
  }, [collection, queryString, sortString, limitString, omitString]);

  const { data, error, isLoading, mutate } = useSWR<T[]>(key, swrFetcher);

  // An explicit refetch means "from the server", even if the key is still fresh.
  const refetch = useCallback(() => {
    if (key) expireFreshness(key);
    void mutate();
  }, [mutate, key]);

  const snapshot = useMemo(
    () => ({
      data: data ?? null,
      isLoading,
      error: error instanceof Error ? error : error ? new Error('Unknown error') : null,
    }),
    [data, isLoading, error]
  );

  return { ...useFrozenDuringTransition(snapshot), refetch };
}

/**
 * Hook to fetch a single document from MongoDB via API
 */
export function useDoc<T>(
  collection: string | null,
  id: string | null
): UseDocResult<T> {
  const key = collection && id ? `/api/db/${collection}/${id}` : null;

  const { data, error, isLoading, mutate } = useSWR<T>(key, swrFetcher);

  const refetch = useCallback(() => {
    if (key) expireFreshness(key);
    void mutate();
  }, [mutate, key]);

  const snapshot = useMemo(
    () => ({
      data: data ?? null,
      isLoading,
      error: error instanceof Error ? error : error ? new Error('Unknown error') : null,
    }),
    [data, isLoading, error]
  );

  return { ...useFrozenDuringTransition(snapshot), refetch };
}

/**
 * Hook to create a document
 */
export function useCreateDoc() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const createDoc = async (collection: string, data: any) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await apiFetch(`/api/db/${collection}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        throw new Error(`Failed to create document: ${response.statusText}`);
      }

      const result = await response.json();
      return result.data;
    } catch (err) {
      // Offline: hand back a document carrying a temp id so the caller can
      // keep working. The queue swaps in the server's id when it replays.
      if (isNetworkError(err)) {
        const tempId = enqueueMutation({ method: 'POST', collection, body: data });
        return { ...data, id: tempId, _id: tempId, __offline: true };
      }
      const error = err instanceof Error ? err : new Error('Unknown error');
      setError(error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  return { createDoc, isLoading, error };
}

/**
 * Hook to update a document
 */
export function useUpdateDoc() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const updateDoc = async (collection: string, id: string, data: any) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await apiFetch(`/api/db/${collection}/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        throw new Error(`Failed to update document: ${response.statusText}`);
      }

      const result = await response.json();
      return result.data;
    } catch (err) {
      if (isNetworkError(err)) {
        enqueueMutation({ method: 'PATCH', collection, docId: id, body: data });
        return { ...data, id, __offline: true };
      }
      const error = err instanceof Error ? err : new Error('Unknown error');
      setError(error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  return { updateDoc, isLoading, error };
}

/**
 * Hook to delete a document
 */
export function useDeleteDoc() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const deleteDoc = async (collection: string, id: string) => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await apiFetch(`/api/db/${collection}/${id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error(`Failed to delete document: ${response.statusText}`);
      }

      return true;
    } catch (err) {
      if (isNetworkError(err)) {
        enqueueMutation({ method: 'DELETE', collection, docId: id });
        return true;
      }
      const error = err instanceof Error ? err : new Error('Unknown error');
      setError(error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  return { deleteDoc, isLoading, error };
}
