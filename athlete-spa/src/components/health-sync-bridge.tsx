import { useEffect } from 'react';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useAuth } from '@/contexts/AuthContext';
import { useCanUseHealth } from '@/hooks/useHealth';
import { syncHealth } from '@/lib/health-sync';
import { getNetworkStatusSnapshot, subscribeToNetworkStatus } from '@/lib/network-status';

/**
 * Keeps the synced health data current without a screen asking for it: when
 * the app is opened, brought back to the front, or gets its connection back.
 * `syncHealth` does the limiting (one round at a time, at most every 15
 * minutes) and never rejects, so every trigger here can simply fire. Guests
 * and admins have no health data: nothing runs for them. Renders nothing.
 */
export function HealthSyncBridge(): null {
  const { user } = useAuth();
  const canUseHealth = useCanUseHealth();
  const userId = canUseHealth ? user?.uid : undefined;

  useEffect(() => {
    if (!userId) return;

    const run = () => {
      void syncHealth('open', userId).catch(() => undefined);
    };

    run();

    const onVisibility = () => {
      if (document.visibilityState === 'visible') run();
    };
    document.addEventListener('visibilitychange', onVisibility);
    // A round skipped while offline is made up for as soon as requests land again.
    const unsubscribeNetwork = subscribeToNetworkStatus(() => {
      if (getNetworkStatusSnapshot()) run();
    });
    const resumeListener = Capacitor.isNativePlatform() ? App.addListener('resume', run) : null;

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      unsubscribeNetwork();
      void resumeListener?.then(handle => handle.remove()).catch(() => undefined);
    };
  }, [userId]);

  return null;
}
