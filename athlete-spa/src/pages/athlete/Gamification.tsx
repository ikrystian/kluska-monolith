'use client';

import toast from 'react-hot-toast';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import {
  GamificationStatsCard,
  LeaderboardCard,
  RewardsGrid,
  AchievementsGrid
} from '@/components/gamification';
import {
  useGamificationProfile,
  useLeaderboard,
  useRewards,
  useAchievements
} from '@/hooks/useGamification';
import { useUser } from '@/contexts/AuthContext';
import { Trophy, Gift, Crown, Target, RefreshCw } from 'lucide-react';
import { TourAnchor } from '@/components/tour/TourAnchor';
import { AdSlot } from '@/components/ads/AdSlot';
import { plural, t, tx } from '@/i18n';

export default function GamificationPage() {
  const { user } = useUser();
  const { stats, isLoading: statsLoading, refreshProfile, checkin } = useGamificationProfile();
  const { leaderboard, isLoading: leaderboardLoading } = useLeaderboard(10);
  const { rewards, isLoading: rewardsLoading, redeemReward } = useRewards();
  const {
    achievements,
    isLoading: achievementsLoading,
    checkAchievements
  } = useAchievements();

  const handleCheckin = async () => {
    try {
      const result = await checkin();
      if (result.points > 0) {
        toast.success(
          t('Check-in udany! +{points} pkt · seria: {days}', {
            points: result.points,
            days: plural(result.streak, 'dzień', 'dni', 'dni'),
          })
        );
      } else {
        toast(t('Dzisiejszy check-in masz już za sobą.'));
      }
    } catch (error) {
      toast.error(t('Nie udało się zapisać check-inu.'));
    }
  };

  const handleCheckAchievements = async () => {
    try {
      const result = await checkAchievements();
      if (result.count > 0) {
        toast.success(t('Nowe osiągnięcia: {count}', { count: result.count }));
      } else {
        toast(t('Na razie nic nowego do odblokowania.'));
      }
    } catch (error) {
      toast.error(t('Nie udało się sprawdzić osiągnięć.'));
    }
  };

  return (
    <div className="page space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleCheckin}>
            <Target className="h-4 w-4 mr-2" />
            {t('Dzienny Check-in')}
          </Button>
          <Button variant="outline" onClick={() => refreshProfile()}>
            <RefreshCw className="h-4 w-4 mr-2" />
            {t('Odśwież')}
          </Button>
        </div>
      </div>

      {/* Stats Card */}
      <TourAnchor name="gamification-stats">
        <GamificationStatsCard stats={stats} isLoading={statsLoading} />
      </TourAnchor>

      {/* Tabs for different sections */}
      <Tabs defaultValue="rewards" className="space-y-4">
        <TabsList data-tour="gamification-tabs" className="grid w-full grid-cols-3">
          <TabsTrigger value="rewards" className="flex items-center gap-2">
            <Gift className="h-4 w-4" />
            {t('Nagrody')}
          </TabsTrigger>
          <TabsTrigger value="achievements" className="flex items-center gap-2">
            <Trophy className="h-4 w-4" />
            {t('Osiągnięcia')}
          </TabsTrigger>
          <TabsTrigger value="leaderboard" className="flex items-center gap-2">
            <Crown className="h-4 w-4" />
            {t('Ranking')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="rewards" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">{t('Dostępne Nagrody')}</h2>
            <p className="text-muted-foreground">
              {tx('Twoje FitCoins: <b>{count}</b>', {
                count: stats?.currentFitCoins || 0,
                b: c => <span className="font-bold text-food">{c}</span>,
              })}
            </p>
          </div>
          <RewardsGrid
            rewards={rewards}
            currentBalance={stats?.currentFitCoins || 0}
            onRedeem={redeemReward}
            isLoading={rewardsLoading}
          />
        </TabsContent>

        <TabsContent value="achievements" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">{t('Osiągnięcia')}</h2>
            <Button variant="outline" size="sm" onClick={handleCheckAchievements}>
              {t('Sprawdź nowe osiągnięcia')}
            </Button>
          </div>
          <AchievementsGrid
            achievements={achievements}
            isLoading={achievementsLoading}
          />
        </TabsContent>

        <TabsContent value="leaderboard" className="space-y-4">
          <h2 className="text-xl font-semibold">{t('Ranking Globalny')}</h2>
          <div className="grid grid-cols-1 gap-6">
            <LeaderboardCard
              leaderboard={leaderboard}
              isLoading={leaderboardLoading}
              currentUserId={user?.uid}
              title={t('Top 10 Sportowców')}
            />
          </div>
        </TabsContent>
      </Tabs>

      <AdSlot placement="gamification" />
    </div>
  );
}