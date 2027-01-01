import { Capacitor, registerPlugin } from '@capacitor/core';

/**
 * Health Connect on the phone (Android only): is it there, what may the app
 * read, and one read of a window of days. Native side:
 * android/app/src/main/java/pl/leniwakluska/app/healthconnect.
 *
 * The app only reads, and only while it is open. What `readHealthConnectWindow`
 * returns is already shaped for `POST /api/health/ingest`; the caller adds the
 * install id and uploads it (lib/health-sync).
 *
 * Off Android every function here resolves with a harmless answer, except
 * `readHealthConnectWindow`, which rejects. On Android a call the phone cannot
 * serve rejects with an error whose `code` (and message) is one of:
 * `unavailable`, `update_required`, `permission_denied`, `rate_limited`,
 * `remote_error`, `io_error`, `invalid_window`, `failed`.
 */

/**
 * The read permissions the app declares and asks for. The same ten strings as
 * the backend's `HEALTH_CONNECT_PERMISSIONS` (src/lib/health/types.ts), the
 * native `HealthPermissions` (HealthConnectReader.kt) and AndroidManifest.xml:
 * all of these lists must stay in step.
 */
export const HEALTH_CONNECT_PERMISSIONS = {
  steps: 'android.permission.health.READ_STEPS',
  distance: 'android.permission.health.READ_DISTANCE',
  totalCalories: 'android.permission.health.READ_TOTAL_CALORIES_BURNED',
  activeCalories: 'android.permission.health.READ_ACTIVE_CALORIES_BURNED',
  sleep: 'android.permission.health.READ_SLEEP',
  restingHeartRate: 'android.permission.health.READ_RESTING_HEART_RATE',
  heartRateVariability: 'android.permission.health.READ_HEART_RATE_VARIABILITY',
  weight: 'android.permission.health.READ_WEIGHT',
  bodyFat: 'android.permission.health.READ_BODY_FAT',
  exercise: 'android.permission.health.READ_EXERCISE',
} as const;

/**
 * One read of `[start of window.from, start of the day after window.to)` in
 * `timeZone`, the phone's zone at the time of the read.
 *
 * A section is present only when at least one of its permissions is granted.
 * `complete` is `false` when part of it could not be read or it was cut to
 * the server's size limit (the newest items are kept); the server then stores
 * what it gets and deletes nothing. The items follow the upload schema of the
 * backend (src/lib/health/schemas.ts).
 */
export interface HealthConnectRead {
  timeZone: string;
  /** ISO instant taken just before the read started. */
  readAt: string;
  window: { from: string; to: string };
  /** The granted ones among `HEALTH_CONNECT_PERMISSIONS`. */
  grantedPermissions: string[];
  daily?: { complete: boolean; rows: unknown[] };
  sleep?: { complete: boolean; sessions: unknown[] };
  workouts?: { complete: boolean; sessions: unknown[] };
  body?: { complete: boolean; samples: unknown[] };
}

interface HealthConnectStatus {
  availability: 'available' | 'update_required' | 'unavailable';
  sdkInt?: number;
  model?: string;
}

interface HealthConnectPlugin {
  getStatus(): Promise<HealthConnectStatus>;
  getGrantedPermissions(): Promise<{ permissions: string[] }>;
  requestPermissions(): Promise<{ permissions: string[] }>;
  openSettings(): Promise<void>;
  openInstall(): Promise<void>;
  readWindow(range: { from: string; to: string }): Promise<HealthConnectRead>;
}

const HealthConnect = registerPlugin<HealthConnectPlugin>('HealthConnect');

/** `true` in the Android app that ships the plugin (not on the web, not in an older shell). */
export function isNativeHealthConnectAvailable(): boolean {
  return Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('HealthConnect');
}

/**
 * Whether Health Connect can be used on this phone. `update_required` means
 * the Health Connect app (Android 13 and older) is missing or too old:
 * `openHealthConnectInstall` leads to it. Off Android: `unavailable`.
 */
export async function getHealthConnectStatus(): Promise<{
  availability: 'available' | 'update_required' | 'unavailable';
  sdkInt?: number;
  model?: string;
}> {
  if (!isNativeHealthConnectAvailable()) return { availability: 'unavailable' };
  return HealthConnect.getStatus();
}

/** The granted ones among the ten permissions of the app; empty without Health Connect. */
export async function getGrantedHealthPermissions(): Promise<string[]> {
  if (!isNativeHealthConnectAvailable()) return [];
  const { permissions } = await HealthConnect.getGrantedPermissions();
  return permissions;
}

/**
 * Shows Health Connect's permission screen and resolves with what is granted
 * afterwards (possibly nothing). Android 14+ stops showing the screen once the
 * user has declined twice: the call then resolves at once, and the way to
 * grant access is `openHealthConnectSettings`.
 */
export async function requestHealthPermissions(): Promise<string[]> {
  if (!isNativeHealthConnectAvailable()) return [];
  const { permissions } = await HealthConnect.requestPermissions();
  return permissions;
}

/**
 * Opens Health Connect where the user can change what the app may read: the
 * app's own permission page on Android 14+, Health Connect's home screen
 * otherwise. Rejects (`unavailable`) when the phone has no such screen.
 */
export async function openHealthConnectSettings(): Promise<void> {
  if (!isNativeHealthConnectAvailable()) return;
  await HealthConnect.openSettings();
}

/** Opens the Health Connect app in Google Play, to install or update it (Android 13 and older). */
export async function openHealthConnectInstall(): Promise<void> {
  if (!isNativeHealthConnectAvailable()) return;
  await HealthConnect.openInstall();
}

/**
 * Reads the days `range.from`…`range.to` (both `YYYY-MM-DD`, inclusive, at
 * most 31) in the phone's time zone. Rejects off Android, for a bad range and
 * when Health Connect is not available; a section that fails on its own comes
 * back with `complete: false` instead.
 */
export async function readHealthConnectWindow(range: { from: string; to: string }): Promise<HealthConnectRead> {
  if (!isNativeHealthConnectAvailable()) throw new Error('Health Connect is not available on this device');
  return HealthConnect.readWindow({ from: range.from, to: range.to });
}
