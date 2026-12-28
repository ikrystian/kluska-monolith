import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { OPEN_OVERLAY_SELECTOR } from '@/hooks/useAndroidBackButton';
import { markCelebrationsSeen, useCelebrations, type Celebrations } from '@/hooks/useCelebrations';
import { isTourActive } from '@/lib/tours/engine';
import { CelebrationPopup, type CelebrationItem } from './CelebrationPopup';

/** Tyle, żeby ekran po zapisie zdążył się ułożyć, a popup nadal kojarzył się z tym, co go wywołało. */
const SETTLE_MS = 700;
const RECHECK_MS = 1000;
/** Tyle ekranów najwyżej; reszta (np. po imporcie historii) jest tylko policzona. */
const MAX_SCREENS = 5;

const RARITY_ORDER = ['legendary', 'epic', 'rare', 'common'];
const rarityRank = (rarity: string) => {
  const index = RARITY_ORDER.indexOf(rarity);
  return index === -1 ? RARITY_ORDER.length : index;
};

/** Pokazane od startu aplikacji — nie wracają, nawet gdy oznaczenie na serwerze się nie udało. */
const shownKeys = new Set<string>();

function toItems(data: Celebrations | undefined): CelebrationItem[] {
  if (!data) return [];
  const goals = data.goals.map(goal => ({
    kind: 'goal' as const,
    key: `goal:${goal.id}`,
    id: goal.id,
    name: goal.title,
    xp: goal.points,
  }));
  const achievements = [...data.achievements]
    .sort((a, b) => rarityRank(a.rarity) - rarityRank(b.rarity))
    .map(item => ({
      kind: 'achievement' as const,
      key: `achievement:${item.achievementId}`,
      id: item.achievementId,
      name: item.name,
      description: item.description,
      xp: item.pointsAwarded,
      rarity: item.rarity,
      icon: item.icon,
      iconUrl: item.iconUrl,
      badgeName: item.badgeName,
    }));
  return [...goals, ...achievements].filter(item => !shownKeys.has(item.key));
}

/** Trwa trening, samouczek, pisanie albo coś już leży na wierzchu — świętowanie poczeka. */
function isBusy(pathname: string, search: string): boolean {
  if (document.visibilityState !== 'visible') return true;
  if (isTourActive() || document.querySelector(OPEN_OVERLAY_SELECTOR)) return true;
  if (pathname === '/athlete/log' && new URLSearchParams(search).has('logId')) return true;
  const focused = document.activeElement;
  return focused instanceof HTMLElement && (focused.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(focused.tagName));
}

/**
 * Popup z celebracją na dowolnym ekranie: pojawia się zaraz po zdobyciu
 * osiągnięcia lub celu, a zaległe (zdobyte poza aplikacją) przy jej otwarciu.
 */
export function CelebrationHost() {
  const { pathname, search } = useLocation();
  const data = useCelebrations();
  const [batch, setBatch] = useState<{ items: CelebrationItem[]; hiddenCount: number } | null>(null);

  // `batch` w zależnościach: po zamknięciu popupu pokazane pozycje wypadają z listy.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pending = useMemo(() => toItems(data), [data, batch]);

  useEffect(() => {
    if (batch || pending.length === 0) return;

    let timer = window.setTimeout(function check() {
      if (isBusy(pathname, search)) {
        timer = window.setTimeout(check, RECHECK_MS);
        return;
      }
      for (const item of pending) shownKeys.add(item.key);
      setBatch({ items: pending.slice(0, MAX_SCREENS), hiddenCount: Math.max(0, pending.length - MAX_SCREENS) });
      const idsOf = (kind: CelebrationItem['kind']) => pending.filter(item => item.kind === kind).map(item => item.id);
      void markCelebrationsSeen({ achievements: idsOf('achievement'), goals: idsOf('goal') }).catch(() => undefined);
    }, SETTLE_MS);

    return () => window.clearTimeout(timer);
  }, [batch, pending, pathname, search]);

  if (!batch) return null;
  return <CelebrationPopup items={batch.items} hiddenCount={batch.hiddenCount} onClose={() => setBatch(null)} />;
}
