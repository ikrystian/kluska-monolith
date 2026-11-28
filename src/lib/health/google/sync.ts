import crypto from 'node:crypto';
import { connectToDatabase } from '@/lib/mongodb';
import { HealthConnection, type HealthConnectionRow } from '@/models/HealthConnection';
import { HealthProfile } from '@/models/HealthProfile';
import { addDays, compareDateKeys, dateKeyInZone, DEFAULT_TIME_ZONE, isValidTimeZone, utcMidnight } from '../civil';
import { recordConsentEvent } from '../consent';
import { healthLog, healthLogError } from '../log';
import { writeBodySamples, writeDaily, writeSleep, writeWorkouts, type WriteScope } from '../store';
import {
  GOOGLE_DATA_TYPES,
  GOOGLE_DATA_TYPE_KEYS,
  GOOGLE_DEVICE_KEY,
  GOOGLE_HEALTH_PROVIDER,
  SYNC_WINDOWS,
  type GoogleDataType,
  type HealthRowKey,
  type HealthSyncResult,
} from '../types';
import { getGoogleHealthAccessToken, GoogleReauthRequiredError } from './auth';
import { createGoogleHealthClient, GoogleHealthApiError, type GoogleHealthClient } from './client';
import { fetchBodySamples, fetchDailyPoints, fetchDailyRollup, fetchExercise, fetchSleep } from './fetchers';

/**
 * One sync run of a Google Health connection.
 *
 * The API has no "changed since" filter, so the cursor is a window: every run
 * re-reads the last few days of each data type and treats what comes back as
 * the truth for that window (`store.ts` writes what changed and removes what
 * is gone — per type, and only when the type was read completely). On top of
 * that a run may fetch one older chunk of history, and once a day it reads a
 * month back, which catches a watch that synced late.
 *
 * A run holds a lease on the connection. The lease is renewed before each
 * type is written; a run that lost it (a newer run took over, the user
 * disconnected) stops without touching anything else.
 */

const DAY_MS = 86_400_000;
const LEASE_MS = 10 * 60_000;
/** A scheduled run gives up starting new types after this long — safely inside the lease. */
const RUN_DEADLINE_MS = 8 * 60_000;
/** How long `POST /api/health/sync` waits for the run before answering "still running". */
const INLINE_WAIT_MS = 20_000;
const OPEN_MIN_INTERVAL_MS = 15 * 60_000;
const MANUAL_MIN_INTERVAL_MS = 60_000;
const REGULAR_INTERVAL_MS = 60 * 60_000;
/** While history is still being fetched the connection comes round again quickly. */
const BACKFILL_INTERVAL_MS = 2 * 60_000;
const DEEP_INTERVAL_MS = 24 * 60 * 60_000;

type Changed = NonNullable<HealthSyncResult['changed']>;

export interface SyncOutcome {
  changed: Changed;
  /** At least one granted type could not be read completely. */
  partial: boolean;
  /** The run lost its lease and stopped. */
  aborted: boolean;
  /** Google no longer honours the grant; the connection now needs re-linking. */
  reauth: boolean;
  errorCode?: string;
  backfilling: boolean;
  requests: number;
}

// ---------------------------------------------------------------------------
// Lease
// ---------------------------------------------------------------------------

/**
 * Takes the connection for one run, or returns `null` when another run holds
 * it. `$not $gt` also matches a missing or null `leaseUntil`.
 */
export async function claimGoogleConnection(
  filter: Record<string, unknown>,
  now: Date = new Date()
): Promise<HealthConnectionRow | null> {
  return HealthConnection.findOneAndUpdate(
    { ...filter, provider: GOOGLE_HEALTH_PROVIDER, status: 'active', leaseUntil: { $not: { $gt: now } } },
    { $set: { leaseUntil: new Date(now.getTime() + LEASE_MS), leaseOwner: crypto.randomUUID() } },
    { returnDocument: 'after' }
  ).lean<HealthConnectionRow>();
}

/** Extends the lease. `false`: it was lost, or the connection is gone or no longer active. */
async function renewLease(connection: HealthConnectionRow): Promise<boolean> {
  const now = new Date();
  const result = await HealthConnection.updateOne(
    { _id: connection._id, leaseOwner: connection.leaseOwner, status: 'active', leaseUntil: { $gt: now } },
    { $set: { leaseUntil: new Date(now.getTime() + LEASE_MS) } }
  );
  return result.matchedCount === 1;
}

