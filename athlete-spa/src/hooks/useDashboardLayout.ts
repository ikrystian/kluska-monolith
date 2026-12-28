import { useCallback, useEffect, useRef, useState } from 'react';
import { useUser } from '@/lib/db-hooks';

/**
 * Dashboard layout customization.
 *
 * Every rearrangeable/hideable section on the athlete dashboard is identified
 * by a stable id. The user's preferred order + visibility is persisted in
 * localStorage, scoped per user id, so each account on the device keeps its
 * own layout (guests included).
 */

export const DASHBOARD_SECTION_IDS = [
  'friends-activity',
  'daily-goals',
  'pet',
  'habits',
  'nutrition',
  'hydration',
  'upcoming',
  'knowledge',
  'week-stats',
  'plans',
  'challenges',
  'recent',
  'goals',
] as const;

export type DashboardSectionId = (typeof DASHBOARD_SECTION_IDS)[number];

export interface DashboardSectionState {
  id: DashboardSectionId;
  visible: boolean;
}

/** Sections hidden until the user switches them on in the dashboard editor. */
const HIDDEN_BY_DEFAULT: ReadonlySet<DashboardSectionId> = new Set<DashboardSectionId>(['pet']);

const DEFAULT_LAYOUT: DashboardSectionState[] = DASHBOARD_SECTION_IDS.map(id => ({
  id,
  visible: !HIDDEN_BY_DEFAULT.has(id),
}));

/** Sections renamed over time; a stored layout keeps its slot under the new id. */
const LEGACY_SECTION_IDS: Record<string, DashboardSectionId> = {
  bar: 'daily-goals',
};

/**
 * Reconciles a stored layout with the sections the app currently knows about:
 * drops ids that no longer exist, appends newly added sections at the end
 * (visible by default) and guards against malformed entries.
 */
function normalizeStoredLayout(stored: unknown): DashboardSectionState[] {
  if (!Array.isArray(stored)) return DEFAULT_LAYOUT.map(s => ({ ...s }));

  const known = new Set<string>(DASHBOARD_SECTION_IDS);
  const result: DashboardSectionState[] = [];

  for (const entry of stored) {
    const rawId = (entry as { id?: unknown } | null)?.id;
    const id = typeof rawId === 'string' ? (LEGACY_SECTION_IDS[rawId] ?? rawId) : rawId;
    if (typeof id === 'string' && known.has(id) && !result.some(s => s.id === id)) {
      result.push({
        id: id as DashboardSectionId,
        visible: (entry as { visible?: unknown }).visible !== false,
      });
    }
  }

  for (const def of DEFAULT_LAYOUT) {
    if (!result.some(s => s.id === def.id)) result.push({ ...def });
  }

  return result;
}

/**
 * "Ekipa" moved from the last slot to the first. A layout stored before that
 * still has it at the bottom, so it is lifted to the top once. The flag is set
 * on the first load of any user, so a later reorder is never undone.
 */
function loadLayout(storageKey: string | null): DashboardSectionState[] {
  if (!storageKey) return DEFAULT_LAYOUT;
  try {
    const flagKey = `${storageKey}:friends-on-top`;
    const raw = localStorage.getItem(storageKey);
    const needsLift = !localStorage.getItem(flagKey);
    if (needsLift) localStorage.setItem(flagKey, '1');
    if (!raw) return DEFAULT_LAYOUT;

    const layout = normalizeStoredLayout(JSON.parse(raw));
    if (!needsLift) return layout;

    const friends = layout.find(s => s.id === 'friends-activity');
    if (!friends) return layout;
    const lifted = [friends, ...layout.filter(s => s.id !== 'friends-activity')];
    localStorage.setItem(storageKey, JSON.stringify(lifted));
    return lifted;
  } catch {
    return DEFAULT_LAYOUT;
  }
}

export function useDashboardLayout() {
  const { user } = useUser();
  const storageKey = user?.uid ? `athlete-spa:dashboard-layout:${user.uid}` : null;

  // Read synchronously for the first render: starting from the all-visible
  // default and correcting it in an effect mounted every hidden section for one
  // frame — long enough for each of them to fire its requests.
  const [layout, setLayout] = useState<DashboardSectionState[]>(() => loadLayout(storageKey));
  const [isEditing, setIsEditing] = useState(false);

  // Reload the stored layout whenever the active user changes.
  const loadedKeyRef = useRef(storageKey);
  useEffect(() => {
    if (loadedKeyRef.current === storageKey) return;
    loadedKeyRef.current = storageKey;
    setIsEditing(false);
    setLayout(loadLayout(storageKey));
  }, [storageKey]);

  const persist = useCallback(
    (next: DashboardSectionState[]) => {
      setLayout(next);
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // Storage full/blocked — keep the in-memory layout for this session.
        }
      }
    },
    [storageKey]
  );

  const toggleSection = useCallback(
    (id: DashboardSectionId) => {
      persist(layout.map(s => (s.id === id ? { ...s, visible: !s.visible } : s)));
    },
    [layout, persist]
  );

  /** Applies a new section order (called by the drag & drop list). */
  const reorderSections = useCallback(
    (ids: DashboardSectionId[]) => {
      const byId = new Map(layout.map(s => [s.id, s]));
      const next = ids.map(id => byId.get(id)).filter((s): s is DashboardSectionState => !!s);
      if (next.length === layout.length) persist(next);
    },
    [layout, persist]
  );

  const resetLayout = useCallback(() => {
    persist(DEFAULT_LAYOUT.map(s => ({ ...s })));
  }, [persist]);

  return {
    layout,
    isEditing,
    setIsEditing,
    toggleSection,
    reorderSections,
    resetLayout,
  };
}
