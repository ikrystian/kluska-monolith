import { connectToDatabase } from '@/lib/mongodb';
import { keyedHash } from '@/lib/secret-box';
import { HealthConnection, type HealthConnectionDevice, type HealthConnectionRow } from '@/models/HealthConnection';
import { HealthProfile } from '@/models/HealthProfile';
import { addDays, compareDateKeys, isValidTimeZone, zonedMidnight } from './civil';
import { getHealthConfig } from './config';
import { recordConsentEvent } from './consent';
import { deleteHealthData } from './delete';
import { healthLog } from './log';
import { parseIngest } from './schemas';
import { normalizeIngest } from './schemas';
import { deleteDeviceRows, writeBodySamples, writeDaily, writeSleep, writeWorkouts, type WriteScope } from './store';
import {
  DAILY_FIELDS,
  HEALTH_CONNECT_DAILY_PERMISSION,
  HEALTH_CONNECT_PERMISSIONS,
  INGEST_LIMITS,
  INGEST_SECTIONS,
  MAX_HEALTH_CONNECT_DEVICES,
  type BodySampleKind,
  type HealthErrorCode,
  type HealthRowKey,
  type IngestSection,
} from './types';
import { NO_PRUNE_SCOPE, type DailyFieldResult } from './write-plan';

/**
 * Health Connect: the phone reads its own data and uploads it.
 *
 * The server cannot pull from a phone, so everything here is driven by the
 * app. What is uploaded is self-reported — the same level of trust as a
 * weight typed in by hand — which is why it never feeds challenges or points.
 * Each phone is known by a keyed hash of its install id (`deviceKey`); rows
 * carry it, and a window uploaded by one phone can only replace that phone's
 * rows.
 */

const HEALTH_CONNECT = 'health-connect' as const;
const OWN_PERMISSIONS = new Set<string>(Object.values(HEALTH_CONNECT_PERMISSIONS));

/** Opaque id of a phone; the install id itself is never stored. */
export function deviceKeyOf(installId: string): string {
  return keyedHash(installId, 'hc-device');
}

export class IngestError extends Error {
  constructor(
    readonly code: HealthErrorCode,
    readonly status: number,
    readonly extra?: Record<string, unknown>
  ) {
    super(code);
  }
}

// ---------------------------------------------------------------------------
// Enabling and disabling
// ---------------------------------------------------------------------------

/**
 * Registers this phone as a source (after the user accepted the consent
 * screen). Returns the phone's `deviceKey`, which the app keeps to recognise
 * itself in the status. A sixth phone pushes out the one unused the longest,
 * together with what it uploaded.
 */
export async function enableHealthConnect(
  userId: string,
  input: { installId: string; model?: string; sdkInt?: number }
): Promise<{ deviceKey: string }> {
  await connectToDatabase();
  const now = new Date();
  const deviceKey = deviceKeyOf(input.installId);
  const details = {
    ...(input.model ? { model: input.model.slice(0, 80) } : {}),
    ...(Number.isInteger(input.sdkInt) ? { sdkInt: input.sdkInt } : {}),
  };

  const connection = await HealthConnection.findOneAndUpdate(
    { userId, provider: HEALTH_CONNECT },
    { $setOnInsert: { status: 'active' } },
    { upsert: true, returnDocument: 'after' }
  ).lean<HealthConnectionRow>();

  if (connection.devices.some(device => device.deviceKey === deviceKey)) {
    if (Object.keys(details).length > 0) {
      await HealthConnection.updateOne(
        { _id: connection._id },
        { $set: Object.fromEntries(Object.entries(details).map(([field, value]) => [`devices.$[d].${field}`, value])) },
        { arrayFilters: [{ 'd.deviceKey': deviceKey }] }
      );
    }
    return { deviceKey };
  }

  const device: HealthConnectionDevice = { deviceKey, grantedPermissions: [], enabledAt: now, ...details };
  // The filter makes two simultaneous calls for one phone add it once.
  await HealthConnection.updateOne(
    { _id: connection._id, 'devices.deviceKey': { $ne: deviceKey } },
    { $push: { devices: device } }
  );

  const lastUsed = (d: HealthConnectionDevice) => (d.lastUploadAt ?? d.enabledAt ?? new Date(0)).getTime();
  const evicted = [...connection.devices]
    .sort((a, b) => lastUsed(a) - lastUsed(b))
    .slice(0, Math.max(0, connection.devices.length + 1 - MAX_HEALTH_CONNECT_DEVICES));
  for (const old of evicted) {
    await HealthConnection.updateOne({ _id: connection._id }, { $pull: { devices: { deviceKey: old.deviceKey } } });
    await deleteDeviceRows(userId, HEALTH_CONNECT, old.deviceKey);
  }

  await recordConsentEvent({
    userId,
    type: 'connect',
    provider: HEALTH_CONNECT,
    consentVersion: getHealthConfig().consentVersion,
  });
  return { deviceKey };
}