// ---------------------------------------------------------------------------
// Windows
// ---------------------------------------------------------------------------

interface TypeWindow {
  /** First civil day re-read by the main window. */
  from: string;
  /** Older chunk of history to fetch after the main window, if any is left. */
  backfill?: { from: string; toExclusive: string };
  /** Value to store as `backfilledThrough` once the run succeeded. */
  backfilledThrough: string;
}

function earliest(...keys: Array<string | undefined>): string {
  return keys.filter((key): key is string => Boolean(key)).reduce((a, b) => (compareDateKeys(a, b) <= 0 ? a : b));
}

/**
 * Which days a type reads in this run. First run: the last two weeks, so the
 * user sees data at once. Later: the trailing window, stretched back to the
 * day before the last good run (a gap) and, once a day, to a month.
 */
export function planTypeWindow(
  type: GoogleDataType,
  state: { lastOkAt?: Date; backfilledThrough?: string } | undefined,
  ctx: { today: string; timeZone: string; deep: boolean; allowBackfill: boolean }
): TypeWindow {
  const { today } = ctx;
  const historyLimit = addDays(today, -SYNC_WINDOWS.backfillLimitDays);

  if (!state?.lastOkAt) {
    const from = addDays(today, -SYNC_WINDOWS.initialInlineDays);
    return { from, backfilledThrough: from };
  }

  const trailing = addDays(today, -GOOGLE_DATA_TYPES[type].trailingDays);
  const gap = earliest(addDays(dateKeyInZone(state.lastOkAt, ctx.timeZone), -1), today);
  const catchUpLimit = addDays(today, -SYNC_WINDOWS.catchUpLimitDays);
  const from = earliest(
    trailing,
    compareDateKeys(gap, catchUpLimit) < 0 ? catchUpLimit : gap,
    ctx.deep ? addDays(today, -SYNC_WINDOWS.deepDays) : undefined
  );

  // History reaches at least as far back as anything already read.
  const reached = earliest(state.backfilledThrough ?? from, from);
  if (!ctx.allowBackfill || compareDateKeys(reached, historyLimit) <= 0) return { from, backfilledThrough: reached };

  const chunkFrom = earliest(addDays(reached, -SYNC_WINDOWS.backfillChunkDays));
  const backfillFrom = compareDateKeys(chunkFrom, historyLimit) < 0 ? historyLimit : chunkFrom;
  return { from, backfill: { from: backfillFrom, toExclusive: reached }, backfilledThrough: backfillFrom };
}

// ---------------------------------------------------------------------------
// One data type
// ---------------------------------------------------------------------------

type Kind = keyof Changed;

