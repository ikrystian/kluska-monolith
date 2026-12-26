import { Capacitor } from '@capacitor/core';

/**
 * Saves the app's own files in the browser (public/sw.js), so it opens without
 * a network. The Android app has them in its package, and a dev server must
 * always serve the current ones.
 */
export function keepAppForOffline(): void {
  if (!import.meta.env.PROD || Capacitor.isNativePlatform() || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch((error) => console.warn('The app was not saved for offline use:', error));
}
