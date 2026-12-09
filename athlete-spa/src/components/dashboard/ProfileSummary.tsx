import { useMemo, useState, type ReactNode } from 'react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { Activity, CalendarDays, CalendarRange, ChevronDown, Dumbbell, Flame, Footprints, Layers, Medal, Mountain, Repeat, Scale, Timer, Trophy, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { presetRange, rangeLabel, SummaryRangeDialog, type RangePreset, type SummaryRange } from '@/components/dashboard/SummaryRangeDialog';
import {
  ActivityTrend,
  CountUp,
  EQUATOR_KM,
  EquatorCard,
  SUMMARY_COLORS,
  T55_TONS,
  TankCard,
  TimeSplit,
  fmtNumber,
  type ActivityEntry,
} from '@/components/dashboard/summary-visuals';
import { RUN_LIST_OMIT, useCollection, useUser } from '@/lib/db-hooks';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import { formatDecimal, plural, pluralForm, t } from '@/i18n';
import type { BodyMeasurement, PersonalRecord, RunningSession, StravaActivity, WorkoutLog } from '@/lib/types';

/* ---------- Formatting helpers ---------- */

function fmtDuration(totalMinutes: number): { value: string; unit: string } {
  const minutes = Math.round(totalMinutes);
  if (minutes < 60) return { value: String(minutes), unit: 'min' };
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return { value: m > 0 ? `${h} h ${m}` : String(h), unit: m > 0 ? 'min' : 'h' };
}

const fmtDurationText = (minutes: number) => {
  const d = fmtDuration(minutes);
  return `${d.value} ${d.unit}`;
};

