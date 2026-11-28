/**
 * Executes the write plans of `write-plan.ts`: the one place health rows are
 * written and pruned. The Google sync and the Health Connect upload both come
 * through here, each with the key of the rows it owns (`HealthRowKey`).
 *
 * The planners decide what changes; this file loads the rows they need and
 * runs the result (plan, "Architektura", 4 to 6):
 *  - the prune scope is exactly what was fetched and is passed on untouched —
 *    nothing here widens it;
 *  - in a daily row only the fetched fields are set or unset, and the row goes
 *    when the plan says no value is left;
 *  - only the rows a plan names are written, so an identical second sync
 *    writes nothing and reports 0;
 *  - every row written carries the `connectionId` of the key.
 *
 * There are no transactions. Every function may be run again after a failure
 * and ends with the same rows.
 */
import type { AnyBulkWriteOperation, Model, Types } from 'mongoose';
import { connectToDatabase } from '@/lib/mongodb';
import { HealthBodySample } from '@/models/HealthBodySample';
import { HealthDailyMetric } from '@/models/HealthDailyMetric';
import { HealthSleepSession } from '@/models/HealthSleepSession';
import { HealthWorkout } from '@/models/HealthWorkout';
import { isDateKey } from './civil';
import { healthLog } from './log';
import {
  HEALTH_SOURCES,
  SLEEP_STAGES,
  type BodySampleKind,
  type HealthBodySampleRow,
  type HealthDailyRow,
  type HealthRowKey,
  type HealthSleepRow,
  type HealthSource,
  type HealthWorkoutRow,
  type StageMinutes,
} from './types';
import {
  bodySampleEqual,
  bodySampleInScope,
  bodySampleKey,
  planDailyWrite,
  planKeyedWrite,
  sleepEqual,
  sleepInScope,
  workoutEqual,
  workoutInScope,
  type DailyFieldResult,
} from './write-plan';

/**
 * Window a keyed fetch (body samples, sleep, workouts) covered completely:
 * `[start, endExclusive)`, open-ended without `endExclusive`. It is compared
 * with the column the fetch was filtered on — see the predicates in `write-plan.ts`.
 */
export interface WriteScope {
  start: Date;
  endExclusive?: Date;
}

type RowModel = Model<any>;

/** The collections that hold health values. */
const ROW_MODELS: ReadonlyArray<RowModel> = [HealthDailyMetric, HealthBodySample, HealthSleepSession, HealthWorkout];

const OBJECT_ID_RE = /^[0-9a-f]{24}$/i;
/** Mongoose bookkeeping no planner looks at. */
const WITHOUT_BOOKKEEPING = '-__v -createdAt -updatedAt';

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const isInstant = (value: unknown): value is Date => value instanceof Date && !Number.isNaN(value.getTime());

// ---------------------------------------------------------------------------
// Keys and filters
// ---------------------------------------------------------------------------

function isSource(value: unknown): value is HealthSource {
  return (HEALTH_SOURCES as readonly unknown[]).includes(value);
}

/**
 * The key as exactly its four columns. Every filter below is built from it,
 * and a missing `ownerId` or `connectionId` would turn "the rows of this
 * connection" into "the rows of everyone" — so a malformed key stops the write
 * before it reaches the database. Callers may pass a wider object (a row):
 * nothing but the four columns is taken from it.
 */
function rowKey(key: HealthRowKey): HealthRowKey {
  const { ownerId, source, deviceKey, connectionId } = key;
  if (
    !isText(ownerId) ||
    !isSource(source) ||
    typeof deviceKey !== 'string' ||
    typeof connectionId !== 'string' ||
    !OBJECT_ID_RE.test(connectionId)
  ) {
    throw new TypeError('Invalid health row key');
  }
  return { ownerId, source, deviceKey, connectionId };
}

/** The writer's share of a collection: all its rows, whichever connection wrote them. */
const partitionOf = (key: HealthRowKey) => ({ ownerId: key.ownerId, source: key.source, deviceKey: key.deviceKey });

