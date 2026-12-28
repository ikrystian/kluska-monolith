import { isObjectId, newObjectId } from './object-id';

/**
 * Writes waiting to reach the server.
 *
 * An entry stays on the phone until the server has answered it: a missing
 * network, a restarting server or an expired session only postpone it. A write
 * the server refuses for good is kept too, marked `refused`, until the athlete
 * sends it again or gives it up — nothing is dropped silently.
 *
 * This file knows nothing about fetch, React or the browser (see
 * lib/offline-queue for the wiring), so its rules are covered by plain tests.
 */

export type QueuedMethod = 'POST' | 'PATCH' | 'DELETE';

export interface QueuedMutation {
  /** Queue entry id, distinct from the document id. */
  id: string;
  method: QueuedMethod;
  collection: string;
  /** Target document. A create already carries the id the document will have. */
  docId: string;
  body?: Record<string, unknown>;
  /** With a change to a document no screen may have read yet: the rest of it, to show meanwhile. Never sent. */
  base?: Record<string, unknown>;
  createdAt: number;
  /** The account that made the write; no other session may send it. */
  userId: string;
  /** Goes up with every change, so an answer to an older version can't remove a newer one. */
  rev: number;
  /** Sent at least once: even without an answer, the server may already have it. */
  tried?: boolean;
  /** How many times the server failed on this write (HTTP 500). */
  serverErrors?: number;
  /** The server refused it for good. */
  refused?: { status: number; message?: string };
}

export type SendOutcome =
  | { state: 'sent'; data?: unknown }
  /** No answer at all. */
  | { state: 'offline' }
  /** The server can't take anything right now (restart, overload, rate limit). */
  | { state: 'busy'; retryAfterMs?: number }
  /** The server failed on this particular write. */
  | { state: 'failed'; status: number; message?: string }
  | { state: 'refused'; status: number; message?: string }
  | { state: 'signed-out' };

/** What became of a document's writes: `waiting` means they go out later on their own. */
export type Settled =
  | { state: 'sent'; data?: unknown }
  | { state: 'waiting' }
  | { state: 'refused'; status: number; message?: string };

export interface QueueDeps {
  /** The signed-in account, or `null`. */
  userId: () => string | null;
  send: (entry: QueuedMutation) => Promise<SendOutcome>;
  read: () => string | null;
  /** Throws when the entries did not fit. */
  write: (serialised: string) => void;
  schedule: (run: () => void, delayMs: number) => () => void;
  /** Runs `job` unless another tab is already sending; resolves to `false` then. */
  exclusive?: (job: () => Promise<void>) => Promise<boolean>;
  /** The server has accepted a write, whenever and by whichever run of the app it was made. */
  onSent?: (entry: QueuedMutation, data: unknown) => void;
}

const RETRY_DELAYS_MS = [5_000, 15_000, 45_000, 120_000, 300_000];
/** After this many failures (about 20 minutes) the write itself is the problem, not the moment. */
const MAX_SERVER_ERRORS = 8;
/** Writes of an account that never came back to this phone. */
const FOREIGN_ENTRY_TTL_MS = 60 * 24 * 60 * 60_000;

const keyOf = (collection: string, docId: string) => `${collection}/${docId}`;

export class MutationQueue {
  private readonly listeners = new Set<() => void>();
  private readonly waiters = new Map<string, Set<(result: Settled) => void>>();
  private readonly snapshots = new Map<string, readonly QueuedMutation[]>();
  private readonly deps: QueueDeps;
  private parsed: { raw: string | null; entries: QueuedMutation[] } = { raw: null, entries: [] };
  /** Set when the storage refuses writes: the entries then live only in memory. */
  private volatile: QueuedMutation[] | null = null;
  private draining: Promise<void> | null = null;
  private cancelRetry: (() => void) | null = null;
  private attempt = 0;

  constructor(deps: QueueDeps) {
    this.deps = deps;
    this.reload();
  }

  // ---------- reading

  /** Another tab may have changed the stored entries; called before every change and every send. */
  private reload(): void {
    if (this.volatile) return;
    const raw = this.deps.read();
    if (raw !== this.parsed.raw) this.parsed = { raw, entries: parseEntries(raw) };
  }

