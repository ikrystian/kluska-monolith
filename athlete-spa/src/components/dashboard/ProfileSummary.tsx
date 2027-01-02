import { useMemo, useState, type ReactNode } from 'react';
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { Activity, CalendarRange } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { presetRange, rangeDates, rangeLabel, SummaryRangeDialog, type RangePreset, type SummaryRange } from '@/components/dashboard/SummaryRangeDialog';
import {
  ActivityOverview,
  EquatorTile,
  SUMMARY_COLORS,
  TimeSplit,
  fmtNumber,
  type ActivityEntry,
} from '@/components/dashboard/summary-visuals';
import { TankTile } from '@/components/dashboard/TankTile';
import { SegmentedControl } from '@/components/ui/segmented';
import { EmptyState, SectionAction, SectionHeader } from '@/components/ui/section';
import { RUN_LIST_OMIT, useCollection, useUser } from '@/lib/db-hooks';
import { haptic } from '@/lib/haptics';
import { plural, t } from '@/i18n';
import type { BodyMeasurement, PersonalRecord, RunningSession, StravaActivity, WorkoutLog } from '@/lib/types';
import { LoadError } from '@/components/ui/states';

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

type DetailTab = 'running' | 'strength' | 'form';

const DETAIL_TABS: { key: DetailTab; label: string; color?: string }[] = [
  { key: 'running', label: t('Bieganie'), color: SUMMARY_COLORS.running },
  { key: 'strength', label: t('Siłownia'), color: SUMMARY_COLORS.strength },
  { key: 'form', label: t('Forma') },
];