/** Stops Health Connect for the user: the connection, every phone and everything they uploaded. */
export async function disableHealthConnect(userId: string): Promise<{ rows: number }> {
  const removed = await deleteHealthData(userId, { source: HEALTH_CONNECT, reason: 'user_disconnect' });
  return { rows: removed.rows };
}

// ---------------------------------------------------------------------------
// Upload
// ---------------------------------------------------------------------------

type SectionCounts = Record<IngestSection, number>;
const zeroCounts = (): SectionCounts => ({ daily: 0, sleep: 0, workouts: 0, body: 0 });

export interface IngestResponse {
  accepted: SectionCounts;
  rejected: SectionCounts;
  changed: SectionCounts;
  /** The upload was read before one already applied and was ignored. */
  stale?: boolean;
  completeThrough: Partial<Record<IngestSection, string>>;
}

/** Fixed-window limiter kept on the connection, so it holds across server processes. */
async function takeRateSlot(connection: HealthConnectionRow, now: Date): Promise<number | null> {
  const windowStart = new Date(now.getTime() - INGEST_LIMITS.rateWindowMs);
  const fresh = await HealthConnection.updateOne(
    { _id: connection._id, 'rate.windowStart': { $not: { $gt: windowStart } } },
    { $set: { rate: { windowStart: now, count: 1 } } }
  );
  if (fresh.modifiedCount === 1) return null;
  const counted = await HealthConnection.updateOne(
    { _id: connection._id, 'rate.count': { $lt: INGEST_LIMITS.rateCalls } },
    { $inc: { 'rate.count': 1 } }
  );
  if (counted.modifiedCount === 1) return null;
  const startedAt = connection.rate?.windowStart?.getTime() ?? now.getTime();
  return Math.max(1, Math.ceil((startedAt + INGEST_LIMITS.rateWindowMs - now.getTime()) / 1000));
}

/**
 * Applies one upload. `userId` is the caller's session; the body cannot name
 * an owner (its schema rejects unknown keys). Throws `IngestError` for a
 * request that must be refused.
 */
