import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, Trophy } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/section';
import { NotFound } from '@/components/ui/states';
import { AchievementsByRarity } from '@/components/social/AchievementsSection';
import { useAthleteProfile } from '@/lib/athlete-profile';
import { t } from '@/i18n';

/** Every achievement of an athlete; the profile shows only the newest ones and links here. */
export default function ProfileAchievementsPage() {
  const { userId } = useParams<{ userId: string }>();
  const { profile, hidden, isLoading } = useAthleteProfile(userId);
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
      <header className="flex items-center gap-1">
        <Link
          to={profileHref}
          aria-label={t('Wróć')}
          className="press -ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-full active:bg-secondary"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="font-headline text-2xl font-bold">{t('Osiągnięcia: {count}', { count: badges.length })}</h1>
      </header>

      {badges.length === 0 ? (
        <EmptyState icon={Trophy} title={t('Brak osiągnięć')} />
      ) : (
        <AchievementsByRarity badges={badges} />
      )}
    </div>
  );
}