/**
 * Removes what an earlier connection of the same owner, source and device left
 * behind. The planners compare values and not `connectionId`, and a daily
 * upsert sets only the fetched fields: without this a stale row would either be
 * found equal and stay hidden under its dead connection, or be updated and
 * come back with fields the new connection never fetched. A user has one
 * connection per source, so this cannot hit a live row. After it, every row of
 * the partition carries the key's `connectionId`.
 */
async function removeLeftovers(model: RowModel, key: HealthRowKey): Promise<void> {
  const result = await model.deleteMany({ ...partitionOf(key), connectionId: { $ne: key.connectionId } });
  const rows = result.deletedCount ?? 0;
  if (rows > 0) {
    healthLog('store.leftovers_removed', { userId: key.ownerId, source: key.source, model: model.modelName, rows });
  }
}

/**
 * One unordered `bulkWrite`. `throwOnValidationError`: without it Mongoose
 * leaves out an operation it cannot cast and reports success for the rest, and
 * the caller would count a row that was never written.
 */
async function execute(model: RowModel, operations: Array<AnyBulkWriteOperation<any>>): Promise<void> {
  if (operations.length === 0) return;
  await model.bulkWrite(operations, { ordered: false, throwOnValidationError: true });
}

// ---------------------------------------------------------------------------
// Daily metrics
// ---------------------------------------------------------------------------

/**
 * Dates the planner has to see: every date a result names and every date a
 * result may prune, as one range. Mirrors the planner's own checks — an entry
 * it would skip (a malformed date, a value that is not a number) and a scope
 * that covers nothing (`NO_PRUNE_SCOPE`, a malformed bound) add nothing.
 * `null` when there is nothing to write and nothing to prune.
 */
function dailyLoadRange(results: DailyFieldResult[]): { $gte: string; $lt?: string; $lte?: string } | null {
  let from: string | undefined;
  let lastNamed: string | undefined;
  let endExclusive: string | undefined;
  let openEnded = false;
  const startAt = (date: string) => {
    if (from === undefined || date < from) from = date;
  };

  for (const result of results) {
    for (const [date, value] of Object.entries(result.values)) {
      if (!isDateKey(date) || !isNumber(value)) continue;
      startAt(date);
      if (lastNamed === undefined || date > lastNamed) lastNamed = date;
    }
    const scope = result.scope;
    if (!isDateKey(scope.from)) continue;
    if (scope.toExclusive === undefined) {
      startAt(scope.from);
      openEnded = true;
    } else if (isDateKey(scope.toExclusive) && scope.from < scope.toExclusive) {
      startAt(scope.from);
      if (endExclusive === undefined || scope.toExclusive > endExclusive) endExclusive = scope.toExclusive;
    }
  }

  if (from === undefined) return null;
  if (openEnded) return { $gte: from };
  if (endExclusive !== undefined && (lastNamed === undefined || endExclusive > lastNamed)) {
    return { $gte: from, $lt: endExclusive };
  }
  return { $gte: from, $lte: lastNamed };
}

/**
 * Writes the daily fields that were fetched: one result per field, each with
 * its own prune scope. Fields no result names are never touched, so a steps
 * sync cannot remove a resting heart rate. Returns the number of dates
 * inserted, modified or deleted.
 */