/** Reads `[from, toExclusive)` of one type and writes it. Returns what changed and whether the read was complete. */
async function syncTypeRange(
  client: GoogleHealthClient,
  key: HealthRowKey,
  type: GoogleDataType,
  range: { from: string; toExclusive?: string },
  tomorrow: string,
  beforeWrite: () => Promise<boolean>
): Promise<{ kind: Kind; changed: number; complete: boolean; lost?: boolean }> {
  const spec = GOOGLE_DATA_TYPES[type];
  // Sessions and samples are filtered by instant. UTC midnight of the civil
  // day is close enough for a window start — what matters is that the prune
  // scope below uses the very same bound as the fetch.
  const start = utcMidnight(range.from);
  const end = range.toExclusive ? utcMidnight(range.toExclusive) : undefined;
  const scope = (complete: boolean): WriteScope | null =>
    complete ? { start, ...(end ? { endExclusive: end } : {}) } : null;

  switch (spec.kind) {
    case 'rollup': {
      const fetched = await fetchDailyRollup(
        client,
        type as 'steps' | 'distance' | 'active-energy-burned' | 'total-calories' | 'active-minutes',
        { from: range.from, toExclusive: range.toExclusive ?? tomorrow }
      );
      if (!(await beforeWrite())) return { kind: 'daily', changed: 0, complete: false, lost: true };
      return { kind: 'daily', changed: await writeDaily(key, [fetched.result]), complete: fetched.complete };
    }
    case 'daily-point': {
      const fetched = await fetchDailyPoints(
        client,
        type as 'daily-resting-heart-rate' | 'daily-heart-rate-variability',
        { from: range.from, ...(range.toExclusive ? { toExclusive: range.toExclusive } : {}) }
      );
      if (!(await beforeWrite())) return { kind: 'daily', changed: 0, complete: false, lost: true };
      return { kind: 'daily', changed: await writeDaily(key, [fetched.result]), complete: fetched.complete };
    }
    case 'sample': {
      const kind = type === 'weight' ? 'weight' : 'body_fat';
      const fetched = await fetchBodySamples(client, kind, start, end);
      if (!(await beforeWrite())) return { kind: 'body', changed: 0, complete: false, lost: true };
      const changed = await writeBodySamples(key, fetched.rows, { kinds: [kind], scope: scope(fetched.complete) });
      return { kind: 'body', changed, complete: fetched.complete };
    }
    default: {
      if (type === 'sleep') {
        const fetched = await fetchSleep(client, start, end);
        if (!(await beforeWrite())) return { kind: 'sleep', changed: 0, complete: false, lost: true };
        return { kind: 'sleep', changed: await writeSleep(key, fetched.rows, scope(fetched.complete)), complete: fetched.complete };
      }
      const fetched = await fetchExercise(client, start, end);
      if (!(await beforeWrite())) return { kind: 'workouts', changed: 0, complete: false, lost: true };
      return {
        kind: 'workouts',
        changed: await writeWorkouts(key, fetched.rows, scope(fetched.complete)),
        complete: fetched.complete,
      };
    }
  }
}

// ---------------------------------------------------------------------------
// One run
// ---------------------------------------------------------------------------

export interface SyncRunOptions {
  now?: Date;
  /** Stop starting new types after this many milliseconds. */
  deadlineMs?: number;
  /** `false` keeps a user-triggered run short: no history chunk. */
  allowBackfill?: boolean;
}

