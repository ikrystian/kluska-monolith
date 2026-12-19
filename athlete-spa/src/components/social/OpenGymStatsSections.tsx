import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Gauge } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { formatDate, formatDecimal, plural, t } from '@/i18n';
import {
  DEFAULT_TARGETS,
  FATIGUE_LEVELS,
  MUSCLES,
  MUSCLE_NAME,
  STRENGTH_FLOOR,
  STRENGTH_LEVELS,
  TARGET_MUSCLES,
  loadOfWorkouts,
  muscleBalanceWindow,
  rankOf,
  roundSets,
  statusOf,
  todayISO,
  weekKeyOf,
  weeksInWindow,
  type MuscleSlug,
} from '@/lib/opengym-stats/muscles';
import {
  HARD_RIR,
  effortHistogram,
  effortSummary,
  effortWeeks,
  isHardSet,
  readsRatingsOnly,
  rirOf,
  scaleName,
  toScale,
} from '@/lib/opengym-stats/effort';
import {
  anchorsByWorkout,
  fatigueOf,
  fatigueRecoveryMs,
  fatigueStateOf,
  fmtReadyAt,
  fmtRecoveryIn,
  fmtRecoveryShort,
  latestMuscleTraining,
  recoveryEtas,
  resolveSetRir,
  strengthExerciseRowsForMuscle,
  strengthOf,
  weeksSinceTraining,
} from '@/lib/opengym-stats/recovery';
import type { ProfileWorkoutEntry, ProfileWorkoutSession, ProfileWorkoutSet, RirResolver } from '@/lib/opengym-stats/types';
import { BodyMapLegend, FatigueLegend, OpenGymBodyMap, StrengthLegend } from './OpenGymBodyMap';
import { BarRow, ChartLegend, EffortLineChart, FatigueBar, StackBar } from './OpenGymStatBars';
import './opengym-stats.css';

const MUSCLE_ROWS = 5;
const EFFORT_RAMP = [1, 0.72, 0.5, 0.34];

function useNow(dep: unknown): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const onTick = () => {
      if (!document.hidden) setTick((n) => n + 1);
    };
    const iv = window.setInterval(onTick, 60000);
    document.addEventListener('visibilitychange', onTick);
    return () => {
      window.clearInterval(iv);
      document.removeEventListener('visibilitychange', onTick);
    };
  }, []);
  return useMemo(() => Date.now(), [tick, dep]);
}

function fmtNum(n: number): string {
  const rounded = Math.round(n * 10) / 10;
  return formatDecimal(rounded, Number.isInteger(rounded) ? 0 : 1);
}

function SegmentedControl<T extends string | number>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div className={cn('og-seg', className)} role="tablist" aria-label={label}>
      {options.map((opt) => (
        <button
          key={String(opt.value)}
          type="button"
          role="tab"
          aria-selected={value === opt.value}
          className={value === opt.value ? 'on' : undefined}
          onClick={() => onChange(opt.value)}
        >
          <span>{opt.label}</span>
        </button>
      ))}
    </div>
  );
}

