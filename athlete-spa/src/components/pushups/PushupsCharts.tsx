import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartContainer, type ChartConfig } from '@/components/ui/chart';
import { SegmentedControl } from '@/components/ui/segmented';
import { SectionHeader } from '@/components/ui/section';
import { ChartTooltipBox } from '@/components/ui/chart-tooltip';
import type { PushupSession } from '@/models/types';
import { PUSHUP_GOAL, dailyTotals, testHistory } from '@/lib/pushups/plan';
import { formatDate, pluralForm, t } from '@/i18n';
import { GRID, X_AXIS, Y_AXIS, MARGIN, BAR_CURSOR } from '@/components/ui/chart-axes';
import { NoData } from '@/components/ui/states';
import { weekdayLabel } from '@/lib/weekdays';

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
    <ChartTooltipBox>
      <p className="font-semibold first-letter:uppercase">{point.full}</p>
      <p className="mt-0.5 tabular-nums text-muted-foreground">
        {point.value} {pluralForm(point.value, 'pompka', 'pompki', 'pompek')}
      </p>
    </ChartTooltipBox>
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
        label: range <= 14 ? weekdayLabel(new Date(day.date)) : formatDate(day.date, 'd MMM'),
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
      <SectionHeader
        title={view === 'days' ? t('Pompki dziennie') : t('Wyniki testów')}
        action={
          <SegmentedControl
            size="sm"
            label={t('Wykres')}
            options={[
              { value: 'days', label: t('Dni') },
              { value: 'tests', label: t('Testy') },
            ]}
            value={view}
            onChange={setView}
          />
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
            <SegmentedControl
              size="sm"
              label={t('Zakres')}
              options={RANGES.map(value => ({ value, label: t('{days} dni', { days: value }) }))}
              value={range}
              onChange={setRange}
            />
          </div>
          <ChartContainer config={config} className="mt-3 aspect-auto h-48 w-full">
            <BarChart data={days} margin={MARGIN} barCategoryGap={range <= 14 ? '22%' : '12%'}>
              <CartesianGrid {...GRID} />
              <XAxis {...X_AXIS} dataKey="label" interval={range <= 14 ? 0 : 'preserveEnd'} />
              <YAxis {...Y_AXIS} allowDecimals={false} />
              <Tooltip cursor={BAR_CURSOR} content={<Tip />} />
              <Bar dataKey="value" fill="var(--color-value)" radius={[2, 2, 0, 0]} maxBarSize={20} />
            </BarChart>
          </ChartContainer>
        </>
      ) : tests.length === 0 ? (
        <NoData className="h-56" title={t('Zrób pierwszy test, żeby zobaczyć postęp.')} />
      ) : (
        <>
          <p className="num text-[2.25rem]">
            {tests[tests.length - 1].value}
            <span className="ml-1.5 font-body text-sm font-medium text-muted-foreground">
              {t('ostatni test · cel {goal}', { goal: PUSHUP_GOAL })}
            </span>
          </p>
          <ChartContainer config={config} className="mt-3 aspect-auto h-48 w-full">
            <LineChart data={tests} margin={MARGIN}>
              <CartesianGrid {...GRID} />
              <XAxis {...X_AXIS} dataKey="label" />
              <YAxis {...Y_AXIS}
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
