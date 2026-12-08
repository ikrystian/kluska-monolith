import { Award, Coins, Star, type LucideIcon } from 'lucide-react';
import { fmtNumber } from '@/components/dashboard/summary-visuals';
import { tint } from '@/components/profile/profile-ui';
import { AchievementsSection, LevelCard, type AthleteProfileData } from '@/components/social/AthleteProfileSections';
import { EmptyState } from '@/components/ui/section';
import { t } from '@/i18n';

function Tile({ icon: Icon, color, value, label }: { icon: LucideIcon; color: string; value: number; label: string }) {
  return (
    <div className="rounded-2xl bg-card p-4">
      <dt className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg" style={{ backgroundColor: tint(color, 16), color }}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="truncate">{label}</span>
      </dt>
      <dd className="num mt-3 text-[1.75rem]">{fmtNumber(value)}</dd>
    </div>
  );
}

/** Level, points and unlocked achievements of one athlete. */
export function AthleteRewardsTab({ gamification }: { gamification: AthleteProfileData['gamification'] }) {
  const badges = gamification.achievementBadges ?? [];

  return (
    <div className="space-y-6">
      <div className="space-y-2.5">
        <LevelCard gamification={gamification} />
        <dl className="grid grid-cols-2 gap-2.5">
          <Tile icon={Coins} color="hsl(var(--food))" value={gamification.currentFitCoins} label="FitCoins" />
          <Tile icon={Star} color="hsl(var(--primary))" value={gamification.totalPointsEarned} label={t('Zdobyte punkty')} />
        </dl>
      </div>
      {badges.length > 0 ? (
        <AchievementsSection badges={badges} />
      ) : (
        <EmptyState icon={Award} title={t('Brak osiągnięć')} description={t('Odblokowane odznaki podopiecznego pojawią się tutaj.')} />
      )}
    </div>
  );
}
