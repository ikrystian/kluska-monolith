import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, Trophy } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/ui/section';
import { NotFound } from '@/components/ui/states';
import { AchievementTiles, newestFirst } from '@/components/social/AthleteProfileSections';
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
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-5">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-36 rounded-2xl" />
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
        <AchievementTiles badges={newestFirst(badges)} />
      )}
    </div>
  );
}
