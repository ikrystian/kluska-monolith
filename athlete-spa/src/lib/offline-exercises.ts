import { apiFetchRemote, setLocalReadInterceptor, toAbsoluteMediaUrl } from '@/lib/api-client';
import { invalidateMatching } from '@/lib/cache-invalidation';
import { clearOfflineMedia, setOfflineMedia } from '@/lib/offline-media';
import { whenIdle } from '@/lib/idle';
import { SETUP_GROUPS } from '@/components/shared/exercises/setup';
import type { Exercise } from '@/lib/types';
import { t } from '@/i18n';

/**
 * Offline exercise library ("Pobierz dane" in the profile settings).
 *
 * Downloads every exercise the athlete can see plus its media into IndexedDB.
 * Once a pack exists, every GET to `/api/db/exercises…` made through
 * `apiFetch` is answered locally — the Mongo-style filters the screens build
 * (`buildExerciseFilter`, `visibleExercisesScope`, `useDoc`) are evaluated in
 * memory, so search and filters need no server at all. Media URLs resolve to
 * blob: URLs via `resolveMediaUrl`.
 *
 * Media stays on the device across logouts (it isn't account-specific), so a
 * later download only fetches what's missing; the exercise documents — which
 * include private and trainer exercises — are dropped on logout.
 */

const DB_NAME = 'athlete-spa-offline';
const DB_VERSION = 1;
const KV_STORE = 'kv';
const MEDIA_STORE = 'media';
const EXERCISES_KEY = 'exercises';
const META_KEY = 'exercises-meta';

const DOWNLOAD_CONCURRENCY = 6;
const PROGRESS_THROTTLE_MS = 150;

export interface OfflinePackMeta {
  downloadedAt: string;
  exerciseCount: number;
  mediaCount: number;
  failedMedia: number;
  withAnimations: boolean;
}

export interface OfflineDownloadProgress {
  phase: 'exercises' | 'media' | 'saving';
  done: number;
  total: number;
  bytes: number;
  failed: number;
}

export interface OfflineExercisesState {
  /** The stored pack has been read (or found missing). */
  ready: boolean;
  meta: OfflinePackMeta | null;
  /** Bytes of media held on the device. */
  mediaBytes: number;
  progress: OfflineDownloadProgress | null;
  error: string | null;
}

// --- IndexedDB ---------------------------------------------------------------

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(KV_STORE)) db.createObjectStore(KV_STORE);
      if (!db.objectStoreNames.contains(MEDIA_STORE)) db.createObjectStore(MEDIA_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  dbPromise.catch(() => {
    dbPromise = null;
  });
  return dbPromise;
}

function promisify<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withStore<T>(
  name: string,
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  return promisify(run(db.transaction(name, mode).objectStore(name)));
}

async function readAllMedia(): Promise<[string, Blob][]> {
  const db = await openDb();
  const store = db.transaction(MEDIA_STORE, 'readonly').objectStore(MEDIA_STORE);
  const [keys, blobs] = await Promise.all([promisify(store.getAllKeys()), promisify(store.getAll())]);
  return keys.map((key, i) => [String(key), blobs[i] as Blob]);
}

// --- State -------------------------------------------------------------------

let state: OfflineExercisesState = { ready: false, meta: null, mediaBytes: 0, progress: null, error: null };
const listeners = new Set<() => void>();

