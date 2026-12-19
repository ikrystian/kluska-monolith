import { useMemo, useState } from 'react';
import { LineChart as LineChartIcon } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartContainer, type ChartConfig } from '@/components/ui/chart';
import { cn } from '@/lib/utils';
import type { PushupSession } from '@/models/types';
import { PUSHUP_GOAL, dailyTotals, testHistory } from '@/lib/pushups/plan';
import { PushupsHeading } from './pushups-ui';
import { formatDate, pluralForm, t } from '@/i18n';

type View = 'days' | 'tests';
const RANGES = [14, 30, 90] as const;

/** Done push-ups are a result, so they wear the result accent (lime fill, volt line). */
const BAR_COLOR = 'hsl(var(--lime))';
const LINE_COLOR = 'hsl(var(--volt))';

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
    <div className="rounded-md border border-border bg-popover px-3 py-2">
      <p className="text-xs text-muted-foreground first-letter:uppercase">{point.full}</p>
      <p className="num text-[1.375rem]">
        {point.value} <span className="font-body text-xs font-medium text-muted-foreground">{pluralForm(point.value, 'pompka', 'pompki', 'pompek')}</span>
      </p>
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

  const daysTotal = days.reduce((sum, day) => sum + day.value, 0);
  const activeDays = days.filter(day => day.value > 0).length;
  const config = { value: { label: t('Pompki'), color: view === 'days' ? BAR_COLOR : LINE_COLOR } } satisfies ChartConfig;

  return (
    <section>
      <PushupsHeading
        kicker={t('Trend')}
        title={view === 'days' ? t('Pompki dziennie') : t('Wyniki testów')}
        action={
          <div className="flex segmented rounded-md border border-border p-0.5" role="group" aria-label={t('Wykres')}>
            {(
              [
                ['days', t('Dni')],
                ['tests', t('Testy')],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={view === id}
                onClick={() => setView(id)}
                className="press font-label rounded-sm px-2.5 py-1.5 text-[10px] font-semibold text-muted-foreground"
              >
                {label}
              </button>
            ))}
          </div>
        }
      />

      {view === 'days' ? (
        <>
          <div className="flex items-end justify-between gap-3">
            <p className="num text-[2.25rem]">
              {daysTotal}
              <span className="ml-1.5 font-body text-sm font-medium text-muted-foreground">
                {t('{active} dni aktywnych z {days}', { active: activeDays, days: range })}
              </span>
            </p>
            <div className="flex gap-1" role="group" aria-label={t('Zakres')}>
              {RANGES.map(value => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={range === value}
                  onClick={() => setRange(value)}
                  className={cn(
                    'press font-label rounded-sm border px-2 py-1 text-[10px] font-semibold tabular-nums',
                    range === value ? 'border-foreground text-foreground' : 'border-border text-muted-foreground'
                  )}
                >
                  {t('{days} dni', { days: value })}
                </button>
              ))}
            </div>
          </div>
          <ChartContainer config={config} className="mt-3 aspect-auto h-48 w-full">
            <BarChart data={days} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap={range <= 14 ? '22%' : '12%'}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} interval={range <= 14 ? 0 : 'preserveEnd'} />
              <YAxis tickLine={false} axisLine={false} tickMargin={4} width={32} allowDecimals={false} />
              <Tooltip cursor={{ fill: 'hsl(var(--secondary))' }} content={<Tip />} />
              <Bar dataKey="value" fill="var(--color-value)" radius={[2, 2, 0, 0]} maxBarSize={20} />
            </BarChart>
          </ChartContainer>
        </>
      ) : tests.length === 0 ? (
        <div className="grid h-56 place-items-center text-center text-muted-foreground">
          <div>
            <LineChartIcon className="mx-auto h-8 w-8" />
            <p className="font-deck mt-2 text-[1.0625rem]">{t('Zrób pierwszy test, żeby zobaczyć postęp.')}</p>
          </div>
        </div>
      ) : (
        <>
          <p className="num text-[2.25rem]">
            {tests[tests.length - 1].value}
            <span className="ml-1.5 font-body text-sm font-medium text-muted-foreground">
              {t('ostatni test · cel {goal}', { goal: PUSHUP_GOAL })}
            </span>
          </p>
          <ChartContainer config={config} className="mt-3 aspect-auto h-48 w-full">
            <LineChart data={tests} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={4}
                width={32}
                allowDecimals={false}
                domain={[0, (max: number) => Math.max(PUSHUP_GOAL, max)]}
              />
              <ReferenceLine
                y={PUSHUP_GOAL}
                stroke="hsl(var(--muted-foreground))"
                strokeDasharray="4 4"
                label={{ value: t('Cel'), position: 'insideTopRight', fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
              />
              <Tooltip content={<Tip />} />
              <Line type="monotone" dataKey="value" stroke="var(--color-value)" strokeWidth={2.5} dot={{ r: 3.5, fill: 'var(--color-value)' }} activeDot={{ r: 5 }} />
            </LineChart>
          </ChartContainer>
        </>
      )}
    </section>
  );
}