function fmtPace(minPerKm: number): string {
  if (!Number.isFinite(minPerKm) || minPerKm <= 0) return '–';
  const totalSeconds = Math.round(minPerKm * 60);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

/** Short ratio for the hero notes; tiny-but-nonzero values don't round down to 0. */
function fmtRatio(value: number): string {
  if (value > 0 && value < 0.01) return `< ${formatDecimal(0.01, 2)}`;
  return fmtNumber(value, value < 1 ? 2 : 1);
}

const dayKey = (date: string | Date) => format(new Date(date), 'yyyy-MM-dd');

/** Longest run of consecutive calendar days present in `keys` (yyyy-MM-dd). */
function longestStreak(keys: Set<string>): number {
  const sorted = [...keys].sort();
  let best = 0;
  let current = 0;
  let prev: Date | null = null;
  for (const key of sorted) {
    const d = parseISO(key);
    current = prev && differenceInCalendarDays(d, prev) === 1 ? current + 1 : 1;
    best = Math.max(best, current);
    prev = d;
  }
  return best;
}

/* ---------- UI pieces ---------- */

/** Headline number of the period; the `lead` one is the tall tile of the bento. */
const HeroStat = ({
  label,
  icon: Icon,
  color,
  value,
  digits = 0,
  unit,
  note,
  isLoading,
  lead,
}: {
  label: string;
  icon: LucideIcon;
  color: string;
  value: number;
  digits?: number;
  unit?: string;
  note?: string;
  isLoading: boolean;
  lead?: boolean;
}) => (
  <div className={cn('flex min-w-0 flex-col rounded-2xl border border-border/50 bg-card p-4 shadow-[inset_0_1px_0_0_hsl(0_0%_100%/0.04)]', lead && 'row-span-2 justify-between')}>
    <p className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
      <span
        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg"
        style={{ backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)`, color }}
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="truncate">{label}</span>
    </p>
    <div className={lead ? undefined : 'mt-3'}>
      {isLoading ? (
        <Skeleton className={cn('w-20', lead ? 'h-16' : 'h-9')} />
      ) : (
        <p className={cn('num truncate', lead ? 'text-[4.5rem]' : 'text-[2.1rem]')} style={lead ? { color } : undefined}>
          <CountUp value={value} digits={digits} />
          {unit && <span className="ml-1 text-sm font-bold text-muted-foreground">{unit}</span>}
        </p>
      )}
      {note && !isLoading && <p className="mt-1.5 truncate text-[11px] font-medium text-muted-foreground">{note}</p>}
    </div>
  </div>
);

/** One number inside a stat group card. */
const StatCell = ({
  label,
  icon: Icon,
  accent,
  value,
  unit,
  hint,
  isLoading,
  className,
}: {
  label: string;
  icon: LucideIcon;
  accent: string;
  value: string | number;
  unit?: string;
  hint?: ReactNode;
  isLoading: boolean;
  className?: string;
}) => (
  <div className={cn('min-w-0', className)}>
    <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: accent }} />
      <span className="truncate">{label}</span>
    </p>
    {isLoading ? (
      <Skeleton className="mt-1.5 h-7 w-16" />
    ) : (
      <p className="mt-1 truncate font-display text-[1.6rem] font-bold leading-none tabular-nums">
        {value}
        {unit && <span className="ml-1 text-sm font-semibold text-muted-foreground">{unit}</span>}
      </p>
    )}
    {hint && <p className="mt-1 truncate text-[11px] text-muted-foreground">{hint}</p>}
  </div>
);

type DetailTab = 'running' | 'strength' | 'form';

const DETAIL_TABS: { key: DetailTab; label: string; color: string }[] = [
  { key: 'running', label: t('Bieganie'), color: SUMMARY_COLORS.running },
  { key: 'strength', label: t('Siłownia'), color: SUMMARY_COLORS.strength },
  { key: 'form', label: t('Forma'), color: SUMMARY_COLORS.workouts },
];

/** Detailed numbers, one discipline at a time, so the page stays short. */
const StatTabs = ({
  active,
  onChange,
  children,
}: {
  active: DetailTab;
  onChange: (tab: DetailTab) => void;
  children: ReactNode;
}) => (
  <section className="rounded-2xl border border-border/50 bg-card p-4 shadow-[inset_0_1px_0_0_hsl(0_0%_100%/0.04)]">
    <div role="tablist" aria-label={t('Szczegóły')} className="grid grid-cols-3 gap-1 rounded-full bg-secondary p-1">
      {DETAIL_TABS.map(tab => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={active === tab.key}
          onClick={() => {
            haptic('tap');
            onChange(tab.key);
          }}
          className={cn(
            'flex h-8 items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition-colors',
            active === tab.key ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'
          )}
        >
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: tab.color }} />
          {tab.label}
        </button>
      ))}
    </div>
    <div key={active} role="tabpanel" className="mt-4 grid animate-fade-in grid-cols-2 gap-x-4 gap-y-4">
      {children}
    </div>
  </section>
);

/* ---------- Range memory ---------- */

const RANGE_KEY = 'athlete-spa:summary-range';
const DEFAULT_PRESET: Exclude<RangePreset, 'custom'> = 'month';
const STORED_PRESETS: Exclude<RangePreset, 'custom'>[] = ['7d', '30d', 'month', 'year', 'all'];

/** The preset picked last time, so the profile opens on the period this athlete cares about. */
function initialRange(): SummaryRange {
  try {
    const stored = localStorage.getItem(RANGE_KEY) as Exclude<RangePreset, 'custom'> | null;
    if (stored && STORED_PRESETS.includes(stored)) return presetRange(stored);
  } catch {
    // Storage unavailable — fall back to the default period.
  }
  return presetRange(DEFAULT_PRESET);
}

function rememberRange(range: SummaryRange) {
  try {
    // A custom range goes stale quickly, so only presets are kept.
    if (range.preset === 'custom') localStorage.removeItem(RANGE_KEY);
    else localStorage.setItem(RANGE_KEY, range.preset);
  } catch {
    // Storage unavailable — the choice just won't survive a reload.
  }
}

/* ---------- Main component ---------- */

/**
 * "Profile card" style summary of the athlete's activity in a chosen date range:
 * running distance, lifted tonnage, workout count and supporting stats.
 * The period is remembered, so the profile opens on the one this athlete
 * cares about.
 */
export function ProfileSummary() {
  const { user } = useUser();

  const [range, setRangeState] = useState<SummaryRange>(initialRange);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<DetailTab>('running');
  const setRange = (next: SummaryRange) => {
    setRangeState(next);
    rememberRange(next);
  };

  const dateFilter = useMemo(
    () => ({ ...(range.from && { $gte: range.from.toISOString() }), $lte: range.to.toISOString() }),
    [range]
  );

  const { data: workoutLogs, isLoading: workoutsLoading } = useCollection<WorkoutLog>(
    user ? 'workoutLogs' : null,
    { athleteId: user?.uid, status: 'completed', endTime: dateFilter },
    { sort: { endTime: -1 } }
  );

  const { data: runningSessions, isLoading: runningLoading } = useCollection<RunningSession>(
    user ? 'runningSessions' : null,
    { ownerId: user?.uid, date: dateFilter },
    { omit: RUN_LIST_OMIT }
  );

  const { data: stravaActivities, isLoading: stravaLoading } = useCollection<StravaActivity>(
    user ? 'stravaActivities' : null,
    { ownerId: user?.uid, date: dateFilter }
  );

  const { data: personalRecords, isLoading: recordsLoading } = useCollection<PersonalRecord>(
    user ? 'personalRecords' : null,
    { athleteId: user?.uid, achievedAt: dateFilter }
  );

  const { data: measurements, isLoading: measurementsLoading } = useCollection<BodyMeasurement>(
    user ? 'bodyMeasurements' : null,
    { ownerId: user?.uid, date: dateFilter },
    { sort: { date: 1 } }
  );

  const isLoading = workoutsLoading || runningLoading || stravaLoading;

  const summary = useMemo(() => {
    const workouts = workoutLogs ?? [];
    const activeDays = new Set<string>();
    const entries: ActivityEntry[] = [];

    // Strength
    let volumeKg = 0;
    let sets = 0;
    let reps = 0;
    let workoutMinutes = 0;
    const exerciseStats = new Map<string, { name: string; volume: number; sets: number }>();

    for (const w of workouts) {
      if (w.endTime) activeDays.add(dayKey(w.endTime));
      workoutMinutes +=
        w.duration ??
        (w.startTime && w.endTime ? Math.max(0, (new Date(w.endTime).getTime() - new Date(w.startTime).getTime()) / 60000) : 0);

      let workoutKg = 0;
      for (const ex of w.exercises ?? []) {
        const name = ex.exercise?.name || t('Ćwiczenie');
        const key = ex.exercise?.id || name;
        const entry = exerciseStats.get(key) ?? { name, volume: 0, sets: 0 };

        for (const set of ex.sets ?? []) {
          const performed = set.completed || (set.reps ?? 0) > 0 || (set.duration ?? 0) > 0;
          if (!performed) continue;
          sets++;
          entry.sets++;
          reps += set.reps || 0;
          if (ex.exercise?.type === 'weight' && set.weightUnit !== 'rpe') {
            const v = (set.reps || 0) * (set.weight || 0);
            workoutKg += v;
            entry.volume += v;
          }
        }
        exerciseStats.set(key, entry);
      }
      volumeKg += workoutKg;
      if (w.endTime) entries.push({ date: new Date(w.endTime), km: 0, kg: workoutKg, sessions: 1 });
    }

    const topExercise = [...exerciseStats.values()].sort((a, b) => b.volume - a.volume || b.sets - a.sets)[0];

    // Running (in-app sessions + Strava imports)
    const runs: { km: number; minutes: number }[] = [];
    let elevation = 0;
    for (const r of runningSessions ?? []) {
      activeDays.add(dayKey(r.date));
      runs.push({ km: r.distance || 0, minutes: r.duration || 0 });
      entries.push({ date: new Date(r.date), km: r.distance || 0, kg: 0, sessions: 1 });
    }
    for (const a of stravaActivities ?? []) {
      activeDays.add(dayKey(a.date));
      runs.push({ km: (a.distance || 0) / 1000, minutes: (a.movingTime || 0) / 60 });
      entries.push({ date: new Date(a.date), km: (a.distance || 0) / 1000, kg: 0, sessions: 1 });
      elevation += a.totalElevationGain || 0;
    }
    const runKm = runs.reduce((acc, r) => acc + r.km, 0);
    const runMinutes = runs.reduce((acc, r) => acc + r.minutes, 0);
    const longestRunKm = runs.reduce((acc, r) => Math.max(acc, r.km), 0);

    // Body weight change across the range
    const weighed = (measurements ?? []).filter(m => m.weight > 0);
    const weightChange = weighed.length >= 2 ? weighed[weighed.length - 1].weight - weighed[0].weight : null;

    return {
      entries,
      workoutCount: workouts.length,
      tons: volumeKg / 1000,
      sets,
      reps,
      workoutMinutes,
      topExercise: topExercise && topExercise.sets > 0 ? topExercise : null,
      runCount: runs.length,
      runKm,
      runMinutes,
      longestRunKm,
      avgPace: runKm > 0 ? runMinutes / runKm : 0,
      elevation,
      activeDays: activeDays.size,
      bestStreak: longestStreak(activeDays),
      weightChange,
    };
  }, [workoutLogs, runningSessions, stravaActivities, measurements]);

  const strengthTime = fmtDuration(summary.workoutMinutes);
  const runTime = fmtDuration(summary.runMinutes);
  const isEmpty = !isLoading && summary.workoutCount === 0 && summary.runCount === 0;

  const equatorPct = (summary.runKm / EQUATOR_KM) * 100;
  const tanks = summary.tons / T55_TONS;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-headline text-lg font-bold tracking-tight">{t('Podsumowanie')}</h2>
        <button
          type="button"
          onClick={() => setDialogOpen(true)}
          aria-label={t('Zakres podsumowania: {range}. Zmień', { range: rangeLabel(range) })}
          className="pressable inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-secondary pl-3 pr-2.5 text-xs font-semibold"
        >
          <CalendarRange className="h-3.5 w-3.5 text-primary" />
          {rangeLabel(range)}
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        </button>
      </div>

      {/* Headline numbers */}
      <section className="grid grid-cols-2 grid-rows-2 gap-2.5">
        <HeroStat
          lead
          label={t('Treningi')}
          icon={Activity}
          color="hsl(var(--volt))"
          value={summary.workoutCount + summary.runCount}
          note={plural(summary.activeDays, 'aktywny dzień', 'aktywne dni', 'aktywnych dni')}
          isLoading={isLoading}
        />
        <HeroStat
          label={t('Kilometry')}
          icon={Footprints}
          color={SUMMARY_COLORS.running}
          value={summary.runKm}
          digits={1}
          unit="km"
          note={equatorPct >= 100 ? t('{count}× równik', { count: fmtNumber(equatorPct / 100, 2) }) : t('{percent}% równika', { percent: fmtRatio(equatorPct) })}
          isLoading={isLoading}
        />
        <HeroStat
          label={t('Tony')}
          icon={Dumbbell}
          color={SUMMARY_COLORS.strength}
          value={summary.tons}
          digits={1}
          unit="t"
          note={`${fmtRatio(tanks)} × T-55`}
          isLoading={isLoading}
        />
      </section>

      {isEmpty ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/50 p-6 text-center">
          <span className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary">
            <Activity className="h-6 w-6" />
          </span>
          <p className="text-sm text-muted-foreground">{t('Brak aktywności w wybranym okresie.')}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setDialogOpen(true)}>
            {t('Zmień zakres')}
          </Button>
        </div>
      ) : (
        <>
          <ActivityTrend entries={summary.entries} from={range.from} to={range.to} isLoading={isLoading} />

          <TimeSplit strengthMinutes={summary.workoutMinutes} runMinutes={summary.runMinutes} formatMinutes={fmtDurationText} />

          {/* Fun comparisons */}
          <EquatorCard km={summary.runKm} isLoading={isLoading} />
          <TankCard tons={summary.tons} isLoading={isLoading} />

          {/* Detailed stats */}
          <StatTabs active={detailTab} onChange={setDetailTab}>
            {detailTab === 'running' && (
              <>
            <StatCell label={t('Biegi')} icon={Footprints} accent={SUMMARY_COLORS.running} value={summary.runCount} hint={t('{time} w biegu', { time: `${runTime.value} ${runTime.unit}` })} isLoading={isLoading} />
            <StatCell label={t('Śr. tempo')} icon={Timer} accent={SUMMARY_COLORS.running} value={fmtPace(summary.avgPace)} unit="/km" isLoading={isLoading} />
            <StatCell label={t('Najdłuższy bieg')} icon={Flame} accent={SUMMARY_COLORS.running} value={fmtNumber(summary.longestRunKm, 2)} unit="km" isLoading={isLoading} />
            <StatCell label={t('Przewyższenie')} icon={Mountain} accent={SUMMARY_COLORS.running} value={fmtNumber(summary.elevation)} unit="m" hint={t('ze Stravy')} isLoading={isLoading} />
              </>
            )}
            {detailTab === 'strength' && (
              <>
            <StatCell label={t('Serie')} icon={Layers} accent={SUMMARY_COLORS.strength} value={fmtNumber(summary.sets)} hint={`${fmtNumber(summary.reps)} ${pluralForm(summary.reps, 'powtórzenie', 'powtórzenia', 'powtórzeń')}`} isLoading={isLoading} />
            <StatCell label={t('Czas na siłowni')} icon={Dumbbell} accent={SUMMARY_COLORS.strength} value={strengthTime.value} unit={strengthTime.unit} hint={plural(summary.workoutCount, 'trening', 'treningi', 'treningów')} isLoading={isLoading} />
            <div className="tile-gradient col-span-2 flex items-center gap-3 rounded-xl border border-border/40 bg-secondary/60 p-3">
              <span
                className="grid h-9 w-9 shrink-0 place-items-center rounded-lg"
                style={{ backgroundColor: `color-mix(in srgb, ${SUMMARY_COLORS.strength} 16%, transparent)`, color: SUMMARY_COLORS.strength }}
              >
                <Medal className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-muted-foreground">{t('Ulubione ćwiczenie')}</p>
                {isLoading ? (
                  <Skeleton className="mt-1 h-5 w-32" />
                ) : summary.topExercise ? (
                  <p className="truncate font-headline text-base font-bold tracking-tight">{summary.topExercise.name}</p>
                ) : (
                  <p className="text-sm text-muted-foreground">{t('Brak treningów siłowych')}</p>
                )}
              </div>
              {!isLoading && summary.topExercise && (
                <p className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
                  <Repeat className="h-3 w-3" />
                  {plural(summary.topExercise.sets, 'seria', 'serie', 'serii')}
                  {summary.topExercise.volume > 0 && ` · ${fmtNumber(summary.topExercise.volume / 1000, 1)} t`}
                </p>
              )}
            </div>
              </>
            )}
            {detailTab === 'form' && (
              <>
            <StatCell
              label={t('Aktywne dni')}
              icon={CalendarDays}
              accent={SUMMARY_COLORS.workouts}
              value={summary.activeDays}
              hint={t('najdłuższa seria: {days}', { days: plural(summary.bestStreak, 'dzień', 'dni', 'dni') })}
              isLoading={isLoading}
            />
            <StatCell
              label={t('Nowe rekordy')}
              icon={Trophy}
              accent={SUMMARY_COLORS.workouts}
              value={personalRecords?.length ?? 0}
              hint={t('rekordy osobiste')}
              isLoading={recordsLoading}
            />
            <StatCell
              label={t('Zmiana wagi')}
              icon={Scale}
              accent={SUMMARY_COLORS.workouts}
              className="col-span-2"
              value={summary.weightChange === null ? '–' : `${summary.weightChange > 0 ? '+' : ''}${fmtNumber(summary.weightChange, 1)}`}
              unit={summary.weightChange === null ? undefined : 'kg'}
              hint={summary.weightChange === null ? t('za mało pomiarów') : t('pierwszy → ostatni pomiar')}
              isLoading={measurementsLoading}
            />
              </>
            )}
          </StatTabs>
        </>
      )}

      <SummaryRangeDialog open={dialogOpen} onOpenChange={setDialogOpen} value={range} onApply={setRange} />
    </div>
  );
}
