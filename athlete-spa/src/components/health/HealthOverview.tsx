import { useMemo, useState } from 'react';
import {
  Activity,
  Bike,
  Dumbbell,
  Flame,
  Footprints,
  Mountain,
  PersonStanding,
  Route,
  Timer,
  WavesLadder,
  type LucideIcon,
} from 'lucide-react';
import { BigNumber } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import { formatHours } from '@/components/running/running-format';
import {
  localDateKey,
  shiftDateKey,
  useHealthDaily,
  useHealthSleep,
  useHealthSummary,
  useHealthWorkouts,
} from '@/hooks/useHealth';
import { cn } from '@/lib/utils';
import { formatDate, formatDecimal, t } from '@/i18n';
import type { HealthActivityType, HealthSummary, HealthWorkout, Sourced } from '@/models/types';
import { HealthActivityCard } from './HealthActivityCard';
import { HealthRecoveryCard } from './HealthRecoveryCard';
import { HealthSleepCard } from './HealthSleepCard';
import {
  CardBody,
  HealthSection,
  LoadError,
  NO_VALUE,
  dateFromKey,
  fillDays,
  formatCount,
  formatDistanceKm,
  kcalField,
  type ReadState,
} from './health-ui';

const RANGES = [
  { id: '7', label: t('7 dni'), days: 7 },
  { id: '30', label: t('30 dni'), days: 30 },
  { id: '90', label: t('3 miesiące'), days: 90 },
] as const;

type RangeId = (typeof RANGES)[number]['id'];

const RANGE_DAYS = Object.fromEntries(RANGES.map(range => [range.id, range.days])) as Record<RangeId, number>;

const WORKOUT_TYPES: Record<HealthActivityType, { label: string; icon: LucideIcon }> = {
  run: { label: t('Bieg'), icon: Footprints },
  walk: { label: t('Spacer'), icon: PersonStanding },
  hike: { label: t('Wędrówka'), icon: Mountain },
  ride: { label: t('Rower'), icon: Bike },
  swim: { label: t('Pływanie'), icon: WavesLadder },
  strength: { label: t('Trening siłowy'), icon: Dumbbell },
  other: { label: t('Inna aktywność'), icon: Activity },
};

const MAX_WORKOUTS = 5;

const stateOf = (read: { isLoading: boolean; error?: unknown; mutate: () => unknown }): ReadState => ({
  isLoading: read.isLoading,
  error: read.error,
  retry: () => void read.mutate(),
});

/* ---------- Dziś ---------- */

function TodayTiles({ summary, state }: { summary: HealthSummary | undefined; state: ReadState }) {
  const day = summary?.day;
  const kcalKey = kcalField(day ? [day] : []);
  const loading = state.isLoading && !summary;

  const tiles: { label: string; icon: LucideIcon; reading: Sourced | undefined; text: (value: number) => string; unit?: string }[] = [
    { label: t('Kroki'), icon: Footprints, reading: day?.steps, text: formatCount },
    { label: t('Dystans'), icon: Route, reading: day?.distanceM, text: formatDistanceKm, unit: 'km' },
    {
      label: kcalKey === 'activeKcal' ? t('Kalorie aktywne') : t('Kalorie'),
      icon: Flame,
      reading: day?.[kcalKey],
      text: formatCount,
      unit: 'kcal',
    },
    // Health Connect has no such measure: the tile then shows a dash, which is not an error.
    { label: t('Minuty aktywności'), icon: Timer, reading: day?.activeMinutes, text: formatCount, unit: 'min' },
  ];

  return (
    <HealthSection title={t('Dziś')} sources={tiles.map(tile => tile.reading?.source)}>
      {Boolean(state.error) && <LoadError onRetry={state.retry} className="mb-2 px-1" />}
      <div className="grid grid-cols-2 gap-2.5">
        {tiles.map(({ label, icon: Icon, reading, text, unit }) => (
          <div key={label} className="flex flex-col rounded-2xl bg-card p-4">
            {/* The value sits at the bottom, so a label that wraps on a narrow phone keeps the row aligned. */}
            <div className="flex items-start justify-between gap-2 pb-2">
              <p className="text-xs font-semibold leading-tight text-muted-foreground">{label}</p>
              <Icon className="h-4 w-4 shrink-0 text-muted-foreground/50" />
            </div>
            {loading ? (
              <Skeleton className="mt-auto h-8 w-24" />
            ) : (
              <p className="mt-auto font-display text-[2rem] font-bold leading-none tabular-nums">
                {reading ? text(reading.value) : NO_VALUE}
                {reading && unit && <span className="ml-1 font-body text-sm font-semibold text-muted-foreground">{unit}</span>}
              </p>
            )}
          </div>
        ))}
      </div>
    </HealthSection>
  );
}

