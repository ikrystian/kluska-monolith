import { useEffect } from 'react';
import { whenIdle } from '@/lib/idle';

/** The tab bar's screens and the profile from the header (the dashboard ships with the app itself), most used first. */
const TAB_SCREENS = [
  () => import('@/pages/athlete/Log'),
  () => import('@/pages/athlete/Diet'),
  () => import('@/pages/athlete/Menu'),
  () => import('@/pages/athlete/Social'),
  () => import('@/pages/athlete/Chat'),
  () => import('@/pages/athlete/You'),
];

let started = false;

/**
 * Loads the code of the tab screens ahead of the first tap, one per idle
 * moment, so opening a tab doesn't begin with a spinner.
 */
export function TabPreloader() {
  useEffect(() => {
    if (started) return;
    started = true;
    const loadNext = (index: number) => {
      if (index >= TAB_SCREENS.length) return;
      whenIdle(() => {
        // A failed load is not an error here: opening the tab tries again.
        void TAB_SCREENS[index]()
          .catch(() => undefined)
          .then(() => loadNext(index + 1));
      }, 3000);
    };
    loadNext(0);
  }, []);

  return null;
}
