import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import useSWR from 'swr';
import { Calendar, Footprints, Heart, Image as ImageIcon, Lock, MapPin, Share2, UserX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, SectionHeader, ScreenTitle } from '@/components/ui/section';
import { Facebook, Instagram, Twitter } from '@/components/ui/social-icons';
import { ChallengeSheet } from '@/components/challenges/ChallengeSheet';
import {
  ActivitySection,
  FavoriteGymsSection,
  LevelCard,
  PhotoGrid,
  RecentWorkoutsSection,
  RecordsSection,
  RunningSection,
  StatsGrid,
  TopExercisesSection,
  VolumeSection,
  type ProfileRecord,
} from '@/components/social/AthleteProfileSections';
import { AchievementsSection } from '@/components/social/AchievementsSection';
import { FriendButton } from '@/components/social/FriendButton';
import { EffortSection, MusclesSection } from '@/components/social/OpenGymStatsSections';
import { SocialAvatar } from '@/components/social/SocialAvatar';
import { toast } from '@/hooks/use-toast';
import { getApiBaseUrl } from '@/lib/api-client';
import { useAthleteProfile } from '@/lib/athlete-profile';
import { copyToClipboard } from '@/lib/clipboard';
import { jsonFetcher, useUser, isMissing } from '@/lib/db-hooks';
import { useAthletes, type SocialUserSummary } from '@/lib/friends';
import { fmtNumber } from '@/components/dashboard/summary-visuals';
import { NotFound, ScreenLoadError } from '@/components/ui/states';
import { ATHLETE_LEVEL_LABEL } from '@/components/workouts/workout-format';
import { formatDate, plural, t } from '@/i18n';
import { PhotoBackdrop } from '@/components/ui/photo-banner';
import { gymPhotoForName } from '@/lib/photos';
import { Pill } from '@/components/ui/pill';

interface ProfilePost {
  id: string;
  imageUrl?: string;
  videoUrl?: string;
  likesCount?: number;
}

/** Response of GET /api/social/profile/:userId. */
interface SocialProfileResponse {
  profile: { userId: string; nickname: string; avatarUrl?: string; bio?: string; createdAt: string };
  user: SocialUserSummary | null;
  stats: { postsCount: number; totalLikes: number };
  records: ProfileRecord[];
  recentPosts: ProfilePost[];
}

const SOCIALS = [
  { key: 'instagram', icon: Instagram, label: 'Instagram' },
  { key: 'facebook', icon: Facebook, label: 'Facebook' },
  { key: 'twitter', icon: Twitter, label: 'Twitter / X' },
] as const;

function ProfileSkeleton() {
  return (
    <div className="page space-y-6">
      <div className="flex flex-col items-center gap-3 pt-4">
        <Skeleton className="h-24 w-24 rounded-full" />
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-28" />
      </div>
      <Skeleton className="h-28 rounded-2xl" />
      <div className="space-y-4">
        <div className="flex gap-5">
          <Skeleton className="h-28 flex-1 rounded-2xl" />
          <Skeleton className="h-28 w-2/5 rounded-2xl" />
        </div>
        <Skeleton className="h-16 rounded-2xl" />
        <Skeleton className="h-16 rounded-2xl" />
      </div>
      <Skeleton className="h-40 rounded-2xl" />
    </div>
  );
}