/* ---------- Ciało ---------- */

type BodyReading = Sourced & { date: string };

function formatReadingDay(dateKey: string): string {
  const date = dateFromKey(dateKey);
  return formatDate(date, date.getFullYear() === new Date().getFullYear() ? 'd MMMM' : 'd MMM yyyy');
}

function BodyCell({ label, reading, unit }: { label: string; reading: BodyReading | undefined; unit: string }) {
  return (
    <div className="min-w-0 p-3.5">
      <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
      <BigNumber
        value={reading ? formatDecimal(reading.value, 1) : NO_VALUE}
        unit={reading ? unit : undefined}
        className="mt-1 block truncate text-[1.875rem]"
      />
      {reading && <p className="mt-1 truncate text-xs text-muted-foreground">{formatReadingDay(reading.date)}</p>}
    </div>
  );
}

/** Latest synced weight and body fat. They can be older than the chosen range, hence the dates. */
function BodyCard({ summary, state, showLink }: { summary: HealthSummary | undefined; state: ReadState; showLink: boolean }) {
  const weight = summary?.latestWeight;
  const bodyFat = summary?.latestBodyFat;

  return (
    <HealthSection
      title={t('Ciało')}
      href={showLink ? '/athlete/measurements' : undefined}
      linkLabel={t('Zobacz pomiary')}
      sources={[weight?.source, bodyFat?.source]}
    >
      {weight || bodyFat ? (
        <div className="grid grid-cols-2 divide-x divide-border/50 overflow-hidden rounded-2xl bg-card">
          <BodyCell label={t('Waga')} reading={weight} unit="kg" />
          <BodyCell label={t('Tkanka tłuszczowa')} reading={bodyFat} unit="%" />
        </div>
      ) : state.isLoading && !summary ? (
        <Skeleton className="h-[5.5rem] w-full rounded-2xl" />
      ) : (
        <div className="rounded-2xl bg-card p-4">
          {state.error && !summary ? (
            <LoadError onRetry={state.retry} />
          ) : (
            <p className="py-2 text-center text-sm text-muted-foreground">{t('Brak zsynchronizowanych pomiarów')}</p>
          )}
        </div>
      )}
    </HealthSection>
  );
}

/* ---------- Ostatnie treningi ---------- */

