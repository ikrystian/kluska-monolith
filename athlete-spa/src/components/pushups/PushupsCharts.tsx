import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartContainer, type ChartConfig } from '@/components/ui/chart';
import { cn } from '@/lib/utils';
import type { PushupSession } from '@/models/types';
import { PUSHUP_GOAL, dailyTotals, testHistory } from '@/lib/pushups/plan';
import { PUSHUP_COLOR, pushupsCount } from './pushups-format';
import { formatDate, t } from '@/i18n';

type View = 'days' | 'tests';
const RANGES = [14, 30, 90] as const;

interface Point {
  key: string;
  label: string;
  full: string;
  value: number;
}

function Tip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
      <p className="font-semibold first-letter:uppercase">{point.full}</p>
      <p className="mt-0.5 tabular-nums text-muted-foreground">{pushupsCount(point.value)}</p>
    </div>
  );
}

/** Push-ups per day, and the test results on the way to 100. */
export function PushupsCharts({ sessions }: { sessions: PushupSession[] }) {
  const [view, setView] = useState<View>('days');
  const [range, setRange] = useState<(typeof RANGES)[number]>(14);

  const days = useMemo<Point[]>(
    () =>
      dailyTotals(sessions, range).map(day => ({
        key: day.key,
        label: formatDate(day.date, range <= 14 ? 'EEEEEE' : 'd MMM'),
        full: formatDate(day.date, 'EEEE, d MMMM'),
        value: day.total,
      })),
    [sessions, range]
  );

  const tests = useMemo<Point[]>(
    () =>
      testHistory(sessions).map((test, index) => ({
        key: `${test.date.getTime()}-${index}`,
        label: formatDate(test.date, 'd MMM'),
        full: formatDate(test.date, 'EEEE, d MMMM'),
        value: test.max,
      })),
    [sessions]
  );

  const config = { value: { label: t('Pompki'), color: PUSHUP_COLOR } } satisfies ChartConfig;
  const daysTotal = days.reduce((sum, day) => sum + day.value, 0);
  const activeDays = days.filter(day => day.value > 0).length;

  return (
    <div className="rounded-2xl bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex segmented rounded-md border border-border p-0.5" role="group" aria-label={t('Wykres')}>
          {(
            [
              ['days', t('Dziennie')],
              ['tests', t('Testy')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => setView(id)}
              className={cn(
                'rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
                view === id ? 'bg-foreground text-background' : 'text-muted-foreground'
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {view === 'days' && (
          <div className="inline-flex gap-1" role="group" aria-label={t('Zakres')}>
            {RANGES.map(days => (
              <button
                key={days}
                type="button"
                aria-pressed={range === days}
                onClick={() => setRange(days)}
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums',
                  range === days ? 'bg-secondary text-foreground' : 'text-muted-foreground'
                )}
              >
                {t('{days} dni', { days })}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4">
        {view === 'days' ? (
          <>
            <ChartContainer config={config} className="aspect-auto h-44 w-full">
              <BarChart data={days} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barCategoryGap={range <= 14 ? '22%' : '12%'}>
                <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} interval={range <= 14 ? 0 : 'preserveEnd'} />
                <YAxis tickLine={false} axisLine={false} tickMargin={4} width={36} allowDecimals={false} />
                <Tooltip cursor={{ fill: 'hsl(var(--muted))', opacity: 0.6 }} content={<Tip />} />
                <Bar dataKey="value" fill="var(--color-value)" radius={[4, 4, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ChartContainer>
            <div className="mt-3 flex items-baseline justify-between gap-3 border-t border-border/50 pt-3">
              <p className="text-xs font-semibold text-muted-foreground">
                {t('{active} dni aktywnych z {days}', { active: activeDays, days: range })}
              </p>
              <p className="font-display text-xl font-bold tabular-nums">{pushupsCount(daysTotal)}</p>
            </div>
          </>
        ) : tests.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{t('Zrób pierwszy test, żeby zobaczyć postęp.')}</p>
        ) : (
          <ChartContainer config={config} className="aspect-auto h-44 w-full">
            <LineChart data={tests} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} />
              <YAxis tickLine={false} axisLine={false} tickMargin={4} width={36} allowDecimals={false} domain={[0, (max: number) => Math.max(PUSHUP_GOAL, max)]} />
              <ReferenceLine y={PUSHUP_GOAL} stroke="hsl(var(--volt))" strokeDasharray="4 4" label={{ value: t('Cel'), position: 'insideTopRight', fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
              <Tooltip content={<Tip />} />
              <Line type="monotone" dataKey="value" stroke="var(--color-value)" strokeWidth={2.5} dot={{ r: 3.5, fill: 'var(--color-value)' }} activeDot={{ r: 5 }} />
            </LineChart>
          </ChartContainer>
        )}
      </div>
    </div>
  );
}