export async function writeDaily(key: HealthRowKey, results: DailyFieldResult[]): Promise<number> {
  const owner = rowKey(key);
  const dates = dailyLoadRange(results);
  if (!dates) return 0;

  await connectToDatabase();
  await removeLeftovers(HealthDailyMetric, owner);

  const existing = await HealthDailyMetric.find({ ...owner, date: dates })
    .select(`-_id ${WITHOUT_BOOKKEEPING}`)
    .lean<HealthDailyRow[]>();
  const plan = planDailyWrite(existing, results);
  if (plan.changed === 0) return 0;

  const now = new Date();
  const { ownerId, source, deviceKey, connectionId } = owner;
  const operations: Array<AnyBulkWriteOperation<any>> = plan.upserts.map(({ date, set, unset }) => ({
    updateOne: {
      filter: { ownerId, date, source, deviceKey },
      update: {
        $set: { ...set, connectionId, syncedAt: now },
        ...(unset.length > 0 ? { $unset: Object.fromEntries(unset.map(field => [field, ''])) } : {}),
      },
      // A change that only removes fields is about a stored row. Should that row
      // be gone by now (the connection was deleted meanwhile), an upsert would
      // put an empty one in its place.
      upsert: Object.keys(set).length > 0,
    },
  }));
  if (plan.deletes.length > 0) {
    operations.push({ deleteMany: { filter: { ownerId, source, deviceKey, date: { $in: plan.deletes } } } });
  }
  await execute(HealthDailyMetric, operations);
  return plan.changed;
}

// ---------------------------------------------------------------------------
// Keyed rows: body samples, sleep sessions, workouts
// ---------------------------------------------------------------------------

type Presence = 'required' | 'optional';

/**
 * The value columns of a keyed row: everything except the key and the columns
 * of its unique index. A `Record` over the row type, so a column added to an
 * interface cannot be forgotten here — it would never be written.
 */
type ValueColumns<Row, Identity extends keyof Row> = Record<Exclude<keyof Row, keyof HealthRowKey | Identity>, Presence>;

const BODY_COLUMNS: ValueColumns<HealthBodySampleRow, 'kind' | 'sourceId'> = {
  at: 'required',
  offsetMin: 'optional',
  date: 'required',
  value: 'required',
};

const SLEEP_COLUMNS: ValueColumns<HealthSleepRow, 'sourceId'> = {
  startAt: 'required',
  endAt: 'required',
  date: 'required',
  isMainSleep: 'optional',
  kind: 'required',
  minutesAsleep: 'required',
  minutesInBed: 'optional',
  minutesAwake: 'optional',
  stageMinutes: 'optional',
  sourceUpdatedAt: 'optional',
};

const WORKOUT_COLUMNS: ValueColumns<HealthWorkoutRow, 'sourceId'> = {
  activityType: 'required',
  rawType: 'optional',
  title: 'optional',
  startAt: 'required',
  endAt: 'required',
  date: 'required',
  durationS: 'required',
  distanceM: 'optional',
  kcal: 'optional',
  avgHr: 'optional',
  steps: 'optional',
  elevationGainM: 'optional',
  sourceUpdatedAt: 'optional',
};

/**
 * The whole row as one update: `$set` what the source sent, `$unset` what it
 * no longer sends — a partial update would keep a distance or a title the
 * source has since removed. `undefined` never reaches `$set`. The error names
 * the column, never a value.
 */
function fullState(
  row: object,
  columns: Record<string, Presence>,
  connectionId: string
): { $set: Record<string, unknown>; $unset?: Record<string, ''> } {
  const values = row as Record<string, unknown>;
  const $set: Record<string, unknown> = { connectionId };
  const $unset: Record<string, ''> = {};
  for (const [column, presence] of Object.entries(columns)) {
    const value = values[column];
    if (value != null) $set[column] = value;
    else if (presence === 'optional') $unset[column] = '';
    else throw new TypeError(`Incomplete health row: ${column}`);
  }
  return Object.keys($unset).length > 0 ? { $set, $unset } : { $set };
}

/** A stored row as it is loaded: the planner's row plus the `_id` it is deleted by. */
type Stored<Row> = Row & { _id?: Types.ObjectId };

interface KeyedWrite<Row extends HealthRowKey & { sourceId: string }> {
  model: RowModel;
  key: HealthRowKey;
  /** Incoming rows, already carrying the key. */
  incoming: Row[];
  /** The stored rows the fetched window is authoritative for, as a filter; `null` = nothing may be pruned. */
  scopeFilter: Record<string, unknown> | null;
  /** The same window as the planner's predicate. */
  inScope: (row: Row) => boolean;
  equal: (a: Row, b: Row) => boolean;
  keyOf?: (row: Row) => string;
  /** Columns of the unique index next to owner, source and device. */
  identity: ReadonlyArray<keyof Row & string>;
  columns: Record<string, Presence>;
}

