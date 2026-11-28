import { connectToDatabase } from '@/lib/mongodb';
import { HealthConnection } from '@/models/HealthConnection';
import { User } from '@/models/User';
import { getHealthConfig } from './config';
import { deleteHealthData, sweepOrphanHealthRows } from './delete';
import { discardPendingGrants } from './google/connect';
import { runDueGoogleSyncs } from './google/sync';
import { healthLog, healthLogError } from './log';
import { GOOGLE_HEALTH_PROVIDER } from './types';

/**
 * Background sync of Google Health connections, plus a daily clean-up.
 *
 * Same shape as the welcome-message job (`lib/welcome-message.ts`): one timer
 * per server process, started from `src/instrumentation.ts`. Several processes
 * may run it at once — each connection is claimed with a lease, so it still
 * syncs once per interval. Health Connect has no part in this: a server cannot
 * read a phone, the app uploads when it is opened.
 */

const TICK_MS = 60_000;
const MAINTENANCE_INTERVAL_MS = 24 * 60 * 60_000;
/** Google data is kept this long after the grant stopped working, then removed. */
export const REAUTH_RETENTION_MS = 30 * 24 * 60 * 60_000;

/**
 * Once a day: drop grants nobody confirmed, data of connections whose grant
 * lapsed a month ago, health data of accounts that no longer exist, and rows
 * left behind by a connection that is gone.
 */
export async function runHealthMaintenance(now: Date = new Date()): Promise<Record<string, number>> {
  await connectToDatabase();
  const counts = { pending: 0, lapsed: 0, orphanUsers: 0, orphanRows: 0 };

  counts.pending = await discardPendingGrants({ expiredBefore: now });

  const lapsed = await HealthConnection.find({
    provider: GOOGLE_HEALTH_PROVIDER,
    status: 'reauth_required',
    reauthSince: { $lte: new Date(now.getTime() - REAUTH_RETENTION_MS) },
  })
    .select('userId')
    .lean();
  for (const connection of lapsed) {
    await deleteHealthData(connection.userId, { source: GOOGLE_HEALTH_PROVIDER, reason: 'reauth_expired' });
    counts.lapsed += 1;
  }

  // An account deleted while its health wipe failed (the cascade swallows that error).
  const owners: string[] = await HealthConnection.distinct('userId');
  if (owners.length > 0) {
    const existing = new Set((await User.find({ _id: { $in: owners } }).select('_id').lean()).map(user => String(user._id)));
    for (const userId of owners) {
      if (existing.has(userId)) continue;
      await deleteHealthData(userId, { wipeAccount: true, reason: 'account_deleted' });
      counts.orphanUsers += 1;
    }
  }

  counts.orphanRows = await sweepOrphanHealthRows();
  return counts;
}

const globalState = globalThis as typeof globalThis & {
  __healthSyncTimer?: ReturnType<typeof setInterval>;
  __healthMaintenanceAt?: number;
};

/** One tick: sync what is due, and run the maintenance when a day has passed. */
export async function healthSchedulerTick(now: Date = new Date()): Promise<void> {
  await runDueGoogleSyncs(now);

  if (now.getTime() - (globalState.__healthMaintenanceAt ?? 0) >= MAINTENANCE_INTERVAL_MS) {
    globalState.__healthMaintenanceAt = now.getTime();
    const counts = await runHealthMaintenance(now);
    healthLog('maintenance.done', counts);
  }
}

/** Starts the once-a-minute job in this server process. Safe to call repeatedly. */
export function startHealthSyncScheduler(): void {
  if (globalState.__healthSyncTimer || !getHealthConfig().schedulerEnabled) return;

  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await healthSchedulerTick();
    } catch (error) {
      healthLogError('scheduler.tick_failed', error);
    } finally {
      running = false;
    }
  };

  globalState.__healthSyncTimer = setInterval(tick, TICK_MS);
  // Never keep the process alive just for this timer.
  globalState.__healthSyncTimer.unref?.();
}
