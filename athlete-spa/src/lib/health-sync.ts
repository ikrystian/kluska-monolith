import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { apiFetchRemote, getApiBaseUrl, getStoredToken } from '@/lib/api-client';
import { invalidateMatching } from '@/lib/cache-invalidation';
import { copyToClipboard } from '@/lib/clipboard';
import { getDeviceId } from '@/lib/device-id';
import {
  getGrantedHealthPermissions,
  getHealthConnectStatus,
  isNativeHealthConnectAvailable,
  readHealthConnectWindow,
  requestHealthPermissions,
  type HealthConnectRead,
} from '@/lib/health-connect';
import { getNetworkStatusSnapshot } from '@/lib/network-status';
// `useHealth` imports the auth context, which imports this module for the
// logout cleanup: use these bindings inside functions only, never at module level.
import { HEALTH_API_PREFIX, deviceTimeZone, localDateKey, shiftDateKey } from '@/hooks/useHealth';
import type { HealthConnectDeviceStatus, HealthIngestSection, HealthStatus, HealthSyncResult } from '@/models/types';

/**
 * Orchestration of the health sync on the client (no React here).
 *
 * Two sources feed `/api/health/*`:
 *  - Google Health is pulled by the server; the app only asks for a run,
 *  - Health Connect lives on the phone: the app reads it and uploads the result.
 *
 * Everything goes through `apiFetchRemote`, not `apiFetch`: a sync runs on
 * every app open and must not mark every cached read in the app stale. Only
 * the reads under `/api/health` are refreshed, and only when something changed.
 */

// ---------------------------------------------------------------------------
// Local state (per signed-in user, on this device)
// ---------------------------------------------------------------------------

const STORAGE_PREFIX = 'athlete-spa:health:';
/** The opaque id the server gave this phone when Health Connect was switched on for the account. */
const deviceKeyStorageKey = (uid: string) => `${STORAGE_PREFIX}device-key:${uid}`;
/** When the last round without an error ended (ms since epoch); throttles the automatic sync. */
const lastSyncStorageKey = (uid: string) => `${STORAGE_PREFIX}last-sync:${uid}`;

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode / storage full: the phone will ask to be connected again.
  }
}

function removeLocal(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to remove if storage is unavailable.
  }
}

/**
 * Forgets everything this module keeps on the device. Called on logout, so the
 * next account signed in on this phone never uploads under a leftover flag.
 */
export function clearHealthLocalState(): void {
  try {
    const keys: string[] = [];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(STORAGE_PREFIX)) keys.push(key);
    }
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}

/** Id of the signed-in user, read from the session token (the same `sub` the auth context exposes as `uid`). */
function sessionUserId(): string | null {
  const token = getStoredToken();
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))) as { sub?: unknown };
    return typeof payload.sub === 'string' && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Requests
// ---------------------------------------------------------------------------

/**
 * A health request that did not succeed. `message` (and `code`) is the
 * backend's error code (`capacity_full`, `consent_required`, …), `network`
 * when the request never reached the server, or `internal` for an answer
 * without a code.
 */
export class HealthRequestError extends Error {
  readonly code: string;
  readonly status: number;
  readonly retryAfterSec?: number;

  constructor(code: string, status = 0, retryAfterSec?: number) {
    super(code);
    this.name = 'HealthRequestError';
    this.code = code;
    this.status = status;
    this.retryAfterSec = retryAfterSec;
  }
}

/** The error code carried by anything the functions below throw. */
export function healthErrorCode(error: unknown): string {
  if (error instanceof HealthRequestError) return error.code;
  return 'internal';
}

async function healthRequest<T>(path: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE' = 'GET', body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await apiFetchRemote(path, {
      method,
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new HealthRequestError('network');
  }

  const payload = (await response.json().catch(() => null)) as { data?: T; error?: unknown; retryAfterSec?: unknown } | null;
  if (!response.ok) {
    const code = typeof payload?.error === 'string' && payload.error ? payload.error : response.status === 401 ? 'unauthorized' : 'internal';
    throw new HealthRequestError(code, response.status, typeof payload?.retryAfterSec === 'number' ? payload.retryAfterSec : undefined);
  }
  return payload?.data as T;
}