  private entries(): QueuedMutation[] {
    return this.volatile ?? this.parsed.entries;
  }

  private own(): QueuedMutation[] {
    const user = this.deps.userId();
    return user ? this.entries().filter((entry) => entry.userId === user) : [];
  }

  /** The create of this document was refused, so its later writes have nothing to apply to. */
  private isBlocked(entry: QueuedMutation, entries: QueuedMutation[]): boolean {
    return entry.method !== 'POST' && entries.some((other) => other.method === 'POST' && other.refused && isSameDoc(other, entry));
  }

  /** Writes that will go out on their own, oldest first; without a collection — all of them. */
  waiting(collection?: string): QueuedMutation[] {
    const own = this.own();
    return own.filter((entry) => (!collection || entry.collection === collection) && !entry.refused && !this.isBlocked(entry, own));
  }

  /** Like `waiting`, but the same array as long as nothing changed (for React). */
  snapshot(collection: string): readonly QueuedMutation[] {
    const next = this.waiting(collection);
    const previous = this.snapshots.get(collection);
    const unchanged =
      previous?.length === next.length && previous.every((entry, i) => entry.id === next[i].id && entry.rev === next[i].rev);
    if (unchanged) return previous;
    this.snapshots.set(collection, next);
    return next;
  }

  refused(): QueuedMutation[] {
    return this.own().filter((entry) => entry.refused);
  }

