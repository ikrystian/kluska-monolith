import { useMemo, useState, type ReactNode } from 'react';
import { format } from 'date-fns';
import { Activity, ChevronRight, Plus, Sparkles, Users, type LucideIcon } from 'lucide-react';
import { RowChevron } from '@/components/ui/pill';
import { EmptyState } from '@/components/ui/section';
import { photos } from '@/lib/photos';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCollection, useUser } from '@/lib/db-hooks';
import type { UserProfile } from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  useFriends,
  useFriendGoals,
  useFriendsActivity,
  useFriendStatuses,
  type FriendActivityItem,
  type FriendGoalPost,
  type FriendStatusPost,
  type SocialUserSummary,
} from '@/lib/friends';
import { ChallengesBanner } from '@/components/challenges/ChallengesBanner';
import { TourAnchor } from '@/components/tour/TourAnchor';
import { CrewWeek } from './CrewWeek';
import { ActivityCard, FEED_COLOR, GoalCard, StatusCard, activityDetailsHref } from './FeedCards';
import { FilterChips, type FilterChip } from '@/components/ui/filter-chips';
import { SocialAvatar, socialName } from './SocialAvatar';
import { SocialSection } from './SocialSection';
import { StatusComposer } from './StatusComposer';
import { dayLabel } from './social-format';
import { plural, t } from '@/i18n';

const ACTIVE_WINDOW_MS = 48 * 60 * 60 * 1000;

type FeedFilter = 'all' | 'activity' | 'status' | 'goal';

type FeedEntry =
  | { kind: 'activity'; key: string; date: string; userId: string; item: FriendActivityItem }
  | { kind: 'status'; key: string; date: string; userId: string; status: FriendStatusPost }
  | { kind: 'goal'; key: string; date: string; userId: string; goal: FriendGoalPost };

interface FriendsFeedProps {
  meSummary?: SocialUserSummary;
  onProfileClick: (userId: string) => void;
  onOpenPeople: () => void;
  onCreatePost?: () => void;
}

