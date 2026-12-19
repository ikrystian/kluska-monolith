import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Device } from '@capacitor/device';
import { getLanguage } from '@/i18n';

/**
 * What the app says about itself when an account is registered, stored with
 * the consent record (server: lib/consent.ts) next to the IP and user agent
 * the server sees. Only these fields — no identifiers, nothing about the
 * user beyond the device and app the consent was given on.
 */
export interface ClientInfo {
  platform: string;
  appVersion?: string;
  appBuild?: string;
  osName?: string;
  osVersion?: string;
  manufacturer?: string;
  model?: string;
  webViewVersion?: string;
  isVirtual?: boolean;
  language?: string;
  locale?: string;
  timezone?: string;
}

/** Best effort and quick: a plugin that fails or hangs just leaves its fields out. */
export async function collectClientInfo(): Promise<ClientInfo> {
  const info: ClientInfo = {
    platform: Capacitor.getPlatform(),
    language: getLanguage(),
    locale: typeof navigator !== 'undefined' ? navigator.language : undefined,
  };
  try {
    info.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    // No Intl time zone support.
  }

  const withTimeout = <T,>(promise: Promise<T>) =>
    Promise.race([promise, new Promise<null>(resolve => setTimeout(() => resolve(null), 1500))]).catch(() => null);

  const [device, app] = await Promise.all([
    withTimeout(Device.getInfo()),
    Capacitor.isNativePlatform() ? withTimeout(App.getInfo()) : Promise.resolve(null),
  ]);
  if (device) {
    info.osName = device.operatingSystem;
    info.osVersion = device.osVersion;
    info.manufacturer = device.manufacturer;
    info.model = device.model;
    info.webViewVersion = device.webViewVersion;
    info.isVirtual = device.isVirtual;
  }
  if (app) {
    info.appVersion = app.version;
    info.appBuild = app.build;
  }
  return info;
}
