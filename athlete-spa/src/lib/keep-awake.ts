import { Capacitor, registerPlugin } from '@capacitor/core';

/**
 * "Don't let the screen turn off while the app is open" — Android only
 * (KeepAwakePlugin in the android project). Off by default and kept on this
 * device. Independent of useWakeLock, which always holds the screen during a
 * workout or a run.
 */

interface KeepAwakePlugin {
  setEnabled(options: { enabled: boolean }): Promise<void>;
}

const KeepAwake = registerPlugin<KeepAwakePlugin>('KeepAwake');

const STORAGE_KEY = 'athlete-spa:keep-awake';

/** False on the web and in app builds from before the plugin. */
export function isKeepAwakeSupported(): boolean {
  return Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('KeepAwake');
}

export function isKeepAwakeEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function apply(enabled: boolean): void {
  if (!isKeepAwakeSupported()) return;
  KeepAwake.setEnabled({ enabled }).catch(error => console.error('Keep awake failed:', error));
}

export function setKeepAwakeEnabled(next: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(next));
  } catch {
    // Storage full — the setting still applies until the app restarts.
  }
  apply(next);
}

// The window flag doesn't outlive the activity, so it is set again on every start.
if (isKeepAwakeEnabled()) apply(true);