/** Runs one sync of a connection the caller has claimed, then releases it. Never throws. */
export async function runGoogleSync(connection: HealthConnectionRow, opts: SyncRunOptions = {}): Promise<SyncOutcome> {
  const startedAt = Date.now();
  const now = opts.now ?? new Date();
  const connectionId = String(connection._id);
  const key: HealthRowKey = {
    ownerId: connection.userId,
    source: GOOGLE_HEALTH_PROVIDER,
    deviceKey: GOOGLE_DEVICE_KEY,
    connectionId,
  };
  const outcome: SyncOutcome = {
    changed: { daily: 0, body: 0, sleep: 0, workouts: 0 },
    partial: false,
    aborted: false,
    reauth: false,
    backfilling: false,
    requests: 0,
  };

  const client = createGoogleHealthClient({
    getAccessToken: force => getGoogleHealthAccessToken(connectionId, { force }),
  });

  let succeeded = 0;
  let attempted = 0;
  const typeUpdates: Record<string, unknown> = {};
  const typeUnsets: Record<string, 1> = {};
  let grantedScopes = new Set(connection.grantedScopes);

  try {
    const profile = await HealthProfile.findOne({ userId: connection.userId }).select('timeZone').lean();
    const timeZone = isValidTimeZone(profile?.timeZone) ? profile.timeZone : DEFAULT_TIME_ZONE;
    const today = dateKeyInZone(now, timeZone);
    const tomorrow = addDays(today, 1);
    const deep = !connection.lastDeepSyncAt || now.getTime() - connection.lastDeepSyncAt.getTime() >= DEEP_INTERVAL_MS;
    let deepComplete = deep;

    for (const type of GOOGLE_DATA_TYPE_KEYS) {
      const spec = GOOGLE_DATA_TYPES[type];
      // A scope the user did not grant is not an error: that data is simply not synced.
      if (!grantedScopes.has(spec.scope)) continue;
      if (Date.now() - startedAt > (opts.deadlineMs ?? RUN_DEADLINE_MS)) {
        outcome.partial = true;
        deepComplete = false;
        break;
      }

      attempted += 1;
      const window = planTypeWindow(type, connection.types?.[type], {
        today,
        timeZone,
        deep,
        allowBackfill: opts.allowBackfill !== false,
      });

      try {
        const main = await syncTypeRange(client, key, type, { from: window.from }, tomorrow, () => renewLease(connection));
        if (main.lost) {
          outcome.aborted = true;
          break;
        }
        outcome.changed[main.kind] += main.changed;

        let reached = connection.types?.[type]?.backfilledThrough ?? window.from;
        if (compareDateKeys(window.from, reached) < 0) reached = window.from;
        let complete = main.complete;
        if (main.complete && window.backfill) {
          const older = await syncTypeRange(client, key, type, window.backfill, tomorrow, () => renewLease(connection));
          if (older.lost) {
            outcome.aborted = true;
            break;
          }
          outcome.changed[older.kind] += older.changed;
          if (older.complete) reached = window.backfilledThrough;
          complete = older.complete;
        }

        if (!complete) {
          // What was read is stored; the type is retried from the same cursor next time.
          outcome.partial = true;
          deepComplete = false;
          typeUpdates[`types.${type}.lastErrorCode`] = 'incomplete';
          continue;
        }
        succeeded += 1;
        typeUpdates[`types.${type}.lastOkAt`] = now;
        typeUpdates[`types.${type}.backfilledThrough`] = reached;
        typeUnsets[`types.${type}.lastErrorCode`] = 1;
        if (compareDateKeys(reached, addDays(today, -SYNC_WINDOWS.backfillLimitDays)) > 0) outcome.backfilling = true;
      } catch (error) {
        deepComplete = false;
        if (error instanceof GoogleReauthRequiredError) {
          // auth.ts has already moved the connection to `reauth_required`.
          outcome.reauth = true;
          outcome.errorCode = 'reauth_required';
          break;
        }
        outcome.partial = true;
        const code = error instanceof GoogleHealthApiError ? error.code : 'internal';
        typeUpdates[`types.${type}.lastErrorCode`] = code;
        outcome.errorCode = code;
        if (!(error instanceof GoogleHealthApiError)) healthLogError('google.sync_type_failed', error, { connectionId, type });

        if (code === 'scope_missing') {
          // The user withdrew this permission in their Google account.
          grantedScopes = new Set([...grantedScopes].filter(scope => scope !== spec.scope));
          await recordConsentEvent({
            userId: connection.userId,
            type: 'scopes_changed',
            provider: GOOGLE_HEALTH_PROVIDER,
            scopes: [...grantedScopes],
          });
          continue;
        }
        // Nothing else will get through either: stop instead of burning the quota.
        if (code === 'rate_limited' || code === 'budget_exhausted' || code === 'unauthenticated' || code === 'no_health_profile') {
          break;
        }
      }
    }

    outcome.requests = client.requestCount;
    if (outcome.reauth || outcome.aborted) return outcome;

    const failed = attempted > 0 && succeeded === 0;
    const failures = failed ? (connection.failures ?? 0) + 1 : 0;
    const jitter = Math.round((Math.random() - 0.5) * 10 * 60_000);
    const nextSyncAt = failed
      ? new Date(now.getTime() + Math.min(24 * 60 * 60_000, 15 * 60_000 * 2 ** (failures - 1)))
      : new Date(now.getTime() + (outcome.backfilling ? BACKFILL_INTERVAL_MS : REGULAR_INTERVAL_MS + jitter));

    const set: Record<string, unknown> = { ...typeUpdates, lastSyncAt: now, nextSyncAt, failures };
    const unset: Record<string, 1> = { ...typeUnsets, leaseUntil: 1, leaseOwner: 1 };
    if (grantedScopes.size !== connection.grantedScopes.length) set.grantedScopes = [...grantedScopes];
    if (!outcome.partial) {
      set.lastSuccessAt = now;
      unset.lastErrorCode = 1;
    } else if (outcome.errorCode) {
      set.lastErrorCode = outcome.errorCode;
    }
    if (deep && deepComplete) set.lastDeepSyncAt = now;

    // Only the run that still owns the lease may move the cursors.
    const released = await HealthConnection.updateOne(
      { _id: connection._id, leaseOwner: connection.leaseOwner },
      { $set: set, $unset: unset }
    );
    if (released.matchedCount === 0) outcome.aborted = true;
  } catch (error) {
    outcome.partial = true;
    outcome.errorCode = 'internal';
    outcome.requests = client.requestCount;
    healthLogError('google.sync_failed', error, { connectionId });
    await HealthConnection.updateOne(
      { _id: connection._id, leaseOwner: connection.leaseOwner },
      {
        $set: { lastSyncAt: now, lastErrorCode: 'internal', nextSyncAt: new Date(now.getTime() + 15 * 60_000) },
        $inc: { failures: 1 },
        $unset: { leaseUntil: 1, leaseOwner: 1 },
      }
    ).catch(() => undefined);
  }

  healthLog('google.sync_done', {
    connectionId,
    requests: outcome.requests,
    changed: outcome.changed.daily + outcome.changed.body + outcome.changed.sleep + outcome.changed.workouts,
    partial: outcome.partial,
    aborted: outcome.aborted,
    reauth: outcome.reauth,
    ms: Date.now() - startedAt,
  });
  return outcome;
}