/** One line of the details: what it is on the left, the number on the right. */
function DetailRow({ label, hint, value, unit, isLoading }: { label: string; hint?: string; value: ReactNode; unit?: string; isLoading: boolean }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 border-b border-border py-2.5 last:border-b-0">
      <dt className="min-w-0 text-sm font-semibold">
        {label}
        {hint && !isLoading && <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{hint}</span>}
      </dt>
      <dd className="min-w-0 max-w-[60%] shrink-0 text-right">
        {isLoading ? (
          <Skeleton className="h-6 w-16" />
        ) : typeof value === 'string' || typeof value === 'number' ? (
          <span className="num whitespace-nowrap text-[1.625rem]">
            {value}
            {unit && <span className="ml-1 font-body text-xs font-semibold text-muted-foreground">{unit}</span>}
          </span>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

/* ---------- Range memory ---------- */

const RANGE_KEY = 'athlete-spa:summary-range';
const DEFAULT_PRESET: Exclude<RangePreset, 'custom'> = 'month';
const STORED_PRESETS: Exclude<RangePreset, 'custom'>[] = ['7d', '30 dni', 'month', 'year', 'all'];

const PERIOD_OPTIONS: { value: Exclude<RangePreset, 'custom'>; label: string }[] = [
  { value: '7d', label: t('7 dni') },
  { value: '30 dni', label: t('30 dni') },
  { value: 'month', label: t('Miesiąc') },
  { value: 'year', label: t('Rok') },
  { value: 'all', label: t('Wszystko') },
];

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
 * Summary of the athlete's activity in a chosen period: three headline numbers
 * that switch the chart under them, time by discipline, two comparisons and the
 * details of one discipline at a time. It lies straight on the background, split
 * by hairlines; only the comparisons are tiles. The period is remembered, so the profile opens on the one this athlete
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

  const { data: workoutLogs, isLoading: workoutsLoading, error: workoutsError, refetch: refetchWorkouts } = useCollection<WorkoutLog>(
    user ? 'workoutLogs' : null,
    { athleteId: user?.uid, status: 'completed', endTime: dateFilter },
    { sort: { endTime: -1 } }
  );

  const { data: runningSessions, isLoading: runningLoading, error: runningError, refetch: refetchRuns } = useCollection<RunningSession>(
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
  const failed = Boolean((workoutsError && !workoutLogs) || (runningError && !runningSessions));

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
  const isEmpty = !isLoading && summary.workoutCount === 0 && summary.runCount === 0;

  if (failed) {
    return (
      <div>
        <SectionHeader title={t('Podsumowanie')} />
        <LoadError
          inline
          onRetry={() => {
            void refetchWorkouts();
            void refetchRuns();
          }}
        />
      </div>
    );
  }

  return (
    <div>
      <SectionHeader
        // On a narrow phone the dates wrap, not the title.
        className="[&>div]:shrink-0"
        title={t('Podsumowanie')}
        action={
          <SectionAction className="min-w-0 shrink text-right" onClick={() => setDialogOpen(true)} aria-label={t('Zakres podsumowania: {range}. Zmień', { range: rangeLabel(range) })}>
            <CalendarRange className="h-3.5 w-3.5 shrink-0 text-primary" />
            {rangeDates(range) ?? t('Własny zakres')}
          </SectionAction>
        }
      />

      <SegmentedControl
        size="sm"
        fill
        label={t('Okres')}
        options={PERIOD_OPTIONS}
        value={range.preset === 'custom' ? null : range.preset}
        onChange={preset => {
          haptic('tap');
          setRange(presetRange(preset));
        }}
      />

      {isEmpty ? (
        <EmptyState
          className="mt-4"
          icon={Activity}
          title={t('Brak aktywności')}
          description={t('Brak aktywności w wybranym okresie.')}
          action={
            <Button variant="outline" size="sm" onClick={() => setDialogOpen(true)}>
              {t('Zmień zakres')}
            </Button>
          }
        />
      ) : (
        <div className="mt-4 space-y-5">
          <ActivityOverview
            entries={summary.entries}
            totals={{ sessions: summary.workoutCount + summary.runCount, km: summary.runKm, tons: summary.tons }}
            hints={{
              sessions: plural(summary.activeDays, 'aktywny dzień', 'aktywne dni', 'aktywnych dni'),
              km: plural(summary.runCount, 'bieg', 'biegi', 'biegów'),
              tons: plural(summary.sets, 'seria', 'serie', 'serii'),
            }}
            from={range.from}
            to={range.to}
            isLoading={isLoading}
          />

          {isLoading ? (
            <Skeleton className="h-[5.25rem] w-full" />
          ) : (
            <TimeSplit strengthMinutes={summary.workoutMinutes} runMinutes={summary.runMinutes} formatMinutes={fmtDurationText} />
          )}

          <div className="grid grid-cols-2 gap-x-2.5">
            <EquatorTile km={summary.runKm} isLoading={isLoading} />
            <TankTile tons={summary.tons} isLoading={isLoading} />
          </div>

          <div>
            <SegmentedControl
              label={t('Szczegóły')}
              options={DETAIL_TABS.map(tab => ({ value: tab.key, label: tab.label, dot: tab.color }))}
              value={detailTab}
              onChange={tab => {
                haptic('tap');
                setDetailTab(tab);
              }}
            />
            <dl key={detailTab} className="mt-1 animate-fade-in">
              {detailTab === 'running' && (
                <>
                  <DetailRow label={t('Biegi')} hint={t('{time} w biegu', { time: fmtDurationText(summary.runMinutes) })} value={summary.runCount} isLoading={isLoading} />
                  <DetailRow label={t('Śr. tempo')} value={fmtPace(summary.avgPace)} unit="/km" isLoading={isLoading} />
                  <DetailRow label={t('Najdłuższy bieg')} value={fmtNumber(summary.longestRunKm, 2)} unit="km" isLoading={isLoading} />
                  <DetailRow label={t('Przewyższenie')} hint={t('ze Stravy')} value={fmtNumber(summary.elevation)} unit="m" isLoading={isLoading} />
                </>
              )}
              {detailTab === 'strength' && (
                <>
                  <DetailRow label={t('Czas na siłowni')} hint={plural(summary.workoutCount, 'trening', 'treningi', 'treningów')} value={strengthTime.value} unit={strengthTime.unit} isLoading={isLoading} />
                  <DetailRow label={t('Serie')} value={fmtNumber(summary.sets)} isLoading={isLoading} />
                  <DetailRow label={t('Powtórzenia')} value={fmtNumber(summary.reps)} isLoading={isLoading} />
                  <DetailRow
                    label={t('Ulubione ćwiczenie')}
                    hint={
                      summary.topExercise
                        ? `${plural(summary.topExercise.sets, 'seria', 'serie', 'serii')}${summary.topExercise.volume > 0 ? ` · ${fmtNumber(summary.topExercise.volume / 1000, 1)} t` : ''}`
                        : undefined
                    }
                    value={
                      summary.topExercise ? (
                        <span className="line-clamp-2 break-words text-[15px] font-bold leading-snug">{summary.topExercise.name}</span>
                      ) : (
                        <span className="text-sm text-muted-foreground">{t('Brak treningów siłowych')}</span>
                      )
                    }
                    isLoading={isLoading}
                  />
                </>
              )}
              {detailTab === 'form' && (
                <>
                  <DetailRow
                    label={t('Aktywne dni')}
                    hint={t('najdłuższa seria: {days}', { days: plural(summary.bestStreak, 'dzień', 'dni', 'dni') })}
                    value={summary.activeDays}
                    isLoading={isLoading}
                  />
                  <DetailRow label={t('Nowe rekordy')} hint={t('rekordy osobiste')} value={personalRecords?.length ?? 0} isLoading={recordsLoading} />
                  <DetailRow
                    label={t('Zmiana wagi')}
                    hint={summary.weightChange === null ? t('za mało pomiarów') : t('pierwszy → ostatni pomiar')}
                    value={summary.weightChange === null ? '–' : `${summary.weightChange > 0 ? '+' : summary.weightChange < 0 ? '−' : ''}${fmtNumber(Math.abs(summary.weightChange), 1)}`}
                    unit={summary.weightChange === null ? undefined : 'kg'}
                    isLoading={measurementsLoading}
                  />
                </>
              )}
            </dl>
          </div>
        </div>
      )}

      <SummaryRangeDialog open={dialogOpen} onOpenChange={setDialogOpen} value={range} onApply={setRange} />
    </div>
  );
}
