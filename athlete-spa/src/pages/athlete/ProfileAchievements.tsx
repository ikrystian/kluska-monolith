import { Navigate, useParams } from 'react-router-dom';
import { Trophy } from '@/components/icons';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/section';
import { NotFound, ScreenLoadError } from '@/components/ui/states';
import { AchievementsByRarity } from '@/components/social/AchievementsSection';
import { useAthleteProfile } from '@/lib/athlete-profile';
import { t } from '@/i18n';
import { isMissing } from '@/lib/db-hooks';

/** Every achievement of an athlete; the profile shows only the newest ones and links here. */
export default function ProfileAchievementsPage() {
  const { userId } = useParams<{ userId: string }>();
  const { profile, hidden, error, isLoading, retry } = useAthleteProfile(userId);
  const profileHref = `/athlete/social/profile/${userId}`;

  if (isLoading && !profile && !hidden) {
    return (
      <div className="page space-y-5">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-3 gap-x-3 gap-y-5 md:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex flex-col items-center gap-2.5">
              <Skeleton className="h-[4.5rem] w-[4.5rem] rounded-full" />
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Training is hidden from this viewer: the profile page explains why.
  if (hidden) return <Navigate to={profileHref} replace />;

  if (error && !profile && !isMissing(error)) return <ScreenLoadError onRetry={retry} />;

  if (!userId || !profile) {
    return (
      <NotFound
        title={t('Nie znaleźliśmy tego profilu')}
        description={t('Użytkownik mógł nie założyć jeszcze profilu społecznościowego.')}
        backTo="/athlete/social?tab=people"
        backLabel={t('Wróć do listy')}
      />
    );
  }

  const badges = profile.gamification.achievementBadges ?? [];

  return (
    <div className="page space-y-5 pb-8">

      {badges.length === 0 ? (
        <EmptyState icon={Trophy} title={t('Brak osiągnięć')} />
      ) : (
        <AchievementsByRarity badges={badges} />
      )}
    </div>
  );
}
