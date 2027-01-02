import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  differenceInCalendarDays,
  differenceInCalendarMonths,
  endOfWeek,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  addDays,
  addMonths,
  addWeeks,
  addYears,
} from 'date-fns';
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { Globe2 } from '@/components/icons';
import { ChartContainer, type ChartConfig } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { NoData } from '@/components/ui/states';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { formatDate, localeTag, pluralForm, t, tx } from '@/i18n';

/* ---------- Constants & colour identity ---------- */

/** Equatorial circumference of the Earth. */
export const EQUATOR_KM = 40_075;

/** Each activity keeps one colour everywhere in the summary. */
export const SUMMARY_COLORS = {
  running: 'hsl(var(--run))',
  strength: 'hsl(var(--strength))',
  // Neutral result colour: the orange of --primary reads as strength next to it.
  workouts: 'hsl(var(--volt))',
} as const;

/* ---------- Formatting ---------- */

export const fmtNumber = (value: number, maxFractionDigits = 0) =>
  value.toLocaleString(localeTag(), { maximumFractionDigits: maxFractionDigits, minimumFractionDigits: 0 });

/** Enough decimals that small-but-nonzero values don't collapse to 0. */
function fmtSmart(value: number): string {
  if (value === 0) return '0';
  if (value >= 10) return fmtNumber(value, 0);
  if (value >= 1) return fmtNumber(value, 1);
  if (value >= 0.1) return fmtNumber(value, 2);
  return fmtNumber(value, 3);
}

/* ---------- Count-up animation ---------- */

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Animates from the previously shown value to `target` with an ease-out curve. */
export function useCountUp(target: number, durationMs = 300): number {
  const [value, setValue] = useState(target);
  const fromRef = useRef(0);

  useEffect(() => {
    const from = fromRef.current;
    if (prefersReducedMotion() || from === target) {
      fromRef.current = target;
      setValue(target);
      return;
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / durationMs);
      const eased = 1 - (1 - progress) ** 3;
      const current = from + (target - from) * eased;
      fromRef.current = current;
      setValue(current);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, durationMs]);

  return value;
}

export function CountUp({ value, digits = 0 }: { value: number; digits?: number }) {
  const shown = useCountUp(value);
  return <>{fmtNumber(shown, digits)}</>;
}

/* ---------- Equator ---------- */

function EquatorGlobe({ fraction, className = 'h-28 w-28' }: { fraction: number; className?: string }) {
  const progress = Math.min(1, fraction);
  return (
    <svg viewBox="0 0 120 120" className={cn('shrink-0', className)} aria-hidden>
      <circle cx="60" cy="60" r="50" className="fill-secondary stroke-border" strokeWidth="1.5" />
      {/* meridians & parallels */}
      <ellipse cx="60" cy="60" rx="22" ry="50" fill="none" className="stroke-border" strokeWidth="1" />
      <ellipse cx="60" cy="60" rx="40" ry="50" fill="none" className="stroke-border" strokeWidth="1" />
      <ellipse cx="60" cy="34" rx="43" ry="9" fill="none" className="stroke-border" strokeWidth="1" />
      <ellipse cx="60" cy="86" rx="43" ry="9" fill="none" className="stroke-border" strokeWidth="1" />
      {/* equator track + distance covered */}
      <ellipse cx="60" cy="60" rx="50" ry="14" fill="none" className="stroke-foreground/15" strokeWidth="4" />
      <ellipse
        cx="60"
        cy="60"
        rx="50"
        ry="14"
        fill="none"
        stroke={SUMMARY_COLORS.running}
        strokeWidth="4"
        strokeLinecap={progress > 0 ? 'round' : 'butt'}
        pathLength={100}
        strokeDasharray={`${Math.max(progress * 100, progress > 0 ? 1.5 : 0)} 100`}
        transform="rotate(180 60 60)"
        className="transition-[stroke-dasharray] duration-300 ease-out"
      />
    </svg>
  );
}

