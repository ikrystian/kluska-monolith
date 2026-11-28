import { useMemo } from 'react';
import { Line, LineChart, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartContainer, type ChartConfig } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { daysSince, formatDelta, relativeDays } from '@/components/measurements/measurement-utils';
import { formatDate, t } from '@/i18n';
import type { HealthDay } from '@/models/types';
import {
  CardBody,
  ChartTip,
  HealthSection,
  NO_VALUE,
  average,
  chartPoint,
  dateFromKey,
  formatCount,
  type ChartPoint,
  type ReadState,
} from './health-ui';

type RecoveryField = 'restingHr' | 'hrvMs';

const METRICS: { field: RecoveryField; label: string; unit: string; color: string }[] = [
  { field: 'restingHr', label: t('Tętno spoczynkowe'), unit: 'bpm', color: 'hsl(var(--chart-1))' },
  { field: 'hrvMs', label: t('Zmienność tętna (HRV)'), unit: 'ms', color: 'hsl(var(--chart-2))' },
];

interface DotProps {
  cx?: number;
  cy?: number;
  index?: number;
}

/** One measure: the latest value, how it sits against the average of the range, and its trend line. */
function RecoveryMetric({ label, unit, color, points }: { label: string; unit: string; color: string; points: ChartPoint[] }) {
  const measured = points.filter((point): point is ChartPoint & { value: number } => point.value !== null);
  const latest = measured[measured.length - 1];
  const mean = average(measured.map(point => point.value));
  const lastIndex = latest ? points.indexOf(latest) : -1;
  const text = (value: number) => `${formatCount(value)} ${unit}`;
  const config = { value: { label, color } } satisfies ChartConfig;

  return (
    <div className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-xs font-semibold text-muted-foreground">{label}</p>
        {latest && <p className="shrink-0 text-xs text-muted-foreground">{relativeDays(daysSince(dateFromKey(latest.key)))}</p>}
      </div>
      <p className="mt-1.5 font-display text-3xl font-bold leading-none tabular-nums">
        {latest ? formatCount(latest.value) : NO_VALUE}
        {latest && <span className="ml-1 font-body text-sm font-semibold text-muted-foreground">{unit}</span>}
      </p>

      {latest && mean !== null && measured.length > 1 && (
        <p className="mt-1.5 text-xs text-muted-foreground">
          {t('{delta} względem średniej z okresu ({average})', {
            delta: formatDelta(Math.round(latest.value) - Math.round(mean), unit, 0),
            average: text(mean),
          })}
        </p>
      )}

      {latest ? (
        <>
          <ChartContainer config={config} className="mt-3 aspect-auto h-16 w-full">
            <LineChart data={points} margin={{ top: 6, right: 6, left: 6, bottom: 6 }}>
              <XAxis dataKey="key" hide />
              <YAxis hide domain={[(min: number) => min - 2, (max: number) => max + 2]} />
              <Tooltip cursor={{ stroke: 'hsl(var(--border))' }} content={<ChartTip format={text} />} />
              <Line
                type="monotone"
                dataKey="value"
                stroke="var(--color-value)"
                strokeWidth={2}
                connectNulls
                // Only the latest reading is marked; a ring in the surface colour keeps it clear of the line.
                dot={({ cx, cy, index }: DotProps) =>
                  index === lastIndex && cx != null && cy != null ? (
                    <circle key={index} cx={cx} cy={cy} r={4} fill={color} stroke="hsl(var(--card))" strokeWidth={2} />
                  ) : (
                    <g key={index} />
                  )
                }
                activeDot={{ r: 5, stroke: 'hsl(var(--card))', strokeWidth: 2 }}
              />
            </LineChart>
          </ChartContainer>
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>{formatDate(dateFromKey(points[0].key), 'd MMM')}</span>
            <span>{formatDate(dateFromKey(points[points.length - 1].key), 'd MMM')}</span>
          </div>
        </>
      ) : (
        <p className="mt-1.5 text-xs text-muted-foreground">{t('Brak danych w tym okresie')}</p>
      )}
    </div>
  );
}

interface HealthRecoveryCardProps {
  /** Every day of the range, oldest first (see `fillDays`). */
  days: HealthDay[];
  state: ReadState;
}

/** Resting heart rate and heart rate variability: two small trend lines, never one chart with two scales. */
export function HealthRecoveryCard({ days, state }: HealthRecoveryCardProps) {
  const { series, sources, isEmpty } = useMemo(() => {
    const series = METRICS.map(metric => ({
      ...metric,
      points: days.map(day => chartPoint(day.date, day[metric.field]?.value)),
    }));
    return {
      series,
      sources: days.flatMap(day => [day.restingHr?.source, day.hrvMs?.source]),
      isEmpty: !days.some(day => day.restingHr || day.hrvMs),
    };
  }, [days]);

  return (
    <HealthSection title={t('Regeneracja')} sources={sources}>
      <div className="rounded-2xl bg-card p-4">
        <CardBody state={state} isEmpty={isEmpty} skeleton={<Skeleton className="h-56 w-full rounded-xl" />}>
          <div className="divide-y divide-border/50">
            {series.map(metric => (
              <RecoveryMetric key={metric.field} label={metric.label} unit={metric.unit} color={metric.color} points={metric.points} />
            ))}
          </div>
        </CardBody>
      </div>
    </HealthSection>
  );
}