/**
 * Loads what the planner needs — the stored rows inside the fetched window and
 * the stored copies of the incoming rows, wherever they lie — and executes the
 * plan: full-state upserts on the unique key, deletes by `_id`.
 */
async function writeKeyed<Row extends HealthRowKey & { sourceId: string }>(spec: KeyedWrite<Row>): Promise<number> {
  const { model, key, incoming, scopeFilter } = spec;
  if (incoming.length === 0 && !scopeFilter) return 0;

  // An upsert filter with a missing identity column would match some other row of the partition.
  for (const row of incoming) {
    for (const column of spec.identity) {
      if (!isText(row[column])) throw new TypeError(`Incomplete health row: ${column}`);
    }
  }

  await connectToDatabase();
  await removeLeftovers(model, key);

  const conditions: Array<Record<string, unknown>> = [];
  if (scopeFilter) conditions.push(scopeFilter);
  if (incoming.length > 0) conditions.push({ sourceId: { $in: [...new Set(incoming.map(row => row.sourceId))] } });
  const existing = await model
    .find({ ...key, ...(conditions.length === 1 ? conditions[0] : { $or: conditions }) })
    .select(WITHOUT_BOOKKEEPING)
    .lean<Array<Stored<Row>>>();

  const plan = planKeyedWrite<Stored<Row>>({
    existing,
    incoming,
    inScope: spec.inScope,
    equal: spec.equal,
    keyOf: spec.keyOf,
  });
  if (plan.changed === 0) return 0;

  const partition = partitionOf(key);
  const operations: Array<AnyBulkWriteOperation<any>> = plan.upserts.map(row => ({
    updateOne: {
      filter: { ...partition, ...Object.fromEntries(spec.identity.map(column => [column, row[column]])) },
      update: fullState(row, spec.columns, key.connectionId),
      upsert: true,
    },
  }));
  const removed = plan.deleteRows.flatMap(row => (row._id ? [row._id] : []));
  if (removed.length > 0) operations.push({ deleteMany: { filter: { _id: { $in: removed } } } });
  await execute(model, operations);
  return plan.changed;
}

/** A scope with an unusable bound prunes nothing — the safe direction. */
function usableScope(scope: WriteScope | null): WriteScope | null {
  if (!scope || !isInstant(scope.start)) return null;
  if (scope.endExclusive === undefined) return { start: scope.start };
  return isInstant(scope.endExclusive) ? { start: scope.start, endExclusive: scope.endExclusive } : null;
}

/** The scope as a filter on the column the fetch was filtered on. */
const instantRange = (scope: WriteScope) => ({
  $gte: scope.start,
  ...(scope.endExclusive ? { $lt: scope.endExclusive } : {}),
});

const neverInScope = () => false;

/**
 * Writes weight and body-fat readings. `opts.kinds` are the kinds the fetch
 * covered: only those are pruned, and only inside `opts.scope` (`at`). A row of
 * another kind is still written — the source did return it. `scope: null`
 * (an incomplete fetch) deletes nothing.
 */
export async function writeBodySamples(
  key: HealthRowKey,
  rows: Array<Omit<HealthBodySampleRow, keyof HealthRowKey>>,
  opts: { kinds: BodySampleKind[]; scope: WriteScope | null }
): Promise<number> {
  const owner = rowKey(key);
  const kinds = new Set(opts.kinds);
  const scope = kinds.size > 0 ? usableScope(opts.scope) : null;
  const inWindow = scope ? bodySampleInScope(scope.start, scope.endExclusive) : neverInScope;
  return writeKeyed<HealthBodySampleRow>({
    model: HealthBodySample,
    key: owner,
    incoming: rows.map(row => ({ ...row, ...owner })),
    scopeFilter: scope ? { kind: { $in: [...kinds] }, at: instantRange(scope) } : null,
    inScope: row => kinds.has(row.kind) && inWindow(row),
    equal: bodySampleEqual,
    keyOf: bodySampleKey,
    identity: ['kind', 'sourceId'],
    columns: BODY_COLUMNS,
  });
}

