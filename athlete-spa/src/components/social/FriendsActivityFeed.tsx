import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { Dumbbell, Footprints, MessageSquareText, UserPlus, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { RowChevron } from '@/components/ui/pill';
import { EmptyState } from '@/components/ui/section';
import { resolveMediaUrl } from '@/lib/api-client';
import { resolveStoredImageUrl } from '@/lib/upload';
import { useFriends, useFriendsActivity, type FriendActivityItem } from '@/lib/friends';
import { SocialAvatar, socialName } from './SocialAvatar';
import { dateLocale, formatDecimal, plural, t } from '@/i18n';
import { LoadError } from '@/components/ui/states';

function formatDuration(minutes?: number): string | null {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

function describe(item: FriendActivityItem): { icon: LucideIcon; label: string; meta: string[] } {
  const distance = item.distanceKm ? `${formatDecimal(item.distanceKm, 1)} km` : null;
  const duration = formatDuration(item.durationMin);

  switch (item.type) {
    case 'workout':
      return {
        icon: Dumbbell,
        label: item.title,
        meta: [duration, item.exerciseCount ? t('{count} ćw.', { count: item.exerciseCount }) : null].filter(Boolean) as string[],
      };
    case 'run':
      return {
        icon: Footprints,
        label: item.title === 'Bieg' ? t('Bieg') : t('Bieg: {title}', { title: item.title }),
        meta: [distance, duration].filter(Boolean) as string[],
      };
    case 'status':
      return { icon: MessageSquareText, label: t('„{text}”', { text: item.text ?? '' }), meta: [] };
  }
}

function timeAgo(date: string): string {
  try {
    return formatDistanceToNow(new Date(date), { addSuffix: true, locale: dateLocale() });
  } catch {
    return '';
  }
}

/** One entry of the feed; a friend with a public profile makes the whole row a link to it. */
export function FriendActivityRow({ item }: { item: FriendActivityItem }) {
  const { icon: Icon, label, meta } = describe(item);
  const [photoFailed, setPhotoFailed] = useState(false);
  const photo = item.photoUrl && !photoFailed ? resolveMediaUrl(resolveStoredImageUrl(item.photoUrl)) : undefined;
  const body = (
    <>
      <div className="flex items-start gap-3">
        <div className="relative shrink-0">
          <SocialAvatar user={item.user} />
          <span className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full border-2 border-card bg-secondary text-primary">
            <Icon className="h-3 w-3" />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-sm font-semibold">{socialName(item.user)}</p>
            <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
              {timeAgo(item.date)}
              {item.user.nickname && <RowChevron />}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className={item.type === 'status' ? 'line-clamp-2 text-sm' : 'truncate text-sm'}>{label}</p>
            {meta.length > 0 && <p className="text-xs tabular-nums text-muted-foreground">{meta.join(' · ')}</p>}
          </div>
        </div>
      </div>
      {photo && (
        <div className="mt-3 aspect-[4/3] w-full overflow-hidden rounded-xl bg-neutral-900">
          <img
            className="object-contain max-h-full m-auto"
            src={photo}
            alt={t('Zdjęcie z treningu: {name}', { name: item.title })}
            loading="lazy"
            onError={() => setPhotoFailed(true)}
          />
        </div>
      )}
    </>
  );

  return (
    <li className="overflow-hidden rounded-2xl bg-card">
      {item.user.nickname ? (
        <Link to={`/athlete/social/profile/${item.userId}`} className="row-tap block p-3">
          {body}
        </Link>
      ) : (
        <div className="p-3">{body}</div>
      )}
    </li>
  );
}

/** Dashboard feed of accepted friends' recent workouts, runs and statuses. */
export function FriendsActivityFeed({ limit = 5 }: { limit?: number }) {
  const { data: activity, isLoading, error, mutate } = useFriendsActivity();
  const { data: friends } = useFriends();

  if (isLoading && !activity) {
    return (
      <div className="space-y-2.5">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-[4.5rem] w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  if (error && !activity) return <LoadError inline onRetry={() => void mutate()} />;

  const hasFriends = (friends?.friends.length ?? 0) > 0;
  const pendingInvites = friends?.incoming.length ?? 0;

  if (!activity || activity.length === 0) {
    return (
      <EmptyState
        icon={UserPlus}
        className="pt-0 border-t-0"
        description={
          hasFriends
            ? t('Twoi znajomi nie mieli ostatnio żadnej aktywności.')
            : pendingInvites > 0
              ? t('Masz {invites} do znajomych.', {
                  invites: plural(pendingInvites, 'zaproszenie', 'zaproszenia', 'zaproszeń'),
                })
              : t('Dodaj znajomych, aby widzieć tutaj ich treningi i biegi.')
        }
        action={
          hasFriends ? undefined : (
            <Button variant="outline" size="sm" asChild>
              <Link to="/athlete/social?tab=people">{pendingInvites > 0 ? t('Zobacz zaproszenia') : t('Znajdź znajomych')}</Link>
            </Button>
          )
        }
      />
    );
  }

  return (
    <ul className="stagger-rise grid gap-2.5">
      {activity.slice(0, limit).map(item => (
        <FriendActivityRow key={`${item.type}-${item.id}`} item={item} />
      ))}
    </ul>
  );
}
