import { useMemo, useState } from 'react';
import { parseISO } from 'date-fns';
import { Flame, GlassWater, Target } from '@/components/icons';
import { Bar, BarChart, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartContainer, type ChartConfig } from '@/components/ui/chart';
import { ChartTooltipBox } from '@/components/ui/chart-tooltip';
import { weekdayShort } from '@/components/ui/day-strip';
import { SectionHeader } from '@/components/ui/section';
import { SegmentedControl } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { StatRow } from '@/components/ui/stat';
import { formatVolume } from '@/components/hydration/hydration-format';
import { goalStreak, hydrationStats, type HydrationDay, type HydrationDays } from '@/lib/hydration';
import { formatDate, formatNumber, t } from '@/i18n';

const RANGES = [7, 30] as const;

interface Point extends HydrationDay {
  label: string;
}

function Tip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <ChartTooltipBox>
      <p className="font-semibold first-letter:uppercase">{formatDate(parseISO(point.date), 'EEEE, d MMMM')}</p>
      <p className="mt-0.5 tabular-nums text-muted-foreground">
        {point.ml > 0 ? t('{amount} z {goal}', { amount: formatVolume(point.ml), goal: formatVolume(point.goalMl ?? 0) }) : t('Brak wpisów')}
      </p>
    </ChartTooltipBox>
  );
}

/** The last days against the goal, with the average and the streak. */
export function HydrationHistory({ days, today, goalMl, isLoading }: { days: HydrationDays; today: string; goalMl: number; isLoading: boolean }) {
  const [range, setRange] = useState<(typeof RANGES)[number]>(7);
  const stats = useMemo(() => hydrationStats(days, today, goalMl, range), [days, today, goalMl, range]);
  const streak = useMemo(() => goalStreak(days, today, goalMl), [days, today, goalMl]);

  const points: Point[] = stats.days.map(day => ({ ...day, label: range === 7 ? weekdayShort(day.date) : formatDate(parseISO(day.date), 'd MMM') }));
  const config = { ml: { label: t('Wypite'), color: 'hsl(var(--run))' } } satisfies ChartConfig;
  // Room for the goal line even when every bar is below it.
  const highest = Math.max(goalMl, ...points.map(point => point.ml));
  const tick = highest > 4000 ? 2000 : 1000;
  const ticks = Array.from({ length: Math.ceil(highest / tick) + 1 }, (_, index) => index * tick);

  return (
    <section>
      <SectionHeader
        title={t('Ostatnie dni')}
        action={
          <SegmentedControl
            size="sm"
            label={t('Zakres')}
            options={RANGES.map(value => ({ value, label: t('{days} dni', { days: value }) }))}
            value={range}
            onChange={setRange}
          />
        }
      />
      {isLoading ? (
        <Skeleton className="h-64 w-full rounded-lg" />
      ) : (
        <>
          <ChartContainer config={config} className="aspect-auto h-44 w-full">
            <BarChart data={points} margin={{ top: 8, right: 0, left: 0, bottom: 0 }} barCategoryGap={range === 7 ? '30%' : '18%'}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} interval={range === 7 ? 0 : 'preserveEnd'} />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={4}
                width={36}
                ticks={ticks}
                domain={[0, ticks[ticks.length - 1]]}
                tickFormatter={(ml: number) => (ml === 0 ? '0' : `${formatNumber(ml / 1000)} l`)}
              />
              <Tooltip cursor={{ fill: 'hsl(var(--secondary))' }} content={<Tip />} />
              <Bar dataKey="ml" fill="var(--color-ml)" radius={[4, 4, 0, 0]} maxBarSize={22} />
              <ReferenceLine y={goalMl} stroke="hsl(var(--foreground))" strokeOpacity={0.55} strokeDasharray="4 4" />
            </BarChart>
          </ChartContainer>
          <p className="mt-1 text-xs text-muted-foreground">{t('Linia przerywana to obecny cel: {goal}.', { goal: formatVolume(goalMl) })}</p>
          <StatRow
            className="mt-3"
            items={[
              { icon: GlassWater, color: 'hsl(var(--run))', label: t('Średnio dziennie'), value: stats.averageMl > 0 ? formatVolume(stats.averageMl) : '–' },
              { icon: Target, color: 'hsl(var(--run))', label: t('Dni z celem'), value: `${stats.metDays}/${range}` },
              { icon: Flame, color: 'hsl(var(--volt))', label: t('Seria dni'), value: streak },
            ]}
          />
          <p className="mt-2 text-xs text-muted-foreground">{t('Średnia z dni z wpisami. Dzisiejszy dolicza się dopiero po osiągnięciu celu.')}</p>
        </>
      )}
    </section>
  );
}
