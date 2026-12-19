import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

/**
 * The phone's proximity sensor (ProximityPlugin.java in the android project):
 * with the phone on the floor under the chest, every time the chest comes
 * down to it is one push-up — no touching the screen. Android only; on the
 * web and in app builds from before the plugin, counting falls back to taps.
 */

interface ProximityPlugin {
  isAvailable(): Promise<{ available: boolean }>;
  start(): Promise<void>;
  stop(): Promise<void>;
  addListener(event: 'change', listener: (data: { near: boolean; distance: number }) => void): Promise<PluginListenerHandle>;
}

const Proximity = registerPlugin<ProximityPlugin>('Proximity');

function hasPlugin(): boolean {
  return Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('Proximity');
}

let availability: Promise<boolean> | null = null;

/** Whether this phone has the sensor; asked once per app start. */
export function isProximityAvailable(): Promise<boolean> {
  if (!hasPlugin()) return Promise.resolve(false);
  availability ??= Proximity.isAvailable()
    .then(result => Boolean(result.available))
    .catch(() => false);
  return availability;
}

/**
 * Starts listening; `onNear` fires on every far→near edge. Returns a function
 * that stops the sensor. Resolves to null when the sensor can't be used.
 */
export async function watchProximity(onNear: () => void): Promise<(() => void) | null> {
  if (!(await isProximityAvailable())) return null;
  try {
    const handle = await Proximity.addListener('change', ({ near }) => {
      if (near) onNear();
    });
    await Proximity.start();
    return () => {
      void handle.remove();
      void Proximity.stop().catch(() => undefined);
    };
  } catch (error) {
    console.warn('Proximity sensor unavailable:', error);
    return null;
  }
}