/** Only real stage totals are stored; an empty object would be a value that says nothing. */
function stageTotals(stages: StageMinutes | null | undefined): StageMinutes | undefined {
  const totals: StageMinutes = {};
  for (const stage of SLEEP_STAGES) {
    const minutes = stages?.[stage];
    if (isNumber(minutes)) totals[stage] = minutes;
  }
  return Object.keys(totals).length > 0 ? totals : undefined;
}

/** Writes sleep sessions; the scope is compared with `endAt`. `scope: null` deletes nothing. */
export async function writeSleep(
  key: HealthRowKey,
  rows: Array<Omit<HealthSleepRow, keyof HealthRowKey>>,
  scope: WriteScope | null
): Promise<number> {
  const owner = rowKey(key);
  const window = usableScope(scope);
  return writeKeyed<HealthSleepRow>({
    model: HealthSleepSession,
    key: owner,
    incoming: rows.map(({ stageMinutes, ...row }) => {
      const totals = stageTotals(stageMinutes);
      return { ...row, ...owner, ...(totals ? { stageMinutes: totals } : {}) };
    }),
    scopeFilter: window ? { endAt: instantRange(window) } : null,
    inScope: window ? sleepInScope(window.start, window.endExclusive) : neverInScope,
    equal: sleepEqual,
    identity: ['sourceId'],
    columns: SLEEP_COLUMNS,
  });
}

/** Writes workouts; the scope is compared with `startAt`. `scope: null` deletes nothing. */
export async function writeWorkouts(
  key: HealthRowKey,
  rows: Array<Omit<HealthWorkoutRow, keyof HealthRowKey>>,
  scope: WriteScope | null
): Promise<number> {
  const owner = rowKey(key);
  const window = usableScope(scope);
  return writeKeyed<HealthWorkoutRow>({
    model: HealthWorkout,
    key: owner,
    incoming: rows.map(row => ({ ...row, ...owner })),
    scopeFilter: window ? { startAt: instantRange(window) } : null,
    inScope: window ? workoutInScope(window.start, window.endExclusive) : neverInScope,
    equal: workoutEqual,
    identity: ['sourceId'],
    columns: WORKOUT_COLUMNS,
  });
}

// ---------------------------------------------------------------------------
// Deleting
// ---------------------------------------------------------------------------

async function deleteRows(filter: { ownerId: string; source: HealthSource; deviceKey?: string }): Promise<number> {
  // An `undefined` here would widen the filter to other users' rows.
  if (!isText(filter.ownerId) || !isSource(filter.source)) throw new TypeError('Invalid health row filter');
  await connectToDatabase();
  const results = await Promise.all(ROW_MODELS.map(model => model.deleteMany(filter)));
  return results.reduce((sum, result) => sum + (result.deletedCount ?? 0), 0);
}

/**
 * Removes every row one device wrote (a phone evicted from the device list, or
 * an upload that lost its connection half-way). Returns the number of rows removed.
 */
export async function deleteDeviceRows(ownerId: string, source: HealthSource, deviceKey: string): Promise<number> {
  if (typeof deviceKey !== 'string') throw new TypeError('Invalid health row filter');
  return deleteRows({ ownerId, source, deviceKey });
}

/**
 * Removes every row of one source and leaves its connection alone: the user
 * linked another account, and what the old one synced does not belong beside
 * the new data. Returns the number of rows removed.
 */
export async function purgeSourceRows(ownerId: string, source: HealthSource): Promise<number> {
  return deleteRows({ ownerId, source });
}