/** Refreshes every health read a screen is showing and drops the cached ones nobody is looking at. */
export function invalidateHealthReads(): void {
  invalidateMatching(key => key.startsWith(HEALTH_API_PREFIX));
}

// ---------------------------------------------------------------------------
// Health Connect: permissions and the read window
// ---------------------------------------------------------------------------

/** What a user can grant in Health Connect, grouped the way the settings screen names it. */
export type HealthConnectPermissionGroup = 'activity' | 'sleep' | 'heart' | 'body' | 'workouts';

/**
 * Short names of the `android.permission.health.READ_*` permissions the app
 * asks for (mirror of the backend's `HEALTH_CONNECT_PERMISSIONS`).
 */
const PERMISSION_GROUPS: Record<HealthConnectPermissionGroup, readonly string[]> = {
  activity: ['READ_STEPS', 'READ_DISTANCE', 'READ_TOTAL_CALORIES_BURNED', 'READ_ACTIVE_CALORIES_BURNED'],
  sleep: ['READ_SLEEP'],
  heart: ['READ_RESTING_HEART_RATE', 'READ_HEART_RATE_VARIABILITY'],
  body: ['READ_WEIGHT', 'READ_BODY_FAT'],
  workouts: ['READ_EXERCISE'],
};

const PERMISSION_GROUP_ORDER: HealthConnectPermissionGroup[] = ['activity', 'sleep', 'heart', 'body', 'workouts'];

const INGEST_SECTIONS: HealthIngestSection[] = ['daily', 'sleep', 'workouts', 'body'];

/** `android.permission.health.READ_STEPS` → `READ_STEPS`. */
const shortPermission = (permission: string) => permission.slice(permission.lastIndexOf('.') + 1);

const OWN_PERMISSIONS = new Set(PERMISSION_GROUP_ORDER.flatMap(group => PERMISSION_GROUPS[group]));

/** Groups in which at least one permission is not granted, in display order. */
export function missingHealthConnectGroups(granted: readonly string[]): HealthConnectPermissionGroup[] {
  const have = new Set(granted.map(shortPermission));
  return PERMISSION_GROUP_ORDER.filter(group => PERMISSION_GROUPS[group].some(permission => !have.has(permission)));
}

/** `true` when at least one of the app's own permissions is granted. */
export function hasAnyHealthConnectPermission(granted: readonly string[]): boolean {
  return granted.some(permission => OWN_PERMISSIONS.has(shortPermission(permission)));
}

/** The server takes nothing older than this (Health Connect's own history limit). */
const MAX_LOOKBACK_DAYS = 30;
/** Re-read on every sync, so late edits and data a watch delivered late still arrive. */
const DEFAULT_LOOKBACK_DAYS = 7;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The days (inclusive) this phone reads for its next upload: at least the last
 * week, further back to the day before the oldest "complete through" of its
 * sections, and the full 30 days on the first upload — or once after the user
 * allowed something new, so that data gets its history too.
 */
export function healthConnectReadWindow(
  device: Pick<HealthConnectDeviceStatus, 'completeThrough' | 'grantedPermissions'>,
  granted: readonly string[],
  today: string = localDateKey()
): { from: string; to: string } {
  const oldest = shiftDateKey(today, -MAX_LOOKBACK_DAYS);
  let from = shiftDateKey(today, -DEFAULT_LOOKBACK_DAYS);
  let anyKnown = false;
  for (const section of INGEST_SECTIONS) {
    const through = device.completeThrough?.[section];
    if (!through || !DATE_KEY_RE.test(through)) continue;
    anyKnown = true;
    const dayBefore = shiftDateKey(through, -1);
    if (dayBefore < from) from = dayBefore;
  }

  // What the server lists is what was granted at the last upload.
  const uploadedWith = new Set((device.grantedPermissions ?? []).map(shortPermission));
  const grantedSince = granted
    .map(shortPermission)
    .some(permission => OWN_PERMISSIONS.has(permission) && !uploadedWith.has(permission));

  if (!anyKnown || grantedSince || from < oldest) from = oldest;
  return { from, to: today };
}

// ---------------------------------------------------------------------------
// Health Connect: read and upload
// ---------------------------------------------------------------------------

