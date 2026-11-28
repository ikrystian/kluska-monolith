/**
 * Pure planning of health writes for ONE source + device, so the prune rules
 * can be checked without a database (`scripts/health-check.ts`). `store.ts`
 * loads the rows that source already has, calls a planner and executes the
 * result with `bulkWrite`.
 *
 * Rules (plan, "Architektura", 4 and 5):
 *  - A fetched window is authoritative PER DATA TYPE: what the source no
 *    longer returns inside it is removed, and nothing outside it is. The prune
 *    scope therefore has to be exactly the scope that was fetched — same field,
 *    same bound — and may only be given after that type was fetched completely.
 *  - A daily row is shared by several types, so pruning one type only removes
 *    that type's field. The row itself goes when no value is left.
 *  - There are no transactions; every step may be repeated. Only rows that
 *    really differ are written, so an identical second sync reports 0 changes.
 */
import {
  DAILY_FIELDS,
  SLEEP_STAGES,
  type DailyField,
  type HealthBodySampleRow,
  type HealthDailyRow,
  type HealthSleepRow,
  type HealthWorkoutRow,
} from './types';
import { isDateKey } from './civil';

// ---------------------------------------------------------------------------
// Daily metrics
// ---------------------------------------------------------------------------

export interface DailyFieldResult {
  field: DailyField;
  /** Date key → the value the source returned. 0 is a real value. */
  values: Record<string, number>;
  /**
   * Date range that was fetched completely: `[from, toExclusive)`, open-ended
   * without `toExclusive` (the `date >= D` filters). It bounds the pruning
   * only — a value the source did return is always written.
   */
  scope: { from: string; toExclusive?: string };
}

/**
 * Scope of a result that must not prune anything: an incomplete fetch, or a
 * Health Connect field whose permission is no longer granted.
 */
export const NO_PRUNE_SCOPE: DailyFieldResult['scope'] = { from: '9999-12-31', toExclusive: '9999-12-31' };

