import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartContainer, type ChartConfig } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { formatNumber, pluralForm, t } from '@/i18n';
import type { HealthDay, Sourced } from '@/models/types';
import {
  CardBody,
  ChartTip,
  HealthSection,
  average,
  barGap,
  chartPoint,
  dayTick,
  formatCount,
  formatDistanceKm,
  kcalField,
  type ReadState,
} from './health-ui';

type MetricId = 'steps' | 'distance' | 'kcal';

interface Metric {
  label: string;
  read: (day: HealthDay, kcal: 'totalKcal' | 'activeKcal') => Sourced | undefined;
  /** Axis tick of a raw value (steps, metres, kcal). */
  axis: (value: number) => string;
  /** The value with its unit, for the tooltip and the average. */
  text: (value: number) => string;
}

const METRICS: Record<MetricId, Metric> = {
  steps: {
    label: t('Kroki'),
    read: day => day.steps,
    axis: formatCount,
    text: value => `${formatCount(value)} ${pluralForm(Math.round(value), 'krok', 'kroki', 'kroków')}`,
  },
  distance: {
    label: t('Dystans'),
    read: day => day.distanceM,
    axis: value => formatNumber(value / 1000, { maximumFractionDigits: 1 }),
    text: value => `${formatDistanceKm(value)} km`,
  },
  kcal: {
    label: t('Kalorie'),
    read: (day, kcal) => day[kcal],
    axis: formatCount,
    text: value => `${formatCount(value)} kcal`,
  },
};

const METRIC_IDS = Object.keys(METRICS) as MetricId[];

/** One colour for the card: the three measures take turns on the same chart. */
const COLOR = 'hsl(var(--chart-3))';

interface HealthActivityCardProps {
  /** Every day of the range, oldest first (see `fillDays`). */
  days: HealthDay[];
  state: ReadState;
}

/** Daily bars of steps, distance or calories for the chosen range, with the daily average underneath. */
export function HealthActivityCard({ days, state }: HealthActivityCardProps) {
  const [metricId, setMetricId] = useState<MetricId>('steps');
  const metric = METRICS[metricId];

  const { points, sources, mean, activeOnly } = useMemo(() => {
    const kcal = kcalField(days);
    const readings = days.map(day => METRICS[metricId].read(day, kcal));
    return {
      points: days.map((day, index) => chartPoint(day.date, readings[index]?.value)),
      sources: readings.map(reading => reading?.source),
      // Days without data are not zeros: the average is over the days that were measured.
      mean: average(readings.flatMap(reading => (reading ? [reading.value] : []))),
      activeOnly: metricId === 'kcal' && kcal === 'activeKcal',
    };
  }, [days, metricId]);

  const config = { value: { label: metric.label, color: COLOR } } satisfies ChartConfig;

  return (
    <HealthSection title={t('Aktywność')} sources={sources}>
      <div className="rounded-2xl bg-card p-4">
        <div className="inline-flex segmented rounded-md border border-border p-0.5" role="group" aria-label={t('Miara na wykresie')}>
          {METRIC_IDS.map(id => (
            <button
              key={id}
              type="button"
              aria-pressed={metricId === id}
              onClick={() => setMetricId(id)}
              className={cn(
                'press rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                metricId === id ? 'bg-foreground text-background' : 'text-muted-foreground'
              )}
            >
              {METRICS[id].label}
            </button>
          ))}
        </div>

        <div className="mt-4">
          <CardBody state={state} isEmpty={mean === null} skeleton={<Skeleton className="h-44 w-full rounded-xl" />}>
            <ChartContainer config={config} className="aspect-auto h-44 w-full">
              <BarChart data={points} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barCategoryGap={barGap(days.length)}>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
                <XAxis
                  dataKey="key"
                  tickFormatter={(key: string) => dayTick(key, days.length)}
                  tickLine={false}
                  axisLine={false}
                  tickMargin={8}
                  minTickGap={16}
                  // A week names every day; longer ranges let the axis thin its labels out.
                  interval={days.length <= 7 ? 0 : 'preserveEnd'}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tickMargin={4}
                  width={52}
                  allowDecimals={false}
                  tickFormatter={(value: number) => metric.axis(Number(value))}
                />
                <Tooltip cursor={{ fill: 'hsl(var(--muted))', opacity: 0.6 }} content={<ChartTip format={metric.text} />} />
                <Bar dataKey="value" fill="var(--color-value)" radius={[4, 4, 0, 0]} maxBarSize={24} />
              </BarChart>
            </ChartContainer>

            {mean !== null && (
              <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-border/50 pt-3">
                <p className="text-xs font-semibold text-muted-foreground">
                  {activeOnly ? t('Średnio dziennie (kalorie aktywne)') : t('Średnio dziennie')}
                </p>
                <p className="font-display text-xl font-bold tabular-nums">{metric.text(mean)}</p>
              </div>
            )}
          </CardBody>
        </div>
      </div>
    </HealthSection>
  );
}