/** Public profile of another athlete — the in-app counterpart of the web page /profile/:id. */
export default function AthletePublicProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const { user: me } = useUser();
  const isMe = !!me && me.uid === userId;
  const [challengeOpen, setChallengeOpen] = useState(false);

  // Either half may be missing: no social profile yet, or no training profile (e.g. a trainer).
  const social = useSWR<SocialProfileResponse>(userId ? `/api/social/profile/${userId}` : null, jsonFetcher);
  const { profile: full, hidden, error: trainingError, isLoading: trainingLoading, retry: retryTraining } = useAthleteProfile(userId);
  // The athlete list already knows our relation to this person (friends / invited / none).
  const { data: athletes } = useAthletes(!isMe);
  const athlete = useMemo(() => athletes?.find(a => a.userId === userId), [athletes, userId]);

  const socialData = social.data;

  if ((social.isLoading && !socialData) || (trainingLoading && !full && !hidden)) return <ProfileSkeleton />;

  const failures = [social.error, trainingError].filter(error => error && !isMissing(error));
  if (!socialData && !full && !hidden && failures.length > 0) {
    return (
      <ScreenLoadError
        onRetry={() => {
          void social.mutate();
          retryTraining();
        }}
      />
    );
  }

  if (!userId || (!socialData && !full && !hidden)) {
    return (
      <NotFound
        icon={UserX}
        title={t('Nie znaleźliśmy tego profilu')}
        description={t('Użytkownik mógł nie założyć jeszcze profilu społecznościowego.')}
        backTo="/athlete/social?tab=people"
        backLabel={t('Wróć do listy')}
      />
    );
  }

  const nickname = socialData?.profile.nickname ?? full?.user.nickname;
  const name = full?.user.name ?? socialData?.user?.displayName ?? hidden?.user?.displayName;
  const title = nickname ? `@${nickname}` : name ?? t('Zawodnik');
  const summary: SocialUserSummary = socialData?.user ?? hidden?.user ?? {
    userId,
    displayName: name ?? title,
    nickname,
    avatarUrl: socialData?.profile.avatarUrl ?? full?.user.avatarUrl,
  };
  const location = summary.location ?? full?.user.location;
  const bio = socialData?.profile.bio ?? full?.user.bio;
  const joined = new Date(full?.user.memberSince ?? socialData?.profile.createdAt ?? NaN);
  const levelLabel = ATHLETE_LEVEL_LABEL[full?.user.trainingLevel ?? ''];
  const links = SOCIALS.map(item => ({ ...item, href: full?.user.socialLinks?.[item.key] })).filter(item =>
    /^https?:\/\//i.test(item.href ?? '')
  );
  const photos = full?.socialPhotos ?? socialData?.recentPosts ?? [];

  const handleShare = async () => {
    const url = `${getApiBaseUrl() || window.location.origin}/profile/${userId}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    if (await copyToClipboard(url)) toast({ title: t('Skopiowano link do profilu') });
    else toast({ title: t('Nie udało się skopiować linku do schowka'), variant: 'destructive' });
  };

  return (
    <div className="page space-y-6 pb-8">
      <section data-tour="profile-hero" className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
        <PhotoBackdrop src={gymPhotoForName(userId)} eager />
        <div className="flex min-h-[20rem] flex-col justify-end px-5 pb-6 pt-16">
          <SocialAvatar user={summary} className="h-20 w-20 text-3xl" />
          <ScreenTitle className="mt-3 max-w-full">{title}</ScreenTitle>
          {nickname && name && name !== nickname && <p className="truncate text-sm text-foreground/85">{name}</p>}

          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-foreground/85">
            {location && (
              <span className="flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {location}
              </span>
            )}
            {!Number.isNaN(joined.getTime()) && (
              <span className="flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {t('Z nami od {date}', { date: formatDate(joined, 'd MMMM yyyy') })}
              </span>
            )}
          </div>

          {(isMe || levelLabel) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {levelLabel && <Pill className="bg-black/60 text-white">{levelLabel}</Pill>}
              {isMe && <Pill className="bg-black/60 text-white">{t('To Twój profil')}</Pill>}
            </div>
          )}
        </div>
      </section>

      <section>
        {bio && <p className="mb-4 text-[15px] leading-relaxed">{bio}</p>}

        <div data-tour="profile-actions" className="flex flex-wrap items-center gap-2">
          {!isMe && athlete && <FriendButton athlete={athlete} />}
          {!isMe && athlete?.relation === 'friends' && (
            <Button size="sm" onClick={() => setChallengeOpen(true)}>
              <Footprints className="h-4 w-4" />
              {t('Wyzwij')}
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={handleShare}>
            <Share2 className="h-4 w-4" />
            {t('Udostępnij')}
          </Button>
          {links.map(({ key, href, icon: Icon, label }) => (
            <a
              key={key}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label}
              className="press hit grid h-10 w-10 place-items-center rounded-full bg-secondary"
            >
              <Icon className="h-4 w-4" />
            </a>
          ))}
        </div>

        {socialData && (
          <div className="mt-4 flex items-center gap-4 text-sm font-semibold text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <ImageIcon className="h-4 w-4" />
              {plural(socialData.stats.postsCount, 'post', 'posty', 'postów')}
            </span>
            <span className="flex items-center gap-1.5">
              <Heart className="h-4 w-4" />
              {plural(socialData.stats.totalLikes, 'polubienie', 'polubienia', 'polubień')}
            </span>
          </div>
        )}
      </section>

      {full && (
        <>
          <div data-tour="profile-stats" className="space-y-6">
          <LevelCard gamification={full.gamification} />
          <StatsGrid data={full} />
          </div>
          <RunningSection km={full.stats.totalRunningKm} />
          <ActivitySection days={full.activityCalendar} />
        </>
      )}

      {hidden ? (
        <EmptyState
          icon={Lock}
          title={hidden.hiddenBy === 'friends' ? t('Tylko dla znajomych') : t('Profil prywatny')}
          description={
            hidden.hiddenBy === 'friends'
              ? t('Treningi, rekordy i statystyki tej osoby widzą tylko jej znajomi.')
              : t('Ta osoba nie pokazuje swoich treningów, rekordów ani statystyk.')
          }
        />
      ) : (
        <RecordsSection records={full?.personalRecords ?? socialData?.records ?? []} />
      )}

      {full && (
        <>
          <div data-tour="profile-training" className="space-y-6">
          <VolumeSection trend={full.volumeTrends} />
          <MusclesSection
            workouts={full.workoutSessions ?? []}
            plannedMuscleLoad={full.plannedMuscleLoad}
            gender={full.user.gender}
            bodyweightKg={full.user.bodyweightKg}
          />
          <EffortSection
            workouts={full.workoutSessions ?? []}
            bodyweightKg={full.user.bodyweightKg}
          />
          <RecentWorkoutsSection workouts={full.recentWorkouts} />
          <TopExercisesSection exercises={full.topExercises} />
          <AchievementsSection
            badges={full.gamification.achievementBadges ?? []}
            moreHref={`/athlete/social/profile/${userId}/achievements`}
          />
          </div>
        </>
      )}

      <section data-tour="profile-posts">
        <SectionHeader title={t('Ostatnie posty')} />
        {photos.length === 0 ? (
          <EmptyState
            icon={ImageIcon}
            title={t('Brak postów')}
            description={t('Ta osoba nie dodała jeszcze żadnego zdjęcia.')}
          />
        ) : (
          <PhotoGrid photos={photos} name={title} />
        )}
      </section>

      {full && (
        <>
          <FavoriteGymsSection gyms={full.favoriteGyms} />
          {full.gamification.currentFitCoins > 0 && (
            <p className="text-center text-xs text-muted-foreground">
              {t('{coins} FitCoinów · {points} XP', {
                coins: fmtNumber(full.gamification.currentFitCoins),
                points: fmtNumber(full.gamification.totalPointsEarned),
              })}
            </p>
          )}
        </>
      )}

      <ChallengeSheet open={challengeOpen} onOpenChange={setChallengeOpen} friendId={userId} />
    </div>
  );
}