export function MusclesSection({
  workouts,
  plannedMuscleLoad,
  gender,
  bodyweightKg,
}: {
  workouts: ProfileWorkoutSession[];
  plannedMuscleLoad?: Record<string, number>;
  gender?: 'male' | 'female' | 'other';
  bodyweightKg?: number;
}) {
  const [view, setView] = useState<'sets' | 'fatigue' | 'strength'>('sets');
  const [mode, setMode] = useState<'done' | 'planned'>('done');
  const [win, setWin] = useState<number>(7);
  const [weekOffset, setWeekOffset] = useState<number>(0);
  const [hard, setHard] = useState<boolean>(false);
  const [sel, setSel] = useState<MuscleSlug | null>(null);
  const [more, setMore] = useState<boolean>(false);
  const [missOpen, setMissOpen] = useState<boolean>(false);

  const now = useNow(workouts);
  const body = gender === 'female' ? 'female' : 'male';
  const plan = useMemo(() => plannedMuscleLoad || {}, [plannedMuscleLoad]);
  const hasPlan = useMemo(() => Object.values(plan).some((v) => v > 0), [plan]);

  const fatigue = useMemo(() => fatigueOf(workouts, now, bodyweightKg), [workouts, now, bodyweightKg]);
  const strength = useMemo(() => strengthOf(workouts, now), [workouts, now]);
  const muscleExercises = useMemo(
    () => (sel ? strengthExerciseRowsForMuscle(workouts, now, sel, bodyweightKg) : []),
    [workouts, now, sel, bodyweightKg]
  );
  const lastTrained = useMemo(() => latestMuscleTraining(workouts), [workouts]);
  const etas = useMemo(() => recoveryEtas(fatigue, now), [fatigue, now]);

  if (workouts.length === 0 && !hasPlan) return null;

  const toggleSel = (m: MuscleSlug) => setSel((s) => (s === m ? null : m));
  const reset = () => {
    setSel(null);
    setMore(false);
  };

  const strengthHint = (slug: MuscleSlug) => {
    if (lastTrained[slug] == null) return t('nietrenowane');
    const weeks = weeksSinceTraining(now, lastTrained[slug]);
    return t('Tygodni od treningu: {count}', { count: weeks });
  };

  const selFatigue = sel ? fatigue[sel] || 0 : 0;
  const selRecovery = sel
    ? fatigueRecoveryMs(selFatigue, sel)
    : { toRecoveringMs: null, toReadyMs: null };

  const currentWeek = weekKeyOf(todayISO());
  const selectedWeekDate = new Date(`${currentWeek}T12:00:00`);
  selectedWeekDate.setDate(selectedWeekDate.getDate() + weekOffset * 7);
  const selectedWeek = format(selectedWeekDate, 'yyyy-MM-dd');

  const weekly = win === 7;
  const planned = mode === 'planned';
  const inWin = weekly
    ? workouts.filter((w) => weekKeyOf(w.d) === selectedWeek)
    : muscleBalanceWindow(workouts, win, now, todayISO());

  const rated = inWin.some((w) => w.entries.some((e) => e.sets.some((s) => !s.isWarmup && isHardSet(s))));
  const on = !planned && !weekly && hard && rated;
  const done = loadOfWorkouts(inWin, on ? isHardSet : null);
  const weeks = weekly ? 1 : weeksInWindow(win, inWin, now);
  const tickOn = !planned && weekly && weekOffset === 0 && hasPlan;

  const rowOf = (m: MuscleSlug) => ({
    m,
    v: roundSets(planned ? plan[m] || 0 : (done[m] || 0) / weeks),
    range: DEFAULT_TARGETS[m] || null,
    plan: tickOn ? roundSets(plan[m] || 0) : null,
  });

  const byLoad = (a: ReturnType<typeof rowOf>, b: ReturnType<typeof rowOf>) =>
    b.v - a.v ||
    (b.plan || 0) - (a.plan || 0) ||
    MUSCLES.indexOf(a.m) - MUSCLES.indexOf(b.m);

  const main = TARGET_MUSCLES.map(rowOf).sort(byLoad);
  const extra = MUSCLES.filter((m) => !TARGET_MUSCLES.includes(m))
    .map(rowOf)
    .filter((r) => r.v > 0 || (r.plan ?? 0) > 0)
    .sort(byLoad);
  const all = [...main, ...extra];

  const top =
    Math.max(
      1,
      ...all.map((r) => Math.max(r.v, r.plan || 0, r.range ? r.range[1] : 0))
    ) * 1.08;
  const rows = sel ? [rowOf(sel)] : more ? all : all.slice(0, MUSCLE_ROWS);
  const onRows = new Set(rows.map((r) => r.m));
  const missed = planned ? [] : MUSCLES.filter((m) => !(done[m] > 0) && !onRows.has(m));
  const empty = planned ? !hasPlan : !inWin.length && !tickOn;

  const periodOpts = [
    { value: 7, label: t('Tydzień') },
    { value: 30, label: t('30 dni') },
    { value: 90, label: t('90 dni') },
    { value: 0, label: t('Wszystko') },
  ];
  const currentPeriodLabel = periodOpts.find((o) => o.value === win)?.label || t('Tydzień');

  const statusText = (status: 'below' | 'in' | 'above') => {
    if (status === 'below') return t('zapas objętości');
    if (status === 'in') return t('w zakresie');
    return t('powyżej zakresu');
  };

  const renderBarRow = (r: ReturnType<typeof rowOf>) => {
    const name = MUSCLE_NAME[r.m];
    const status = r.range ? statusOf(r.v, r.range) : null;
    const ariaParts = [`${name}: ${plural(r.v, 'seria', 'serie', 'serii')}`];
    if (r.range) {
      ariaParts.push(`${t('Zakres docelowy')} ${r.range[0]}–${r.range[1]}`, statusText(status!));
    }
    if (r.plan != null) {
      ariaParts.push(`${t('Zaplanowane')} ${plural(r.plan, 'seria', 'serie', 'serii')}`);
    }
    return (
      <BarRow
        key={r.m}
        className={sel === r.m ? 'on' : ''}
        label={name}
        tone={status || 'neutral'}
        fill={r.v / top}
        band={r.range ? [r.range[0] / top, r.range[1] / top] : null}
        tick={r.plan != null && r.plan > 0 ? r.plan / top : null}
        value={
          <>
            <b>{fmtNum(r.v)}</b>
            {r.range && (
              <span className="og-sbar-of">
                {' '}
                / {r.range[0]}–{r.range[1]}
              </span>
            )}
          </>
        }
        ariaLabel={ariaParts.join(', ')}
      />
    );
  };

  const { worked } = rankOf(strength);
  const detrained = worked.filter((slug) => (strength[slug] ?? 1) < 1);
  const vol90 = loadOfWorkouts(
    workouts.filter((w) => Date.parse(w.at) > now - 90 * 86400000),
    null
  );

  return (
    <section className="og-card rounded-2xl bg-card p-4">
      <h2 className="mb-3 text-[15px] font-semibold tracking-tight">{t('Mięśnie')}</h2>

      <SegmentedControl
        label={t('Mięśnie')}
        value={view}
        onChange={(v) => {
          setView(v);
          setMore(false);
        }}
        options={[
          { value: 'sets', label: t('Serie') },
          { value: 'fatigue', label: t('Zmęczenie') },
          { value: 'strength', label: t('Siła') },
        ]}
      />

      {view === 'sets' && (
        <div className="mt-2.5">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <SegmentedControl
              className="min-w-[150px] flex-1"
              label={t('Tryb serii')}
              value={mode}
              onChange={(v) => {
                setMode(v);
                reset();
              }}
              options={[
                { value: 'done', label: t('Wykonane') },
                { value: 'planned', label: t('Zaplanowane') },
              ]}
            />
            {!planned && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={t('Okres')}
                    className="ml-auto inline-flex h-9 items-center gap-1 rounded-xl bg-secondary px-3 text-xs font-semibold text-foreground transition press"
                  >
                    <span>{currentPeriodLabel}</span>
                    <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {periodOpts.map((opt) => (
                    <DropdownMenuItem
                      key={opt.value}
                      onClick={() => {
                        setWin(opt.value);
                        setWeekOffset(0);
                        reset();
                      }}
                      className={cn(win === opt.value && 'font-semibold text-primary')}
                    >
                      {opt.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>

          {planned ? (
            <p className="mb-2 text-xs text-muted-foreground">
              {t('Zaplanowane serie tygodniowo z aktywnego planu.')}
            </p>
          ) : weekly ? (
            <div className="mb-1 flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label={t('Poprzedni tydzień')}
                onClick={() => {
                  setWeekOffset((o) => o - 1);
                  reset();
                }}
                className="press grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-secondary hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-xs font-semibold">
                {t('Tydzień od {date}', { date: formatDate(selectedWeekDate, 'd MMM yyyy') })}
              </span>
              <button
                type="button"
                aria-label={t('Następny tydzień')}
                disabled={weekOffset === 0}
                onClick={() => {
                  setWeekOffset((o) => Math.min(0, o + 1));
                  reset();
                }}
                className="press grid h-8 w-8 place-items-center rounded-lg text-muted-foreground transition hover:bg-secondary hover:text-foreground disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="mb-2 flex min-h-7 items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">
                {on ? t('według ciężkich serii') : t('Średnio serii tygodniowo')}
              </span>
              {rated && (
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setHard((h) => !h);
                    setSel(null);
                  }}
                  className={cn(
                    'press inline-flex h-7 items-center gap-1 rounded-lg bg-secondary px-2.5 text-xs font-semibold transition',
                    on ? 'text-food' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  <Gauge className="h-3.5 w-3.5" />
                  <span>{on ? t('Ciężkie') : t('Wszystkie')}</span>
                </button>
              )}
            </div>
          )}

          <OpenGymBodyMap
            load={planned ? plan : done}
            body={body}
            selected={sel}
            onMuscle={toggleSel}
          />
          <BodyMapLegend />

          {empty ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {planned
                ? t('Brak zaplanowanej objętości mięśniowej.')
                : t('Brak treningów w tym okresie.')}
            </p>
          ) : (
            <div className="mt-2">
              <div className="og-sbar-list">{rows.map(renderBarRow)}</div>

              {!sel && all.length > MUSCLE_ROWS && (
                <button
                  type="button"
                  aria-expanded={more}
                  onClick={() => setMore((v) => !v)}
                  className="press mt-1.5 inline-flex w-full items-center justify-center gap-1 rounded-xl bg-secondary/60 py-2 text-xs font-semibold text-foreground transition hover:bg-secondary"
                >
                  <span>{more ? t('Pokaż mniej') : t('Pokaż więcej')}</span>
                  {more ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              )}

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <ChartLegend
                  className="m-0!"
                  items={[
                    { key: 'r', mark: 'band', label: t('Zakres docelowy') },
                    ...(tickOn ? [{ key: 'p', mark: 'tick' as const, label: t('Zaplanowane') }] : []),
                  ]}
                />
              </div>
            </div>
          )}

          {!sel && missed.length > 0 && inWin.length > 0 && (
            <>
              <button
                type="button"
                aria-expanded={missOpen}
                onClick={() => setMissOpen((o) => !o)}
                className="mt-2 flex min-h-11 w-full items-center gap-2 border-t border-border/60 text-left text-xs text-muted-foreground transition hover:text-foreground"
              >
                <span className="flex-1">
                  {on ? t('Brak ciężkich serii w tym okresie') : t('Nietrenowane w tym okresie')}
                </span>
                <span className="font-semibold tabular-nums text-foreground">{missed.length}</span>
                {missOpen ? (
                  <ChevronUp className="h-4 w-4 shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0" />
                )}
              </button>
              {missOpen && (
                <div className="mt-1 flex flex-wrap gap-1.5 pb-1">
                  {missed.map((m) => (
                    <span
                      key={m}
                      className="rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground"
                    >
                      {MUSCLE_NAME[m]}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {view === 'fatigue' && (
        <div className="mt-3">
          <OpenGymBodyMap
            className="og-hm-fatigue"
            load={fatigue}
            thresholds={FATIGUE_LEVELS}
            body={body}
            selected={sel}
            onMuscle={toggleSel}
          />
          <FatigueLegend />
          <p className="mt-2.5 text-xs text-muted-foreground">
            {t('Zmęczenie pokazuje, jak niedawno każda partia była trenowana. Wysokie oznacza odpoczynek.')}
          </p>

          {etas.length > 0 && (
            <div className="og-rec-etas">
              <div className="mb-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {t('Znów gotowe')}
              </div>
              {etas.map((e) => (
                <button
                  key={e.slug}
                  type="button"
                  aria-pressed={sel === e.slug}
                  onClick={() => toggleSel(e.slug)}
                  className={cn('og-rec-eta', sel === e.slug && 'on')}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      background: e.state === 'fatigued' ? 'var(--og-red)' : 'var(--og-yellow)',
                    }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 truncate">{MUSCLE_NAME[e.slug]}</span>
                  <span className="text-muted-foreground">{fmtRecoveryShort(e.ms)}</span>
                  <span className="min-w-[5.5em] text-right text-muted-foreground">
                    {fmtReadyAt(e.at, now)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {sel && (
            <div className="mt-2 border-t border-border/60 pt-2.5">
              <div className="text-sm font-semibold">{MUSCLE_NAME[sel]}</div>
              <FatigueBar value={selFatigue} />
              {selRecovery.toRecoveringMs != null && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {t('Regeneracja {time}', { time: fmtRecoveryIn(selRecovery.toRecoveringMs) ?? '' })}
                </p>
              )}
              {selRecovery.toReadyMs != null && (
                <p className="text-xs text-muted-foreground">
                  {t('Gotowe {time} ({at})', {
                    time: fmtRecoveryIn(selRecovery.toReadyMs) ?? '',
                    at: fmtReadyAt(now + selRecovery.toReadyMs, now) ?? '',
                  })}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {view === 'strength' && (
        <div className="mt-3">
          <OpenGymBodyMap
            className="og-hm-strength"
            load={strength}
            thresholds={STRENGTH_LEVELS}
            body={body}
            selected={sel}
            onMuscle={toggleSel}
          />
          <StrengthLegend />
          <p className="mt-2.5 text-xs text-muted-foreground">
            {t('Siła pokazuje utrzymaną siłę mięśni. Trenuj ponownie, aby ją zresetować.')}
          </p>

          {sel ? (
            <div className="mt-3">
              <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t('Ćwiczenia')} · {MUSCLE_NAME[sel]}
              </h4>
              {muscleExercises.length > 0 ? (
                <div className="og-sbar-list">
                  {muscleExercises.map((row) => (
                    <BarRow
                      key={row.id}
                      className="og-sbar-2l"
                      fill={Math.round(row.decay * 100) / 100}
                      label={
                        <>
                          <span className="og-sbar-l1">
                            <span>{row.name}</span>
                            <span className="og-sbar-tag">
                              {row.primary === sel ? t('główne') : t('pomocnicze')}
                            </span>
                          </span>
                          <span className="og-sbar-l2">
                            {t('Szac. 1RM')}: {fmtNum(row.est)} kg ·{' '}
                            {formatDate(new Date(`${row.estDate}T12:00:00`), 'd MMM yyyy')}
                          </span>
                        </>
                      }
                      value={
                        <>
                          <b>{fmtNum(row.current)} kg</b>
                          <span className="og-sbar-of"> · {Math.round(row.decay * 100)}%</span>
                        </>
                      }
                    />
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {t('Brak ćwiczeń z szacowanym 1RM dla tej partii.')}
                </p>
              )}
            </div>
          ) : (
            <p className="mt-2.5 text-xs text-muted-foreground">
              {t('Dotknij partii mięśniowej, aby zobaczyć jej ćwiczenia.')}
            </p>
          )}

          {detrained.length > 0 && (
            <div className="og-sbar-list mt-2">
              {detrained.map((slug) => {
                const sets90 = roundSets(vol90[slug] || 0);
                return (
                  <BarRow
                    key={slug}
                    className={sets90 ? 'og-sbar-2l' : ''}
                    fill={strength[slug] ?? STRENGTH_FLOOR}
                    label={MUSCLE_NAME[slug]}
                    value={
                      <>
                        {sets90 ? <b>{plural(sets90, 'seria', 'serie', 'serii')}</b> : strengthHint(slug)}
                        {sets90 ? <span className="og-sbar-l2">{strengthHint(slug)}</span> : null}
                      </>
                    }
                  />
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function EffortSection({
  workouts,
  bodyweightKg,
}: {
  workouts: ProfileWorkoutSession[];
  bodyweightKg?: number;
}) {
  const [win, setWin] = useState<number>(90);
  const now = useNow(workouts);

  const kind = 'rir' as const;
  const hd = scaleName(kind);

  const anchors = useMemo(() => anchorsByWorkout(workouts, bodyweightKg), [workouts, bodyweightKg]);

  const resolve: RirResolver = useMemo(() => {
    const seen = new WeakMap<ProfileWorkoutSet, ReturnType<typeof resolveSetRir>>();
    return (s: ProfileWorkoutSet, w: ProfileWorkoutSession, e: ProfileWorkoutEntry) => {
      if (seen.has(s)) return seen.get(s) ?? null;
      const r = resolveSetRir(s, e, anchors.get(w), bodyweightKg);
      seen.set(s, r);
      return r;
    };
  }, [anchors, bodyweightKg]);

  if (workouts.length === 0) return null;

  const enoughRated = readsRatingsOnly(workouts, win, now);
  const read: RirResolver = enoughRated ? (s) => rirOf(s) : resolve;
  const sum = effortSummary(workouts, win, read, now);
  const weeks = effortWeeks(workouts, win, read, now);
  const hist = effortHistogram(workouts, win, read, now);
  const estimated = !enoughRated && sum.est > 0;

  const pts = weeks.map((w) => ({
    t: w.t,
    y: toScale(kind, w.rir) ?? 0,
    note: plural(w.sets, 'seria', 'serie', 'serii'),
  }));

  const binLabel = (b: { rir: number; tail: boolean }) =>
    b.tail ? `${b.rir}+` : String(b.rir);

  const parts = hist.map((b, i) =>
    b.rir <= HARD_RIR
      ? {
          key: b.rir,
          label: `${hd} ${binLabel(b)}`,
          n: b.n,
          share: b.pct || 0,
          color: 'var(--og-gold-ink)',
          opacity: EFFORT_RAMP[Math.min(i, 3)],
        }
      : {
          key: b.rir,
          label: `${hd} ${binLabel(b)}`,
          n: b.n,
          share: b.pct || 0,
          color: 'var(--og-label-3)',
        }
  );

  const hardThreshold = toScale(kind, HARD_RIR) ?? HARD_RIR;

  return (
    <section className="og-card rounded-2xl bg-card p-4">
      <h2 className="mb-3 text-[15px] font-semibold tracking-tight">
        {t('Wysiłek')}{' '}
        <span className="font-normal text-muted-foreground">
          · {t('jak blisko upadku')}
          {estimated ? ` · ${t('szacowany')}` : ''}
        </span>
      </h2>

      <SegmentedControl
        className="mb-3"
        label={t('Okres wysiłku')}
        value={win}
        onChange={setWin}
        options={[
          { value: 30, label: t('30d') },
          { value: 90, label: t('90d') },
          { value: 365, label: t('1R') },
          { value: 0, label: t('Wszystko') },
        ]}
      />

      {sum.rated === 0 && sum.est === 0 ? (
        <p className="text-xs text-muted-foreground">{t('Brak ocenionych serii w tym okresie.')}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="font-display text-[1.75rem] font-bold leading-none tabular-nums">
              {sum.avg == null
                ? '–'
                : `${fmtNum(toScale(kind, sum.avg) ?? sum.avg)} ${hd}`}
            </span>
            <span className="text-xs text-muted-foreground">{t('średni wysiłek')}</span>
          </div>

          <p className="mt-1.5 text-xs leading-relaxed">
            {sum.hardPct != null && (
              <>
                <b className="font-semibold">{Math.round(sum.hardPct * 100)}%</b>{' '}
                {t('przy {threshold} {scale} lub ciężej', {
                  threshold: fmtNum(hardThreshold),
                  scale: hd,
                })}{' '}
                ·{' '}
              </>
            )}
            <span className="text-muted-foreground">
              {estimated
                ? t('{rated} ocenionych · {est} szacowanych z {done} serii', {
                    rated: sum.rated,
                    est: sum.est,
                    done: sum.done,
                  })
                : t('{rated} z {done} ukończonych serii ocenionych', {
                    rated: sum.rated,
                    done: sum.done,
                  })}
            </span>
          </p>

          {estimated && (
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
              {t('Szacowane na podstawie ciężarów względem najlepszej serii z ostatnich 90 dni (jako maksymalnego wysiłku).')}
            </p>
          )}

          {pts.length > 1 && (
            <>
              <h4 className="mb-1.5 mt-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {t('Tydzień po tygodniu')}
              </h4>
              <EffortLineChart
                points={pts}
                h={140}
                unit={hd}
                color="var(--og-gold-ink)"
                invert
                yHint={t('Ciężej')}
                tickPrefix={`${hd} `}
                ariaLabel={t('Tydzień po tygodniu')}
              />
            </>
          )}

          <h4 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('Rozkład serii')}
          </h4>
          <StackBar
            parts={parts}
            ariaLabel={t('Rozkład serii')}
            fmtValue={(p) => (p.n ? `${p.n} · ${Math.round(p.share * 100)}%` : '–')}
          />

          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            {t('Większość serii roboczych powinna być blisko upadku, ale nie do niego. Połowa na samym dole i połowa na samej górze da pozornie dobrą średnią.')}
          </p>
        </>
      )}
    </section>
  );
}
