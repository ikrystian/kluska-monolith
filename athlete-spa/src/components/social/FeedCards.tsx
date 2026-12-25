import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useSWRConfig } from 'swr';
import { Activity, Bike, ChevronRight, Dumbbell, Footprints, Loader2, Target, Trash2, Waves, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { apiFetch, resolveMediaUrl } from '@/lib/api-client';
import { resolveStoredImageUrl } from '@/lib/upload';
import { useUser } from '@/lib/db-hooks';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import {
  SOCIAL_KEYS,
  type FriendActivityItem,
  type FriendGoalPost,
  type FriendStatusPost,
  type SocialUserSummary,
} from '@/lib/friends';
import { FeedLikeButton } from './LikeButton';
import { SocialAvatar, socialName } from './SocialAvatar';
import { timeAgo } from './social-format';
import { formatDate, formatNumber, t } from '@/i18n';

const STRAVA_COLOR = '#FC4C02';

const STRAVA_SPORTS: Record<string, { label: string; icon: LucideIcon }> = {
  Run: { label: t('Bieg'), icon: Footprints },
  TrailRun: { label: t('Bieg terenowy'), icon: Footprints },
  Walk: { label: t('Spacer'), icon: Footprints },
  Hike: { label: t('Wędrówka'), icon: Footprints },
  Ride: { label: t('Rower'), icon: Bike },
  VirtualRide: { label: t('Rower'), icon: Bike },
  Swim: { label: t('Pływanie'), icon: Waves },
};

/** A value split into number and unit pairs, so units can be set smaller: "1 h 12 min". */
interface Stat {
  label: string;
  parts: { value: string; unit?: string }[];
}

function activityStats(item: FriendActivityItem): Stat[] {
  const { distanceKm: km, durationMin: minutes, exerciseCount } = item;
  const stats: Stat[] = [];

  if (km) stats.push({ label: t('Dystans'), parts: [{ value: formatNumber(km, { maximumFractionDigits: 2 }), unit: 'km' }] });
  if (item.type === 'run' && km && minutes) {
    const secPerKm = Math.round((minutes * 60) / km);
    stats.push({
      label: t('Tempo'),
      parts: [{ value: `${Math.floor(secPerKm / 60)}:${String(secPerKm % 60).padStart(2, '0')}`, unit: '/km' }],
    });
  }
  if (minutes) {
    const total = Math.round(minutes);
    const hours = Math.floor(total / 60);
    const rest = { value: String(total % 60), unit: 'min' };
    stats.push({
      label: t('Czas'),
      parts: hours === 0 ? [rest] : total % 60 === 0 ? [{ value: String(hours), unit: 'h' }] : [{ value: String(hours), unit: 'h' }, rest],
    });
  }
  if (item.type === 'workout' && exerciseCount) stats.push({ label: t('Ćwiczenia'), parts: [{ value: String(exerciseCount) }] });
  return stats;
}

function activityKind(item: FriendActivityItem): { icon: LucideIcon; color: string; label: string } {
  if (item.type === 'workout') return { icon: Dumbbell, color: 'hsl(var(--primary))', label: t('Trening siłowy') };
  if (item.type === 'run') return { icon: Footprints, color: 'hsl(var(--volt))', label: t('Bieg') };
  const sport = (item.sport && STRAVA_SPORTS[item.sport]) || { label: item.sport || t('Aktywność'), icon: Activity };
  return { icon: sport.icon, color: STRAVA_COLOR, label: `${sport.label} · Strava` };
}

/** Page with the full record of an activity; Strava details are only available to the connected account. */
export function activityDetailsHref(item: FriendActivityItem): string | undefined {
  if (item.type === 'workout') return `/athlete/history/${item.id}`;
  if (item.type === 'run') return `/athlete/running/${item.id}`;
  return undefined;
}

/* ---------- Shared pieces ---------- */

function FeedCard({ children }: { children: ReactNode }) {
  return <li className="lazy-row overflow-hidden rounded-2xl bg-card [--row-height:9rem]">{children}</li>;
}

/** Who, what and when on the left; the like button on the right, so it costs no row of its own. */
function CardHeader({
  user,
  date,
  kind,
  onProfileClick,
  children,
}: {
  user: SocialUserSummary;
  date: string;
  kind?: { icon?: LucideIcon; color?: string; label: string };
  onProfileClick: (userId: string) => void;
  children?: ReactNode;
}) {
  const Icon = kind?.icon;
  return (
    <div className="flex items-center gap-2 py-3 pl-4 pr-2">
      <button
        type="button"
        disabled={!user.nickname}
        onClick={() => onProfileClick(user.userId)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left enabled:active:opacity-70"
      >
        <SocialAvatar user={user} className="h-11 w-11 shrink-0" />
        <span className="min-w-0">
          <span className="block truncate text-[15px] font-semibold leading-tight">{socialName(user)}</span>
          {kind && (
            <span className="mt-1 flex items-center gap-1.5 text-[13px] font-medium leading-tight">
              {Icon && <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: kind.color }} aria-hidden />}
              <span className="truncate">{kind.label}</span>
            </span>
          )}
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {timeAgo(date)}
            {user.location && ` · ${user.location}`}
          </span>
        </span>
      </button>
      <div className="flex shrink-0 items-center">{children}</div>
    </div>
  );
}