/**
 * Mirror of the backend's `INGEST_LIMITS`. An upload over the size limit is
 * refused as a whole; the native reader already cuts each list to its limit
 * (keeping the newest items) and marks the section incomplete.
 */
const INGEST_LIMITS = {
  /** A little under the server's 512 KB. */
  maxBodyBytes: 500 * 1024,
  maxSleepSessions: 100,
  maxWorkouts: 200,
  maxBodySamples: 500,
} as const;
/** A window is halved at most this many times (8 uploads; the server allows 12 in ten minutes). */
const MAX_SPLIT_DEPTH = 3;

interface IngestResult {
  changed?: Partial<Record<HealthIngestSection, number>>;
}

const countChanges = (changed: Partial<Record<string, number>> | undefined) =>
  Object.values(changed ?? {}).reduce<number>((sum, value) => sum + (typeof value === 'number' ? value : 0), 0);

function ingestEnvelope(read: HealthConnectRead, installId: string, phone: { model?: string; sdkInt?: number }) {
  return {
    schemaVersion: 1 as const,
    timeZone: read.timeZone || deviceTimeZone() || 'UTC',
    installId,
    ...(phone.model ? { model: phone.model.slice(0, 80) } : {}),
    ...(typeof phone.sdkInt === 'number' && Number.isInteger(phone.sdkInt) && phone.sdkInt > 0 ? { sdkInt: phone.sdkInt } : {}),
    grantedPermissions: read.grantedPermissions.slice(0, 40),
    readAt: read.readAt,
    window: { from: read.window.from, to: read.window.to },
    // Rebuilt field by field: the server refuses an envelope with a key it does not know.
    ...(read.daily ? { daily: { complete: read.daily.complete, rows: read.daily.rows } } : {}),
    ...(read.sleep ? { sleep: { complete: read.sleep.complete, sessions: read.sleep.sessions } } : {}),
    ...(read.workouts ? { workouts: { complete: read.workouts.complete, sessions: read.workouts.sessions } } : {}),
    ...(read.body ? { body: { complete: read.body.complete, samples: read.body.samples } } : {}),
  };
}

/** A list at (or over) its limit that is not everything the phone has: the window holds more than one upload takes. */
const wasCut = (complete: boolean | undefined, count: number, limit: number) => count > limit || (complete === false && count >= limit);

/** `true` when a shorter window would get more across: the upload is too big, or a list was cut. */
function needsSplit(read: HealthConnectRead, body: unknown): boolean {
  return (
    wasCut(read.sleep?.complete, read.sleep?.sessions.length ?? 0, INGEST_LIMITS.maxSleepSessions) ||
    wasCut(read.workouts?.complete, read.workouts?.sessions.length ?? 0, INGEST_LIMITS.maxWorkouts) ||
    wasCut(read.body?.complete, read.body?.samples.length ?? 0, INGEST_LIMITS.maxBodySamples) ||
    new TextEncoder().encode(JSON.stringify(body)).length > INGEST_LIMITS.maxBodyBytes
  );
}

/** Number of days from `from` to `to`, both `YYYY-MM-DD`. */
function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/**
 * One read, one upload. Only a window that holds more than a single upload
 * takes (months of auto-detected walks, say) is halved and sent older half
 * first, so each part continues where the previous one ended.
 */
async function uploadWindow(
  range: { from: string; to: string },
  installId: string,
  phone: { model?: string; sdkInt?: number },
  depth = 0
): Promise<number> {
  let read: HealthConnectRead;
  try {
    read = await readHealthConnectWindow(range);
  } catch {
    throw new HealthRequestError('read_failed');
  }

  const body = ingestEnvelope(read, installId, phone);
  const span = daysBetween(range.from, range.to);
  if (span > 0 && depth < MAX_SPLIT_DEPTH && needsSplit(read, body)) {
    const middle = shiftDateKey(range.from, Math.floor(span / 2));
    const older = await uploadWindow({ from: range.from, to: middle }, installId, phone, depth + 1);
    const newer = await uploadWindow({ from: shiftDateKey(middle, 1), to: range.to }, installId, phone, depth + 1);
    return older + newer;
  }

  const result = await healthRequest<IngestResult>(`${HEALTH_API_PREFIX}/ingest`, 'POST', body);
  return countChanges(result?.changed);
}