export function EquatorCard({ km, isLoading }: { km: number; isLoading: boolean }) {
  const fraction = km / EQUATOR_KM;
  const laps = Math.floor(fraction * 100) / 100;

  // Fractions of a lap take the genitive singular in Polish ("1,25 okrążenia równika"), so they get their own text.
  const headline =
    fraction >= 1
      ? Number.isInteger(laps)
        ? `${fmtNumber(laps, 2)} ${pluralForm(laps, 'okrążenie równika', 'okrążenia równika', 'okrążeń równika')}`
        : t('{count} okrążenia równika', { count: fmtNumber(laps, 2) })
      : t('{percent}% długości równika', { percent: fmtSmart(fraction * 100) });

  return (
    <div className="flex items-center gap-4 rounded-2xl bg-card p-4">
      <EquatorGlobe fraction={fraction} />
      <div className="min-w-0">
        <p className="eyebrow">{t('Dookoła świata')}</p>
        {isLoading ? (
          <Skeleton className="mt-2 h-7 w-40" />
        ) : (
          <p className="mt-1.5 font-headline text-xl font-bold leading-tight tracking-tight">{headline}</p>
        )}
        <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
          <Globe2 className="h-3 w-3" />
          {fraction >= 1
            ? t('{km} km przy {total} km obwodu', { km: fmtNumber(km, 0), total: fmtNumber(EQUATOR_KM) })
            : t('zostało {km} km do pełnego okrążenia', { km: fmtNumber(Math.max(0, EQUATOR_KM - km), 0) })}
        </p>
      </div>
    </div>
  );
}

/* ---------- Comparison tiles ---------- */

/**
 * Half-width tile: a drawing, a number with its noun, what is still missing.
 * It takes three rows of the grid it stands in, so two tiles keep them level.
 */
export function ComparisonTile({ art, headline, note, isLoading }: { art: ReactNode; headline: ReactNode; note: ReactNode; isLoading: boolean }) {
  return (
    <div className="row-span-3 grid min-w-0 grid-cols-1 grid-rows-subgrid gap-y-0 rounded-2xl bg-card p-4">
      <div className="flex h-20 items-end">{art}</div>
      {isLoading ? (
        <Skeleton className="mt-3 h-12 w-24" />
      ) : (
        <p className="mt-3 text-sm font-semibold leading-snug">{headline}</p>
      )}
      {isLoading ? <Skeleton className="mt-1.5 h-4 w-full" /> : <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{note}</p>}
    </div>
  );
}

/** The number of a `ComparisonTile`, on its own line above the noun. */
export const ComparisonNumber = ({ children }: { children: ReactNode }) => <span className="num mb-1 block text-[2.25rem]">{children}</span>;

/** Distance run in the period, measured against the equator. */
export function EquatorTile({ km, isLoading }: { km: number; isLoading: boolean }) {
  const fraction = km / EQUATOR_KM;
  const laps = Math.floor(fraction * 100) / 100;
  const number = <ComparisonNumber>{fraction >= 1 ? fmtNumber(laps, 2) : `${fmtSmart(fraction * 100)}%`}</ComparisonNumber>;

  let headline: ReactNode;
  if (fraction < 1) headline = <>{number} {t('długości równika')}</>;
  else if (Number.isInteger(laps)) headline = <>{number} {pluralForm(laps, 'okrążenie równika', 'okrążenia równika', 'okrążeń równika')}</>;
  else headline = tx('{count} okrążenia równika', { count: number });

  return (
    <ComparisonTile
      isLoading={isLoading}
      art={<EquatorGlobe fraction={isLoading ? 0 : fraction} className="h-20 w-20" />}
      headline={headline}
      note={
        fraction >= 1
          ? t('{km} km przy {total} km obwodu', { km: fmtNumber(km, 0), total: fmtNumber(EQUATOR_KM) })
          : t('zostało {km} km do pełnego okrążenia', { km: fmtNumber(Math.max(0, EQUATOR_KM - km), 0) })
      }
    />
  );
}

/* ---------- Time split ---------- */