/** The first value leads, the rest follow smaller on the same baseline. */
function StatRow({ stats, className }: { stats: Stat[]; className?: string }) {
  if (stats.length === 0) return null;
  return (
    <dl className={cn('flex flex-wrap items-end gap-x-6 gap-y-2', className)}>
      {stats.map((stat, index) => (
        <div key={stat.label} className="flex flex-col-reverse">
          <dt className="mt-1 text-xs text-muted-foreground">{stat.label}</dt>
          <dd className={cn('num whitespace-nowrap', index === 0 ? 'text-[2.75rem]' : 'text-[1.625rem]')}>
            {stat.parts.map((part, i) => (
              <span key={i} className={cn(i > 0 && 'ml-1.5')}>
                {part.value}
                {part.unit && (
                  <span className={cn('font-body ml-1 font-semibold', index === 0 ? 'text-base' : 'text-xs')}>{part.unit}</span>
                )}
              </span>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/* ---------- Cards ---------- */

export function ActivityCard({
  item,
  onProfileClick,
  detailsHref,
}: {
  item: FriendActivityItem;
  onProfileClick: (userId: string) => void;
  /** Set when the viewer may open the full record of this activity. */
  detailsHref?: string;
}) {
  const [photoFailed, setPhotoFailed] = useState(false);
  // Kept at its own proportions within limits, so neither faces nor panoramas get cut in half.
  const [ratio, setRatio] = useState(1);
  const photo = item.photoUrl && !photoFailed ? resolveMediaUrl(resolveStoredImageUrl(item.photoUrl)) : undefined;
  const stats = activityStats(item);

  const body = (
    <>
      {photo ? (
        <div className="on-photo relative overflow-hidden bg-neutral-900" style={{ aspectRatio: ratio }}>
          <img
            className="h-full w-full object-cover"
            src={photo}
            alt={t('Zdjęcie z treningu: {name}', { name: item.title })}
            loading="lazy"
            onLoad={e => {
              const { naturalWidth, naturalHeight } = e.currentTarget;
              if (naturalWidth && naturalHeight) setRatio(Math.min(Math.max(naturalWidth / naturalHeight, 4 / 5), 16 / 9));
            }}
            onError={() => setPhotoFailed(true)}
          />
          {stats.length > 0 && (
            <>
              <span aria-hidden className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
              <StatRow stats={stats} className="absolute inset-x-0 bottom-0 p-4" />
            </>
          )}
        </div>
      ) : (
        <StatRow stats={stats} className="px-4 pb-4 pt-1" />
      )}
      {detailsHref && (
        <span className="flex min-h-11 items-center justify-between border-t border-border px-4 text-[13px] font-semibold">
          {item.type === 'run' ? t('Szczegóły biegu') : t('Szczegóły treningu')}
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </span>
      )}
    </>
  );

  return (
    <FeedCard>
      <CardHeader user={item.user} date={item.date} kind={activityKind(item)} onProfileClick={onProfileClick}>
        <FeedLikeButton type={item.type} item={item} />
      </CardHeader>
      {detailsHref ? (
        <Link to={detailsHref} className="block active:opacity-80">
          {body}
        </Link>
      ) : (
        body
      )}
    </FeedCard>
  );
}

export function GoalCard({ goal, onProfileClick }: { goal: FriendGoalPost; onProfileClick: (userId: string) => void }) {
  const progress = goal.target > 0 ? Math.min((goal.current / goal.target) * 100, 100) : 0;
  const percent = Math.round(progress);
  const completed = progress >= 100;

  return (
    <FeedCard>
      <CardHeader
        user={goal.author}
        date={goal.createdAt}
        kind={{
          icon: Target,
          color: completed ? 'hsl(var(--volt))' : 'hsl(var(--chart-4))',
          label: completed ? t('Cel osiągnięty') : t('Nowy cel'),
        }}
        onProfileClick={onProfileClick}
      >
        <FeedLikeButton type="goal" item={goal} />
      </CardHeader>
      <div className="px-4 pb-4 pt-1">
        <div className="flex items-end justify-between gap-4">
          <h4 className="min-w-0 break-words font-display text-[1.625rem] font-extrabold uppercase leading-[0.95] tracking-normal [word-spacing:0.1em]">{goal.title}</h4>
          <span className="num shrink-0 text-[2.75rem]">
            {percent}
            <span className="font-body ml-0.5 text-base font-semibold">%</span>
          </span>
        </div>
        <Progress
          value={progress}
          className="mt-3 h-2"
          aria-label={t('{title}: {percent}% ukończono', { title: goal.title, percent })}
        />
        <p className="mt-2 flex justify-between gap-3 text-[13px] text-muted-foreground">
          <span className="tabular-nums">
            {formatNumber(goal.current)} / {formatNumber(goal.target)} {goal.unit}
          </span>
          {goal.deadline && <span>{t('do {date}', { date: formatDate(new Date(goal.deadline), 'd MMM yyyy') })}</span>}
        </p>
      </div>
    </FeedCard>
  );
}

export function StatusCard({ status, onProfileClick }: { status: FriendStatusPost; onProfileClick: (userId: string) => void }) {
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
    <FeedCard>
      <CardHeader
        user={status.author}
        date={status.createdAt}
        kind={isOwn ? { label: t('Ty') } : undefined}
        onProfileClick={onProfileClick}
      >
        {canDelete && (
          <Button
            size="icon"
            variant="ghost"
            className="h-10 w-10 rounded-full text-muted-foreground"
            disabled={isDeleting}
            aria-label={t('Usuń status')}
            onClick={handleDelete}
          >
            {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          </Button>
        )}
        <FeedLikeButton type="status" item={status} />
      </CardHeader>
      <p className="whitespace-pre-wrap break-words px-4 pb-4 pt-0.5 text-[17px] leading-snug">{status.text}</p>
    </FeedCard>
  );
}
