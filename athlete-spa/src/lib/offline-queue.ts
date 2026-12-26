import { apiFetch, getStoredToken } from '@/lib/api-client';
import { decodeToken } from '@/lib/auth-token';
import { MutationQueue, type QueuedMutation, type QueuedMethod, type SendOutcome } from '@/lib/mutation-queue';
import { getNetworkStatusSnapshot, subscribeToNetworkStatus } from '@/lib/network-status';
import { clearPersistedCache } from '@/lib/swr-cache';

/**
 * The app's queue of unsent writes (rules: lib/mutation-queue), kept in
 * localStorage and sent when the app starts, comes back to the foreground,
 * regains the network or somebody signs in — and on a timer in between.
 */

/** Unlike the rest of the storage, this survives signing out: see AuthContext. */
export const OFFLINE_QUEUE_STORAGE_KEY = 'athlete-spa:offline-queue';
const LOCK_NAME = 'athlete-spa:offline-queue';

const MIN_TIMEOUT_MS = 30_000;
/** 4 kB/s: a large run on a weak mobile network must not be cut off half way. */
const SLOWEST_BYTES_PER_MS = 4;

/** Statuses that say "not now", whatever the write is. */
const BUSY_STATUSES = [408, 425, 429, 502, 503, 504];

let tokenOwner: { token: string | null; userId: string | null } = { token: null, userId: null };

/** The account the stored session belongs to. Unlike React state, right at any moment. */
function getSignedInUserId(): string | null {
  const token = getStoredToken();
  if (token !== tokenOwner.token) tokenOwner = { token, userId: token ? decodeToken(token)?.sub ?? null : null };
  return tokenOwner.userId;
}

/** What a workout in progress saves by itself changes nothing but its log. */
const DRAFT_FIELDS = ['exercises', 'autoFinishAt'];

function isWorkoutDraft({ collection, method, body = {} }: Pick<QueuedMutation, 'collection' | 'method' | 'body'>): boolean {
  if (collection !== 'workoutLogs') return false;
  return method === 'POST' ? body.status === 'in-progress' : method === 'PATCH' && Object.keys(body).every((key) => DRAFT_FIELDS.includes(key));
}

/** Writes repeated many times a day that feed only a few reads; no need to refetch the whole app after them. */
function readsAffectedBy(write: Pick<QueuedMutation, 'collection' | 'method' | 'body'>): ((key: string) => boolean) | undefined {
  if (isWorkoutDraft(write)) return (key) => key.startsWith('/api/db/workoutLogs');
  if (write.collection === 'waterEntries') return (key) => key.startsWith('/api/db/waterEntries') || key.startsWith('/api/athlete/hydration');
  return undefined;
}

export type Write = Pick<QueuedMutation, 'method' | 'collection' | 'docId' | 'body'>;

/** One attempt at one write, with every way it can end told apart. */
async function sendWrite(write: Write): Promise<SendOutcome> {
  const { method, collection, docId } = write;
  const body = method === 'DELETE' ? undefined : JSON.stringify(write.body ?? {});
  // Without a limit a request on a dead connection hangs for minutes and holds up the queue.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), MIN_TIMEOUT_MS + (body?.length ?? 0) / SLOWEST_BYTES_PER_MS);

  try {
    const response = await apiFetch(
      method === 'POST' ? `/api/db/${collection}` : `/api/db/${collection}/${docId}`,
      { method, signal: abort.signal, ...(body ? { headers: { 'Content-Type': 'application/json' }, body } : {}) },
      { affects: readsAffectedBy(write) }
    );
    const answer = await response.json().catch(() => null);

    if (response.ok) return { state: 'sent', data: answer?.data };
    // Deleted already, perhaps by this very request a moment ago.
    if (method === 'DELETE' && response.status === 404) return { state: 'sent' };
    if (response.status === 401) return { state: 'signed-out' };
    if (BUSY_STATUSES.includes(response.status)) {
      const seconds = Number(response.headers.get('Retry-After'));
      return { state: 'busy', ...(seconds > 0 ? { retryAfterMs: seconds * 1000 } : {}) };
    }
    return {
      state: response.status >= 500 ? 'failed' : 'refused',
      status: response.status,
      message: typeof answer?.error === 'string' ? answer.error : response.statusText || undefined,
    };
  } catch {
    // fetch rejects only when no answer arrived.
    return { state: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

type SentListener = (write: QueuedMutation, data: any) => void;
const sentListeners = new Set<SentListener>();

/** Calls `listener` for every write from the queue the server accepts, also one left by an earlier run of the app. */
export function onQueuedWriteSent(listener: SentListener): () => void {
  sentListeners.add(listener);
  return () => sentListeners.delete(listener);
}

export const offlineQueue = new MutationQueue({
  userId: getSignedInUserId,
  send: sendWrite,
  onSent: (write, data) => {
    for (const listener of sentListeners) listener(write, data);
  },
  read: () => {
    try {
      return localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    } catch {
      return null;
    }
  },
  write: (serialised) => {
    try {
      localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, serialised);
    } catch {
      // Full. The copy of what the server already has matters less than what it hasn't got yet.
      clearPersistedCache();
      localStorage.setItem(OFFLINE_QUEUE_STORAGE_KEY, serialised);
    }
  },
  schedule: (run, delayMs) => {
    const timer = setTimeout(run, delayMs);
    return () => clearTimeout(timer);
  },
  ...(typeof navigator !== 'undefined' && navigator.locks
    ? {
        exclusive: (job: () => Promise<void>) =>
          navigator.locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => {
            if (!lock) return false;
            await job();
            return true;
          }),
      }
    : {}),
});

/** Sends what is waiting. Does nothing while the phone itself says there is no network. */
export function flushOfflineQueue(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return Promise.resolve();
  return offlineQueue.flush();
}

/** To be called at start and after every sign-in: the queue belongs to the account now signed in. */
export function resumeOfflineQueue(): void {
  offlineQueue.adoptOldEntries();
  offlineQueue.refresh();
  void flushOfflineQueue();
}

/** Forgets the signed-in account's unsent writes; for when the account itself is deleted. */
export function clearOfflineQueue(): void {
  const userId = getSignedInUserId();
  if (userId) offlineQueue.clear(userId);
}

/**
 * Sends a write now, or leaves it in the queue when that is impossible at the
 * moment. Throws only when the server looked at the write and said no.
 */
export async function sendOrQueue(write: Write): Promise<{ queued: boolean; data?: any }> {
  // Read before the request: an expired session is forgotten as soon as it is answered.
  const userId = getSignedInUserId() ?? undefined;

  // Something about this document is still waiting, and this write must not overtake it.
  if (offlineQueue.hasWrites(write.collection, write.docId)) {
    offlineQueue.add(write);
    void flushOfflineQueue();
    return { queued: true };
  }

  const outcome = await sendWrite(write);
  if (outcome.state === 'sent') return { queued: false, data: outcome.data };
  if (outcome.state === 'refused' || outcome.state === 'failed') {
    throw new Error(`${outcome.message ?? 'Request failed'} (HTTP ${outcome.status})`);
  }
  offlineQueue.add({ ...write, userId, tried: true });
  return { queued: true };
}

subscribeToNetworkStatus(() => {
  if (getNetworkStatusSnapshot()) void flushOfflineQueue();
});

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === OFFLINE_QUEUE_STORAGE_KEY) offlineQueue.refresh();
  });
  // Timers stand still while the phone is locked, so a planned retry may be long overdue.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void flushOfflineQueue();
  });
}

export type { QueuedMethod, QueuedMutation };
