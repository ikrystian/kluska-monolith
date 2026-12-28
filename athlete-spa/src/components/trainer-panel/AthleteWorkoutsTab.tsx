import { useMemo, useState } from 'react';
import { Dumbbell } from 'lucide-react';
import { HistoryRow } from '@/components/history/HistoryRow';
import { groupByMonth, runItem, workoutItem, type HistoryItem } from '@/components/history/history-model';
import { fromSession, fromStrava, type RunActivity } from '@/components/running/running-format';
import { Button } from '@/components/ui/button';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/ui/states';
import { RUN_LIST_OMIT, useCollection } from '@/lib/db-hooks';
import type { RunningSession, StravaActivity, WorkoutLog } from '@/lib/types';
import { t } from '@/i18n';

/** Records read per source: workouts, runs and Strava activities. */
const FETCH_LIMIT = 100;
const PAGE_SIZE = 20;

const noop = () => {};

/** Run screens are built for their owner (Strava ones read only the caller's data), so these rows don't open. */
const withoutLink = (run: RunActivity): RunActivity => ({ ...run, href: undefined });

/** The athlete's finished workouts and runs, newest first. A workout opens its full record. */
export function AthleteWorkoutsTab({ athleteId }: { athleteId: string }) {
  const [limit, setLimit] = useState(PAGE_SIZE);

  const logs = useCollection<WorkoutLog>(
    'workoutLogs',
    { athleteId, status: 'completed' },
    { sort: { endTime: -1 }, limit: FETCH_LIMIT, omit: ['exercises.exercise.instructions', 'aiSummary'] }
  );
  const runs = useCollection<RunningSession>(
    'runningSessions',
    { ownerId: athleteId },
    { sort: { date: -1 }, limit: FETCH_LIMIT, omit: RUN_LIST_OMIT }
  );
  const strava = useCollection<StravaActivity>(
    'stravaActivities',
    { ownerId: athleteId },
    { sort: { date: -1 }, limit: FETCH_LIMIT }
  );

  const items = useMemo<HistoryItem[]>(
    () =>
      [
        ...(logs.data ?? []).map(workoutItem),
        ...(runs.data ?? []).map(run => runItem(withoutLink(fromSession(run)))),
        ...(strava.data ?? []).map(activity => runItem(withoutLink(fromStrava(activity)))),
      ].sort((a, b) => b.date.getTime() - a.date.getTime()),
    [logs.data, runs.data, strava.data]
  );

  const sources = [logs, runs, strava];
  if (sources.some(source => source.isLoading && !source.data)) return <Skeleton className="h-72 rounded-2xl" />;

  const failed = sources.filter(source => source.error && !source.data);
  const retry = <LoadError onRetry={() => failed.forEach(source => source.refetch())} />;
  if (failed.length > 0 && items.length === 0) return retry;

  if (items.length === 0) {
    return <EmptyState icon={Dumbbell} title={t('Brak treningów')} description={t('Ukończone treningi i biegi podopiecznego pojawią się tutaj.')} />;
  }

  return (
    <div className="space-y-6">
      {failed.length > 0 && retry}
      {groupByMonth(items.slice(0, limit)).map(group => (
        <section key={group.key}>
          <SectionHeader title={group.label} />
          <ul className="stagger-rise divide-y divide-border/60 overflow-hidden rounded-2xl bg-card">
            {group.items.map(item => (
              <li key={item.id}>
                <HistoryRow item={item} editing={false} deleting={false} onDelete={noop} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {items.length > limit && (
        <Button variant="secondary" className="w-full" onClick={() => setLimit(value => value + PAGE_SIZE)}>
          {t('Pokaż więcej')}
        </Button>
      )}
    </div>
  );
}
