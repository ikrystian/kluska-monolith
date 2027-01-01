import { useState, useCallback, useMemo } from 'react';
import useSWR from 'swr';
import { apiFetch } from '@/lib/api-client';
import { expireFreshness } from '@/lib/cache-freshness';
import { isObjectId, newObjectId } from '@/lib/object-id';
import { sendOrQueue } from '@/lib/offline-queue';
import { overlayDoc, overlayList } from '@/lib/unsent-overlay';
import { useUnsentWrites } from '@/hooks/usePendingMutations';
import { useFrozenDuringTransition } from '@/lib/page-transition';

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

/** A read the server answered with an error; the status tells "gone" from "broken". */
export class HttpError extends Error {
  constructor(readonly status: number, statusText: string) {
    super(`Failed to fetch: ${statusText || status}`);
  }
}

/**
 * The thing does not exist or is not this athlete's to see. Any other error
 * (server down, no network) means we simply do not know.
 */
export function isMissing(error: unknown): boolean {
  return error instanceof HttpError && [400, 403, 404].includes(error.status);
}

export async function swrFetcher(url: string) {
  const response = await apiFetch(url);
  if (!response.ok) {
    throw new HttpError(response.status, response.statusText);
  }
  const result = await response.json();
  return result.data;
}

/** For endpoints that return the payload directly rather than wrapped in `{ data }`. */
export async function jsonFetcher<T = unknown>(url: string): Promise<T> {
  const response = await apiFetch(url);
  if (!response.ok) {
    throw new HttpError(response.status, response.statusText);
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
 * The athlete's own unsent changes are already applied (lib/unsent-overlay):
 * what was logged without a network is on the list, marked `__offline`.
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
  const unsent = useUnsentWrites(collection);

  // An explicit refetch means "from the server", even if the key is still fresh.
  const refetch = useCallback(() => {
    if (key) expireFreshness(key);
    void mutate();
  }, [mutate, key]);

  const snapshot = useMemo(
    () => ({
      data: overlayList(data ?? null, unsent, query, options),
      isLoading,
      error: error instanceof Error ? error : error ? new Error('Unknown error') : null,
    }),
    // `query` and `options` are new objects on every render; their texts are not.
    [data, unsent, queryString, sortString, limitString, isLoading, error]
  );

  return { ...useFrozenDuringTransition(snapshot), refetch };
}

/**
 * Hook to fetch a single document from MongoDB via API
 *
 * `error` is set only when the read failed. A document that does not exist is
 * `data: null` without an error, so a screen shows `LoadError` for the first
 * and `NotFound` for the second.
 */
export function useDoc<T>(
  collection: string | null,
  id: string | null
): UseDocResult<T> {
  const key = collection && id ? `/api/db/${collection}/${id}` : null;

  const { data, error, isLoading, mutate } = useSWR<T>(key, swrFetcher);
  const unsent = useUnsentWrites(key ? collection : null);

  const refetch = useCallback(() => {
    if (key) expireFreshness(key);
    void mutate();
  }, [mutate, key]);

  const snapshot = useMemo(() => {
    const doc = id ? overlayDoc(data ?? null, id, unsent) : null;
    return {
      data: doc,
      // Something saved here a moment ago is known in full before the server has it.
      isLoading: isLoading && !doc,
      error: isMissing(error) ? null : error instanceof Error ? error : error ? new Error('Unknown error') : null,
    };
  }, [data, id, unsent, isLoading, error]);

  return { ...useFrozenDuringTransition(snapshot), refetch };
}

/**
 * Hooks that change documents. When there is no network, the server is down or
 * the session has expired, the write is kept on the phone and sent later
 * (lib/offline-queue); the result then carries `__offline: true`. They throw
 * only when the server refused the write.
 */
function useWrite<Args extends unknown[], Result>(run: (...args: Args) => Promise<Result>, failure: string) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const execute = async (...args: Args): Promise<Result> => {
    setIsLoading(true);
    setError(null);
    try {
      return await run(...args);
    } catch (err) {
      const error = new Error(`${failure}: ${err instanceof Error ? err.message : 'Unknown error'}`);
      setError(error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  return { execute, isLoading, error };
}

async function createDocument(collection: string, data: any): Promise<any> {
  // The final id, given here, so a create repeated after a lost answer is recognised by the server.
  const id = isObjectId(data?._id) ? data._id : newObjectId();
  const { queued, data: saved } = await sendOrQueue({ method: 'POST', collection, docId: id, body: { ...data, _id: id } });
  return queued ? { ...data, id, _id: id, __offline: true } : saved;
}

async function updateDocument(collection: string, id: string, data: any): Promise<any> {
  const { queued, data: saved } = await sendOrQueue({ method: 'PATCH', collection, docId: id, body: data });
  return queued ? { ...data, id, __offline: true } : saved;
}

async function deleteDocument(collection: string, id: string): Promise<true> {
  await sendOrQueue({ method: 'DELETE', collection, docId: id });
  return true;
}

/**
 * Hook to create a document
 */
export function useCreateDoc() {
  const { execute, ...state } = useWrite(createDocument, 'Failed to create document');
  return { createDoc: execute, ...state };
}

/**
 * Hook to update a document
 */
export function useUpdateDoc() {
  const { execute, ...state } = useWrite(updateDocument, 'Failed to update document');
  return { updateDoc: execute, ...state };
}

/**
 * Hook to delete a document
 */
export function useDeleteDoc() {
  const { execute, ...state } = useWrite(deleteDocument, 'Failed to delete document');
  return { deleteDoc: execute, ...state };
}
