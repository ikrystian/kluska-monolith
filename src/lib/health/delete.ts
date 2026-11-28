/**
 * The one implementation of deleting health data. Disconnecting a source,
 * `DELETE /api/health/data`, the retention job and the account cascade all
 * come through here, so the order below is written down exactly once.
 */
import type { Model } from 'mongoose';
import { connectToDatabase } from '@/lib/mongodb';
import { open, tokenAad } from '@/lib/secret-box';
import { HealthBodySample } from '@/models/HealthBodySample';
import { HealthConnection, type HealthConnectionRow } from '@/models/HealthConnection';
import { HealthConsentEvent } from '@/models/HealthConsentEvent';
import { HealthDailyMetric } from '@/models/HealthDailyMetric';
import { HealthProfile } from '@/models/HealthProfile';
import { HealthSleepSession } from '@/models/HealthSleepSession';
import { HealthWorkout } from '@/models/HealthWorkout';
import { getHealthConfig } from './config';
import { recordConsentEvent } from './consent';
import { healthLog, healthLogError } from './log';
import { GOOGLE_HEALTH_PROVIDER, type HealthSource } from './types';

/** The collections that hold health values; each row carries `ownerId`, `source` and `connectionId`. */
const ROW_MODELS: ReadonlyArray<Model<any>> = [HealthDailyMetric, HealthBodySample, HealthSleepSession, HealthWorkout];

const REVOKE_TIMEOUT_MS = 5_000;
/** A user has one connection per source; the bound only stops a loop against concurrent re-connects. */
const MAX_CONNECTIONS_PER_PASS = 10;
const OBJECT_ID_RE = /^[0-9a-f]{24}$/i;

/**
 * Withdraws the grant at Google. Best effort and never throws: the data is
 * gone from our side either way. `redirect: 'error'` keeps the token from
 * following a redirect to another host.
 */
async function revokeGoogleToken(userId: string, refreshTokenEnc: string): Promise<boolean> {
  try {
    const token = open(refreshTokenEnc, tokenAad(userId, GOOGLE_HEALTH_PROVIDER));
    const response = await fetch(getHealthConfig().google.revokeUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token }).toString(),
      redirect: 'error',
      signal: AbortSignal.timeout(REVOKE_TIMEOUT_MS),
    });
    // The body is never read: an upstream message does not belong in our logs.
    await response.body?.cancel().catch(() => undefined);
    if (!response.ok) healthLog('revoke_rejected', { userId, status: response.status });
    return response.ok;
  } catch (error) {
    healthLogError('revoke_failed', error, { userId });
    return false;
  }
}

/**
 * Deletes a user's health data: everything, or the data of one `source`.
 *
 * A sync or an upload may be running, hence the order:
 *  1. the connections go first. A running writer loses its lease and stops,
 *     and readers, which show only rows of live connections, stop showing the
 *     data at once,
 *  2. then the rows,
 *  3. then the Google grant is revoked, unless another connection uses the
 *     same Google account (revoking clears every grant that account gave this
 *     project),
 *  4. a consent event records what happened,
 *  5. with `wipeAccount` the profile and the consent trail go as well; that
 *     option always removes every source.
 *
 * `HealthGrantLedger` is never touched: it holds no user id and is the
 * lifetime counter behind the connection cap.
 *
 * Safe to repeat. A failed revoke never throws. A database error does, but
 * only at the end: the tokens of the connections already removed are still
 * revoked, and an account wipe still removes everything it can reach.
 */
