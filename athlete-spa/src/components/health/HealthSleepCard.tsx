import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartContainer, type ChartConfig } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { formatHours } from '@/components/running/running-format';
import { formatDate, t } from '@/i18n';
import type { HealthSleep, SleepStage } from '@/models/types';
import {
  CardBody,
  ChartTip,
  DurationNumber,
  HealthSection,
  barGap,
  chartPoint,
  dateFromKey,
  dayKeys,
  dayTick,
  type ReadState,
} from './health-ui';
import { weekdayLabel } from '@/lib/weekdays';

const SLEEP_COLOR = 'hsl(var(--chart-4))';

/** A step of the sleep colour over the card surface (checked against both themes with the dataviz validator). */
const sleepStep = (percent: number) => `color-mix(in srgb, ${SLEEP_COLOR} ${percent}%, hsl(var(--card)))`;

/**
 * Phases in the order they are drawn. Sleep is one hue in three steps, the
 * deepest phase the strongest; time awake is not sleep and gets its own hue.
 */
const PHASES: { id: SleepStage; label: string; color: string }[] = [
  { id: 'deep', label: t('Głęboki'), color: SLEEP_COLOR },
  { id: 'light', label: t('Lekki'), color: sleepStep(82) },
  { id: 'rem', label: t('REM'), color: sleepStep(64) },
  { id: 'awake', label: t('Czuwanie'), color: 'hsl(var(--chart-5))' },
];

const chartConfig = { value: { label: t('Sen'), color: SLEEP_COLOR } } satisfies ChartConfig;

const TWO_HOURS = 120;

/** The sleep that stands for a night: the main one, else the longest. */
function isBetterNight(candidate: HealthSleep, current: HealthSleep): boolean {
  if (candidate.isMainSleep !== current.isMainSleep) return candidate.isMainSleep;
  return candidate.minutesAsleep > current.minutesAsleep;
}

/** Phase totals of one sleep as a thin segmented bar with a legend that carries the values. */
function SleepPhases({ sleep }: { sleep: HealthSleep }) {
  const segments = PHASES.map(phase => ({ ...phase, minutes: Math.round(sleep.stageMinutes?.[phase.id] ?? 0) })).filter(
    segment => segment.minutes > 0
  );
  // Time awake alone says nothing about the phases of the night.
  if (!segments.some(segment => segment.id !== 'awake')) return null;

  const summary = segments.map(segment => `${segment.label} ${formatHours(segment.minutes)}`).join(', ');

  return (
    <>
      <div
        role="img"
        aria-label={t('Fazy snu: {phases}', { phases: summary })}
        className="mt-3 flex h-2 gap-0.5 overflow-hidden rounded-full"
      >
        {segments.map(segment => (
          <span key={segment.id} className="h-full min-w-1" style={{ flex: `${segment.minutes} 1 0%`, backgroundColor: segment.color }} />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
        {segments.map(segment => (
          <li key={segment.id} className="flex min-w-0 items-center gap-2 text-xs">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: segment.color }} />
            <span className="truncate text-muted-foreground">{segment.label}</span>
            <span className="ml-auto shrink-0 font-semibold tabular-nums">{formatHours(segment.minutes)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

interface HealthSleepCardProps {
  /** Last night from the summary; it does not depend on the chosen range. */
  lastSleep: HealthSleep | undefined;
  isLastSleepLoading: boolean;
  /** Sleeps of the range. */
  sleeps: HealthSleep[] | undefined;
  from: string;
  to: string;
  state: ReadState;
}

/** Last night with its phases, and the time asleep night by night for the chosen range. */
export function HealthSleepCard({ lastSleep, isLastSleepLoading, sleeps, from, to, state }: HealthSleepCardProps) {
  const { points, sources, hasNights, ticks } = useMemo(() => {
    const nights = new Map<string, HealthSleep>();
    for (const sleep of sleeps ?? []) {
      const current = nights.get(sleep.date);
      if (!current || isBetterNight(sleep, current)) nights.set(sleep.date, sleep);
    }
    const keys = dayKeys(from, to);
    const inRange = keys.flatMap(key => nights.get(key) ?? []);
    const longest = Math.max(0, ...inRange.map(night => night.minutesAsleep));
    const top = Math.max(2, Math.ceil(longest / TWO_HOURS)) * TWO_HOURS;
    return {
      points: keys.map(key => chartPoint(key, nights.get(key)?.minutesAsleep)),
      sources: inRange.map(night => night.source),
      hasNights: inRange.length > 0,
      ticks: Array.from({ length: top / TWO_HOURS + 1 }, (_, index) => index * TWO_HOURS),
    };
  }, [sleeps, from, to]);

  const rangeDays = points.length;

  return (
    <HealthSection title={t('Sen')} sources={[lastSleep?.source, ...sources]}>
      <div className="rounded-2xl bg-card p-4">
        {lastSleep ? (
          <div>
            <div className="flex items-baseline justify-between gap-3">
              <p className="shrink-0 eyebrow">{t('Ostatnia noc')}</p>
              <p className="truncate text-xs text-muted-foreground">
                {weekdayLabel(dateFromKey(lastSleep.date))}, {formatDate(dateFromKey(lastSleep.date), 'd MMM')} · {formatDate(new Date(lastSleep.startAt), 'HH:mm')}–
                {formatDate(new Date(lastSleep.endAt), 'HH:mm')}
              </p>
            </div>
            <DurationNumber minutes={lastSleep.minutesAsleep} className="mt-1.5 block text-[2.5rem]" />
            <SleepPhases sleep={lastSleep} />
          </div>
        ) : (
          isLastSleepLoading && <Skeleton className="h-24 w-full rounded-xl" />
        )}

        <div className={lastSleep || isLastSleepLoading ? 'mt-4 border-t border-border/50 pt-4' : undefined}>
          <CardBody state={state} isEmpty={!hasNights} skeleton={<Skeleton className="h-40 w-full rounded-xl" />}>
            <p className="eyebrow">{t('Czas snu noc po nocy')}</p>
            <ChartContainer config={chartConfig} className="mt-3 aspect-auto h-40 w-full">
              <BarChart data={points} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barCategoryGap={barGap(rangeDays)}>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
                <XAxis
                  dataKey="key"
                  tickFormatter={(key: string) => dayTick(key, rangeDays)}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  minTickGap={16}
                  // A week names every day; longer ranges let the axis thin its labels out.
                  interval={rangeDays <= 7 ? 0 : 'preserveEnd'}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={4}
                  width={36}
                  ticks={ticks}
                  domain={[0, ticks[ticks.length - 1]]}
                  tickFormatter={(value: number) => `${Number(value) / 60} h`}
                />
                <Tooltip cursor={{ fill: 'hsl(var(--muted))', opacity: 0.6 }} content={<ChartTip format={formatHours} />} />
                <Bar dataKey="value" fill="var(--color-value)" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ChartContainer>
          </CardBody>
        </div>
      </div>
    </HealthSection>
  );
}
