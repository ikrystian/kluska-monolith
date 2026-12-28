import type { QueuedMutation } from './mutation-queue';

/**
 * What the screens show while writes wait for the network: the data last read
 * from the server with the athlete's own unsent changes applied. Documents the
 * server has not seen yet carry `__offline: true`.
 */

type Doc = Record<string, unknown>;

/** `undefined` — only the server can tell. */
type Verdict = boolean | undefined;

const idOf = (doc: Doc) => (doc.id ?? doc._id) as string | undefined;
const isRecord = (value: unknown): value is Doc => typeof value === 'object' && value !== null && !Array.isArray(value);

const every = (verdicts: Verdict[]): Verdict => (verdicts.includes(false) ? false : verdicts.includes(undefined) ? undefined : true);
const some = (verdicts: Verdict[]): Verdict => (verdicts.includes(true) ? true : verdicts.includes(undefined) ? undefined : false);

function compare(a: unknown, b: unknown): number {
  if (a === b) return 0;
  // As in MongoDB: a missing value comes before any other.
  if (a === undefined || a === null) return -1;
  if (b === undefined || b === null) return 1;
  return (a as number) < (b as number) ? -1 : 1;
}

/** Dates travel as ISO texts, so texts are compared with texts and numbers with numbers. */
const isOrdered = (a: unknown, b: unknown) => typeof a === typeof b && (typeof a === 'string' || typeof a === 'number');

function meets(value: unknown, operator: string, operand: unknown): Verdict {
  const equals = (other: unknown) => (value ?? null) === other || (Array.isArray(value) && value.includes(other));
  switch (operator) {
    case '$eq':
      return isRecord(operand) || Array.isArray(operand) ? undefined : equals(operand);
    case '$ne':
      return isRecord(operand) || Array.isArray(operand) ? undefined : !equals(operand);
    case '$in':
      return Array.isArray(operand) ? operand.some(equals) : undefined;
    case '$exists':
      return (value !== undefined) === Boolean(operand);
    case '$gte':
      return isOrdered(value, operand) ? compare(value, operand) >= 0 : value === undefined ? false : undefined;
    case '$gt':
      return isOrdered(value, operand) ? compare(value, operand) > 0 : value === undefined ? false : undefined;
    case '$lte':
      return isOrdered(value, operand) ? compare(value, operand) <= 0 : value === undefined ? false : undefined;
    case '$lt':
      return isOrdered(value, operand) ? compare(value, operand) < 0 : value === undefined ? false : undefined;
    default:
      return undefined;
  }
}

/** Whether the server would find `doc` with `query`, as far as it can be told here. */
function matches(doc: Doc, query: Doc = {}): Verdict {
  return every(
    Object.entries(query).map(([key, condition]): Verdict => {
      if (condition === undefined) return true;
      if (key === '$or' || key === '$and') {
        const verdicts = (condition as Doc[]).map((part) => matches(doc, part));
        return key === '$or' ? some(verdicts) : every(verdicts);
      }
      if (key.startsWith('$')) return undefined;

      let value: unknown = doc;
      for (const step of key.split('.')) {
        // A path through a list matches any of its items; that is left to the server.
        if (Array.isArray(value)) return undefined;
        value = isRecord(value) ? value[step] : undefined;
      }
      return isRecord(condition)
        ? every(Object.entries(condition).map(([operator, operand]) => meets(value, operator, operand)))
        : meets(value, '$eq', condition);
    })
  );
}

function patchedBy(doc: Doc, writes: readonly QueuedMutation[]): Doc {
  const changes = writes.filter((write) => write.method === 'PATCH');
  return changes.length === 0 ? doc : Object.assign({}, doc, ...changes.map((write) => write.body));
}

/** The unsent document as the server will have it; `null` when these writes say too little to show one. */
function unsentDoc(writes: readonly QueuedMutation[]): Doc | null {
  if (writes.some((write) => write.method === 'DELETE')) return null;
  const create = writes.find((write) => write.method === 'POST');
  const base = create ? { createdAt: new Date(create.createdAt).toISOString() } : writes.find((write) => write.base)?.base;
  if (!base) return null;
  const { docId } = writes[0];
  return { ...Object.assign({}, base, ...writes.map((write) => write.body)), id: docId, _id: docId, __offline: true };
}

/** One document; `null` when it is about to be deleted, or unknown both here and on the server. */
export function overlayDoc<T>(data: T | null, id: string, unsent: readonly QueuedMutation[]): T | null {
  const writes = unsent.filter((write) => write.docId === id);
  if (writes.length === 0) return data;
  if (writes.some((write) => write.method === 'DELETE')) return null;
  return (data ? patchedBy(data as Doc, writes) : unsentDoc(writes)) as T | null;
}

/** A list read with `query`, `sort` and `limit`. Returns `data` itself when nothing unsent concerns it. */
export function overlayList<T>(
  data: T[] | null,
  unsent: readonly QueuedMutation[],
  query?: Doc,
  options: { sort?: Record<string, 1 | -1>; limit?: number } = {}
): T[] | null {
  if (unsent.length === 0) return data;

  const byDoc = new Map<string, QueuedMutation[]>();
  for (const write of unsent) byDoc.set(write.docId, [...(byDoc.get(write.docId) ?? []), write]);

  let changed = false;
  const rows: Doc[] = [];
  for (const row of (data ?? []) as Doc[]) {
    const id = idOf(row);
    const writes = id ? byDoc.get(id) : undefined;
    if (!writes) {
      rows.push(row);
      continue;
    }
    changed = true;
    byDoc.delete(id!);
    if (writes.some((write) => write.method === 'DELETE')) continue;
    const patched = patchedBy(row, writes);
    // E.g. a workout finished without a network leaves the "in progress" list.
    const leaves = matches(patched, query) === false && matches(row, query) !== false;
    if (!leaves) rows.push(patched);
  }

  for (const writes of byDoc.values()) {
    const doc = unsentDoc(writes);
    if (!doc || !matches(doc, query)) continue;
    changed = true;
    rows.push(doc);
  }
  if (!changed) return data;

  const order = Object.entries(options.sort ?? {});
  if (order.length > 0) {
    rows.sort((a, b) => {
      for (const [key, direction] of order) {
        const difference = compare(a[key], b[key]) * direction;
        if (difference !== 0) return difference;
      }
      return 0;
    });
  }
  return (options.limit ? rows.slice(0, options.limit) : rows) as T[];
}
