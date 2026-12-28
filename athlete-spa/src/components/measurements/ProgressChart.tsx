import { useMemo, useState } from 'react';
import { subDays } from 'date-fns';
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { LineChart as LineChartIcon } from 'lucide-react';
import { ChartContainer, type ChartConfig } from '@/components/ui/chart';
import { SegmentedControl } from '@/components/ui/segmented';
import { FilterChips } from '@/components/ui/filter-chips';
import { SectionHeader } from '@/components/ui/section';
import { ChartTooltipBox } from '@/components/ui/chart-tooltip';
import { StatRow } from '@/components/ui/stat';
import type { BodyMeasurement } from '@/lib/types';
import { formatDate, formatDecimal, inSentence, t } from '@/i18n';
import { METRICS, formatDelta, metricOf, seriesOf, type MetricKey } from './measurement-utils';

const RANGES = [
  { id: '30', label: t('30 dni'), days: 30 },
  { id: '90', label: t('3 mies.'), days: 90 },
  { id: '365', label: t('Rok'), days: 365 },
  { id: 'all', label: t('Całość'), days: null },
] as const;

type RangeId = (typeof RANGES)[number]['id'];

const config = { value: { label: t('Wartość'), color: 'hsl(var(--primary))' } } satisfies ChartConfig;

interface TooltipProps {
  active?: boolean;
  payload?: { payload: { fullDate: string; value: number } }[];
  unit: string;
}

function ChartTip({ active, payload, unit }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const { fullDate, value } = payload[0].payload;
  return (
    <ChartTooltipBox>
      <p className="font-semibold first-letter:uppercase">{fullDate}</p>
      <p className="mt-0.5 tabular-nums text-muted-foreground">
        {formatDecimal(value, 1)} {unit}
      </p>
    </ChartTooltipBox>
  );
}

interface ProgressChartProps {
  measurements: BodyMeasurement[];
  metric: MetricKey;
  onMetricChange: (key: MetricKey) => void;
}

/** Trend of one metric over a selectable window, with start / now / change underneath. */
export function ProgressChart({ measurements, metric, onMetricChange }: ProgressChartProps) {
  const [range, setRange] = useState<RangeId>('90');
  const { label, unit } = metricOf(metric);

  // Only offer metrics that have at least one data point.
  const available = useMemo(() => METRICS.filter(m => seriesOf(measurements, m.key).length > 0), [measurements]);

  const data = useMemo(() => {
    const days = RANGES.find(r => r.id === range)?.days;
    const since = days ? subDays(new Date(), days) : null;
    return seriesOf(measurements, metric)
      .filter(p => !since || p.date >= since)
      .map(p => ({
        value: p.value,
        label: formatDate(p.date, 'd MMM'),
        fullDate: formatDate(p.date, 'd MMMM yyyy'),
      }));
  }, [measurements, metric, range]);

  const start = data[0]?.value;
  const now = data[data.length - 1]?.value;
  const gradientId = `fill-${metric}`;
  const metricName = inSentence(label);

  return (
    <section>
      <SectionHeader
        kicker={t('Trend')}
        title={label}
        action={
          <SegmentedControl
            size="sm"
            className="shrink-0"
            label={t('Zakres czasu')}
            options={RANGES.map(r => ({ value: r.id, label: r.label }))}
            value={range}
            onChange={setRange}
          />
        }
      />

      {available.length > 1 && (
        <FilterChips
          className="mt-3"
          label={t('Miara na wykresie')}
          chips={available.map(m => ({ id: m.key, label: m.label }))}
          value={metric}
          onChange={onMetricChange}
        />
      )}

      {data.length < 2 ? (
        <div className="grid h-56 place-items-center text-center text-muted-foreground">
          <div>
            <LineChartIcon className="mx-auto h-8 w-8" />
            <p className="mt-2 text-sm font-medium">{t('Za mało danych w tym zakresie')}</p>
            <p className="text-xs">{t('Potrzebne są co najmniej dwa pomiary: {metric}.', { metric: metricName })}</p>
          </div>
        </div>
      ) : (
        <>
          <ChartContainer config={config} className="mt-4 aspect-auto h-56 w-full">
            <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-value)" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="var(--color-value)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={36}
                tickFormatter={v => Number(v).toFixed(0)}
                domain={[(min: number) => Math.floor(min - 1), (max: number) => Math.ceil(max + 1)]}
              />
              <Tooltip cursor={{ strokeDasharray: '3 3' }} content={<ChartTip unit={unit} />} />
              <Area
                dataKey="value"
                type="monotone"
                stroke="var(--color-value)"
                strokeWidth={2.5}
                fill={`url(#${gradientId})`}
                dot={data.length <= 24}
                activeDot={{ r: 5 }}
              />
            </AreaChart>
          </ChartContainer>

          <StatRow
            className="mt-3"
            items={[
              { label: t('Start'), value: formatDecimal(start, 1), unit },
              { label: t('Teraz'), value: formatDecimal(now, 1), unit },
              { label: t('Zmiana'), value: formatDelta(now - start, unit) },
            ]}
          />
        </>
      )}
    </section>
  );
}