export async function applyIngest(userId: string, body: unknown, now: Date = new Date()): Promise<IngestResponse> {
  const parsed = parseIngest(body, now);
  if (!parsed.ok) throw new IngestError('invalid_request', 400, { issues: parsed.issues });
  const { envelope, sections } = parsed;

  await connectToDatabase();
  const deviceKey = deviceKeyOf(envelope.installId);
  const connection = await HealthConnection.findOne({ userId, provider: HEALTH_CONNECT }).lean<HealthConnectionRow>();
  const device = connection?.devices.find(d => d.deviceKey === deviceKey);
  // Health Connect permissions belong to the phone, not the account: only a
  // phone this user enabled (and consented on) may upload under their name.
  if (!connection || !device) throw new IngestError('not_enabled', 409);

  const retryAfterSec = await takeRateSlot(connection, now);
  if (retryAfterSec !== null) throw new IngestError('rate_limited', 429, { retryAfterSec });

  const accepted = zeroCounts();
  const rejected = zeroCounts();
  const changed = zeroCounts();
  for (const section of INGEST_SECTIONS) rejected[section] = sections[section]?.rejected ?? 0;

  // An upload read before the one applied last (a slow request overtaken by a
  // newer one) would turn the clock back. The phone's clock is only ever
  // compared with itself.
  if (device.lastReadAt && envelope.readAt.getTime() <= device.lastReadAt.getTime()) {
    return { accepted, rejected, changed, stale: true, completeThrough: device.completeThrough ?? {} };
  }

  const connectionId = String(connection._id);
  const key: HealthRowKey = { ownerId: userId, source: HEALTH_CONNECT, deviceKey, connectionId };
  const rows = normalizeIngest(parsed, { ownerId: userId, deviceKey, connectionId }, now);
  const granted = new Set(envelope.grantedPermissions);

  // The phone read `[start of window.from, start of the day after window.to)` in its own zone.
  const start = zonedMidnight(envelope.window.from, envelope.timeZone);
  const endExclusive = zonedMidnight(addDays(envelope.window.to, 1), envelope.timeZone);
  // A section may replace its window only when the phone read all of it and
  // nothing was rejected: a rejected item is "missing" and would otherwise
  // delete the good copy stored earlier.
  const authoritative = (section: IngestSection) => Boolean(sections[section]?.complete) && rejected[section] === 0;
  const scopeFor = (section: IngestSection, permission: string): WriteScope | null =>
    authoritative(section) && granted.has(permission) ? { start, endExclusive } : null;

  if (rows.daily) {
    accepted.daily = rows.daily.length;
    const results: DailyFieldResult[] = [];
    for (const field of DAILY_FIELDS) {
      const permission = HEALTH_CONNECT_DAILY_PERMISSION[field];
      // Health Connect has no such metric (active minutes): never touch it.
      if (!permission) continue;
      const values: Record<string, number> = {};
      for (const row of rows.daily) {
        const value = row[field];
        if (typeof value === 'number') values[row.date] = value;
      }
      // Revoking one permission must not erase that metric's last days.
      const prune = authoritative('daily') && granted.has(permission);
      results.push({
        field,
        values,
        scope: prune ? { from: envelope.window.from, toExclusive: addDays(envelope.window.to, 1) } : NO_PRUNE_SCOPE,
      });
    }
    changed.daily = await writeDaily(key, results);
  }
  if (rows.sleep) {
    accepted.sleep = rows.sleep.length;
    changed.sleep = await writeSleep(key, rows.sleep, scopeFor('sleep', HEALTH_CONNECT_PERMISSIONS.sleep));
  }
  if (rows.workouts) {
    accepted.workouts = rows.workouts.length;
    changed.workouts = await writeWorkouts(key, rows.workouts, scopeFor('workouts', HEALTH_CONNECT_PERMISSIONS.exercise));
  }
  if (rows.body) {
    accepted.body = rows.body.length;
    const kinds: Array<[BodySampleKind, string]> = [
      ['weight', HEALTH_CONNECT_PERMISSIONS.weight],
      ['body_fat', HEALTH_CONNECT_PERMISSIONS.bodyFat],
    ];
    for (const [kind, permission] of kinds) {
      changed.body += await writeBodySamples(
        key,
        rows.body.filter(row => row.kind === kind),
        { kinds: [kind], scope: scopeFor('body', permission) }
      );
    }
  }

  // A section is "complete through" the end of the window once it was read in
  // full, and only when the window joins what was complete before — the app
  // asks for this value to decide where its next read starts.
  const completeThrough: Partial<Record<IngestSection, string>> = { ...(device.completeThrough ?? {}) };
  const set: Record<string, unknown> = {
    'devices.$[d].lastUploadAt': now,
    'devices.$[d].lastReadAt': envelope.readAt,
    'devices.$[d].grantedPermissions': envelope.grantedPermissions.filter(permission => OWN_PERMISSIONS.has(permission)),
    lastSyncAt: now,
    lastSuccessAt: now,
    status: [...granted].some(permission => OWN_PERMISSIONS.has(permission)) ? 'active' : 'permissions_missing',
  };
  if (envelope.model) set['devices.$[d].model'] = envelope.model;
  if (envelope.sdkInt !== undefined) set['devices.$[d].sdkInt'] = envelope.sdkInt;
  for (const section of INGEST_SECTIONS) {
    if (!sections[section] || !authoritative(section)) continue;
    const known = completeThrough[section];
    const joins = !known || compareDateKeys(envelope.window.from, addDays(known, 1)) <= 0;
    if (joins && (!known || compareDateKeys(envelope.window.to, known) > 0)) {
      completeThrough[section] = envelope.window.to;
      set[`devices.$[d].completeThrough.${section}`] = envelope.window.to;
    }
  }

  const updated = await HealthConnection.updateOne({ _id: connection._id }, { $set: set }, { arrayFilters: [{ 'd.deviceKey': deviceKey }] });
  if (updated.matchedCount === 0) {
    // Health Connect was switched off while this upload was being written.
    await deleteDeviceRows(userId, HEALTH_CONNECT, deviceKey);
    throw new IngestError('not_enabled', 409);
  }

  if (isValidTimeZone(envelope.timeZone)) {
    await HealthProfile.updateOne(
      { userId },
      { $set: { timeZone: envelope.timeZone, lastClientSeenAt: now } },
      { upsert: true }
    );
  }

  healthLog('ingest.applied', {
    connectionId,
    accepted: accepted.daily + accepted.sleep + accepted.workouts + accepted.body,
    rejected: rejected.daily + rejected.sleep + rejected.workouts + rejected.body,
    changed: changed.daily + changed.sleep + changed.workouts + changed.body,
  });
  return { accepted, rejected, changed, completeThrough };
}