/** Reads this phone's Health Connect data and uploads it. Resolves with the number of rows the server changed. */
async function uploadHealthConnect(device: HealthConnectDeviceStatus): Promise<number> {
  let installId: string;
  let phone: Awaited<ReturnType<typeof getHealthConnectStatus>>;
  let granted: string[];
  try {
    [installId, phone] = await Promise.all([getDeviceId(), getHealthConnectStatus()]);
    // Health Connect was uninstalled or needs an update: nothing to read until the user fixes it in settings.
    if (phone.availability !== 'available') return 0;
    granted = await getGrantedHealthPermissions();
  } catch {
    throw new HealthRequestError('read_failed');
  }

  // Nothing is readable and the server already knows it: uploads are rate limited, so skip this one.
  if (!hasAnyHealthConnectPermission(granted) && device.grantedPermissions.length === 0) return 0;

  return uploadWindow(healthConnectReadWindow(device, granted), installId, phone);
}

// ---------------------------------------------------------------------------
// Sync
// ---------------------------------------------------------------------------

export interface HealthSyncOutcome {
  /** A source was asked to sync (`false`: throttled, offline, feature off or nothing connected). */
  ran: boolean;
  /** New or changed data arrived; the health reads were refreshed. */
  changed: boolean;
  /** `running`: the server carries on in the background; `skipped`: it synced a moment ago. */
  state?: 'done' | 'running' | 'skipped';
  retryAfterSec?: number;
  /** Error code of the first step that failed. */
  error?: string;
}

/** The automatic sync runs at most this often per user; the button is not limited here. */
const OPEN_MIN_INTERVAL_MS = 15 * 60_000;
/** A server run that outlasts the request is given this long before the screens re-read. */
const FOLLOW_UP_MS = 30_000;

let inFlight: { uid: string; trigger: 'open' | 'manual'; promise: Promise<HealthSyncOutcome> } | null = null;
let followUpTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleFollowUp(): void {
  if (followUpTimer) clearTimeout(followUpTimer);
  followUpTimer = setTimeout(() => {
    followUpTimer = null;
    invalidateHealthReads();
  }, FOLLOW_UP_MS);
}

async function runSync(trigger: 'open' | 'manual', uid: string): Promise<HealthSyncOutcome> {
  const idle: HealthSyncOutcome = { ran: false, changed: false };
  // The requests below carry whatever token is stored when they are sent: stop
  // as soon as that is no longer the session this round started for.
  const session = getStoredToken();
  if (!uid || !session || sessionUserId() !== uid) return idle;
  const sameSession = () => getStoredToken() === session;
  const markSynced = () => writeLocal(lastSyncStorageKey(uid), String(Date.now()));

  if (trigger === 'open') {
    if (!getNetworkStatusSnapshot()) return idle;
    const last = Number(readLocal(lastSyncStorageKey(uid)));
    const since = Date.now() - last;
    if (last > 0 && since >= 0 && since < OPEN_MIN_INTERVAL_MS) return idle;
  }

  let status: HealthStatus;
  try {
    status = await healthRequest<HealthStatus>(`${HEALTH_API_PREFIX}/status`);
  } catch (error) {
    const code = healthErrorCode(error);
    if (code !== 'not_available') return { ...idle, error: code };
    // Switched off on the server: a definite answer, no need to ask again on every resume.
    markSynced();
    return idle;
  }
  if (!status?.available) {
    markSynced();
    return idle;
  }

  const outcome: HealthSyncOutcome = { ran: false, changed: false };

  if (status.google.connected && status.google.status === 'active' && sameSession()) {
    outcome.ran = true;
    try {
      const result = await healthRequest<HealthSyncResult>(`${HEALTH_API_PREFIX}/sync`, 'POST', {
        trigger,
        timeZone: deviceTimeZone(),
      });
      outcome.state = result.state;
      if (result.retryAfterSec) outcome.retryAfterSec = result.retryAfterSec;
      if (countChanges(result.changed) > 0) outcome.changed = true;
    } catch (error) {
      outcome.error = healthErrorCode(error);
    }
  }

  const deviceKey = readLocal(deviceKeyStorageKey(uid));
  const device = deviceKey ? status.healthConnect.devices.find(entry => entry.deviceKey === deviceKey) : undefined;
  if (device && isNativeHealthConnectAvailable() && sameSession()) {
    outcome.ran = true;
    try {
      if ((await uploadHealthConnect(device)) > 0) outcome.changed = true;
      outcome.state ??= 'done';
    } catch (error) {
      const code = healthErrorCode(error);
      // This phone is no longer enabled for the account (switched off elsewhere, or pushed out by a newer phone).
      if (code === 'not_enabled' && sameSession()) removeLocal(deviceKeyStorageKey(uid));
      if (error instanceof HealthRequestError && error.retryAfterSec) outcome.retryAfterSec ??= error.retryAfterSec;
      outcome.error ??= code;
    }
  }

  if (!outcome.error && sameSession()) markSynced();
  if (outcome.changed) invalidateHealthReads();
  if (outcome.state === 'running') scheduleFollowUp();
  return outcome;
}

