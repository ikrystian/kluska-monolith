import { useCallback } from 'react';
import useSWR from 'swr';
import { apiFetch } from '@/lib/api-client';
import { jsonFetcher, useUser } from '@/lib/db-hooks';
import { getLanguage } from '@/i18n';

/**
 * „Nowości”: announcements of new features written in the admin panel.
 * Mirrors `LiveProductUpdate` in the backend's `src/lib/product-updates.ts`.
 */

interface UpdateTexts {
  title?: string;
  summary?: string;
  body?: string;
  ctaLabel?: string;
}

export interface ProductUpdate {
  id: string;
  title: string;
  summary?: string;
  body?: string;
  imageUrl?: string;
  ctaLabel?: string;
  /** In-app path (`/athlete/...`) or an external `https://` address. */
  link?: string;
  /** Lowest app version that has the feature (`1.2.3`). */
  requiresAppVersion?: string;
  translations?: { en?: UpdateTexts; de?: UpdateTexts };
  publishedAt: string;
  /** Published after the account was made and after „Co nowego” was last seen. */
  isNew: boolean;
}

export const APP_VERSION = __APP_VERSION__;

/** `1.2.10` vs `1.2.9`: negative when `a` is the older version. */
export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] || 0) - (right[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** The feature is in a newer build than the one running. */
export function needsAppUpdate(update: ProductUpdate): boolean {
  return Boolean(update.requiresAppVersion) && compareVersions(APP_VERSION, update.requiresAppVersion!) < 0;
}

/** The update's words in the app's language, field by field falling back to Polish. */
export function localizedUpdate(update: ProductUpdate) {
  const language = getLanguage();
  const translated: UpdateTexts = language === 'pl' ? {} : (update.translations?.[language] ?? {});
  const pick = (field: keyof UpdateTexts) => translated[field]?.trim() || update[field]?.trim() || '';
  return { title: pick('title'), summary: pick('summary'), body: pick('body'), ctaLabel: pick('ctaLabel') };
}

const KEY = '/api/product-updates';

export function useProductUpdates() {
  const { user } = useUser();
  const { data, isLoading, error, mutate } = useSWR<{ updates: ProductUpdate[] }>(user ? KEY : null, jsonFetcher);

  const updates = data?.updates ?? [];
  const newUpdates = updates.filter(update => update.isNew);

  /** Marks everything published up to `upTo` as seen: at once on screen, then on the account. */
  const markSeen = useCallback(
    async (upTo: string) => {
      await mutate(
        current => current && { updates: current.updates.map(u => (u.publishedAt <= upTo ? { ...u, isNew: false } : u)) },
        { revalidate: false }
      );
      try {
        await apiFetch(
          '/api/product-updates/seen',
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ upTo }) },
          { affects: key => key.startsWith(KEY) }
        );
      } catch {
        // Offline: the sheet may show once more, which beats losing the app's flow.
      }
    },
    [mutate]
  );

  return { updates, newUpdates, unreadCount: newUpdates.length, isLoading: Boolean(user) && isLoading && !data, failed: Boolean(error) && !data, retry: () => void mutate(), markSeen };
}