export function FriendsFeed({ meSummary, onProfileClick, onOpenPeople, onCreatePost }: FriendsFeedProps) {
  const { data: friendsData, isLoading: friendsLoading } = useFriends();
  const { data: activity, isLoading: activityLoading, error: activityError, mutate: refetchActivity } =
    useFriendsActivity();
  const { data: statuses, isLoading: statusesLoading, error: statusesError, mutate: refetchStatuses } =
    useFriendStatuses();
  // Goals only enrich the feed, so a failed request (e.g. a backend without the endpoint yet) just leaves them out.
  const { data: goals, isLoading: goalsLoading, mutate: refetchGoals } = useFriendGoals();
  const [filter, setFilter] = useState<FeedFilter>('all');

  // Friends' workouts are private to them; the API opens them only to their own trainer.
  const { user } = useUser();
  const { data: trainees } = useCollection<UserProfile>(user?.role === 'trainer' ? 'users' : null, {
    role: 'athlete',
    trainerId: user?.uid,
  });
  const traineeIds = useMemo(() => new Set((trainees ?? []).map(trainee => trainee.id)), [trainees]);

  const friends = friendsData?.friends ?? [];
  const incoming = friendsData?.incoming ?? [];

  // Activity covers friends only; statuses also include the caller's own, so they come from their own endpoint.
  const { allEntries, activeFriendIds, counts } = useMemo(() => {
    const combined: FeedEntry[] = [
      ...(activity ?? [])
        .filter(item => item.type !== 'status')
        .map(item => ({
          kind: 'activity' as const,
          key: `${item.type}-${item.id}`,
          date: item.date,
          userId: item.userId,
          item,
        })),
      ...(statuses ?? []).map(status => ({
        kind: 'status' as const,
        key: `status-${status.id}`,
        date: status.createdAt,
        userId: status.authorId,
        status,
      })),
      ...(goals ?? []).map(goal => ({
        kind: 'goal' as const,
        key: `goal-${goal.id}`,
        date: goal.createdAt,
        userId: goal.ownerId,
        goal,
      })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const now = Date.now();
    const activeIds = new Set<string>();
    const categoryCounts = { all: combined.length, activity: 0, status: 0, goal: 0 };

    for (const entry of combined) {
      categoryCounts[entry.kind] += 1;
      const age = now - new Date(entry.date).getTime();
      if (age >= 0 && age <= ACTIVE_WINDOW_MS) activeIds.add(entry.userId);
    }

    return { allEntries: combined, activeFriendIds: activeIds, counts: categoryCounts };
  }, [activity, statuses, goals]);

  const days = useMemo(() => {
    const filtered = filter === 'all' ? allEntries : allEntries.filter(entry => entry.kind === filter);
    const groups: { day: string; label: string; entries: FeedEntry[] }[] = [];
    for (const entry of filtered) {
      const day = format(new Date(entry.date), 'yyyy-MM-dd');
      const last = groups[groups.length - 1];
      if (last?.day === day) last.entries.push(entry);
      else groups.push({ day, label: dayLabel(entry.date), entries: [entry] });
    }
    return groups;
  }, [allEntries, filter]);

  const isFeedLoading = (activityLoading && !activity) || (statusesLoading && !statuses) || (goalsLoading && !goals);
  const hasError = activityError || statusesError;

  const allFilterChips: (FilterChip<FeedFilter> & { count: number })[] = [
    { id: 'all', label: t('Wszystko'), count: counts.all },
    { id: 'activity', label: t('Treningi'), count: counts.activity, dot: FEED_COLOR.workout },
    { id: 'status', label: t('Statusy'), count: counts.status, dot: FEED_COLOR.status },
    { id: 'goal', label: t('Cele'), count: counts.goal, dot: FEED_COLOR.goal },
  ];
  const filterChips = allFilterChips.filter(c => c.id === 'all' || c.count > 0);

  // With nobody to show yet, the empty state below already invites to add people.
  const showStrip = friendsLoading || friends.length > 0 || allEntries.length > 0;

  return (
    <div className="stagger-rise space-y-4">
      {showStrip && (
        <FriendsStrip
          friends={friends.map(f => f.user)}
          activeIds={activeFriendIds}
          isLoading={friendsLoading && !friendsData}
          onProfileClick={onProfileClick}
          onAdd={onOpenPeople}
        />
      )}

      <TourAnchor name="social-composer">
        <StatusComposer meSummary={meSummary} onCreatePost={onCreatePost} />
      </TourAnchor>

      {incoming.length > 0 && (
        <button
          type="button"
          onClick={onOpenPeople}
          className="press-card flex w-full items-center gap-3 rounded-2xl bg-primary p-2.5 pr-4 text-left text-primary-foreground"
        >
          <span className="flex shrink-0 -space-x-3">
            {incoming.slice(0, 3).map(invite => (
              <SocialAvatar key={invite.friendshipId} user={invite.user} className="h-10 w-10 border-2 border-primary" />
            ))}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold leading-tight">
              {plural(incoming.length, 'nowe zaproszenie', 'nowe zaproszenia', 'nowych zaproszeń')}
            </span>
            <span className="block truncate text-[13px]">{incoming.map(i => socialName(i.user)).join(', ')}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0" />
        </button>
      )}

      {friends.length > 0 && (
        <div className="divide-y divide-border overflow-hidden rounded-2xl bg-card empty:hidden">
          {activity && <CrewWeek activity={activity} />}
          <ChallengesBanner />
        </div>
      )}

      {!isFeedLoading && !hasError && filterChips.length > 2 && (
        <FilterChips data-tour="feed-filters" chips={filterChips} value={filter} onChange={setFilter} label={t('Filtruj aktywność')} />
      )}

      {hasError ? (
        <EmptyCard
          icon={Activity}
          text={t('Nie udało się wczytać aktywności znajomych.')}
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void refetchActivity();
                void refetchStatuses();
                void refetchGoals();
              }}
            >
              {t('Spróbuj ponownie')}
            </Button>
          }
        />
      ) : isFeedLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-2xl" />
          ))}
        </div>
      ) : days.length === 0 ? (
        friends.length === 0 ? (
          <EmptyCard
            icon={Users}
            photo={photos.crewCheer}
            title={t('Trenuj w towarzystwie')}
            text={t('Dodaj znajomych, aby widzieć tutaj ich treningi, biegi, cele i statusy.')}
            action={
              <Button size="sm" className="px-5" onClick={onOpenPeople}>
                {t('Znajdź znajomych')}
              </Button>
            }
          />
        ) : filter !== 'all' ? (
          <EmptyCard
            icon={Activity}
            text={t('Brak wpisów w tej kategorii w ostatnich 14 dniach.')}
            action={
              <Button size="sm" variant="outline" onClick={() => setFilter('all')}>
                {t('Pokaż wszystko')}
              </Button>
            }
          />
        ) : (
          <EmptyCard
            icon={Sparkles}
            photo={photos.runDuo}
            title={t('Cisza na tablicy')}
            text={t('Twoi znajomi nie mieli ostatnio żadnej aktywności. Napisz pierwszy status!')}
          />
        )
      ) : (
        <div className="space-y-6 pt-2">
          {days.map(group => (
            <SocialSection key={group.day} title={group.label} count={group.entries.length}>
              <ul className="stagger-rise space-y-3">
                {group.entries.map(entry => {
                  switch (entry.kind) {
                    case 'activity':
                      return (
                        <ActivityCard
                          key={entry.key}
                          item={entry.item}
                          onProfileClick={onProfileClick}
                          detailsHref={traineeIds.has(entry.userId) ? activityDetailsHref(entry.item) : undefined}
                        />
                      );
                    case 'goal':
                      return <GoalCard key={entry.key} goal={entry.goal} onProfileClick={onProfileClick} />;
                    case 'status':
                      return <StatusCard key={entry.key} status={entry.status} onProfileClick={onProfileClick} />;
                  }
                })}
              </ul>
            </SocialSection>
          ))}
          <p className="pb-2 text-center text-xs text-muted-foreground">{t('Pokazujemy aktywność z ostatnich 14 dni')}</p>
        </div>
      )}
    </div>
  );
}

