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
import { FilterChips } from '@/components/ui/filter-chips';
import { Stat, StatTile } from '@/components/ui/stat';
import { LoadError } from '@/components/ui/states';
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
      {Boolean(state.error) && <LoadError inline onRetry={state.retry} className="mb-2" />}
      <div className="grid grid-cols-2 gap-2.5">
        {tiles.map(({ label, icon, reading, text, unit }) => (
          <StatTile
            key={label}
            label={label}
            icon={icon}
            value={reading ? text(reading.value) : NO_VALUE}
            unit={reading ? unit : undefined}
            isLoading={loading}
          />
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
    <Stat
      className="p-4"
      label={label}
      value={reading ? formatDecimal(reading.value, 1) : NO_VALUE}
      unit={reading ? unit : undefined}
      hint={reading ? formatReadingDay(reading.date) : undefined}
    />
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
            <LoadError inline onRetry={state.retry} />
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
          {Boolean(state.error) && <LoadError inline onRetry={state.retry} className="mb-2" />}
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
      <FilterChips
        data-tour="health-range"
        label={t('Okres')}
        chips={RANGES.map(range => ({ id: range.id, label: range.label }))}
        value={rangeId}
        onChange={setRangeId}
      />

      <div data-tour="health-today">
        <TodayTiles summary={summary.data} state={summaryState} />
      </div>

      <div data-tour="health-activity">
        <HealthActivityCard days={days} state={dailyState} />
      </div>

      <div data-tour="health-sleep">
      <HealthSleepCard
        lastSleep={summary.data?.lastSleep}
        isLastSleepLoading={summary.isLoading && !summary.data}
        sleeps={sleep.data}
        from={from}
        to={to}
        state={stateOf(sleep)}
      />
      </div>

      <div data-tour="health-recovery">
        <HealthRecoveryCard days={days} state={dailyState} />
      </div>

      <div data-tour="health-body">
        <BodyCard summary={summary.data} state={summaryState} showLink={!viewOnly} />
      </div>

      <div data-tour="health-workouts">
        <RecentWorkouts workouts={workouts.data} from={from} to={to} state={stateOf(workouts)} />
      </div>

      <p className="px-1 text-center text-xs text-muted-foreground">{t('Dane poglądowe — nie służą do diagnozy.')}</p>
    </div>
  );
}