export interface DailyWritePlan {
  /** Rows to insert or change: `$set` the values, `$unset` the fields the source dropped. */
  upserts: Array<{ date: string; set: Partial<Record<DailyField, number>>; unset: DailyField[] }>;
  /** Dates whose row has no value left. */
  deletes: string[];
  /** Dates inserted, modified or deleted. */
  changed: number;
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/**
 * A scope whose bounds are not date keys covers nothing. Date keys compare as
 * strings, so a malformed bound (`''`, `'2026-1-5'`) would otherwise sort
 * before every real date and turn the scope into "everything".
 */
const inDailyScope = (date: string, scope: DailyFieldResult['scope']): boolean =>
  isDateKey(scope.from) &&
  (scope.toExclusive === undefined || isDateKey(scope.toExclusive)) &&
  date >= scope.from &&
  (scope.toExclusive === undefined || date < scope.toExclusive);

/**
 * Plans the daily rows of one source + device. `existing` are that source's
 * stored rows (any range — rows the results do not touch are left alone).
 * Fields no result mentions are never touched.
 *
 * `existing` must hold the rows of the LIVE connection only. Values are
 * compared, `connectionId` is not: a row left behind by an earlier connection
 * would be found equal, keep its dead `connectionId` and stay hidden.
 */
export function planDailyWrite(existing: HealthDailyRow[], results: DailyFieldResult[]): DailyWritePlan {
  const stored = new Map<string, HealthDailyRow>();
  for (const row of existing) stored.set(row.date, row);

  // Values first, so that a date one result names is never pruned by another
  // result of the same field (a type fetched in several chunks).
  const sets = new Map<string, Map<DailyField, number>>();
  for (const result of results) {
    for (const [date, value] of Object.entries(result.values)) {
      if (!isDateKey(date) || !isNumber(value)) continue;
      let fields = sets.get(date);
      if (!fields) {
        fields = new Map();
        sets.set(date, fields);
      }
      // `-0` equals a stored 0, but would be written as a negative zero where the row is new.
      fields.set(result.field, value === 0 ? 0 : value);
    }
  }

  const unsets = new Map<string, Set<DailyField>>();
  for (const result of results) {
    for (const row of existing) {
      if (!inDailyScope(row.date, result.scope)) continue;
      if (!isNumber(row[result.field]) || sets.get(row.date)?.has(result.field)) continue;
      let fields = unsets.get(row.date);
      if (!fields) {
        fields = new Set();
        unsets.set(row.date, fields);
      }
      fields.add(result.field);
    }
  }

  // A stored row without any value (an interrupted earlier write) is not
  // data; one inside a fetched scope is swept instead of staying forever.
  for (const row of existing) {
    if (DAILY_FIELDS.some(field => isNumber(row[field])) || unsets.has(row.date)) continue;
    if (results.some(result => inDailyScope(row.date, result.scope))) unsets.set(row.date, new Set());
  }

  const plan: DailyWritePlan = { upserts: [], deletes: [], changed: 0 };
  const touched = [...new Set([...sets.keys(), ...unsets.keys()])].sort();
  for (const date of touched) {
    const row = stored.get(date);
    const dropped = unsets.get(date) ?? new Set<DailyField>();

    const set: Partial<Record<DailyField, number>> = {};
    for (const [field, value] of sets.get(date) ?? []) {
      if (!row || row[field] !== value) set[field] = value;
    }
    const unset = DAILY_FIELDS.filter(field => dropped.has(field));

    const incoming = sets.get(date);
    const valuesLeft = DAILY_FIELDS.some(
      field => incoming?.has(field) || (row !== undefined && isNumber(row[field]) && !dropped.has(field))
    );
    if (!valuesLeft) {
      if (row) plan.deletes.push(date);
      continue;
    }
    if (Object.keys(set).length > 0 || unset.length > 0) plan.upserts.push({ date, set, unset });
  }
  plan.changed = plan.upserts.length + plan.deletes.length;
  return plan;
}

// ---------------------------------------------------------------------------
// Keyed rows: body samples, sleep sessions, workouts
// ---------------------------------------------------------------------------

export interface KeyedWritePlan<T> {
  /** Rows that are new or differ from the stored one. */
  upserts: T[];
  /** Keys (`keyOf`) of stored rows the source no longer has inside the scope. */
  deleteKeys: string[];
  /** The stored rows behind `deleteKeys`, for callers whose key is not a single column. */
  deleteRows: T[];
  /** Rows inserted, modified or deleted. */
  changed: number;
}

/**
 * Plans the keyed rows of one source + device.
 *  - `incoming` rows are written when new or not `equal` to the stored one,
 *    in or out of scope: the source did return them.
 *  - Stored rows are deleted only when `inScope` holds and the source did not
 *    return them. Pass `() => false` when the fetch was incomplete.
 * `keyOf` defaults to `sourceId`; body samples use `bodySampleKey`, because a
 * weight and a body-fat reading of one weigh-in may share an id.
 *
 * As with `planDailyWrite`, `existing` must hold the rows of the LIVE
 * connection only: the equality helpers below do not look at `connectionId`.
 */
export function planKeyedWrite<T extends { sourceId: string }>(args: {
  existing: T[];
  incoming: T[];
  inScope: (row: T) => boolean;
  equal: (a: T, b: T) => boolean;
  keyOf?: (row: T) => string;
}): KeyedWritePlan<T> {
  const keyOf = args.keyOf ?? ((row: T) => row.sourceId);

  const stored = new Map<string, T>();
  for (const row of args.existing) stored.set(keyOf(row), row);

  // A source that repeats a key gets its last word.
  const incoming = new Map<string, T>();
  for (const row of args.incoming) incoming.set(keyOf(row), row);

  const upserts: T[] = [];
  for (const [key, row] of incoming) {
    const current = stored.get(key);
    if (!current || !args.equal(current, row)) upserts.push(row);
  }

  const deleteKeys: string[] = [];
  const deleteRows: T[] = [];
  for (const [key, row] of stored) {
    if (incoming.has(key) || !args.inScope(row)) continue;
    deleteKeys.push(key);
    deleteRows.push(row);
  }

  return { upserts, deleteKeys, deleteRows, changed: upserts.length + deleteKeys.length };
}

/** Key of a body sample inside one source + device (mirrors the unique index). */
export const bodySampleKey = (row: Pick<HealthBodySampleRow, 'kind' | 'sourceId'>): string =>
  `${row.kind}:${row.sourceId}`;

// ---------------------------------------------------------------------------
// Scope predicates
// ---------------------------------------------------------------------------
// Each mirrors the filter its type is fetched with: SAME field, SAME bound. A
// predicate on the civil `date` instead would delete a 07:00 weigh-in of day
// D-7 when a run starts its window at 10:00 on D-7 — the source was never
// asked about 07:00, so its silence means nothing.
//
// `endExclusive` is for windows closed on both sides (a Health Connect upload
// of one chunk); the Google filters are open-ended.

const within = (value: Date, start: Date, endExclusive?: Date): boolean => {
  const ms = value.getTime();
  return ms >= start.getTime() && (endExclusive === undefined || ms < endExclusive.getTime());
};

/** Weight and body fat: list filter `sample_time.physical_time >= start` → `at >= start`. */
export function bodySampleInScope(start: Date, endExclusive?: Date): (row: Pick<HealthBodySampleRow, 'at'>) => boolean {
  return row => within(row.at, start, endExclusive);
}

/** Sleep: reconcile filter `sleep.interval.end_time >= start` → `endAt >= start`. */
export function sleepInScope(start: Date, endExclusive?: Date): (row: Pick<HealthSleepRow, 'endAt'>) => boolean {
  return row => within(row.endAt, start, endExclusive);
}

/**
 * Workouts: the reconcile filter is `civil_start_time >= start − 1 day` (civil
 * time, hence the margin), which covers every row with `startAt >= start`.
 */
export function workoutInScope(start: Date, endExclusive?: Date): (row: Pick<HealthWorkoutRow, 'startAt'>) => boolean {
  return row => within(row.startAt, start, endExclusive);
}

// ---------------------------------------------------------------------------
// Equality
// ---------------------------------------------------------------------------
// Value fields only. `ownerId`, `source` and `deviceKey` are the planner's
// partition, and `connectionId`, `syncedAt` and the Mongoose timestamps change
// without the reading changing — comparing them would rewrite every row on
// every sync.

type Comparable = string | number | boolean | Date | null | undefined;

/** `null` and a missing field are the same "no value"; dates compare by instant. */
function sameValue(a: Comparable, b: Comparable): boolean {
  if (a == null || b == null) return a == null && b == null;
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  return a === b;
}

function sameFields<T>(a: T, b: T, fields: ReadonlyArray<keyof T>): boolean {
  return fields.every(field => sameValue(a[field] as Comparable, b[field] as Comparable));
}

const BODY_SAMPLE_VALUE_FIELDS: ReadonlyArray<keyof HealthBodySampleRow> = [
  'kind',
  'sourceId',
  'at',
  'offsetMin',
  'date',
  'value',
];

const SLEEP_VALUE_FIELDS: ReadonlyArray<keyof HealthSleepRow> = [
  'sourceId',
  'startAt',
  'endAt',
  'date',
  'isMainSleep',
  'kind',
  'minutesAsleep',
  'minutesInBed',
  'minutesAwake',
  'sourceUpdatedAt',
];

const WORKOUT_VALUE_FIELDS: ReadonlyArray<keyof HealthWorkoutRow> = [
  'sourceId',
  'activityType',
  'rawType',
  'title',
  'startAt',
  'endAt',
  'date',
  'durationS',
  'distanceM',
  'kcal',
  'avgHr',
  'steps',
  'elevationGainM',
  'sourceUpdatedAt',
];

export function bodySampleEqual(a: HealthBodySampleRow, b: HealthBodySampleRow): boolean {
  return sameFields(a, b, BODY_SAMPLE_VALUE_FIELDS);
}

export function sleepEqual(a: HealthSleepRow, b: HealthSleepRow): boolean {
  return (
    sameFields(a, b, SLEEP_VALUE_FIELDS) &&
    SLEEP_STAGES.every(stage => sameValue(a.stageMinutes?.[stage], b.stageMinutes?.[stage]))
  );
}

export function workoutEqual(a: HealthWorkoutRow, b: HealthWorkoutRow): boolean {
  return sameFields(a, b, WORKOUT_VALUE_FIELDS);
}
