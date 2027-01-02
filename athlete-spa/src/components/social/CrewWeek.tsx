import { useMemo } from 'react';
import { addDays, format, startOfDay } from 'date-fns';
import { Clock, Dumbbell, Footprints } from '@/components/icons';
import type { FriendActivityItem, SocialUserSummary } from '@/lib/friends';
import { cn } from '@/lib/utils';
import { formatDate, formatDecimal, pluralForm, t } from '@/i18n';
import { SocialAvatar, socialName } from './SocialAvatar';
import { CardHeading } from '@/components/ui/section';
import { weekdayLabel } from '@/lib/weekdays';

const MAX_FACES = 3;
/** The feed asks for at most this many entries (SOCIAL_KEYS.activity). */
const ACTIVITY_CAP = 100;

/** Friends' last seven days: what they did together and who trained on which day. */
export function CrewWeek({ activity }: { activity: FriendActivityItem[] }) {
  const week = useMemo(() => {
    const today = startOfDay(new Date());
    const days = Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6);
      return { key: format(date, 'yyyy-MM-dd'), date, people: new Map<string, SocialUserSummary>() };
    });
    const byKey = new Map(days.map(day => [day.key, day]));

    let count = 0;
    let km = 0;
    let minutes = 0;
    for (const item of activity) {
      const day = item.type === 'status' ? undefined : byKey.get(format(new Date(item.date), 'yyyy-MM-dd'));
      if (!day) continue;
      day.people.set(item.userId, item.user);
      count += 1;
      km += item.distanceKm ?? 0;
      minutes += item.durationMin ?? 0;
    }
    // A full response made up of this week alone means older entries of the week were cut off.
    const partial = activity.length >= ACTIVITY_CAP && activity.every(item => new Date(item.date) >= days[0].date);
    return { days, count, km, minutes, partial };
  }, [activity]);

  if (week.count === 0) return null;

  const more = week.partial ? '+' : '';
  const totals = [
    { value: `${week.count}${more}`, label: pluralForm(week.count, 'trening', 'treningi', 'treningów'), icon: Dumbbell, color: 'hsl(var(--strength))' },
    ...(week.km > 0 ? [{ value: `${formatDecimal(week.km)}${more}`, label: 'km', icon: Footprints, color: 'hsl(var(--run))' }] : []),
    ...(week.minutes >= 60 ? [{ value: `${Math.round(week.minutes / 60)}${more}`, label: 'h', icon: Clock, color: 'hsl(var(--muted-foreground))' }] : []),
  ];

  return (
    <div className="p-4">
      <CardHeading title={t('Tydzień ekipy')} note={t('Ostatnie 7 dni')} />

      <p className="mt-3 flex flex-wrap items-baseline gap-x-5 gap-y-1">
        {totals.map(total => (
          <span key={total.label} className="flex items-baseline gap-1.5">
            <total.icon aria-hidden className="h-4 w-4 shrink-0" style={{ color: total.color }} />
            <span className="num text-[2.5rem]">{total.value}</span>
            <span className="text-[13px] font-medium text-muted-foreground">{total.label}</span>
          </span>
        ))}
      </p>

      <ol className="mt-4 grid grid-cols-7 gap-1">
        {week.days.map((day, index) => {
          const people = [...day.people.values()];
          const isToday = index === 6;
          return (
            <li key={day.key} className="flex flex-col items-center justify-end">
              <span className="sr-only">
                {formatDate(day.date, 'EEEE')}: {people.length ? people.map(socialName).join(', ') : '0'}
              </span>
              <span aria-hidden className="flex flex-col items-center">
                {people.length > MAX_FACES && (
                  <span className="mb-1 text-[11px] font-semibold tabular-nums text-muted-foreground">+{people.length - MAX_FACES}</span>
                )}
                {people.length === 0 && <span className="mb-3 h-1 w-3 rounded-full bg-border" />}
                {people.slice(0, MAX_FACES).map(person => (
                  <SocialAvatar
                    key={person.userId}
                    user={person}
                    className="-mb-1.5 h-8 w-8 border-2 border-card text-[11px]"
                  />
                ))}
              </span>
              <span
                aria-hidden
                className={cn('mt-3 text-[11px] font-semibold', isToday ? 'text-foreground' : 'text-muted-foreground')}
              >
                {isToday ? t('Dziś') : weekdayLabel(new Date(day.date))}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