export function TimeSplit({
  strengthMinutes,
  runMinutes,
  formatMinutes,
}: {
  strengthMinutes: number;
  runMinutes: number;
  formatMinutes: (min: number) => string;
}) {
  const total = strengthMinutes + runMinutes;
  if (total <= 0) return null;
  const parts = [
    { label: t('Siłownia'), minutes: strengthMinutes, color: SUMMARY_COLORS.strength },
    { label: t('Bieganie'), minutes: runMinutes, color: SUMMARY_COLORS.running },
  ].filter(p => p.minutes > 0);

  return (
    <div className="rule pt-4">
      <div className="flex items-baseline justify-between gap-2">
        <p className="eyebrow">{t('Czas aktywności')}</p>
        <p className="num text-2xl">{formatMinutes(total)}</p>
      </div>
      <div className="mt-2.5 flex h-2 gap-0.5" aria-hidden>
        {parts.map(p => (
          <div
            key={p.label}
            className="h-full min-w-1 rounded-[2px] first:rounded-l-full last:rounded-r-full"
            style={{ flexGrow: p.minutes, flexBasis: 0, backgroundColor: p.color }}
          />
        ))}
      </div>
      <div className="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1">
        {parts.map(p => (
          <p key={p.label} className="flex items-center gap-1.5 text-xs">
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="font-semibold">{p.label}</span>
            <span className="tabular-nums text-muted-foreground">{formatMinutes(p.minutes)}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

/* ---------- Activity over time ---------- */

export interface ActivityEntry {
  date: Date;
  km: number;
  kg: number;
  /** 1 for every workout or run. */
  sessions: number;
}

type Granularity = 'day' | 'week' | 'month' | 'year';

const GRANULARITY = {
  day: {
    start: (d: Date) => startOfDay(d),
    next: (d: Date) => addDays(d, 1),
    tick: (d: Date) => formatDate(d, 'd MMM'),
    full: (d: Date) => formatDate(d, 'EEEE, d MMMM yyyy'),
    noun: t('dzień'),
  },
  week: {
    start: (d: Date) => startOfWeek(d, { weekStartsOn: 1 }),
    next: (d: Date) => addWeeks(d, 1),
    tick: (d: Date) => formatDate(d, 'd MMM'),
    full: (d: Date) =>
      `${formatDate(d, 'd MMM')} – ${formatDate(endOfWeek(d, { weekStartsOn: 1 }), 'd MMM yyyy')}`,
    noun: t('tydzień'),
  },
  month: {
    start: (d: Date) => startOfMonth(d),
    next: (d: Date) => addMonths(d, 1),
    // January carries the year so multi-year ranges stay unambiguous
    tick: (d: Date) => formatDate(d, d.getMonth() === 0 ? 'LLL yy' : 'LLL'),
    full: (d: Date) => formatDate(d, 'LLLL yyyy'),
    noun: t('miesiąc'),
  },
  year: {
    start: (d: Date) => startOfYear(d),
    next: (d: Date) => addYears(d, 1),
    tick: (d: Date) => format(d, 'yyyy'),
    full: (d: Date) => format(d, 'yyyy'),
    noun: t('rok'),
  },
} satisfies Record<Granularity, unknown>;

function pickGranularity(from: Date, to: Date): Granularity {
  if (differenceInCalendarDays(to, from) <= 31) return 'day';
  if (differenceInCalendarDays(to, from) <= 182) return 'week';
  if (differenceInCalendarMonths(to, from) <= 36) return 'month';
  return 'year';
}

const METRICS = {
  sessions: { label: t('Treningi'), unit: '', color: SUMMARY_COLORS.workouts, digits: 0 },
  km: { label: t('Kilometry'), unit: 'km', color: SUMMARY_COLORS.running, digits: 1 },
  tons: { label: t('Objętość'), unit: 't', color: SUMMARY_COLORS.strength, digits: 1 },
} as const;

type MetricId = keyof typeof METRICS;

const METRIC_IDS = Object.keys(METRICS) as MetricId[];

/** "12,4 km", "3 treningi" */
const metricText = (metric: MetricId, value: number) =>
  `${fmtNumber(value, METRICS[metric].digits)} ${METRICS[metric].unit || pluralForm(value, 'trening', 'treningi', 'treningów')}`;

interface Bucket {
  key: number;
  tick: string;
  full: string;
  km: number;
  tons: number;
  sessions: number;
}

function TrendTooltip({ active, payload, metric }: { active?: boolean; payload?: { payload: Bucket }[]; metric: MetricId }) {
  const bucket = payload?.[0]?.payload;
  if (!active || !bucket) return null;
  const m = METRICS[metric];
  return (
    <div className="rounded-xl border border-border/60 bg-background px-3 py-2 text-xs">
      <p className="font-semibold first-letter:uppercase">{bucket.full}</p>
      <p className="mt-1 flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: m.color }} />
        <span className="tabular-nums">{metricText(metric, bucket[metric])}</span>
      </p>
    </div>
  );
}

/**
 * The three headline numbers of the period and a chart of the chosen one: a
 * tap on a number draws it over time.
 */
export function ActivityOverview({
  entries,
  totals,
  hints,
  from,
  to,
  isLoading,
}: {
  entries: ActivityEntry[];
  totals: Record<MetricId, number>;
  /** Small line under each number. */
  hints: Record<MetricId, string>;
  /** `null` = since the first recorded activity. */
  from: Date | null;
  to: Date;
  isLoading: boolean;
}) {
  const [picked, setPicked] = useState<MetricId | null>(null);
  // Until the athlete picks one: the metric that says most about this period.
  // While another period loads the previous choice stays, so the marker doesn't jump there and back.
  const suggested = useRef<MetricId>('km');
  if (!isLoading) suggested.current = totals.km > 0 ? 'km' : totals.tons > 0 ? 'tons' : 'sessions';
  const metric = picked ?? suggested.current;

  const { buckets, granularity } = useMemo(() => {
    const start = from ?? entries.reduce<Date | null>((min, e) => (!min || e.date < min ? e.date : min), null) ?? to;
    const granularity = pickGranularity(start, to);
    const g = GRANULARITY[granularity];

    const buckets: Bucket[] = [];
    const index = new Map<number, Bucket>();
    for (let d = g.start(start); d <= to; d = g.next(d)) {
      const bucket = { key: d.getTime(), tick: g.tick(d), full: g.full(d), km: 0, tons: 0, sessions: 0 };
      buckets.push(bucket);
      index.set(bucket.key, bucket);
    }
    for (const e of entries) {
      const bucket = index.get(g.start(e.date).getTime());
      if (!bucket) continue;
      bucket.km += e.km;
      bucket.tons += e.kg / 1000;
      bucket.sessions += e.sessions;
    }
    return { buckets, granularity };
  }, [entries, from, to]);

  const m = METRICS[metric];
  const config = { [metric]: { label: m.label, color: m.color } } satisfies ChartConfig;
  const best = buckets.reduce<Bucket | null>((top, b) => (b[metric] > (top?.[metric] ?? 0) ? b : top), null);

  return (
    <div>
      <div role="group" aria-label={t('Miara na wykresie')} className="grid grid-cols-3 divide-x divide-border border-y border-border">
        {METRIC_IDS.map(id => {
          const { label, unit, color, digits } = METRICS[id];
          const active = id === metric;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={active}
              onClick={() => {
                haptic('tap');
                setPicked(id);
              }}
              className="row-tap relative flex min-w-0 flex-col px-3 py-3.5 text-left first:pl-0 last:pr-0 max-[359px]:px-2"
            >
              {active && <span aria-hidden className="absolute inset-x-0 -top-px h-[3px]" style={{ backgroundColor: color }} />}
              <span className={cn('eyebrow stat-label', active && 'text-foreground')}>{label}</span>
              {isLoading ? (
                <Skeleton className="mt-2 h-9 w-16" />
              ) : (
                <span className={cn('num mt-2 text-[2.25rem] max-[389px]:text-[1.875rem] max-[359px]:text-[1.625rem]', !active && 'text-foreground/70')}>
                  <CountUp value={totals[id]} digits={totals[id] >= 1000 ? 0 : digits} />
                  {unit && <span className="ml-1 inline-block font-body text-xs font-semibold text-muted-foreground">{unit}</span>}
                </span>
              )}
              {isLoading ? <Skeleton className="mt-1.5 h-4 w-14" /> : <span className="mt-1.5 text-xs leading-snug text-muted-foreground">{hints[id]}</span>}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs">
        <p className="font-semibold">{t('{metric} na {period}', { metric: m.label, period: GRANULARITY[granularity].noun })}</p>
        {!isLoading && best && buckets.length > 1 && (
          <p className="tabular-nums text-muted-foreground">{t('najwięcej {value}, {date}', { value: metricText(metric, best[metric]), date: best.tick })}</p>
        )}
      </div>

      {isLoading ? (
        <Skeleton className="mt-3 h-40 w-full rounded-2xl" />
      ) : !best ? (
        <NoData className="mt-3 h-40" />
      ) : (
        <ChartContainer config={config} className="mt-3 aspect-auto h-40 w-full">
          <BarChart data={buckets} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} barCategoryGap="18%">
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.6} />
            <XAxis dataKey="tick" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
            <YAxis
              orientation="right"
              tickLine={false}
              axisLine={false}
              tickMargin={4}
              tickCount={4}
              width={40}
              allowDecimals={metric !== 'sessions'}
              tickFormatter={v => fmtNumber(Number(v), 1)}
            />
            <Tooltip cursor={{ fill: 'hsl(var(--muted))', opacity: 0.6 }} content={<TrendTooltip metric={metric} />} />
            <Bar dataKey={metric} fill={m.color} radius={[3, 3, 0, 0]} maxBarSize={28} animationDuration={300} animationEasing="ease-out" />
          </BarChart>
        </ChartContainer>
      )}
    </div>
  );
}
