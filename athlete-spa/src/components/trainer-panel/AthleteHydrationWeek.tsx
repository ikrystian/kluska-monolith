import { useMemo } from 'react';
import { formatVolume } from '@/components/hydration/hydration-format';
import { weekdayShort } from '@/components/ui/day-strip';
import { useCollection } from '@/lib/db-hooks';
import { mergeDays } from '@/lib/hydration';
import { cn } from '@/lib/utils';
import type { WaterEntry } from '@/lib/types';
import { plural, t } from '@/i18n';

/** What the athlete drank in the shown week (read-only); absent when they don't log drinks. */
export function AthleteHydrationWeek({ athleteId, week }: { athleteId: string; week: string[] }) {
  const { data } = useCollection<WaterEntry>('waterEntries', { ownerId: athleteId, date: { $gte: week[0], $lte: week[6] } }, { sort: { at: -1 } });
  const days = useMemo(() => mergeDays([], data ?? [], week), [data, week]);

  if (days.size === 0) return null;
  const logged = [...days.values()];
  const average = Math.round(logged.reduce((sum, day) => sum + day.ml, 0) / logged.length);
  const met = logged.filter(day => day.goalMl && day.ml >= day.goalMl).length;

  return (
    <section className="rounded-2xl bg-card p-4">
      <p className="eyebrow">{t('Nawodnienie')}</p>
      <p className="num mt-2 text-[2.25rem]">
        {formatVolume(average)}
        <span className="ml-1.5 font-body text-sm font-bold text-muted-foreground">{t('średnio dziennie')}</span>
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {t('Cel osiągnięty: {met} z {days}', { met, days: plural(logged.length, 'dnia', 'dni', 'dni') })}
      </p>
      <ul className="mt-4 grid grid-cols-7 gap-2">
        {week.map(date => {
          const day = days.get(date);
          const share = day ? Math.min(1, day.ml / (day.goalMl ?? day.ml)) : 0;
          const reached = Boolean(day?.goalMl && day.ml >= day.goalMl);
          return (
            <li key={date} className="min-w-0 text-center">
              <span aria-hidden className="relative block h-16 overflow-hidden rounded-md bg-secondary">
                <span className={cn('absolute inset-x-0 bottom-0', reached ? 'bg-volt' : 'bg-run')} style={{ height: `${share * 100}%` }} />
              </span>
              <span className="mt-1.5 block text-[11px] font-semibold tabular-nums">{day ? formatVolume(day.ml) : '–'}</span>
              <span className="block text-[11px] text-muted-foreground">{weekdayShort(date)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
