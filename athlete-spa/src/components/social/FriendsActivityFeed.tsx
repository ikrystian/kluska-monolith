import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { Bike, Dumbbell, Footprints, MessageSquareText, Activity, UserPlus, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { resolveMediaUrl } from '@/lib/api-client';
import { resolveStoredImageUrl } from '@/lib/upload';
import { useFriends, useFriendsActivity, type FriendActivityItem } from '@/lib/friends';
import { SocialAvatar, socialName } from './SocialAvatar';
import { dateLocale, formatDecimal, plural, t } from '@/i18n';

const STRAVA_SPORTS: Record<string, { label: string; icon: LucideIcon }> = {
  Run: { label: t('Bieg'), icon: Footprints },
  TrailRun: { label: t('Bieg terenowy'), icon: Footprints },
  Walk: { label: t('Spacer'), icon: Footprints },
  Hike: { label: t('Wędrówka'), icon: Footprints },
  Ride: { label: t('Jazda na rowerze'), icon: Bike },
  VirtualRide: { label: t('Jazda na rowerze'), icon: Bike },
  Swim: { label: t('Pływanie'), icon: Activity },
};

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
        label: t('{title}', { title: item.title }),
        meta: [duration, item.exerciseCount ? t('{count} ćw.', { count: item.exerciseCount }) : null].filter(Boolean) as string[],
      };
    case 'run':
      return {
        icon: Footprints,
        label: item.title === 'Bieg' ? t('Bieg') : t('Bieg: {title}', { title: item.title }),
        meta: [distance, duration].filter(Boolean) as string[],
      };
    case 'strava': {
      const sport = (item.sport && STRAVA_SPORTS[item.sport]) || { label: item.sport || t('Aktywność'), icon: Activity };
      return {
        icon: sport.icon,
        label: t('{sport}: {title}', { sport: sport.label, title: item.title }),
        meta: [distance, duration, 'Strava'].filter(Boolean) as string[],
      };
    }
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

export function FriendActivityRow({ item }: { item: FriendActivityItem }) {
  const { icon: Icon, label, meta } = describe(item);
  const [photoFailed, setPhotoFailed] = useState(false);
  const photo = item.photoUrl && !photoFailed ? resolveMediaUrl(resolveStoredImageUrl(item.photoUrl)) : undefined;
  return (
    <li className="rounded-2xl bg-card p-3">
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
            <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(item.date)}</span>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <p className={item.type === 'status' ? 'line-clamp-2 text-sm' : 'truncate text-sm'}>{label}</p>
            {meta.length > 0 && <p className="text-xs tabular-nums text-muted-foreground">{meta.join(' · ')}</p>}
          </div>
        </div>
      </div>
      {photo && (
        <div className="relative isolate mt-3 aspect-[4/3] w-full overflow-hidden rounded-xl bg-secondary">
          <img
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 h-full w-full scale-110 object-cover blur-xl"
            src={photo}
            alt=""
            loading="lazy"
          />
          <img
            className="object-contain max-h-full m-auto"
            src={photo}
            alt={t('Zdjęcie z treningu: {name}', { name: item.title })}
            loading="lazy"
            onError={() => setPhotoFailed(true)}
          />
        </div>
      )}
    </li>
  );
}

/** Dashboard feed of accepted friends' recent workouts, runs and statuses. */
export function FriendsActivityFeed({ limit = 5 }: { limit?: number }) {
  const { data: activity, isLoading } = useFriendsActivity();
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

  const hasFriends = (friends?.friends.length ?? 0) > 0;
  const pendingInvites = friends?.incoming.length ?? 0;

  if (!activity || activity.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/50 p-6 text-center">
        <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary">
          <UserPlus className="h-6 w-6" />
        </span>
        <p className="text-sm text-muted-foreground">
          {hasFriends
            ? t('Twoi znajomi nie mieli ostatnio żadnej aktywności.')
            : pendingInvites > 0
              ? t('Masz {invites} do znajomych.', {
                invites: plural(pendingInvites, 'zaproszenie', 'zaproszenia', 'zaproszeń'),
              })
              : t('Dodaj znajomych, aby widzieć tutaj ich treningi i biegi.')}
        </p>
        {!hasFriends && (
          <Button variant="outline" size="sm" className="mt-3" asChild>
            <Link to="/athlete/social?tab=people">
              {pendingInvites > 0 ? t('Zobacz zaproszenia') : t('Znajdź znajomych')}
            </Link>
          </Button>
        )}
      </div>
    );
  }

  return (
    <ul className="grid gap-2.5">
      {activity.slice(0, limit).map(item => (
        <FriendActivityRow key={`${item.type}-${item.id}`} item={item} />
      ))}
    </ul>
  );
}
