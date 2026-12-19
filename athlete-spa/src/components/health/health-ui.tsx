import type { ReactNode } from 'react';
import { SectionHeader } from '@/components/ui/section';
import { formatKm } from '@/components/running/running-format';
import { shiftDateKey } from '@/hooks/useHealth';
import { cn } from '@/lib/utils';
import { formatDate, formatNumber, t } from '@/i18n';
import type { HealthDay, HealthSource } from '@/models/types';
import { SourceLabel } from './SourceLabel';

/* ---------- Values ---------- */

/** Stands in for a metric that was not measured. A measured zero is printed as 0. */
export const NO_VALUE = '—';

/** Whole number in the active language's notation: steps, kcal, bpm. */
export const formatCount = (value: number) => formatNumber(Math.round(value));

/** Metres as kilometres, with the precision a walk needs: `0,85`, `6,42`, `12,3`. */
export function formatDistanceKm(meters: number): string {
  const km = meters / 1000;
  return formatKm(km, km < 10 ? 2 : 1);
}

export function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/**
 * The calorie figure a set of days is shown with: the total burn where the
 * source reports it, else the active part. One field for the whole set, so a
 * chart never mixes a 2400 kcal total with a 500 kcal active day.
 */
export function kcalField(days: HealthDay[]): 'totalKcal' | 'activeKcal' {
  return days.some(day => day.totalKcal) || !days.some(day => day.activeKcal) ? 'totalKcal' : 'activeKcal';
}

/* ---------- Days ---------- */

/** Local midnight of a `YYYY-MM-DD` key. `new Date(key)` would be UTC and can land on the day before. */
export function dateFromKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** Every civil day of `[from, to]`, oldest first. */
export function dayKeys(from: string, to: string): string[] {
  const keys: string[] = [];
  for (let key = from; key <= to && keys.length < 366; key = shiftDateKey(key, 1)) keys.push(key);
  return keys;
}

/** One entry per day of `[from, to]`; a day the API has no row for comes back empty, so charts keep their gaps. */
export function fillDays(rows: HealthDay[] | undefined, from: string, to: string): HealthDay[] {
  const byDate = new Map((rows ?? []).map(row => [row.date, row]));
  return dayKeys(from, to).map(key => byDate.get(key) ?? { date: key });
}

/* ---------- Charts ---------- */

/** One day on a chart. `value` is `null` on a day without data, which draws nothing. */
export interface ChartPoint {
  key: string;
  full: string;
  value: number | null;
}

export function chartPoint(key: string, value: number | undefined): ChartPoint {
  return { key, full: formatDate(dateFromKey(key), 'EEEE, d MMMM'), value: value ?? null };
}

/**
 * Share of a day's slot left empty between daily bars. A week gets air around
 * each bar; three months need nearly the whole slot to stay visible on a phone.
 */
export function barGap(rangeDays: number): string {
  if (rangeDays <= 7) return '24%';
  return rangeDays <= 31 ? '20%' : '12%';
}

/** Axis label of a day: the weekday in a week-long chart, the date in longer ones. */
export function dayTick(key: string, rangeDays: number): string {
  return formatDate(dateFromKey(key), rangeDays <= 7 ? 'EEEEEE' : 'd MMM');
}

interface ChartTipProps {
  active?: boolean;
  payload?: { payload: ChartPoint }[];
  format: (value: number) => string;
}

/** Tooltip shared by the health charts: the day and its value. */
export function ChartTip({ active, payload, format }: ChartTipProps) {
  const point = payload?.[0]?.payload;
  if (!active || !point || point.value === null) return null;
  return (
    // Same box as `ChartTooltipContent`, so these read like every other chart in the app.
    <div className="rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
      <p className="font-semibold first-letter:uppercase">{point.full}</p>
      <p className="mt-0.5 tabular-nums text-muted-foreground">{format(point.value)}</p>
    </div>
  );
}

/* ---------- Card pieces ---------- */

/** `7 h 32 min` as a tall number with small units (same rules as `formatHours`). */
export function DurationNumber({ minutes, className }: { minutes: number; className?: string }) {
  const total = Math.round(minutes);
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const unit = 'ml-1 font-body text-[0.45em] font-semibold text-muted-foreground';
  return (
    <span className={cn('font-display font-bold leading-none tabular-nums', className)}>
      {hours > 0 && (
        <>
          {hours}
          <span className={unit}>h</span>
        </>
      )}
      {(rest > 0 || hours === 0) && (
        <>
          {hours > 0 && ' '}
          {rest}
          <span className={unit}>min</span>
        </>
      )}
    </span>
  );
}

interface HealthSectionProps {
  title: string;
  /** Way into the full screen, at the right of the heading. */
  href?: string;
  linkLabel?: string;
  /** Sources of the values in the card, for the line under it. */
  sources?: ReadonlyArray<HealthSource | null | undefined>;
  children: ReactNode;
}

/** A titled block of the health screen with its source line underneath. */
export function HealthSection({ title, href, linkLabel, sources, children }: HealthSectionProps) {
  return (
    <section>
      <SectionHeader title={title} href={href} linkLabel={linkLabel} />
      {children}
      {sources && <SourceLabel sources={sources} className="mt-1.5 px-1" />}
    </section>
  );
}

/** The request behind a card: enough for a skeleton, a retry, or a dimmed previous range. */
export interface ReadState {
  isLoading: boolean;
  error?: unknown;
  retry: () => void;
}

/** Compact inline message for a failed request. */
export function LoadError({ onRetry, className }: { onRetry: () => void; className?: string }) {
  return (
    <div role="alert" className={cn('flex items-center justify-between gap-3 text-sm', className)}>
      <span className="min-w-0 text-muted-foreground">{t('Nie udało się pobrać danych.')}</span>
      <button type="button" onClick={onRetry} className="press -my-2 shrink-0 py-2 font-semibold text-primary active:opacity-70">
        {t('Spróbuj ponownie')}
      </button>
    </div>
  );
}

export function NoData({ className }: { className?: string }) {
  return <p className={cn('py-6 text-center text-sm text-muted-foreground', className)}>{t('Brak danych w tym okresie')}</p>;
}

interface CardBodyProps {
  state: ReadState;
  /** Nothing to draw for the chosen range. */
  isEmpty: boolean;
  skeleton: ReactNode;
  children: ReactNode;
}

/**
 * What a card shows for the state of its request. Data already on screen stays
 * there — dimmed while another range loads, with the error above it when a
 * refresh failed — so switching ranges does not flash a skeleton.
 */
export function CardBody({ state, isEmpty, skeleton, children }: CardBodyProps) {
  if (isEmpty) {
    if (state.error) return <LoadError onRetry={state.retry} />;
    if (state.isLoading) return <>{skeleton}</>;
    return <NoData />;
  }
  return (
    <>
      {Boolean(state.error) && <LoadError onRetry={state.retry} className="mb-3" />}
      <div className={cn('transition-opacity', state.isLoading && 'opacity-60')}>{children}</div>
    </>
  );
}