  /** Whether the server still lacks something about this document, refused writes included. */
  hasWrites(collection: string, docId: string): boolean {
    return this.own().some((entry) => entry.collection === collection && entry.docId === docId);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  // ---------- changing

  private change(update: (entries: QueuedMutation[]) => QueuedMutation[]): void {
    this.reload();
    const next = update(this.entries());
    const raw = JSON.stringify(next);
    try {
      this.deps.write(raw);
      this.volatile = null;
      this.parsed = { raw, entries: next };
    } catch {
      this.volatile = next;
    }
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }

  /** To be called when another tab changed the queue, or somebody else signed in. */
  refresh(): void {
    this.reload();
    this.notify();
  }

  /**
   * Records a write. Changes to a document that is still waiting are folded into
   * the waiting entry, so an autosave every few seconds stays one request.
   *
   * `tried` says the request has already gone out without an answer. An entry
   * like that may be on the server, so it is never folded into: the server would
   * recognise the repeated create and skip whatever was added to it.
   */
  add(input: Pick<QueuedMutation, 'method' | 'collection' | 'docId' | 'body' | 'base' | 'tried'> & { userId?: string }): void {
    const userId = input.userId ?? this.deps.userId();
    if (!userId) throw new Error('Nobody is signed in');
    const entry: QueuedMutation = {
      id: newObjectId(),
      method: input.method,
      collection: input.collection,
      docId: input.docId,
      ...(input.body ? { body: JSON.parse(JSON.stringify(input.body)) } : {}),
      ...(input.base ? { base: JSON.parse(JSON.stringify(input.base)) } : {}),
      createdAt: Date.now(),
      userId,
      rev: 1,
      ...(input.tried ? { tried: true } : {}),
    };

    this.change((entries) => {
      const isRelated = (other: QueuedMutation) => other.userId === userId && isSameDoc(other, entry);
      const related = entries.filter(isRelated);

      if (entry.method === 'DELETE') {
        const others = entries.filter((other) => !isRelated(other));
        const neverSent = related.some((other) => other.method === 'POST' && (!other.tried || other.refused));
        return neverSent && !entry.tried ? others : [...others, entry];
      }

      const last = related.at(-1);
      // About to be deleted: there will be nothing left to change.
      if (last?.method === 'DELETE') return entries;
      const takesMore = last && (last.method === 'PATCH' || (last.method === 'POST' && (!last.tried || last.refused)));
      if (!takesMore) return [...entries, entry];
      const { refused: _refused, serverErrors: _serverErrors, ...kept } = last;
      const folded: QueuedMutation = {
        ...kept,
        body: { ...last.body, ...entry.body },
        ...(last.method === 'PATCH' && entry.base ? { base: entry.base } : {}),
        rev: last.rev + 1,
      };
      return entries.map((other) => (other.id === last.id ? folded : other));
    });
    // It has just been tried, so the next attempt can wait a moment.
    if (input.tried && !this.draining && !this.cancelRetry) this.retryLater();
  }

  /** Sends the refused writes again. */
  retryRefused(): Promise<void> {
    const ids = new Set(this.refused().map((entry) => entry.id));
    this.change((entries) =>
      entries.map((entry) => {
        if (!ids.has(entry.id)) return entry;
        const { refused: _refused, serverErrors: _serverErrors, ...kept } = entry;
        return { ...kept, rev: entry.rev + 1 };
      })
    );
    return this.flush();
  }

  /** Gives up the refused writes, along with the later changes to documents that were never created. */
  discardRefused(): void {
    const own = this.own();
    const ids = new Set(own.filter((entry) => entry.refused || this.isBlocked(entry, own)).map((entry) => entry.id));
    this.change((entries) => entries.filter((entry) => !ids.has(entry.id)));
  }

  /** Forgets everything of one account. */
  clear(userId: string): void {
    this.change((entries) => entries.filter((entry) => entry.userId !== userId));
  }

  /** Brings entries saved by older versions of the app up to date; see `migrateEntries`. */
  adoptOldEntries(): void {
    const user = this.deps.userId();
    if (!user) return;
    const migrated = migrateEntries(this.entries(), user, Date.now());
    if (migrated) this.change(() => migrated);
  }

  // ---------- sending

  /**
   * Sends what is waiting, oldest first, and resolves when nothing more can be
   * done now. Whatever is left goes out later: on the retry timer or the next call.
   */
  flush(): Promise<void> {
    if (this.draining) return this.draining;
    this.cancelRetry?.();
    this.cancelRetry = null;
    if (this.waiting().length === 0) return Promise.resolve();

    // Started in a microtask, so `draining` is set before the job can finish and clear it.
    this.draining = Promise.resolve().then(async () => {
      let emptied = false;
      const job = async () => {
        emptied = await this.drain();
      };
      try {
        if (!this.deps.exclusive) await job();
        else if (!(await this.deps.exclusive(job))) this.retryLater();
      } finally {
        this.draining = null;
      }
      // Something was added after the round's last look at the queue.
      if (emptied && this.waiting().length > 0) return this.flush();
      this.settleRemaining();
    });
    return this.draining;
  }

  /** One round. `true` when it got to the end, `false` when something has to wait for another one. */
  private async drain(): Promise<boolean> {
    /** Documents the server failed on in this round; their later writes must not overtake. */
    const skipped = new Set<string>();

    for (;;) {
      this.reload();
      const entry = this.waiting().find((candidate) => !skipped.has(keyOf(candidate.collection, candidate.docId)));
      if (!entry) break;

      if (!entry.tried) this.update(entry.id, (current) => ({ ...current, tried: true }));
      const outcome = await this.deps.send(entry);
      const key = keyOf(entry.collection, entry.docId);

      if (outcome.state === 'sent') {
        this.attempt = 0;
        // Edited while it was on its way: the newer version still has to go.
        this.change((entries) => entries.filter((current) => current.id !== entry.id || current.rev !== entry.rev));
        this.deps.onSent?.(entry, outcome.data);
        if (!this.hasDocument(entry)) this.settle(key, { state: 'sent', data: outcome.data });
        continue;
      }
      // Goes on after the next sign-in, whoever calls `flush` then.
      if (outcome.state === 'signed-out') return false;
      if (outcome.state === 'offline' || outcome.state === 'busy') {
        this.retryLater(outcome.state === 'busy' ? outcome.retryAfterMs : undefined);
        return false;
      }

      const serverErrors = outcome.state === 'failed' ? (entry.serverErrors ?? 0) + 1 : 0;
      if (outcome.state === 'failed' && serverErrors < MAX_SERVER_ERRORS) {
        this.update(entry.id, (current) => ({ ...current, serverErrors }));
        skipped.add(key);
        continue;
      }
      const refused = { status: outcome.status, ...(outcome.message ? { message: outcome.message } : {}) };
      // Edited in the meantime: the new version may be fine, let it try.
      this.update(entry.id, (current) => (current.rev === entry.rev ? { ...current, refused } : current));
      if (this.refused().some((current) => current.id === entry.id)) this.settle(key, { state: 'refused', ...refused });
    }

    if (skipped.size === 0) return true;
    this.retryLater();
    return false;
  }

  private update(id: string, apply: (entry: QueuedMutation) => QueuedMutation): void {
    this.change((entries) => entries.map((entry) => (entry.id === id ? apply(entry) : entry)));
  }

  private hasDocument(entry: QueuedMutation): boolean {
    return this.entries().some((other) => other.userId === entry.userId && isSameDoc(other, entry));
  }

  private retryLater(afterMs?: number): void {
    this.cancelRetry?.();
    const delay = afterMs ?? RETRY_DELAYS_MS[Math.min(this.attempt, RETRY_DELAYS_MS.length - 1)];
    this.attempt += 1;
    this.cancelRetry = this.deps.schedule(() => {
      this.cancelRetry = null;
      void this.flush();
    }, delay);
  }

  /**
   * Resolves once the server has answered every write to a document, or as soon
   * as it is clear they have to wait — at the latest after `timeoutMs`.
   */
  settled(collection: string, docId: string, timeoutMs: number): Promise<Settled> {
    const key = keyOf(collection, docId);
    const mine = this.entries().filter((entry) => keyOf(entry.collection, entry.docId) === key);
    if (mine.length === 0) return Promise.resolve({ state: 'sent' });
    const refused = mine.find((entry) => entry.refused)?.refused;
    if (refused) return Promise.resolve({ state: 'refused', ...refused });
    // The session has just expired: nothing goes out before the next sign-in.
    if (this.waiting().length === 0) return Promise.resolve({ state: 'waiting' });

    return new Promise((resolve) => {
      const waiters = this.waiters.get(key) ?? new Set();
      const done = (result: Settled) => {
        cancel();
        waiters.delete(done);
        resolve(result);
      };
      const cancel = this.deps.schedule(() => done({ state: 'waiting' }), timeoutMs);
      waiters.add(done);
      this.waiters.set(key, waiters);
      void this.flush();
    });
  }

  private settle(key: string, result: Settled): void {
    for (const waiter of [...(this.waiters.get(key) ?? [])]) waiter(result);
    this.waiters.delete(key);
  }

  /** The round is over: whoever still waits for an answer is told it will take longer. */
  private settleRemaining(): void {
    for (const key of [...this.waiters.keys()]) this.settle(key, { state: 'waiting' });
  }
}

function isSameDoc(a: QueuedMutation, b: QueuedMutation): boolean {
  return a.collection === b.collection && a.docId === b.docId;
}

function parseEntries(raw: string | null): QueuedMutation[] {
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Older versions of the app saved entries without an owner (the queue used to be
 * emptied on sign-out, so they belong to whoever is signed in) and named new
 * documents with a temporary id the server never saw. Returns `null` when there
 * is nothing to bring up to date.
 */
export function migrateEntries(entries: QueuedMutation[], userId: string, now: number): QueuedMutation[] | null {
  const kept = entries.filter((entry) => !entry.userId || entry.userId === userId || now - entry.createdAt < FOREIGN_ENTRY_TTL_MS);
  const old = kept.filter((entry) => !entry.userId);
  if (old.length === 0) return kept.length === entries.length ? null : kept;

  let raw = JSON.stringify(kept);
  for (const { docId } of old) {
    // Replaced everywhere: other waiting entries may point at the same new document.
    if (!isObjectId(docId)) raw = raw.replaceAll(JSON.stringify(docId), JSON.stringify(newObjectId()));
  }
  return (JSON.parse(raw) as QueuedMutation[]).map((entry) =>
    entry.userId
      ? entry
      : {
          ...entry,
          userId,
          rev: 1,
          // The old queue did not record whether it had already tried.
          tried: true,
          ...(entry.method === 'POST' ? { body: { ...entry.body, _id: entry.docId } } : {}),
        }
  );
}