function RecentWorkouts({
  workouts,
  from,
  to,
  state,
}: {
  workouts: HealthWorkout[] | undefined;
  from: string;
  to: string;
  state: ReadState;
}) {
  const recent = useMemo(
    () =>
      (workouts ?? [])
        .filter(workout => workout.date >= from && workout.date <= to)
        .sort((a, b) => new Date(b.startAt).getTime() - new Date(a.startAt).getTime())
        .slice(0, MAX_WORKOUTS),
    [workouts, from, to]
  );

  return (
    <HealthSection title={t('Ostatnie treningi')} sources={recent.map(workout => workout.source)}>
      {recent.length === 0 ? (
        <div className="rounded-2xl bg-card p-4">
          <CardBody state={state} isEmpty skeleton={<Skeleton className="h-28 w-full rounded-xl" />}>
            {null}
          </CardBody>
        </div>
      ) : (
        <>
          {Boolean(state.error) && <LoadError onRetry={state.retry} className="mb-2 px-1" />}
          <ul
            className={cn(
              'stagger-rise divide-y divide-border/50 overflow-hidden rounded-2xl bg-card transition-opacity',
              state.isLoading && 'opacity-60'
            )}
          >
            {recent.map(workout => {
              const { label, icon: Icon } = WORKOUT_TYPES[workout.activityType] ?? WORKOUT_TYPES.other;
              return (
                <li key={workout.id} className="flex items-center gap-3 px-3.5 py-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md text-muted-foreground border border-border">
                    <Icon className="h-5 w-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold leading-tight">{label}</span>
                    <span className="block truncate text-xs text-muted-foreground first-letter:uppercase">
                      {formatDate(new Date(workout.startAt), 'EEEE, d MMM')} · {formatHours(workout.durationS / 60)}
                    </span>
                  </span>
                  {workout.distanceM != null && workout.distanceM > 0 && (
                    <BigNumber value={formatDistanceKm(workout.distanceM)} unit="km" className="shrink-0 text-[1.375rem]" />
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </HealthSection>
  );
}

/* ---------- Screen body ---------- */

export interface HealthOverviewProps {
  /** A trainer reading an athlete who shares their data; every request then carries this id. */
  athleteId?: string;
  /** Leaves out the links that only make sense for one's own data. Implied by `athleteId`. */
  readOnly?: boolean;
}

/**
 * Body of the "Zdrowie" screen: today, activity, sleep, recovery, body and the
 * latest synced workouts for a chosen range. It only reads; connecting and
 * syncing live on the page around it, so a trainer's view can reuse it as is.
 */
export function HealthOverview({ athleteId, readOnly = false }: HealthOverviewProps) {
  const viewOnly = readOnly || Boolean(athleteId);
  // A trainer opens this to see how the month went; the athlete checks the last few days.
  const [rangeId, setRangeId] = useState<RangeId>(athleteId ? '30' : '7');

  const to = localDateKey();
  const from = shiftDateKey(to, 1 - RANGE_DAYS[rangeId]);
  const opts = athleteId ? { athleteId } : undefined;

  const summary = useHealthSummary(opts);
  const daily = useHealthDaily(from, to, opts);
  const sleep = useHealthSleep(from, to, opts);
  const workouts = useHealthWorkouts(from, to, opts);

  const days = useMemo(() => fillDays(daily.data, from, to), [daily.data, from, to]);

  const summaryState = stateOf(summary);
  const dailyState = stateOf(daily);

  return (
    <div className="space-y-4">
      <div className="flex gap-1.5" role="tablist" aria-label={t('Okres')}>
        {RANGES.map(range => (
          <button
            key={range.id}
            type="button"
            role="tab"
            aria-selected={rangeId === range.id}
            onClick={() => setRangeId(range.id)}
            className={cn(
              'press h-9 shrink-0 rounded-full px-3.5 text-sm font-semibold transition-colors',
              rangeId === range.id ? 'bg-foreground text-background' : 'bg-card text-muted-foreground'
            )}
          >
            {range.label}
          </button>
        ))}
      </div>

      <TodayTiles summary={summary.data} state={summaryState} />

      <HealthActivityCard days={days} state={dailyState} />

      <HealthSleepCard
        lastSleep={summary.data?.lastSleep}
        isLastSleepLoading={summary.isLoading && !summary.data}
        sleeps={sleep.data}
        from={from}
        to={to}
        state={stateOf(sleep)}
      />

      <HealthRecoveryCard days={days} state={dailyState} />

      <BodyCard summary={summary.data} state={summaryState} showLink={!viewOnly} />

      <RecentWorkouts workouts={workouts.data} from={from} to={to} state={stateOf(workouts)} />

      <p className="px-1 text-center text-xs text-muted-foreground">{t('Dane poglądowe — nie służą do diagnozy.')}</p>
    </div>
  );
}