/**
 * Brings the health data up to date: asks the server to pull Google Health
 * and, on a phone enabled for this account, uploads what Health Connect holds.
 *
 * `open` is the automatic trigger (app start, resume): skipped while offline
 * and within 15 minutes of the last round that ended without an error.
 * `manual` is the "sync now" button. Never rejects. While a round is running
 * every caller gets the same promise — except a `manual` call that meets an
 * automatic round: that round may have read the status before a source was
 * connected, so the manual one runs right after it.
 */
export function syncHealth(trigger: 'open' | 'manual', uid: string): Promise<HealthSyncOutcome> {
  const current = inFlight?.uid === uid ? inFlight : null;
  if (current && !(trigger === 'manual' && current.trigger === 'open')) return current.promise;

  const started = current ? current.promise.then(() => runSync(trigger, uid)) : runSync(trigger, uid);
  const promise: Promise<HealthSyncOutcome> = started
    .catch((error): HealthSyncOutcome => ({ ran: false, changed: false, error: healthErrorCode(error) }))
    .finally(() => {
      if (inFlight?.promise === promise) inFlight = null;
    });
  inFlight = { uid, trigger, promise };
  return promise;
}

// ---------------------------------------------------------------------------
// Google Health
// ---------------------------------------------------------------------------

/**
 * Starts linking Google Health. The app first trades its session for a
 * short-lived single-use ticket, and only the ticket travels in the URL the
 * browser opens — the session token never does. The outcome comes back to
 * `/athlete/settings` as `?integration=google-health&result=…`.
 */
export async function connectGoogleHealth(consentVersion: string): Promise<void> {
  const { ticket } = await healthRequest<{ ticket: string }>('/api/google-health/connect-ticket', 'POST', { consentVersion });
  // The consent was stored with the ticket.
  invalidateHealthReads();

  const params = new URLSearchParams({ ticket });
  const base = `${getApiBaseUrl()}/api/google-health/connect`;
  if (Capacitor.isNativePlatform()) {
    params.set('platform', 'capacitor');
    await Browser.open({ url: `${base}?${params}` });
  } else {
    params.set('returnTo', `${window.location.origin}${window.location.pathname}`);
    window.location.assign(`${base}?${params}`);
  }
}

/** Last step of linking: only this call, made with the app's own session, makes the Google account live. */
export async function confirmGoogleHealth(code: string): Promise<{ missingScopes: string[] }> {
  try {
    const result = await healthRequest<{ missingScopes?: string[] }>('/api/google-health/confirm', 'POST', { code });
    return { missingScopes: result?.missingScopes ?? [] };
  } finally {
    invalidateHealthReads();
  }
}

/** Unlinks Google Health and removes everything it synced. */
export async function disconnectGoogleHealth(): Promise<void> {
  await healthRequest('/api/google-health/disconnect', 'POST');
  invalidateHealthReads();
}

// ---------------------------------------------------------------------------
// Health Connect on this phone
// ---------------------------------------------------------------------------

/** This phone's entry in the status, when it is enabled for the signed-in user. */
export function getThisHealthConnectDevice(status: HealthStatus | undefined, uid: string): HealthConnectDeviceStatus | undefined {
  if (!status?.available || !uid) return undefined;
  const deviceKey = readLocal(deviceKeyStorageKey(uid));
  return deviceKey ? status.healthConnect.devices.find(device => device.deviceKey === deviceKey) : undefined;
}

