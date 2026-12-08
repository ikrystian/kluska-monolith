import { Link, useParams, useSearchParams } from 'react-router-dom';
import useSWR from 'swr';
import { MapPin, MessageSquare, UserX } from 'lucide-react';
import { SocialAvatar } from '@/components/social/SocialAvatar';
import type { AthleteProfileData } from '@/components/social/AthleteProfileSections';
import { AthleteNutritionTab } from '@/components/trainer-panel/AthleteNutritionTab';
import { AthleteOverviewTab } from '@/components/trainer-panel/AthleteOverviewTab';
import { AthleteRewardsTab } from '@/components/trainer-panel/AthleteRewardsTab';
import { AthleteWorkoutsTab } from '@/components/trainer-panel/AthleteWorkoutsTab';
import { LoadError } from '@/components/trainer-panel/LoadError';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useHeaderTitle } from '@/contexts/HeaderTitleContext';
import { jsonFetcher, useCollection, useUser } from '@/lib/db-hooks';
import type { UserProfile } from '@/lib/types';
import { formatDate, t } from '@/i18n';

const TABS = [
  { value: 'overview', label: t('Przegląd') },
  { value: 'workouts', label: t('Treningi') },
  { value: 'nutrition', label: t('Żywienie') },
  { value: 'rewards', label: t('Nagrody') },
] as const;

const LEVEL_LABELS: Record<string, string> = {
  beginner: t('Początkujący'),
  intermediate: t('Średniozaawansowany'),
  advanced: t('Zaawansowany'),
};

/** One of the trainer's own athletes, as the trainer sees them (read-only). */
export default function TrainerAthletePage() {
  const { athleteId } = useParams<{ athleteId: string }>();
  const { user } = useUser();
  const [searchParams, setSearchParams] = useSearchParams();

  // The panel's own query, so coming from the list is instant. It is also the
  // check that this athlete is really assigned to the trainer.
  const athletes = useCollection<UserProfile>(user ? 'users' : null, { role: 'athlete', trainerId: user?.uid });
  const athlete = athletes.data?.find(item => item.id === athleteId);
  const training = useSWR<AthleteProfileData>(athlete ? `/api/public/profile/${athlete.id}` : null, jsonFetcher);
  const profile = training.data;

  useHeaderTitle(athlete?.name);

  if (!athletes.data) {
    return athletes.error ? (
      <div className="page">
        <LoadError onRetry={athletes.refetch} />
      </div>
    ) : (
      <div className="page space-y-4">
        <Skeleton className="h-20 rounded-2xl" />
        <Skeleton className="h-11 rounded-xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
    );
  }

  if (!athlete) {
    return (
      <div className="page">
        <EmptyState
          icon={UserX}
          title={t('Nie znaleźliśmy tego podopiecznego')}
          description={t('Możesz oglądać tylko sportowców przypisanych do Ciebie.')}
          action={
            <Button variant="outline" size="sm" asChild>
              <Link to="/athlete/trainer-panel">{t('Wróć do listy')}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const requested = searchParams.get('tab');
  const tab = TABS.find(item => item.value === requested)?.value ?? 'overview';
  const location = profile?.user.location;
  const levelLabel = LEVEL_LABELS[profile?.user.trainingLevel ?? ''];
  const bio = profile?.user.bio;
  // What the tabs that need the training profile show until it is there.
  const pending = training.error ? <LoadError onRetry={() => void training.mutate()} /> : <Skeleton className="h-72 rounded-2xl" />;

  return (
    <div className="page space-y-5 pb-24">
      <section>
        <div className="flex items-center gap-4">
          <SocialAvatar
            user={{ displayName: athlete.name, avatarUrl: athlete.avatarUrl ?? profile?.user.avatarUrl }}
            className="h-20 w-20 shrink-0 text-2xl"
          />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-headline text-2xl font-bold">{athlete.name}</h2>
            {profile && (
              <p className="text-sm text-muted-foreground">
                {t('Z nami od {date}', { date: formatDate(new Date(profile.user.memberSince), 'd MMMM yyyy') })}
              </p>
            )}
            {location && (
              <p className="flex items-center gap-1 text-sm text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{location}</span>
              </p>
            )}
          </div>
        </div>
        {profile && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge variant="secondary" className="px-3 py-1.5 text-xs">{`${t('Poziom')} ${profile.gamification.level}`}</Badge>
            {levelLabel && <Badge variant="secondary" className="px-3 py-1.5 text-xs">{levelLabel}</Badge>}
          </div>
        )}
        {bio && <p className="mt-3 text-[15px] leading-relaxed">{bio}</p>}
        <Button variant="secondary" className="mt-4 w-full gap-2" asChild>
          <Link to={`/athlete/chat?userId=${athlete.id}`}>
            <MessageSquare className="h-4 w-4" />
            {t('Napisz')}
          </Link>
        </Button>
      </section>

      {/* The tab lives in the URL, so going back from a workout returns to the list it was opened from. */}
      <Tabs value={tab} onValueChange={value => setSearchParams({ tab: value }, { replace: true })}>
        <TabsList className="grid w-full grid-cols-4">
          {TABS.map(item => (
            <TabsTrigger key={item.value} value={item.value} className="min-w-0 px-1 text-[13px]">
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview" className="mt-5">
          <AthleteOverviewTab athleteId={athlete.id} profile={profile} fallback={pending} />
        </TabsContent>
        <TabsContent value="workouts" className="mt-5">
          <AthleteWorkoutsTab athleteId={athlete.id} />
        </TabsContent>
        <TabsContent value="nutrition" className="mt-5">
          <AthleteNutritionTab athleteId={athlete.id} />
        </TabsContent>
        <TabsContent value="rewards" className="mt-5">
          {profile ? <AthleteRewardsTab gamification={profile.gamification} /> : pending}
        </TabsContent>
      </Tabs>
    </div>
  );
}