function setState(patch: Partial<OfflineExercisesState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

export function subscribeOfflineExercises(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getOfflineExercisesState(): OfflineExercisesState {
  return state;
}

/** The pack in memory; `null` = no pack or not read yet. */
let exercises: Exercise[] | null = null;
let byId = new Map<string, Exercise>();

/*
 * The pack is read in three steps, because all of it (12 MB of documents and
 * thousands of media files) used to be read at every app start:
 *  - whether there is one (`metaLoaded`): at once, a single small record;
 *  - the exercise documents: when something first asks for exercises;
 *  - the media: at the same moment, or when the app goes idle, if that is sooner.
 */
let docsLoaded: Promise<void> | null = null;
let mediaLoaded: Promise<void> | null = null;
/** Bumped when the documents / media are dropped, so a read under way can't bring them back. */
let docsVersion = 0;
let mediaVersion = 0;

async function loadMeta(): Promise<void> {
  try {
    const meta = await withStore<OfflinePackMeta | undefined>(KV_STORE, 'readonly', (s) => s.get(META_KEY));
    setState({ ready: true, meta: meta ?? null });
  } catch {
    // IndexedDB unavailable (private mode, storage blocked): online-only.
    setState({ ready: true, meta: null });
  }
}

function loadDocs(): Promise<void> {
  docsLoaded ??= (async () => {
    const version = docsVersion;
    const docs = await withStore<Exercise[] | undefined>(KV_STORE, 'readonly', (s) => s.get(EXERCISES_KEY)).catch(
      () => undefined
    );
    if (version !== docsVersion) return;
    exercises = docs ?? null;
    byId = new Map((exercises ?? []).map((ex) => [docId(ex), ex]));
    if (!exercises) setState({ meta: null });
  })();
  return docsLoaded;
}

function loadMedia(): Promise<void> {
  mediaLoaded ??= (async () => {
    const version = mediaVersion;
    const media = await readAllMedia().catch(() => null);
    if (!media || version !== mediaVersion) return;
    setOfflineMedia(media);
    setState({ mediaBytes: media.reduce((sum, [, blob]) => sum + blob.size, 0) });
  })();
  return mediaLoaded;
}

/** Resolves to whether exercises can be answered from the pack, with its documents and media in place. */
async function packReady(): Promise<boolean> {
  await metaLoaded;
  if (!state.meta) return false;
  await Promise.all([loadDocs(), loadMedia()]);
  return exercises !== null;
}

/** Forgets the documents in memory, including a read of them under way. */
function dropDocs() {
  docsVersion += 1;
  docsLoaded = null;
  exercises = null;
  byId = new Map();
}

let metaLoaded = loadMeta();
// The media outlive a logout and are used without a pack too.
whenIdle(() => void loadMedia(), 5000);

// --- Local query evaluation --------------------------------------------------

type Filter = Record<string, unknown>;

class UnsupportedQuery extends Error {}

const docId = (doc: Exercise) => String(doc.id ?? (doc as unknown as { _id?: string })._id ?? '');

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Values at a dotted path, descending into arrays the way Mongo does. */
function valuesAt(node: unknown, path: string[], flattenLeaf = true): unknown[] {
  if (path.length === 0) {
    return flattenLeaf && Array.isArray(node) ? node : [node];
  }
  if (Array.isArray(node)) return node.flatMap((item) => valuesAt(item, path, flattenLeaf));
  if (!isPlainObject(node)) return [];
  const [head, ...rest] = path;
  if (!(head in node) || node[head] === undefined) return [];
  return valuesAt(node[head], rest, flattenLeaf);
}

const looseEquals = (a: unknown, b: unknown) =>
  a === b || (a != null && b != null && typeof a !== 'object' && String(a) === String(b));

const regexCache = new Map<string, RegExp>();
function toRegExp(pattern: unknown, options: unknown): RegExp {
  const key = `${String(pattern)}/${String(options ?? '')}`;
  let rx = regexCache.get(key);
  if (!rx) {
    rx = new RegExp(String(pattern), String(options ?? ''));
    regexCache.set(key, rx);
  }
  return rx;
}

function matchCondition(doc: Record<string, unknown>, field: string, cond: unknown): boolean {
  const path = field.split('.');
  const values = field === '_id' ? [docId(doc as unknown as Exercise)] : valuesAt(doc, path);

  if (!isPlainObject(cond) || !Object.keys(cond).some((k) => k.startsWith('$'))) {
    if (cond === null) return values.length === 0 || values.includes(null);
    if (isPlainObject(cond)) throw new UnsupportedQuery('object equality');
    return values.some((v) => looseEquals(v, cond));
  }

  return Object.entries(cond).every(([op, arg]) => {
    switch (op) {
      case '$eq':
        return values.some((v) => looseEquals(v, arg));
      case '$ne':
        return arg === null ? values.some((v) => v != null) : !values.some((v) => looseEquals(v, arg));
      case '$in':
        return Array.isArray(arg) && values.some((v) => arg.some((a) => looseEquals(v, a)));
      case '$nin':
        return Array.isArray(arg) && !values.some((v) => arg.some((a) => looseEquals(v, a)));
      case '$exists':
        return arg ? values.length > 0 : values.length === 0;
      case '$regex': {
        const rx = toRegExp(arg, cond.$options);
        return values.some((v) => typeof v === 'string' && rx.test(v));
      }
      case '$options':
        return true;
      case '$elemMatch': {
        if (!isPlainObject(arg)) throw new UnsupportedQuery('$elemMatch');
        const arrays = valuesAt(doc, path, false).filter(Array.isArray);
        return arrays.some((items) =>
          items.some((item) =>
            isPlainObject(item) && !Object.keys(arg).some((k) => k.startsWith('$'))
              ? matchFilter(item, arg)
              : matchCondition({ v: item }, 'v', arg)
          )
        );
      }
      default:
        throw new UnsupportedQuery(op);
    }
  });
}

function matchFilter(doc: Record<string, unknown>, filter: Filter): boolean {
  return Object.entries(filter).every(([key, cond]) => {
    switch (key) {
      case '$and':
        return (cond as Filter[]).every((f) => matchFilter(doc, f));
      case '$or':
        return (cond as Filter[]).some((f) => matchFilter(doc, f));
      case '$nor':
        return !(cond as Filter[]).some((f) => matchFilter(doc, f));
      default:
        if (key.startsWith('$')) throw new UnsupportedQuery(key);
        return matchCondition(doc, key, cond);
    }
  });
}

const collator = new Intl.Collator('pl', { numeric: true });

function compareValues(a: unknown, b: unknown): number {
  if (a === b) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return collator.compare(String(a), String(b));
}

function sortDocs(docs: Exercise[], sort: Record<string, number>): Exercise[] {
  const keys = Object.entries(sort);
  const first = (doc: Exercise, field: string) =>
    field === '_id' ? docId(doc) : valuesAt(doc, field.split('.'))[0];
  return [...docs].sort((a, b) => {
    for (const [field, dir] of keys) {
      const diff = compareValues(first(a, field), first(b, field));
      if (diff !== 0) return dir < 0 ? -diff : diff;
    }
    return 0;
  });
}

const EXERCISES_PATH = /^\/api\/db\/exercises(?:\/([^/?]+))?$/;

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

const isMainExercise = (doc: Exercise) => doc.variantOf == null || doc.variantOf === '';

function isMuscleGroupLeaf(cond: unknown): boolean {
  if (typeof cond !== 'object' || cond === null || Array.isArray(cond)) return false;
  const obj = cond as Record<string, unknown>;
  const keys = Object.keys(obj);
  if (keys.length !== 1) return false;
  const key = keys[0];
  if (key !== 'mainMuscleGroups.name' && key !== 'muscleGroup') return false;
  return typeof obj[key] === 'string';
}

/** Extracts the selected muscle-group condition from a query (ignoring text `$regex`). */
function extractMuscleGroupFilter(filter: Filter): Filter | null {
  if (typeof filter !== 'object' || filter === null || Array.isArray(filter)) return null;
  if (isMuscleGroupLeaf(filter)) return filter;
  if (Array.isArray(filter.$or) && filter.$or.length > 0 && filter.$or.every(isMuscleGroupLeaf)) {
    return { $or: filter.$or };
  }
  if (Array.isArray(filter.$and)) {
    const found = filter.$and
      .map((part) => (typeof part === 'object' && part !== null ? extractMuscleGroupFilter(part as Filter) : null))
      .filter((part): part is Filter => part !== null);
    if (found.length === 1) return found[0];
    if (found.length > 1) return { $and: found };
  }
  return null;
}

/**
 * Local twin of the server's `groupVariants=1` (lib/exercise-variant-query):
 * main exercises that match themselves or through one of their variants.
 * When a muscle-group filter is active, a main exercise with a different
 * main muscle group is not pulled in — matching variants are shown directly.
 */
function groupMainExercises(
  all: Exercise[],
  matched: Exercise[],
  matchesMuscle: (doc: Exercise) => boolean
): { result: Exercise[]; matchingVariants: Map<string, number> } {
  const byId = new Map(all.map((doc) => [docId(doc), doc]));
  const includedIds = new Set<string>();
  const matchingVariants = new Map<string, number>();

  for (const doc of matched) {
    if (isMainExercise(doc)) {
      includedIds.add(docId(doc));
      continue;
    }
    const parentId = String(doc.variantOf);
    const parent = byId.get(parentId);
    if (parent && isMainExercise(parent) && matchesMuscle(parent)) {
      includedIds.add(parentId);
      matchingVariants.set(parentId, (matchingVariants.get(parentId) ?? 0) + 1);
    } else {
      includedIds.add(docId(doc));
    }
  }

  return {
    result: all.filter((doc) => includedIds.has(docId(doc))),
    matchingVariants,
  };
}

/** Main exercise id → how many of `docs` are its variants. */
function countVariants(docs: Exercise[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const doc of docs) {
    if (!isMainExercise(doc)) counts.set(String(doc.variantOf), (counts.get(String(doc.variantOf)) ?? 0) + 1);
  }
  return counts;
}

/** Local twin of the server's `variantCount` / `matchingVariantCount` on main exercises. */
function withVariantCounts(
  all: Exercise[],
  docs: Exercise[],
  matching?: Map<string, number>,
  matchesMuscle: (doc: Exercise) => boolean = () => true
): Exercise[] {
  const counts = countVariants(all.filter((doc) => !isMainExercise(doc) && matchesMuscle(doc)));
  if (counts.size === 0) return docs;
  return docs.map((doc) => {
    const variantCount = isMainExercise(doc) ? counts.get(docId(doc)) : undefined;
    if (!variantCount) return doc;
    const matchingVariantCount = matching?.get(docId(doc));
    return { ...doc, variantCount, ...(matchingVariantCount ? { matchingVariantCount } : {}) };
  });
}

/** Answers an exercises GET from the pack; `undefined` = let the server handle it. */
function answerLocally(path: string): Response | undefined {
  if (!exercises) return undefined;
  const url = new URL(path, 'http://local');
  const match = EXERCISES_PATH.exec(url.pathname);
  if (!match) return undefined;

  const id = match[1];
  if (id) {
    const doc = byId.get(decodeURIComponent(id));
    // Unknown id (e.g. created on another device since the download): ask the server.
    return doc ? jsonResponse({ data: doc }) : undefined;
  }

  try {
    const params = url.searchParams;
    const query = params.get('query');
    const filter = query ? (JSON.parse(query) as Filter) : {};
    const groupVariants = params.get('groupVariants') === '1';
    const variantCounts = groupVariants || params.get('variantCounts') === '1';
    const muscleFilter = extractMuscleGroupFilter(filter);
    const matchesMuscle = (doc: Exercise) =>
      !muscleFilter || matchFilter(doc as unknown as Record<string, unknown>, muscleFilter);
    let result = Object.keys(filter).length
      ? exercises.filter((doc) => matchFilter(doc as unknown as Record<string, unknown>, filter))
      : exercises;
    let matchingVariants: Map<string, number> | undefined;
    if (groupVariants) {
      const grouped = groupMainExercises(exercises, result, matchesMuscle);
      result = grouped.result;
      matchingVariants = grouped.matchingVariants;
    }

    if (params.get('count') === '1') return jsonResponse({ total: result.length });

    const sort = params.get('sort');
    if (sort) result = sortDocs(result, JSON.parse(sort));
    const skip = Number(params.get('skip')) || 0;
    const limit = Number(params.get('limit')) || 0;
    if (skip || limit) result = result.slice(skip, limit ? skip + limit : undefined);
    if (variantCounts) result = withVariantCounts(exercises, result, matchingVariants, matchesMuscle);
    return jsonResponse({ data: result });
  } catch {
    // A filter shape this evaluator doesn't know — the server stays the source of truth.
    return undefined;
  }
}

async function savePack(docs: Exercise[], meta: OfflinePackMeta) {
  const db = await openDb();
  const tx = db.transaction(KV_STORE, 'readwrite');
  tx.objectStore(KV_STORE).put(docs, EXERCISES_KEY);
  tx.objectStore(KV_STORE).put(meta, META_KEY);
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Keeps the pack in step with the athlete's own create/edit/delete of exercises. */
async function applyWrite(path: string, method: string, response: Response): Promise<void> {
  // First, so that unrelated writes don't pull the pack into memory.
  const match = EXERCISES_PATH.exec(path.split('?')[0]);
  if (!match) return;
  if (!(await packReady()) || !exercises || !state.meta) return;

  let next = exercises;
  if (method === 'DELETE' && match[1]) {
    next = exercises.filter((ex) => docId(ex) !== match[1]);
  } else if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
    const payload = (await response.json().catch(() => null)) as { data?: Exercise } | null;
    const doc = payload?.data;
    if (!doc) return;
    const id = docId(doc);
    next = byId.has(id) ? exercises.map((ex) => (docId(ex) === id ? doc : ex)) : [...exercises, doc];
  } else {
    return;
  }

  exercises = next;
  byId = new Map(next.map((ex) => [docId(ex), ex]));
  const meta = { ...state.meta, exerciseCount: next.length };
  setState({ meta });
  await savePack(next, meta).catch(() => undefined);
}

setLocalReadInterceptor({
  async read(path) {
    if (!path.startsWith('/api/db/exercises')) return undefined;
    return (await packReady()) ? answerLocally(path) : undefined;
  },
  afterWrite: applyWrite,
});

// --- Download ----------------------------------------------------------------

/** Remote media URLs an exercise shows: thumbnail, muscle images and (optionally) the animation clip. */
function mediaUrlsOf(exercise: Exercise, withAnimations: boolean): string[] {
  const urls = [exercise.mediaUrl, exercise.image];
  for (const group of [...(exercise.mainMuscleGroups ?? []), ...(exercise.secondaryMuscleGroups ?? [])]) {
    urls.push(group?.imageUrl);
  }
  if (withAnimations) {
    urls.push(exercise.setup?.find((s) => s.group === SETUP_GROUPS.animation)?.value);
  }
  return urls
    .filter((url): url is string => Boolean(url))
    .map(toAbsoluteMediaUrl)
    // YouTube pages can't be stored; data:/blob: are already local.
    .filter((url) => /^https?:/.test(url) && !/youtube\.com|youtu\.be/.test(url));
}

let controller: AbortController | null = null;

export async function downloadOfflineExercises({ withAnimations }: { withAnimations: boolean }): Promise<void> {
  if (controller) return;
  controller = new AbortController();
  const { signal } = controller;
  const progress: OfflineDownloadProgress = { phase: 'exercises', done: 0, total: 0, bytes: 0, failed: 0 };
  setState({ progress: { ...progress }, error: null });

  try {
    // Ask the browser not to evict the pack under storage pressure.
    void navigator.storage?.persist?.().catch(() => undefined);

    const sort = encodeURIComponent(JSON.stringify({ name: 1, _id: 1 }));
    const res = await apiFetchRemote(`/api/db/exercises?sort=${sort}`, { signal });
    if (!res.ok) throw new Error(t('Serwer odpowiedział {status}', { status: res.status }));
    const docs = ((await res.json()) as { data?: Exercise[] }).data ?? [];

    const wanted = new Set(docs.flatMap((ex) => mediaUrlsOf(ex, withAnimations)));
    const stored = new Set(
      (await withStore(MEDIA_STORE, 'readonly', (s) => s.getAllKeys())).map(String)
    );
    const queue = [...wanted].filter((url) => !stored.has(url));

    Object.assign(progress, { phase: 'media', total: queue.length });
    let lastEmit = 0;
    const emit = (force = false) => {
      const now = Date.now();
      if (!force && now - lastEmit < PROGRESS_THROTTLE_MS) return;
      lastEmit = now;
      setState({ progress: { ...progress } });
    };
    emit(true);

    let cursor = 0;
    const worker = async () => {
      while (cursor < queue.length) {
        signal.throwIfAborted();
        const url = queue[cursor++];
        try {
          const media = await fetch(url, { signal });
          if (!media.ok) throw new Error(String(media.status));
          const blob = await media.blob();
          await withStore(MEDIA_STORE, 'readwrite', (s) => s.put(blob, url));
          progress.bytes += blob.size;
        } catch (err) {
          if (signal.aborted) throw err;
          progress.failed += 1;
        }
        progress.done += 1;
        emit();
      }
    };
    await Promise.all(Array.from({ length: DOWNLOAD_CONCURRENCY }, worker));

    signal.throwIfAborted();
    progress.phase = 'saving';
    emit(true);

    // Media no longer referenced (deleted exercises, animations switched off).
    const stale = [...stored].filter((url) => !wanted.has(url));
    if (stale.length) {
      const db = await openDb();
      const tx = db.transaction(MEDIA_STORE, 'readwrite');
      for (const url of stale) tx.objectStore(MEDIA_STORE).delete(url);
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }

    await savePack(docs, {
      downloadedAt: new Date().toISOString(),
      exerciseCount: docs.length,
      mediaCount: wanted.size - progress.failed,
      failedMedia: progress.failed,
      withAnimations,
    });
    dropDocs();
    mediaVersion += 1;
    mediaLoaded = null;
    metaLoaded = loadMeta();
    await packReady();
    invalidateMatching((key) => key.startsWith('/api/db/exercises'));
    setState({ progress: null });
  } catch (err) {
    setState({
      progress: null,
      error: signal.aborted
        ? null
        : err instanceof TypeError
          ? t('Brak połączenia z serwerem.')
          : err instanceof Error
            ? err.message
            : t('Nie udało się pobrać danych.'),
    });
  } finally {
    controller = null;
  }
}

/** Stops a running download; media fetched so far is kept and skipped next time. */
export function cancelOfflineDownload(): void {
  controller?.abort();
}

/** Removes the whole pack, media included ("Usuń dane offline"). */
export async function deleteOfflineExercises(): Promise<void> {
  cancelOfflineDownload();
  try {
    const db = await openDb();
    const tx = db.transaction([KV_STORE, MEDIA_STORE], 'readwrite');
    tx.objectStore(KV_STORE).clear();
    tx.objectStore(MEDIA_STORE).clear();
    await new Promise<void>((resolve) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Nothing stored.
  }
  dropDocs();
  mediaVersion += 1;
  clearOfflineMedia();
  setState({ meta: null, mediaBytes: 0, error: null });
  invalidateMatching((key) => key.startsWith('/api/db/exercises'));
}

/**
 * Logout: the exercise documents belong to this account (private and trainer
 * exercises), the media doesn't — keep it so the next download is quick.
 */
export function clearOfflineExerciseData(): void {
  cancelOfflineDownload();
  dropDocs();
  setState({ meta: null, error: null });
  void openDb()
    .then((db) => {
      const tx = db.transaction(KV_STORE, 'readwrite');
      tx.objectStore(KV_STORE).clear();
    })
    .catch(() => undefined);
}