/** `true` when this phone uploads Health Connect data for the signed-in user. */
export function isThisDeviceEnabled(status: HealthStatus | undefined, uid: string): boolean {
  return Boolean(getThisHealthConnectDevice(status, uid));
}

/**
 * Switches Health Connect on for this phone: the server registers it first
 * (and stores the consent), then Android shows its permission sheet. Resolves
 * with what the user granted — possibly nothing.
 */
export async function enableHealthConnect(consentVersion: string): Promise<{ granted: string[] }> {
  const uid = sessionUserId();
  if (!uid) throw new HealthRequestError('unauthorized', 401);

  let installId: string;
  let phone: Awaited<ReturnType<typeof getHealthConnectStatus>>;
  try {
    [installId, phone] = await Promise.all([getDeviceId(), getHealthConnectStatus()]);
  } catch {
    throw new HealthRequestError('health_connect_unavailable');
  }
  if (phone.availability !== 'available') throw new HealthRequestError('health_connect_unavailable');

  const { deviceKey } = await healthRequest<{ deviceKey: string }>(`${HEALTH_API_PREFIX}/health-connect/enable`, 'POST', {
    consentVersion,
    installId,
    ...(phone.model ? { model: phone.model } : {}),
    ...(typeof phone.sdkInt === 'number' ? { sdkInt: phone.sdkInt } : {}),
  });
  writeLocal(deviceKeyStorageKey(uid), deviceKey);
  invalidateHealthReads();

  let granted: string[];
  try {
    granted = await requestHealthPermissions();
  } catch {
    // The sheet could not be shown; report what is granted already.
    granted = await getGrantedHealthPermissions().catch(() => []);
  }
  return { granted };
}

/** Switches Health Connect off for the account: every phone, and everything they uploaded. */
export async function disableHealthConnect(): Promise<void> {
  await healthRequest(`${HEALTH_API_PREFIX}/health-connect/disable`, 'POST');
  const uid = sessionUserId();
  if (uid) removeLocal(deviceKeyStorageKey(uid));
  invalidateHealthReads();
}

// ---------------------------------------------------------------------------
// Sharing, deletion, export
// ---------------------------------------------------------------------------

/** The "share with my trainer" switch. Fails with `invalid_request` when the athlete has no trainer. */
export async function setHealthSharing(enabled: boolean): Promise<void> {
  await healthRequest(`${HEALTH_API_PREFIX}/sharing`, 'PUT', { enabled });
  invalidateHealthReads();
}

/** Disconnects every source and removes all synced health data. */
export async function deleteAllHealthData(): Promise<void> {
  await healthRequest(`${HEALTH_API_PREFIX}/data`, 'DELETE');
  const uid = sessionUserId();
  if (uid) {
    removeLocal(deviceKeyStorageKey(uid));
    removeLocal(lastSyncStorageKey(uid));
  }
  invalidateHealthReads();
}

/** How the export reached the user; `cancelled` when they closed the share sheet. */
export type HealthExportDelivery = 'file' | 'shared' | 'clipboard' | 'cancelled';

/**
 * Hands the user their own synced data as a JSON file. A browser downloads it.
 * The Android WebView can neither download a file nor (usually) share one, so
 * there the JSON goes to the share sheet when it exists and to the clipboard
 * otherwise.
 */
export async function downloadHealthExport(): Promise<HealthExportDelivery> {
  const data = await healthRequest<unknown>(`${HEALTH_API_PREFIX}/export`);
  const json = JSON.stringify(data, null, 2);
  const fileName = `dane-o-zdrowiu-${localDateKey()}.json`;

  if (!Capacitor.isNativePlatform()) {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return 'file';
  }

  try {
    const file = new File([json], fileName, { type: 'application/json' });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: fileName });
      return 'shared';
    }
  } catch (error) {
    if ((error as { name?: string } | null)?.name === 'AbortError') return 'cancelled';
    // Sharing failed for another reason: fall back to the clipboard.
  }

  if (await copyToClipboard(json)) return 'clipboard';
  throw new HealthRequestError('export_failed');
}
