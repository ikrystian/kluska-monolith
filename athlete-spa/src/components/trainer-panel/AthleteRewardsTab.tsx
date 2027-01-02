import { Award, Coins, Star } from '@/components/icons';
import { fmtNumber } from '@/components/dashboard/summary-visuals';
import { AchievementsSection } from '@/components/social/AchievementsSection';
import { LevelCard, type AthleteProfileData } from '@/components/social/AthleteProfileSections';
import { EmptyState } from '@/components/ui/section';
import { StatTile } from '@/components/ui/stat';
import { t } from '@/i18n';

/** Level, points and unlocked achievements of one athlete. */
export function AthleteRewardsTab({ gamification }: { gamification: AthleteProfileData['gamification'] }) {
  const badges = gamification.achievementBadges ?? [];

  return (
    <div className="space-y-6">
      <div className="space-y-2.5">
        <LevelCard gamification={gamification} />
        <div className="grid grid-cols-2 gap-2.5">
          <StatTile icon={Coins} color="hsl(var(--food))" value={fmtNumber(gamification.currentFitCoins)} label={t('FitCoiny')} />
          <StatTile icon={Star} color="hsl(var(--primary))" value={fmtNumber(gamification.totalPointsEarned)} label={t('Zdobyte XP')} />
        </div>
      </div>
      {badges.length > 0 ? (
        <AchievementsSection badges={badges} />
      ) : (
        <EmptyState icon={Award} title={t('Brak osiągnięć')} description={t('Odblokowane odznaki podopiecznego pojawią się tutaj.')} />
      )}
    </div>
  );
}