export async function deleteHealthData(
  userId: string,
  opts: { source?: HealthSource; wipeAccount?: boolean; reason?: string } = {}
): Promise<{ connections: number; rows: number; revoked: boolean }> {
  const wipeAccount = opts.wipeAccount === true;
  const source = wipeAccount ? undefined : opts.source;

  await connectToDatabase();
  const failures: unknown[] = [];

  // 1. Each connection is removed and read back in one atomic step, so no
  //    token can slip away between "load" and "delete".
  const connectionFilter = { userId, ...(source ? { provider: source } : {}) };
  const removed: Array<Pick<HealthConnectionRow, 'provider' | 'refreshTokenEnc' | 'accountHash'>> = [];
  try {
    for (let pass = 0; pass < MAX_CONNECTIONS_PER_PASS; pass += 1) {
      const connection = await HealthConnection.findOneAndDelete(connectionFilter).select('+refreshTokenEnc').lean();
      if (!connection) break;
      removed.push(connection);
    }
  } catch (error) {
    // Not the end: a connection removed before the error still has a token to
    // revoke, and an account wipe has no retry to finish the remaining steps.
    failures.push(error);
  }

  // 2. Rows by owner, not by connection id: this also clears whatever an
  //    earlier, interrupted deletion left behind. When a connection may have
  //    survived step 1 its rows stay for the retry: without them it would go
  //    on syncing with cursors that say the history is already there. An
  //    account wipe has no retry and deletes regardless.
  let rows = 0;
  if (failures.length === 0 || wipeAccount) {
    const rowFilter = { ownerId: userId, ...(source ? { source } : {}) };
    const outcomes = await Promise.allSettled(ROW_MODELS.map(model => model.deleteMany(rowFilter)));
    for (const outcome of outcomes) {
      if (outcome.status === 'fulfilled') rows += outcome.value.deletedCount ?? 0;
      else failures.push(outcome.reason);
    }
  }

  // 3. Attempted even when a step above failed: once the connection is gone,
  //    this is the last moment the token exists.
  let revoked = false;
  for (const connection of removed) {
    if (connection.provider !== GOOGLE_HEALTH_PROVIDER || !connection.refreshTokenEnc) continue;
    try {
      const shared = connection.accountHash
        ? await HealthConnection.exists({ accountHash: connection.accountHash })
        : null;
      if (shared) {
        healthLog('revoke_skipped', { userId, reason: 'account_in_use' });
        continue;
      }
    } catch (error) {
      // Unknown whether someone else uses the account: leave the grant alone.
      healthLogError('revoke_check_failed', error, { userId });
      continue;
    }
    if (await revokeGoogleToken(userId, connection.refreshTokenEnc)) revoked = true;
  }

  // 4. and 5. An account wipe removes as much as it can even after a failure
  //    above; the event of a plain deletion is written only once it is complete.
  if (wipeAccount) {
    const wiped = await Promise.allSettled([
      HealthProfile.deleteMany({ userId }),
      HealthConsentEvent.deleteMany({ userId }),
    ]);
    for (const outcome of wiped) {
      if (outcome.status === 'rejected') failures.push(outcome.reason);
    }
  } else if (failures.length === 0) {
    await recordConsentEvent({
      userId,
      type: source ? 'disconnect' : 'data_deleted',
      provider: source,
      reason: opts.reason,
    });
  }
  if (failures.length > 0) throw failures[0];

  healthLog('data_deleted', {
    userId,
    source: source ?? 'all',
    connections: removed.length,
    rows,
    revoked,
    reason: opts.reason,
  });
  return { connections: removed.length, rows, revoked };
}

/**
 * Removes rows whose connection no longer exists: what a writer saved after it
 * had lost its lease, or what an interrupted deletion left. Readers never show
 * such rows; this keeps them from staying in the database. Run daily.
 *
 * The connection ids in use are collected first and only then checked against
 * the live connections. A connection exists before its first row and never
 * comes back once deleted, so an id found dead here is dead for good, and the
 * rows of a connection created during the sweep cannot be caught by it.
 */
export async function sweepOrphanHealthRows(): Promise<number> {
  await connectToDatabase();

  const used = new Set<string>();
  for (const model of ROW_MODELS) {
    for (const connectionId of await model.distinct('connectionId')) {
      if (typeof connectionId === 'string') used.add(connectionId);
    }
  }
  if (used.size === 0) return 0;

  const candidates = [...used].filter(connectionId => OBJECT_ID_RE.test(connectionId));
  const live = new Set(
    (await HealthConnection.distinct('_id', { _id: { $in: candidates } })).map(connectionId => String(connectionId))
  );
  // A value that is not an id at all cannot belong to a connection either.
  const dead = [...used].filter(connectionId => !live.has(connectionId.toLowerCase()));
  if (dead.length === 0) return 0;

  let removed = 0;
  for (const model of ROW_MODELS) {
    const result = await model.deleteMany({ connectionId: { $in: dead } });
    removed += result.deletedCount ?? 0;
  }
  if (removed > 0) healthLog('orphans_swept', { rows: removed, connections: dead.length });
  return removed;
}