/* ---------- Pieces ---------- */

function EmptyCard({
  icon: Icon,
  title,
  text,
  action,
  photo,
}: {
  icon: LucideIcon;
  title?: string;
  text: string;
  action?: ReactNode;
  photo?: string;
}) {
  if (photo && title) return <EmptyState photo={photo} title={title} description={text} action={action} />;
  return <EmptyState icon={Icon} title={title ?? text} description={title ? text : undefined} action={action} />;
}

function FriendsStrip({
  friends,
  activeIds,
  isLoading,
  onProfileClick,
  onAdd,
}: {
  friends: SocialUserSummary[];
  /** Friends with something new in the last two days; they get the coloured ring. */
  activeIds: Set<string>;
  isLoading: boolean;
  onProfileClick: (userId: string) => void;
  onAdd: () => void;
}) {
  const ordered = [...friends].sort((a, b) => Number(activeIds.has(b.userId)) - Number(activeIds.has(a.userId)));

  return (
    <section aria-label={t('Twoi znajomi')}>
      <ul className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {isLoading
          ? Array.from({ length: 5 }).map((_, i) => (
              <li key={i} className="w-[4.5rem] shrink-0">
                <Skeleton className="mx-auto h-16 w-16 rounded-full" />
              </li>
            ))
          : ordered.map(friend => (
              <li key={friend.userId} className="shrink-0">
                <button
                  type="button"
                  disabled={!friend.nickname}
                  onClick={() => onProfileClick(friend.userId)}
                  className="press flex w-[4.5rem] flex-col items-center gap-1.5"
                  aria-label={t('Profil {name}', { name: socialName(friend) })}
                >
                  <span
                    className={cn(
                      'rounded-full p-[3px]',
                      activeIds.has(friend.userId) ? 'bg-gradient-to-tr from-primary to-social' : 'bg-border'
                    )}
                  >
                    <SocialAvatar user={friend} className="h-[3.625rem] w-[3.625rem] border-[3px] border-background" />
                  </span>
                  <span className="flex w-full items-center justify-center text-xs font-medium">
                    <span className="truncate">{friend.displayName}</span>
                    {friend.nickname && <RowChevron className="h-3 w-3" />}
                  </span>
                </button>
              </li>
            ))}
        <li className="shrink-0">
          <button type="button" onClick={onAdd} className="press flex w-[4.5rem] flex-col items-center gap-1.5">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-card text-primary">
              <Plus className="h-6 w-6" />
            </span>
            <span className="text-xs font-medium text-muted-foreground">{t('Dodaj')}</span>
          </button>
        </li>
      </ul>
    </section>
  );
}
