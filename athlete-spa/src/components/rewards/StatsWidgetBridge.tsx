import { useEffect, useMemo } from 'react';
import { OVERVIEW_KEY, useRewardsOverview, type RewardsOverview } from '@/hooks/useRewards';
import { revalidateStale } from '@/lib/cache-invalidation';
import { useUser } from '@/lib/db-hooks';
import { isStatsWidgetSupported, publishStatsWidget, type StatsWidgetState } from '@/lib/stats-widget';

function toWidget({ profile, stats, quests }: RewardsOverview): StatsWidgetState {
  return {
    streakDays: stats.currentStreakDays,
    longestStreakDays: stats.longestStreakDays,
    lastActiveDay: stats.lastActiveDay ?? null,
    trainings: stats.trainingCount ?? stats.workoutCount,
    level: profile.level,
    currentXP: profile.currentXP,
    xpForNextLevel: profile.xpForNextLevel,
    questWeek: quests.weekKey,
    quests: quests.items.map(({ id, target, progress }) => ({ id, target, progress })),
  };
}

/**
 * Keeps the motivational home-screen widget (Android) in step with the streak,
 * the weekly challenges and the level. Renders nothing; in the browser it
 * doesn't even fetch them.
 */
export function StatsWidgetBridge() {
  const { user } = useUser();
  const enabled = isStatsWidgetSupported() && Boolean(user);
  const { overview } = useRewardsOverview(enabled);

  // Compared as JSON: every refetch returns a fresh but often identical overview.
  const widgetJson = useMemo(() => (overview ? JSON.stringify(toWidget(overview)) : null), [overview]);

  useEffect(() => {
    if (widgetJson) void publishStatsWidget(JSON.parse(widgetJson) as StatsWidgetState);
  }, [widgetJson]);

  // Going to the home screen is when the widget gets looked at: catch up with
  // anything that changed elsewhere (a synced activity) before it does.
  useEffect(() => {
    if (!enabled) return;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') revalidateStale(key => key === OVERVIEW_KEY);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [enabled]);

  return null;
}
