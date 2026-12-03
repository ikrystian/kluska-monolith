import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useSWRConfig } from 'swr';
import { format } from 'date-fns';
import {
  Activity,
  Bike,
  ChevronRight,
  Dumbbell,
  Footprints,
  Loader2,
  Plus,
  Send,
  Target,
  Trash2,
  Users,
  Waves,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { apiFetch } from '@/lib/api-client';
import { useUser } from '@/lib/db-hooks';
import { toast } from '@/hooks/use-toast';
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

type FeedEntry =
  | { kind: 'activity'; key: string; date: string; item: FriendActivityItem }
  | { kind: 'status'; key: string; date: string; status: FriendStatusPost }
  | { kind: 'goal'; key: string; date: string; goal: FriendGoalPost };

interface FriendsFeedProps {
  onProfileClick: (userId: string) => void;
  onOpenPeople: () => void;
}

export function FriendsFeed({ onProfileClick, onOpenPeople }: FriendsFeedProps) {
  const { data: friendsData, isLoading: friendsLoading } = useFriends();
  const { data: activity, isLoading: activityLoading, error: activityError, mutate: refetchActivity } =
    useFriendsActivity();
  const { data: statuses, isLoading: statusesLoading, error: statusesError, mutate: refetchStatuses } =
    useFriendStatuses();
  // Goals only enrich the feed, so a failed request (e.g. a backend without the endpoint yet) just leaves them out.
  const { data: goals, isLoading: goalsLoading, mutate: refetchGoals } = useFriendGoals();

  const friends = friendsData?.friends ?? [];
  const incoming = friendsData?.incoming ?? [];

  // Activity covers friends only; statuses also include the caller's own, so they come from their own endpoint.
  const days = useMemo(() => {
    const entries: FeedEntry[] = [
      ...(activity ?? [])
        .filter(item => item.type !== 'status')
        .map(item => ({ kind: 'activity' as const, key: `${item.type}-${item.id}`, date: item.date, item })),
      ...(statuses ?? []).map(status => ({
        kind: 'status' as const,
        key: `status-${status.id}`,
        date: status.createdAt,
        status,
      })),
      ...(goals ?? []).map(goal => ({ kind: 'goal' as const, key: `goal-${goal.id}`, date: goal.createdAt, goal })),
    ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    const groups: { day: string; label: string; entries: FeedEntry[] }[] = [];
    for (const entry of entries) {
      const day = format(new Date(entry.date), 'yyyy-MM-dd');
      const last = groups[groups.length - 1];
      if (last?.day === day) last.entries.push(entry);
      else groups.push({ day, label: dayLabel(entry.date), entries: [entry] });
    }
    return groups;
  }, [activity, statuses, goals]);

  const isFeedLoading = (activityLoading && !activity) || (statusesLoading && !statuses) || (goalsLoading && !goals);
  const hasError = activityError || statusesError;

  return (
    <div className="space-y-5">
      <FriendsStrip
        friends={friends.map(f => f.user)}
        isLoading={friendsLoading && !friendsData}
        onProfileClick={onProfileClick}
        onAdd={onOpenPeople}
      />

      {incoming.length > 0 && (
        <button
          type="button"
          onClick={onOpenPeople}
          className="flex w-full items-center gap-3 rounded-2xl border border-primary/25 bg-primary/5 p-3 text-left transition-transform active:scale-[0.99]"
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
          <ChevronRight className="h-4 w-4 shrink-0 text-primary" />
        </button>
      )}

      {friends.length > 0 && <ChallengesBanner />}

      <TourAnchor name="social-composer">
        <StatusComposer />
      </TourAnchor>

      {hasError ? (
        <EmptyCard
          icon={Activity}
          text={t('Nie udało się wczytać aktywności znajomych.')}
          action={
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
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
            <Skeleton key={i} className="h-36 w-full rounded-2xl" />
          ))}
        </div>
      ) : days.length === 0 ? (
        friends.length === 0 ? (
          <EmptyCard
            icon={Users}
            title={t('Trenuj w towarzystwie')}
            text={t('Dodaj znajomych, aby widzieć tutaj ich treningi, biegi, cele i statusy.')}
            action={
              <Button size="sm"  onClick={onOpenPeople}>
                {t('Znajdź znajomych')}
              </Button>
            }
          />
        ) : (
          <EmptyCard
            icon={Activity}
            text={t('Twoi znajomi nie mieli ostatnio żadnej aktywności. Napisz pierwszy status!')}
          />
        )
      ) : (
        <div className="space-y-6">
          {days.map(group => (
            <section key={group.day} aria-label={group.label}>
              <h3 className="mb-2.5 px-1 text-xs font-semibold text-muted-foreground first-letter:uppercase">
                {group.label}
              </h3>
              <ul className="space-y-3">
                {group.entries.map(entry => {
                  switch (entry.kind) {
                    case 'activity':
                      return <ActivityCard key={entry.key} item={entry.item} onProfileClick={onProfileClick} />;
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
}: {
  icon: LucideIcon;
  title?: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-card/50 p-8 text-center">
      <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-secondary text-primary">
        <Icon className="h-7 w-7" />
      </span>
      {title && <p className="mb-1 font-headline text-lg font-bold">{title}</p>}
      <p className="mx-auto max-w-xs text-sm text-muted-foreground">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function FriendsStrip({
  friends,
  isLoading,
  onProfileClick,
  onAdd,
}: {
  friends: SocialUserSummary[];
  isLoading: boolean;
  onProfileClick: (userId: string) => void;
  onAdd: () => void;
}) {
  return (
    <ul className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-1" aria-label={t('Twoi znajomi')}>
      <li className="shrink-0">
        <button
          type="button"
          onClick={onAdd}
          className="flex w-16 flex-col items-center gap-1.5 transition-transform active:scale-95"
        >
          <span className="grid h-[3.875rem] w-[3.875rem] place-items-center rounded-full border-2 border-dashed border-primary/50 text-primary">
            <Plus className="h-6 w-6" />
          </span>
          <span className="text-xs font-medium text-muted-foreground">{t('Dodaj')}</span>
        </button>
      </li>
      {isLoading
        ? Array.from({ length: 4 }).map((_, i) => (
            <li key={i} className="shrink-0">
              <Skeleton className="h-[3.875rem] w-[3.875rem] rounded-full" />
            </li>
          ))
        : friends.map(friend => (
            <li key={friend.userId} className="shrink-0">
              <button
                type="button"
                disabled={!friend.nickname}
                onClick={() => onProfileClick(friend.userId)}
                className="flex w-16 flex-col items-center gap-1.5 transition-transform enabled:active:scale-95"
                aria-label={t('Profil {name}', { name: socialName(friend) })}
              >
                <span className="rounded-full bg-primary p-[2px]">
                  <span className="block rounded-full border-[3px] border-background">
                    <SocialAvatar user={friend} className="h-12 w-12" />
                  </span>
                </span>
                <span className="w-full truncate text-center text-xs font-medium">{friend.displayName}</span>
              </button>
            </li>
          ))}
    </ul>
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

function ActivityCard({ item, onProfileClick }: { item: FriendActivityItem; onProfileClick: (userId: string) => void }) {
  const { icon: Icon, color, kind, title, stats } = activityView(item);
  return (
    <li className="overflow-hidden rounded-2xl bg-card">
      <div className="p-4 pb-3">
        <CardHeader
          user={item.user}
          date={item.date}
          onProfileClick={onProfileClick}
          badge={item.user.location ? ` · ${item.user.location}` : undefined}
          trailing={
            <span
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
              style={{ backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)`, color }}
            >
              <Icon className="h-[18px] w-[18px]" />
            </span>
          }
        />
        <p className="mt-3 text-xs font-semibold" style={{ color }}>
          {kind}
        </p>
        <h4 className="mt-0.5 font-headline text-lg font-bold leading-snug tracking-tight">{title}</h4>
      </div>
      {stats.length > 0 && (
        <dl
          className={cn(
            'grid divide-x divide-border/60 border-t border-border/60 bg-secondary/30',
            stats.length === 3 ? 'grid-cols-3' : stats.length === 2 ? 'grid-cols-2' : 'grid-cols-1'
          )}
        >
          {stats.map(s => (
            <div key={s.label} className="px-4 py-3">
              <dt className="text-xs font-semibold text-muted-foreground">{s.label}</dt>
              <dd className="mt-0.5 truncate font-display text-2xl font-extrabold tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <FeedLikeButton type={item.type} item={item} className="px-2 py-1.5" />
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
    <li className="overflow-hidden rounded-2xl bg-card">
      <div className="p-4 pb-3">
        <CardHeader
          user={goal.author}
          date={goal.createdAt}
          onProfileClick={onProfileClick}
          badge={goal.author.location ? ` · ${goal.author.location}` : undefined}
          trailing={
            <span
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
              style={{ backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)`, color }}
            >
              <Target className="h-[18px] w-[18px]" />
            </span>
          }
        />
        <p className="mt-3 text-xs font-semibold" style={{ color }}>
          {completed ? t('Cel osiągnięty') : t('Nowy cel')}
        </p>
        <h4 className="mt-0.5 font-headline text-lg font-bold leading-snug tracking-tight">{goal.title}</h4>
        <Progress value={progress} className="mt-3 h-2" aria-label={t('{title}: {percent}% ukończono', { title: goal.title, percent: Math.round(progress) })} />
      </div>
      <dl
        className={cn(
          'grid divide-x divide-border/60 border-t border-border/60 bg-secondary/30',
          stats.length === 2 ? 'grid-cols-2' : 'grid-cols-1'
        )}
      >
        {stats.map(s => (
          <div key={s.label} className="px-4 py-3">
            <dt className="text-xs font-semibold text-muted-foreground">{s.label}</dt>
            <dd className="mt-0.5 truncate font-display text-2xl font-extrabold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>
      <FeedLikeButton type="goal" item={goal} className="px-2 py-1.5" />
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
    <li className="rounded-2xl bg-card p-4">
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
              className="h-8 w-8 shrink-0 text-muted-foreground"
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
      <FeedLikeButton type="status" item={status} className="-mx-2 -mb-2.5 mt-1.5" />
    </li>
  );
}

function StatusComposer() {
  const { mutate } = useSWRConfig();
  const [text, setText] = useState('');
  const [isPosting, setIsPosting] = useState(false);
  const trimmed = text.trim();
  const remaining = MAX_STATUS_LENGTH - text.length;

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
      setText('');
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

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-2xl bg-card p-3 transition-colors focus-within:border-primary/40"
    >
      <label htmlFor="friends-status" className="sr-only">
        {t('Twój status')}
      </label>
      <Textarea
        id="friends-status"
        value={text}
        onChange={e => setText(e.target.value)}
        maxLength={MAX_STATUS_LENGTH}
        rows={text ? 3 : 1}
        placeholder={t('Jak poszedł trening? Napisz znajomym…')}
        className="min-h-0 resize-none border-0 bg-transparent px-2 py-2 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
      />
      {text && (
        <div className="mt-1 flex items-center justify-between gap-3 px-1">
          <span className={cn('text-xs tabular-nums', remaining < 20 ? 'text-primary' : 'text-muted-foreground')}>
            {remaining}
          </span>
          <Button type="submit" size="sm" disabled={!trimmed || isPosting} className="gap-1.5 px-4">
            {isPosting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {t('Opublikuj')}
          </Button>
        </div>
      )}
    </form>
  );
}