// ---------------------------------------------------------------------------
// Triggers
// ---------------------------------------------------------------------------

/**
 * Sync asked for by the app: on opening it (`open`, at most every 15 minutes)
 * or by the "Sync now" button (`manual`, at most once a minute). Waits up to
 * twenty seconds for the run; a longer one carries on in the background.
 */
export async function syncNow(
  userId: string,
  trigger: 'open' | 'manual',
  opts: { timeZone?: string; now?: Date } = {}
): Promise<HealthSyncResult & { connected: boolean }> {
  await connectToDatabase();
  const now = opts.now ?? new Date();

  // The server needs the user's zone to know which day "today" is.
  await HealthProfile.updateOne(
    { userId },
    { $set: { lastClientSeenAt: now, ...(isValidTimeZone(opts.timeZone) ? { timeZone: opts.timeZone } : {}) } },
    { upsert: true }
  );

  const connection = await HealthConnection.findOne({ userId, provider: GOOGLE_HEALTH_PROVIDER })
    .select('status lastSyncAt manualSyncAt')
    .lean();
  if (!connection || connection.status !== 'active') return { state: 'skipped', connected: false };

  if (trigger === 'open') {
    if (connection.lastSyncAt && now.getTime() - connection.lastSyncAt.getTime() < OPEN_MIN_INTERVAL_MS) {
      return { state: 'skipped', connected: true };
    }
  } else {
    const since = connection.manualSyncAt ? now.getTime() - connection.manualSyncAt.getTime() : Infinity;
    if (since < MANUAL_MIN_INTERVAL_MS) {
      return { state: 'skipped', connected: true, retryAfterSec: Math.ceil((MANUAL_MIN_INTERVAL_MS - since) / 1000) };
    }
    await HealthConnection.updateOne({ _id: connection._id }, { $set: { manualSyncAt: now } });
  }

  const claimed = await claimGoogleConnection({ _id: connection._id }, now);
  // Another run (the scheduler, a second tab) is at it right now.
  if (!claimed) return { state: 'running', connected: true };

  const run = runGoogleSync(claimed, { now, allowBackfill: false });
  const timeout = new Promise<null>(resolve => {
    const timer = setTimeout(() => resolve(null), INLINE_WAIT_MS);
    timer.unref?.();
  });
  const outcome = await Promise.race([run, timeout]);
  if (!outcome) return { state: 'running', connected: true };
  return { state: 'done', connected: true, changed: outcome.changed, ...(outcome.partial ? { partial: true } : {}) };
}

/** Runs every connection that is due, a few at a time. Returns how many ran. */
export async function runDueGoogleSyncs(now: Date = new Date(), limit = 10, concurrency = 3): Promise<number> {
  await connectToDatabase();
  const due = await HealthConnection.find({
    provider: GOOGLE_HEALTH_PROVIDER,
    status: 'active',
    nextSyncAt: { $lte: now },
    leaseUntil: { $not: { $gt: now } },
  })
    .sort({ nextSyncAt: 1 })
    .limit(limit)
    .select('_id')
    .lean();

  let ran = 0;
  const queue = due.map(connection => connection._id);
  const worker = async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      // Claim atomically: with several server processes each connection still runs once.
      const claimed = await claimGoogleConnection({ _id: id, nextSyncAt: { $lte: now } }, new Date());
      if (!claimed) continue;
      ran += 1;
      await runGoogleSync(claimed);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker));
  return ran;
}
