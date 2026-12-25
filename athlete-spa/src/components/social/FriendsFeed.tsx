import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useSWRConfig } from 'swr';
import { format } from 'date-fns';
import {
  Activity,
  Bike,
  Camera,
  ChevronRight,
  Dumbbell,
  Flame,
  Footprints,
  Loader2,
  Plus,
  Send,
  Sparkles,
  Target,
  Trash2,
  Users,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import { EmptyState } from '@/components/ui/section';
import { photos } from '@/lib/photos';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { apiFetch, resolveMediaUrl } from '@/lib/api-client';
import { resolveStoredImageUrl } from '@/lib/upload';
import { useCollection, useUser } from '@/lib/db-hooks';
import type { UserProfile } from '@/lib/types';
import { toast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import {
  SOCIAL_KEYS,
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
import { FeedLikeButton } from './LikeButton';
import { SocialAvatar, socialName } from './SocialAvatar';
import { dayLabel, formatDuration, timeAgo } from './social-format';
import { formatDate, localeTag, plural, t } from '@/i18n';
import { TourAnchor } from '@/components/tour/TourAnchor';

const MAX_STATUS_LENGTH = 280;
const STRAVA_COLOR = '#FC4C02';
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

  const allFilterChips: { id: FeedFilter; label: string; count: number }[] = [
    { id: 'all', label: t('Wszystko'), count: counts.all },
    { id: 'activity', label: t('Treningi'), count: counts.activity },
    { id: 'status', label: t('Statusy'), count: counts.status },
    { id: 'goal', label: t('Cele'), count: counts.goal },
  ];
  const filterChips = allFilterChips.filter(c => c.id === 'all' || c.count > 0);

  return (
    <div className="stagger-rise space-y-5">
      <FriendsStrip
        friends={friends.map(f => f.user)}
        activeIds={activeFriendIds}
        isLoading={friendsLoading && !friendsData}
        onProfileClick={onProfileClick}
        onAdd={onOpenPeople}
      />

      {incoming.length > 0 && (
        <button
          type="button"
          onClick={onOpenPeople}
          className="flex w-full items-center gap-3 border-l-[3px] border-primary py-1.5 pl-4 text-left press-card"
        >
          <div className="flex -space-x-3">
            {incoming.slice(0, 3).map(invite => (
              <SocialAvatar key={invite.friendshipId} user={invite.user} className="h-9 w-9 border-2 border-background" />
            ))}
          </div>
          <p className="min-w-0 flex-1 text-sm">
            <span className="font-semibold text-primary">
              {plural(incoming.length, 'nowe zaproszenie', 'nowe zaproszenia', 'nowych zaproszeń')}
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {incoming.map(i => socialName(i.user)).join(', ')}
            </span>
          </p>
          <span className="font-label flex shrink-0 items-center gap-1 text-[11px] font-bold text-primary">
            {t('Sprawdź')}
            <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </button>
      )}

      {friends.length > 0 && <ChallengesBanner />}

      <TourAnchor name="social-composer">
        <StatusComposer meSummary={meSummary} onCreatePost={onCreatePost} />
      </TourAnchor>

      {!isFeedLoading && !hasError && filterChips.length > 2 && (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="tablist" aria-label={t('Filtruj aktywność')}>
          {filterChips.map(chip => {
            const active = filter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(chip.id)}
                className={cn(
                  'flex h-9 shrink-0 items-center gap-1.5 rounded-md border px-3 text-xs font-semibold transition-colors press',
                  active
                    ? 'border-foreground bg-foreground text-background'
                    : 'border-border text-muted-foreground hover:text-foreground'
                )}
              >
                <span>{chip.label}</span>
                <span
                  className={cn(
                    'tabular-nums text-[11px]',
                    active ? 'text-background/70' : 'text-muted-foreground/70'
                  )}
                >
                  {chip.count}
                </span>
              </button>
            );
          })}
        </div>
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
        <div className="space-y-6">
          {days.map(group => (
            <section key={group.day} aria-label={group.label}>
              <div className="mb-2.5 flex items-center gap-2 px-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {group.label}
                </h3>
                <span className="h-px flex-1 bg-border/50" aria-hidden="true" />
                <span className="text-[11px] font-semibold tabular-nums text-muted-foreground/80">
                  {group.entries.length}
                </span>
              </div>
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
            </section>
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
  activeIds: Set<string>;
  isLoading: boolean;
  onProfileClick: (userId: string) => void;
  onAdd: () => void;
}) {
  return (
    <section aria-label={t('Twoi znajomi')}>
      {friends.length > 0 && (
        <div className="mb-3 flex items-center justify-between">
          <span className="eyebrow">
            {t('Twoja ekipa')} · {friends.length}
          </span>
          <button
            type="button"
            onClick={onAdd}
            className="press font-label flex items-center gap-0.5 text-[11px] font-bold text-muted-foreground active:opacity-70"
          >
            {t('Zarządzaj')}
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      <ul className="no-scrollbar -mx-4 flex gap-3.5 overflow-x-auto px-4 pb-1">
        <li className="shrink-0">
          <button
            type="button"
            onClick={onAdd}
            className="flex w-16 flex-col items-center gap-1.5 press"
          >
            <span className="grid h-[3.75rem] w-[3.75rem] place-items-center rounded-full border-2 border-dashed border-primary/50 text-primary">
              <Plus className="h-6 w-6" />
            </span>
            <span className="text-xs font-medium text-muted-foreground">{t('Dodaj')}</span>
          </button>
        </li>
        {isLoading
          ? Array.from({ length: 4 }).map((_, i) => (
              <li key={i} className="shrink-0">
                <Skeleton className="h-[3.75rem] w-[3.75rem] rounded-full" />
              </li>
            ))
          : friends.map(friend => {
              const isActive = activeIds.has(friend.userId);
              return (
                <li key={friend.userId} className="shrink-0">
                  <button
                    type="button"
                    disabled={!friend.nickname}
                    onClick={() => onProfileClick(friend.userId)}
                    className="flex w-16 flex-col items-center gap-1.5 press"
                    aria-label={t('Profil {name}', { name: socialName(friend) })}
                  >
                    <span
                      className={cn(
                        'rounded-full p-[2.5px]',
                        isActive ? 'bg-gradient-to-tr from-primary via-social to-lime' : 'bg-border/70'
                      )}
                    >
                      <span className="block rounded-full border-[2.5px] border-background">
                        <SocialAvatar user={friend} className="h-12 w-12" />
                      </span>
                    </span>
                    <span className="w-full truncate text-center text-xs font-medium">{friend.displayName}</span>
                  </button>
                </li>
              );
            })}
      </ul>
    </section>
  );
}

const STRAVA_SPORTS: Record<string, { label: string; icon: LucideIcon }> = {
  Run: { label: t('Bieg'), icon: Footprints },
  TrailRun: { label: t('Bieg terenowy'), icon: Footprints },
  Walk: { label: t('Spacer'), icon: Footprints },
  Hike: { label: t('Wędrówka'), icon: Footprints },
  Ride: { label: t('Rower'), icon: Bike },
  VirtualRide: { label: t('Rower'), icon: Bike },
  Swim: { label: t('Pływanie'), icon: Waves },
};

/** Page with the full record of an activity; Strava details are only available to the connected account. */
function activityDetailsHref(item: FriendActivityItem): string | undefined {
  if (item.type === 'workout') return `/athlete/history/${item.id}`;
  if (item.type === 'run') return `/athlete/running/${item.id}`;
  return undefined;
}

function activityView(item: FriendActivityItem): {
  icon: LucideIcon;
  color: string;
  kind: string;
  title: string;
  stats: { label: string; value: string }[];
} {
  const duration = formatDuration(item.durationMin);
  const distance = item.distanceKm ? item.distanceKm.toLocaleString(localeTag(), { maximumFractionDigits: 2 }) + ' km' : null;
  const pace =
    item.distanceKm && item.durationMin
      ? (() => {
          const secPerKm = Math.round((item.durationMin * 60) / item.distanceKm);
          return `${Math.floor(secPerKm / 60)}:${String(secPerKm % 60).padStart(2, '0')} /km`;
        })()
      : null;
  const stat = (label: string, value: string | null) => (value ? [{ label, value }] : []);

  switch (item.type) {
    case 'workout':
      return {
        icon: Dumbbell,
        color: 'hsl(var(--primary))',
        kind: t('Trening siłowy'),
        title: item.title,
        stats: [
          ...stat(t('Czas'), duration),
          ...stat(t('Ćwiczenia'), item.exerciseCount ? String(item.exerciseCount) : null),
        ],
      };
    case 'run':
      return {
        icon: Footprints,
        color: 'hsl(var(--volt))',
        kind: t('Bieg'),
        title: item.title,
        stats: [...stat(t('Dystans'), distance), ...stat(t('Tempo'), pace), ...stat(t('Czas'), duration)],
      };
    case 'strava':
    default: {
      const sport = (item.sport && STRAVA_SPORTS[item.sport]) || { label: item.sport || t('Aktywność'), icon: Activity };
      return {
        icon: sport.icon,
        color: STRAVA_COLOR,
        kind: `${sport.label} · Strava`,
        title: item.title,
        stats: [...stat(t('Dystans'), distance), ...stat(t('Czas'), duration)],
      };
    }
  }
}

function CardHeader({
  user,
  date,
  onProfileClick,
  badge,
  trailing,
}: {
  user: SocialUserSummary;
  date: string;
  onProfileClick: (userId: string) => void;
  badge?: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        disabled={!user.nickname}
        onClick={() => onProfileClick(user.userId)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left transition-opacity enabled:hover:opacity-80"
      >
        <SocialAvatar user={user} className="h-10 w-10" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{socialName(user)}</p>
          <p className="truncate text-xs text-muted-foreground">
            {timeAgo(date)}
            {badge}
          </p>
        </div>
      </button>
      {trailing}
    </div>
  );
}

function ActivityCard({
  item,
  onProfileClick,
  detailsHref,
}: {
  item: FriendActivityItem;
  onProfileClick: (userId: string) => void;
  /** Set when the viewer may open the full record of this activity. */
  detailsHref?: string;
}) {
  const { icon: Icon, color, kind, title, stats } = activityView(item);
  const [photoFailed, setPhotoFailed] = useState(false);
  const photo = item.photoUrl && !photoFailed ? resolveMediaUrl(resolveStoredImageUrl(item.photoUrl)) : undefined;

  const content = (
    <>
      <div className="mt-3">
        <span
          className="eyebrow inline-flex items-center gap-1"
          style={{ color }}
        >
          {kind}
        </span>
        <h4 className="mt-1.5 font-display text-[1.625rem] font-extrabold uppercase leading-[0.95]">{title}</h4>
      </div>

      {photo && (
        <div className="relative isolate mt-3 aspect-[4/3] w-full overflow-hidden rounded-lg bg-secondary">
          <img
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 h-full w-full scale-110 object-cover blur-xl"
            src={photo}
            alt=""
            loading="lazy"
          />
          <img
            className="m-auto max-h-full object-contain"
            src={photo}
            alt={t('Zdjęcie z treningu: {name}', { name: title })}
            loading="lazy"
            onError={() => setPhotoFailed(true)}
          />
        </div>
      )}
    </>
  );

  return (
    <li className="border-b border-border pb-1">
      <div className="pb-3 pt-4">
        <CardHeader
          user={item.user}
          date={item.date}
          onProfileClick={onProfileClick}
          badge={item.user.location ? ` · ${item.user.location}` : undefined}
          trailing={
            <span className="grid h-9 w-9 shrink-0 place-items-center" style={{ color }}>
              <Icon className="h-[18px] w-[18px]" />
            </span>
          }
        />

        {detailsHref ? (
          <Link to={detailsHref} className="press-card block">
            {content}
            <span className="font-label mt-3 flex items-center gap-1 text-[11px] font-bold text-primary">
              {item.type === 'run' ? t('Szczegóły biegu') : t('Szczegóły treningu')}
              <ChevronRight className="h-3.5 w-3.5" />
            </span>
          </Link>
        ) : (
          content
        )}
      </div>

      {stats.length > 0 && (
        <dl
          className={cn(
            'mx-4 mb-3 grid divide-x divide-border/60 rounded-xl bg-secondary/45',
            stats.length === 3 ? 'grid-cols-3' : stats.length === 2 ? 'grid-cols-2' : 'grid-cols-1'
          )}
        >
          {stats.map(s => (
            <div key={s.label} className="px-3.5 py-2.5">
              <dt className="eyebrow">{s.label}</dt>
              <dd className="num mt-1 truncate text-[1.75rem]">{s.value}</dd>
            </div>
          ))}
        </dl>
      )}

      <FeedLikeButton type={item.type} item={item} className="-mx-2 px-0 py-1" />
    </li>
  );
}

function GoalCard({ goal, onProfileClick }: { goal: FriendGoalPost; onProfileClick: (userId: string) => void }) {
  const progress = goal.target > 0 ? Math.min((goal.current / goal.target) * 100, 100) : 0;
  const completed = progress >= 100;
  const color = completed ? 'hsl(var(--volt))' : 'hsl(var(--chart-4))';
  const stats = [
    {
      label: t('Postęp'),
      value: `${goal.current.toLocaleString(localeTag())} / ${goal.target.toLocaleString(localeTag())} ${goal.unit}`,
    },
    ...(goal.deadline ? [{ label: t('Termin'), value: formatDate(new Date(goal.deadline), 'd MMM yyyy') }] : []),
  ];

  return (
    <li className="border-b border-border pb-1">
      <div className="pb-3 pt-4">
        <CardHeader
          user={goal.author}
          date={goal.createdAt}
          onProfileClick={onProfileClick}
          badge={goal.author.location ? ` · ${goal.author.location}` : undefined}
          trailing={
            <span className="grid h-9 w-9 shrink-0 place-items-center" style={{ color }}>
              <Target className="h-[18px] w-[18px]" />
            </span>
          }
        />

        <div className="mt-3 flex items-center justify-between gap-2">
          <span
            className="eyebrow inline-flex items-center gap-1"
            style={{ color }}
          >
            {completed ? t('Cel osiągnięty') : t('Nowy cel')}
          </span>
          <span className="text-xs font-bold tabular-nums" style={{ color }}>
            {Math.round(progress)}%
          </span>
        </div>

        <h4 className="mt-1.5 font-display text-[1.625rem] font-extrabold uppercase leading-[0.95]">{goal.title}</h4>
        <Progress
          value={progress}
          className="mt-3 h-2"
          aria-label={t('{title}: {percent}% ukończono', { title: goal.title, percent: Math.round(progress) })}
        />
      </div>

      <dl
        className={cn(
          'mx-4 mb-3 grid divide-x divide-border/60 rounded-xl bg-secondary/45',
          stats.length === 2 ? 'grid-cols-2' : 'grid-cols-1'
        )}
      >
        {stats.map(s => (
          <div key={s.label} className="px-3.5 py-2.5">
            <dt className="eyebrow">{s.label}</dt>
            <dd className="num mt-1 truncate text-[1.75rem]">{s.value}</dd>
          </div>
        ))}
      </dl>

      <FeedLikeButton type="goal" item={goal} className="-mx-2 px-0 py-1" />
    </li>
  );
}

function StatusCard({ status, onProfileClick }: { status: FriendStatusPost; onProfileClick: (userId: string) => void }) {
  const { user } = useUser();
  const { mutate } = useSWRConfig();
  const [isDeleting, setIsDeleting] = useState(false);
  const isOwn = user?.uid === status.authorId;
  const canDelete = isOwn || user?.role === 'admin';

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const response = await apiFetch(`${SOCIAL_KEYS.statuses}/${status.id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error(`Request failed: ${response.status}`);
      await Promise.all([mutate(SOCIAL_KEYS.statuses), mutate(SOCIAL_KEYS.activity)]);
    } catch (error) {
      console.error('Failed to delete status:', error);
      toast({ title: t('Błąd'), description: t('Nie udało się usunąć statusu.'), variant: 'destructive' });
      setIsDeleting(false);
    }
  };

  return (
    <li className="border-b border-border pb-1">
      <div className="pb-3 pt-4">
        <CardHeader
          user={status.author}
          date={status.createdAt}
          onProfileClick={onProfileClick}
          badge={isOwn ? ` · ${t('Ty')}` : undefined}
          trailing={
            canDelete && (
              <Button
                size="icon"
                variant="ghost"
                className="h-9 w-9 shrink-0 rounded-full text-muted-foreground"
                disabled={isDeleting}
                aria-label={t('Usuń status')}
                onClick={handleDelete}
              >
                {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              </Button>
            )
          }
        />
        <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{status.text}</p>
      </div>
      <FeedLikeButton type="status" item={status} className="-mx-2 px-0 py-1" />
    </li>
  );
}

const QUICK_PROMPTS = [
  t('🔥 Mocny trening za mną!'),
  t('🏃 Bieg zaliczony'),
  t('💪 Nowy rekord życiowy!'),
  t('🔋 Dzień regeneracji'),
];

function StatusComposer({ meSummary, onCreatePost }: { meSummary?: SocialUserSummary; onCreatePost?: () => void }) {
  const { mutate } = useSWRConfig();
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [isPosting, setIsPosting] = useState(false);
  const trimmed = text.trim();
  const remaining = MAX_STATUS_LENGTH - text.length;
  const expanded = focused || text.length > 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!trimmed || trimmed.length > MAX_STATUS_LENGTH) return;

    setIsPosting(true);
    try {
      const response = await apiFetch(SOCIAL_KEYS.statuses, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
      });
      if (!response.ok) throw new Error(`Request failed: ${response.status}`);
      haptic('tap');
      setText('');
      setFocused(false);
      await mutate(SOCIAL_KEYS.statuses);
    } catch (error) {
      console.error('Failed to post status:', error);
      toast({
        title: t('Błąd'),
        description: t('Nie udało się opublikować statusu. Spróbuj ponownie.'),
        variant: 'destructive',
      });
    } finally {
      setIsPosting(false);
    }
  };

  const applyQuickPrompt = (prompt: string) => {
    setText(prev => {
      const next = prev.trim() ? `${prev.trim()} ${prompt}` : prompt;
      return next.slice(0, MAX_STATUS_LENGTH);
    });
    setFocused(true);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="border-y border-border py-3 transition-colors focus-within:border-foreground/40"
    >
      <div className="flex items-start gap-3">
        {meSummary && <SocialAvatar user={meSummary} className="mt-0.5 h-9 w-9 shrink-0" />}
        <div className="min-w-0 flex-1">
          <label htmlFor="friends-status" className="sr-only">
            {t('Twój status')}
          </label>
          <Textarea
            id="friends-status"
            value={text}
            onFocus={() => setFocused(true)}
            onChange={e => setText(e.target.value)}
            maxLength={MAX_STATUS_LENGTH}
            rows={expanded ? 2 : 1}
            placeholder={t('Jak poszedł trening? Napisz znajomym…')}
            className="min-h-0 resize-none border-0 bg-transparent px-0 py-1.5 text-sm shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
          />
        </div>
      </div>

      {expanded && (
        <div className="no-scrollbar mt-2 flex gap-1.5 overflow-x-auto pb-1">
          {QUICK_PROMPTS.map(prompt => (
            <button
              key={prompt}
              type="button"
              onClick={() => applyQuickPrompt(prompt)}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-border px-3 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground press"
            >
              <Flame className="h-3 w-3 text-primary" />
              {prompt}
            </button>
          ))}
        </div>
      )}

      {(expanded || onCreatePost) && (
        <div className="mt-2.5 flex items-center justify-between gap-2">
          {onCreatePost ? (
            <button
              type="button"
              onClick={onCreatePost}
              className="flex h-9 items-center gap-1.5 rounded-md border border-border px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary press"
            >
              <Camera className="h-3.5 w-3.5 text-social" />
              {t('Dodaj zdjęcie lub film')}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2.5">
            {text.length > 0 && (
              <span className={cn('text-xs tabular-nums', remaining < 20 ? 'text-primary' : 'text-muted-foreground')}>
                {remaining}
              </span>
            )}
            <Button
              type="submit"
              size="sm"
              disabled={!trimmed || isPosting}
              className="h-9 gap-1.5 px-4"
            >
              {isPosting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              {t('Opublikuj')}
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}
