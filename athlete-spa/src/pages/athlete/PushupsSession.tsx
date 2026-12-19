import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Hand, Loader2, Minus, Plus, SkipForward, Smartphone, Target, Trophy, Volume2, VolumeX, X, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useCreateDoc, useUser } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { usePushups } from '@/hooks/usePushups';
import { useRestTimer } from '@/hooks/useRestTimer';
import { useWakeLock } from '@/hooks/useWakeLock';
import { SCREEN_BACK_EVENT } from '@/hooks/useAndroidBackButton';
import { haptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';
import type { PushupFeedback } from '@/models/types';
import {
  DAYS_PER_LEVEL,
  PUSHUP_GOAL,
  getDayPlan,
  isDayCompleted,
  levelForMax,
  nextAfterTest,
  nextAfterTraining,
} from '@/lib/pushups/plan';
import { resolveRestSeconds, usePushupSettings, type PushupCountMethod } from '@/lib/pushups/settings';
import { isProximityAvailable, watchProximity } from '@/lib/pushups/proximity';
import { beep, speak, stopSpeaking, unlockAudio } from '@/lib/pushups/cues';
import {
  FEEDBACK_LABELS,
  dayLabel,
  formatClock,
  formatSets,
  levelLabel,
  levelRange,
  pushupsCount,
} from '@/components/pushups/pushups-format';
import { t } from '@/i18n';

type Mode = 'training' | 'test' | 'free';
type Phase = 'intro' | 'countdown' | 'set' | 'rest' | 'summary';

const MODES: Mode[] = ['training', 'test', 'free'];
const COUNTDOWN_SECONDS = 3;
/** Fastest believable push-up; anything quicker is a double touch or sensor bounce. */
const MIN_REP_MS = { tap: 220, proximity: 350 } as const;
const BACK_PATH = '/athlete/pushups';

/** Fixed at "Start", so a plan change made elsewhere can't shift the targets mid-session. */
interface Snapshot {
  mode: Mode;
  level: number;
  day: number;
  /** Planned reps per set; null for a test (one open set) and free training (open sets). */
  targets: number[] | null;
  rest: number;
  startedAt: number;
}

function Stepper({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={label}>
      <button
        type="button"
        aria-label={t('Mniej')}
        onClick={() => onChange(Math.max(0, value - 1))}
        className="grid h-9 w-9 place-items-center rounded-full bg-secondary active:bg-secondary/70"
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-10 text-center font-display text-xl font-bold tabular-nums">{value}</span>
      <button
        type="button"
        aria-label={t('Więcej')}
        onClick={() => onChange(Math.min(999, value + 1))}
        className="grid h-9 w-9 place-items-center rounded-full bg-secondary active:bg-secondary/70"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}

/** Ring that empties as the rest runs out. */
function RestRing({ progress, children }: { progress: number; children: ReactNode }) {
  const radius = 118;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative grid aspect-square w-[min(78vw,20rem)] place-items-center">
      <svg viewBox="0 0 256 256" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx="128" cy="128" r={radius} fill="none" stroke="hsl(var(--secondary))" strokeWidth="10" />
        <circle
          cx="128"
          cy="128"
          r={radius}
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * Math.min(1, Math.max(0, progress))}
          className="transition-[stroke-dashoffset] duration-300 ease-linear"
        />
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}

export default function PushupsSessionPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user } = useUser();
  const { toast } = useToast();
  const { createDoc, isLoading: saving } = useCreateDoc();
  const { state, isLoading } = usePushups();
  const [settings, updateSettings] = usePushupSettings();

  const requested = MODES.includes(params.get('mode') as Mode) ? (params.get('mode') as Mode) : 'training';
  // A plan day needs a level: before the first test (or after a finished level) it is the test's turn.
  const mode: Mode = requested === 'training' && (!state.started || state.needsTest) ? 'test' : requested;
  const dayPlan = getDayPlan(state.level, state.day);
  const plannedRest = resolveRestSeconds(settings.rest, dayPlan.restSeconds);

  const [phase, setPhase] = useState<Phase>('intro');
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [sets, setSets] = useState<number[]>([]);
  const [count, setCount] = useState(0);
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);
  const [now, setNow] = useState(() => Date.now());
  const [durationSec, setDurationSec] = useState(0);
  const [editedSets, setEditedSets] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<PushupFeedback>('ok');
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [proximityAvailable, setProximityAvailable] = useState(false);
  const [proximityActive, setProximityActive] = useState(false);

  // The proximity listener and the auto-advance timer outlive renders; they read these.
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const countRef = useRef(0);
  const setsRef = useRef<number[]>([]);
  const lastRepAtRef = useRef(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const snapshotRef = useRef<Snapshot | null>(null);
  snapshotRef.current = snapshot;

  const targets = snapshot?.targets ?? null;
  const setIndex = sets.length;
  const target = targets ? targets[setIndex] ?? null : null;
  const isLastSet = targets ? setIndex === targets.length - 1 : true;
  const targetRef = useRef<number | null>(null);
  targetRef.current = target;
  const isLastSetRef = useRef(isLastSet);
  isLastSetRef.current = isLastSet;

  const active = phase === 'countdown' || phase === 'set' || phase === 'rest';
  useWakeLock(active);

  useEffect(() => {
    void isProximityAvailable().then(setProximityAvailable);
    return () => stopSpeaking();
  }, []);

  const goBack = useCallback(() => navigate(BACK_PATH, { replace: true }), [navigate]);

  const startSet = useCallback(() => {
    countRef.current = 0;
    setCount(0);
    lastRepAtRef.current = 0;
    setPhase('set');
    haptic('impact');
    if (settingsRef.current.beep) beep(true);
    if (settingsRef.current.voice) speak(t('Start'));
  }, []);

  const timer = useRestTimer(startSet);
  // `start` is stable while the hook's object is not; depending on the object
  // would re-create finishSet (and restart the auto-advance delay) every render.
  const startRest = timer.start;

  const toSummary = useCallback((done: number[]) => {
    const started = snapshotRef.current?.startedAt ?? Date.now();
    setDurationSec(Math.round((Date.now() - started) / 1000));
    setEditedSets(done.length > 0 ? done : [0]);
    setFeedback('ok');
    setPhase('summary');
    stopSpeaking();
    haptic('success');
  }, []);

  const finishSet = useCallback(() => {
    if (phaseRef.current !== 'set') return;
    const snap = snapshotRef.current;
    if (!snap) return;
    // Leave the set at once: a second tap (or a sensor reading) before the
    // re-render must not record the set twice.
    phaseRef.current = 'rest';
    const done = [...setsRef.current, countRef.current];
    setsRef.current = done;
    setSets(done);
    countRef.current = 0;
    setCount(0);

    const more = snap.mode === 'training' ? done.length < (snap.targets?.length ?? 0) : snap.mode === 'free';
    if (!more) {
      toSummary(done);
      return;
    }
    setPhase('rest');
    startRest(snap.rest);
    if (settingsRef.current.voice) speak(t('Przerwa'));
  }, [startRest, toSummary]);

  const endEarly = () => {
    timer.reset();
    toSummary(setsRef.current);
  };

  const addRep = useCallback((source: PushupCountMethod) => {
    if (phaseRef.current !== 'set') return;
    const time = Date.now();
    if (time - lastRepAtRef.current < MIN_REP_MS[source]) return;
    lastRepAtRef.current = time;
    const next = countRef.current + 1;
    countRef.current = next;
    setCount(next);
    haptic('tap');
    const goal = targetRef.current;
    const reached = goal !== null && !isLastSetRef.current && next >= goal;
    if (settingsRef.current.beep) beep(reached);
    if (settingsRef.current.voice) speak(String(next));
  }, []);

  const removeRep = () => {
    if (countRef.current === 0) return;
    countRef.current -= 1;
    setCount(countRef.current);
    haptic('tap');
  };

  // A regular plan set ends by itself at its target; the last one ("max"), a test and free sets end by hand.
  useEffect(() => {
    if (phase !== 'set' || target === null || isLastSet || count < target) return;
    const id = window.setTimeout(finishSet, 650);
    return () => window.clearTimeout(id);
  }, [phase, target, isLastSet, count, finishSet]);

  // Proximity counting only while a set runs, so the sensor is off during rests and on the summary.
  useEffect(() => {
    if (phase !== 'set' || settings.countMethod !== 'proximity' || !proximityAvailable) {
      setProximityActive(false);
      return;
    }
    let stop: (() => void) | null = null;
    let cancelled = false;
    void watchProximity(() => addRep('proximity')).then(stopFn => {
      if (cancelled) {
        stopFn?.();
        return;
      }
      stop = stopFn;
      setProximityActive(stopFn !== null);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [phase, settings.countMethod, proximityAvailable, addRep]);

  // Space or Enter counts too — handy on a laptop or with a keyboard on a tablet.
  useEffect(() => {
    if (phase !== 'set') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        addRep('tap');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, addRep]);

  // 3-2-1 to get into position before the first set.
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (countdown <= 0) {
      startSet();
      return;
    }
    if (settingsRef.current.beep) beep(false);
    if (settingsRef.current.voice) speak(String(countdown));
    const id = window.setTimeout(() => setCountdown(value => value - 1), 1000);
    return () => window.clearTimeout(id);
  }, [phase, countdown, startSet]);

  // Elapsed clock in the top bar.
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  // Android back: never drop a session by accident.
  useEffect(() => {
    const onBack = (event: Event) => {
      if (phaseRef.current === 'intro') return;
      event.preventDefault();
      setConfirmQuit(true);
    };
    window.addEventListener(SCREEN_BACK_EVENT, onBack);
    return () => window.removeEventListener(SCREEN_BACK_EVENT, onBack);
  }, []);

  const start = () => {
    unlockAudio();
    const snap: Snapshot = {
      mode,
      level: state.level,
      day: state.day,
      targets: mode === 'training' ? dayPlan.sets : null,
      rest: plannedRest,
      startedAt: Date.now(),
    };
    snapshotRef.current = snap;
    setSnapshot(snap);
    setsRef.current = [];
    setSets([]);
    setCountdown(COUNTDOWN_SECONDS);
    setNow(Date.now());
    setPhase('countdown');
    haptic('impact');
  };

  const close = () => {
    if (phase === 'intro') goBack();
    else setConfirmQuit(true);
  };

  /* ---------- Summary ---------- */

  const summary = useMemo(() => {
    if (!snapshot) return null;
    const total = editedSets.reduce((sum, reps) => sum + reps, 0);
    const maxSet = editedSets.reduce((max, reps) => Math.max(max, reps), 0);
    if (snapshot.mode === 'training') {
      const planned = snapshot.targets ?? [];
      const completed = editedSets.length >= planned.length && isDayCompleted(planned, editedSets);
      return { total, maxSet, completed, next: nextAfterTraining(snapshot, completed, feedback) };
    }
    if (snapshot.mode === 'test') return { total, maxSet, completed: true, next: nextAfterTest(maxSet) };
    return { total, maxSet, completed: true, next: null };
  }, [snapshot, editedSets, feedback]);

  const save = async () => {
    if (!user || !snapshot || !summary) return;
    const base = {
      ownerId: user.uid,
      date: new Date(snapshot.startedAt).toISOString(),
      sets: editedSets,
      total: summary.total,
      maxSet: summary.maxSet,
      durationSec,
      countMode: settings.countMethod,
    };
    const body =
      snapshot.mode === 'training'
        ? {
            ...base,
            kind: 'training',
            level: snapshot.level,
            day: snapshot.day,
            plannedSets: snapshot.targets,
            restSeconds: snapshot.rest,
            completed: summary.completed,
            feedback,
            nextLevel: summary.next!.level,
            nextDay: summary.next!.day,
            needsTest: summary.next!.needsTest,
          }
        : snapshot.mode === 'test'
          ? {
              ...base,
              kind: 'test',
              ...(state.started ? { level: snapshot.level } : {}),
              nextLevel: summary.next!.level,
              nextDay: summary.next!.day,
              needsTest: false,
            }
          : {
              ...base,
              kind: 'free',
              restSeconds: editedSets.length > 1 ? snapshot.rest : undefined,
              ...(state.started ? { level: snapshot.level } : {}),
            };

    try {
      await createDoc('pushupSessions', body);
      haptic('success');
      if (snapshot.mode === 'test') {
        toast({
          title: summary.maxSet >= PUSHUP_GOAL ? t('Cel osiągnięty!') : t('Test zapisany'),
          description: t('Twój poziom: {level}.', { level: levelLabel(summary.next!.level) }),
        });
      } else {
        toast({ title: t('Trening zapisany'), description: pushupsCount(summary.total) });
      }
      goBack();
    } catch {
      haptic('warning');
      toast({ title: t('Błąd'), description: t('Nie udało się zapisać treningu.'), variant: 'destructive' });
    }
  };

  /* ---------- Render ---------- */

  const elapsed = snapshot ? Math.max(0, Math.round((now - snapshot.startedAt) / 1000)) : 0;
  const modeTitle = mode === 'training' ? `${levelLabel(state.level)} · ${dayLabel(state.day, DAYS_PER_LEVEL)}` : mode === 'test' ? t('Test maksymalny') : t('Wolny trening');
  const countHint =
    settings.countMethod === 'proximity' && proximityActive
      ? t('Zbliż klatkę do telefonu albo dotknij ekranu')
      : t('Dotknij ekranu nosem lub klatką');

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-foreground">
      {/* Top bar */}
      <header className="flex h-14 shrink-0 items-center gap-2 px-3">
        <button type="button" onClick={close} aria-label={t('Zamknij')} className="grid h-11 w-11 place-items-center rounded-full active:bg-secondary">
          <X className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="truncate text-sm font-semibold">{snapshot ? (snapshot.mode === 'training' ? `${levelLabel(snapshot.level)} · ${dayLabel(snapshot.day, DAYS_PER_LEVEL)}` : modeTitle) : modeTitle}</p>
          {active && <p className="text-xs tabular-nums text-muted-foreground">{formatClock(elapsed)}</p>}
        </div>
        <button
          type="button"
          onClick={() => updateSettings({ voice: !settings.voice })}
          aria-label={settings.voice ? t('Wyłącz liczenie na głos') : t('Włącz liczenie na głos')}
          aria-pressed={settings.voice}
          className="grid h-11 w-11 place-items-center rounded-full active:bg-secondary"
        >
          {settings.voice ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-muted-foreground" />}
        </button>
      </header>

      {/* Set progress for plan days */}
      {targets && phase !== 'intro' && phase !== 'summary' && (
        <div className="flex shrink-0 gap-1.5 px-4">
          {targets.map((goal, index) => {
            const doneReps = sets[index];
            const current = index === setIndex;
            return (
              <div
                key={index}
                className={cn(
                  'flex-1 rounded-lg py-1.5 text-center text-xs font-bold tabular-nums',
                  doneReps !== undefined
                    ? doneReps >= goal
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-destructive/80 text-destructive-foreground'
                    : current
                      ? 'ring-2 ring-primary'
                      : 'bg-secondary text-muted-foreground'
                )}
              >
                {doneReps ?? (index === targets.length - 1 ? `${goal}+` : goal)}
              </div>
            );
          })}
        </div>
      )}

      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5">
        {phase === 'intro' &&
          (isLoading ? (
            <div className="grid flex-1 place-items-center">
              <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="mx-auto flex w-full max-w-md flex-1 flex-col py-4">
              <div className="flex-1">
                {mode === 'training' && (
                  <>
                    <h1 className="font-display text-[2.5rem] font-bold uppercase leading-none">{t('Dzisiejszy trening')}</h1>
                    <div className="mt-5 grid grid-cols-5 gap-2">
                      {dayPlan.sets.map((reps, index) => {
                        const last = index === dayPlan.sets.length - 1;
                        return (
                          <div key={index} className={cn('rounded-2xl py-3 text-center', last ? 'bg-primary text-primary-foreground' : 'bg-card')}>
                            <p className="font-display text-3xl font-bold leading-none tabular-nums">
                              {reps}
                              {last && '+'}
                            </p>
                            <p className="mt-1 text-[10px] font-semibold uppercase opacity-75">{last ? t('max') : t('seria {n}', { n: index + 1 })}</p>
                          </div>
                        );
                      })}
                    </div>
                    <p className="mt-3 text-sm text-muted-foreground">
                      {pushupsCount(dayPlan.total)} · {t('przerwa {seconds} s', { seconds: plannedRest })}
                    </p>
                    <p className="mt-4 text-sm text-muted-foreground">
                      {t('Serie kończą się same po ostatniej pompce. W ostatniej zrób tyle, ile dasz radę — co najmniej {reps}.', {
                        reps: dayPlan.sets[dayPlan.sets.length - 1],
                      })}
                    </p>
                  </>
                )}
                {mode === 'test' && (
                  <>
                    <Target className="h-8 w-8 text-primary" />
                    <h1 className="mt-3 font-display text-[2.5rem] font-bold uppercase leading-none">{t('Test maksymalny')}</h1>
                    <p className="mt-3 text-sm text-muted-foreground">
                      {t('Zrób tyle pompek, ile dasz radę, w jednej serii i w dobrej technice. Możesz chwilę odpocząć w podporze, ale nie klękaj.')}
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {requested === 'training'
                        ? state.needsTest
                          ? t('Poziom ukończony — wynik testu ustawi kolejny.')
                          : t('Najpierw test: na jego podstawie dobierzemy poziom planu.')
                        : t('Wynik ustawi poziom planu od nowa, od dnia 1.')}
                    </p>
                  </>
                )}
                {mode === 'free' && (
                  <>
                    <Zap className="h-8 w-8 text-primary" />
                    <h1 className="mt-3 font-display text-[2.5rem] font-bold uppercase leading-none">{t('Wolny trening')}</h1>
                    <p className="mt-3 text-sm text-muted-foreground">
                      {t('Licz dowolne serie bez planu. Wynik trafi do statystyk, ale nie przesunie planu.')}
                    </p>
                    <p className="mt-2 text-sm text-muted-foreground">{t('Przerwa między seriami: {seconds} s.', { seconds: plannedRest })}</p>
                  </>
                )}

                <div className="mt-6">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('Liczenie')}</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'tap', icon: Hand, label: t('Dotyk ekranu') },
                        { id: 'proximity', icon: Smartphone, label: t('Czujnik zbliżeniowy') },
                      ] as const
                    ).map(option => {
                      const disabled = option.id === 'proximity' && !proximityAvailable;
                      const selected = settings.countMethod === option.id && !disabled;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          disabled={disabled}
                          aria-pressed={selected}
                          onClick={() => updateSettings({ countMethod: option.id })}
                          className={cn(
                            'flex items-center gap-2 rounded-2xl border px-3 py-3 text-left text-sm font-semibold disabled:opacity-45',
                            selected ? 'border-primary bg-primary/10' : 'border-border bg-card'
                          )}
                        >
                          <option.icon className={cn('h-5 w-5 shrink-0', selected ? 'text-primary' : 'text-muted-foreground')} />
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                  {!proximityAvailable && (
                    <p className="mt-2 text-xs text-muted-foreground">{t('Czujnik zbliżeniowy działa w aplikacji na Androida.')}</p>
                  )}
                  <p className="mt-3 rounded-2xl bg-card p-3 text-sm text-muted-foreground">
                    {settings.countMethod === 'proximity' && proximityAvailable
                      ? t('Połóż telefon ekranem do góry pod klatką piersiową. Każde zejście w dół liczy się jako pompka.')
                      : t('Połóż telefon na podłodze pod twarzą i przy każdej pompce dotknij ekranu nosem lub klatką.')}
                  </p>
                </div>
              </div>

              <Button size="lg" className="mt-6 w-full" onClick={start}>
                {t('Start')}
              </Button>
            </div>
          ))}

        {phase === 'countdown' && (
          <div className="grid flex-1 place-items-center text-center">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t('Przygotuj się')}</p>
              <p key={countdown} className="mt-2 font-display text-[9rem] font-bold leading-none tabular-nums animate-in zoom-in-50 fade-in duration-300">
                {Math.max(1, countdown)}
              </p>
              <p className="mt-4 text-sm text-muted-foreground">{countHint}</p>
            </div>
          </div>
        )}

        {phase === 'set' && (
          <div className="flex flex-1 flex-col items-center py-4">
            <p className="text-center text-sm font-semibold text-muted-foreground">
              {snapshot?.mode === 'training'
                ? isLastSet
                  ? t('Ostatnia seria — co najmniej {reps}', { reps: target ?? 0 })
                  : t('Seria {n} z {count}', { n: setIndex + 1, count: targets?.length ?? 0 })
                : snapshot?.mode === 'test'
                  ? t('Ile dasz radę?')
                  : t('Seria {n}', { n: setIndex + 1 })}
            </p>

            <button
              type="button"
              aria-label={t('Policz pompkę')}
              onPointerDown={event => {
                event.preventDefault();
                addRep('tap');
              }}
              className="relative my-auto grid aspect-square w-[min(84vw,24rem)] touch-manipulation select-none place-items-center rounded-full bg-primary text-primary-foreground shadow-lifted ring-8 ring-primary/20 transition-transform active:scale-[0.97]"
            >
              <span className="text-center">
                <span key={count} className="block font-display text-[8rem] font-bold leading-none tabular-nums animate-in zoom-in-90 duration-150">
                  {target !== null && !isLastSet ? Math.max(0, target - count) : count}
                </span>
                <span className="mt-1 block text-sm font-semibold uppercase tracking-wide opacity-80">
                  {target !== null && !isLastSet ? t('zostało') : target !== null && count < target ? t('cel: {reps}', { reps: target }) : t('powtórzeń')}
                </span>
              </span>
            </button>

            <p className="mb-4 text-center text-xs text-muted-foreground">{countHint}</p>
            <div className="flex w-full max-w-md items-center gap-3">
              <Button variant="secondary" size="icon" className="h-14 w-14 shrink-0 rounded-full" onClick={removeRep} aria-label={t('Odejmij jedną')}>
                <Minus className="h-5 w-5" />
              </Button>
              <Button variant={isLastSet ? 'volt' : 'outline'} size="lg" className="flex-1" onClick={finishSet}>
                <Check />
                {isLastSet ? (snapshot?.mode === 'test' ? t('Zakończ test') : t('Zakończ serię')) : t('Nie dam rady więcej')}
              </Button>
            </div>
          </div>
        )}

        {phase === 'rest' && (
          <div className="flex flex-1 flex-col items-center py-4">
            <p className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">{t('Przerwa')}</p>
            <div className="my-auto">
              <RestRing progress={timer.progress}>
                <p className="font-display text-[5.5rem] font-bold leading-none tabular-nums">{formatClock(timer.timeRemaining)}</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {snapshot?.mode === 'training' && target !== null
                    ? isLastSet
                      ? t('Dalej: ostatnia seria, min. {reps}', { reps: target })
                      : t('Dalej: {reps} pompek', { reps: target })
                    : t('Ostatnia seria: {reps}', { reps: sets[sets.length - 1] ?? 0 })}
                </p>
              </RestRing>
            </div>
            <div className="flex w-full max-w-md gap-3">
              <Button variant="secondary" size="lg" className="flex-1" onClick={() => timer.addTime(30)}>
                <Plus />
                {t('30 s')}
              </Button>
              <Button size="lg" className="flex-1" onClick={() => timer.skip()}>
                <SkipForward />
                {t('Pomiń')}
              </Button>
            </div>
            <button type="button" onClick={endEarly} className="mt-3 py-2 text-sm font-semibold text-muted-foreground active:text-foreground">
              {snapshot?.mode === 'free' ? t('Zakończ trening') : t('Zakończ wcześniej')}
            </button>
          </div>
        )}

        {phase === 'summary' && snapshot && summary && (
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col py-4">
            <div className="flex-1">
              <div className="text-center">
                {snapshot.mode === 'test' && summary.maxSet >= PUSHUP_GOAL ? (
                  <Trophy className="mx-auto h-10 w-10 text-volt" />
                ) : (
                  <Check className="mx-auto h-10 w-10 text-primary" />
                )}
                <p className="mt-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                  {snapshot.mode === 'test' ? t('Twój wynik') : t('Razem')}
                </p>
                <p className="font-display text-[6rem] font-bold leading-none tabular-nums">{snapshot.mode === 'test' ? summary.maxSet : summary.total}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {formatClock(durationSec)}
                  {snapshot.mode !== 'test' && editedSets.length > 0 ? ` · ${formatSets(editedSets)}` : ''}
                </p>
              </div>

              {snapshot.mode === 'test' ? (
                <div className="mt-6 space-y-3">
                  <div className="flex items-center justify-between rounded-2xl bg-card px-4 py-3">
                    <span className="text-sm font-semibold">{t('Popraw wynik')}</span>
                    <Stepper value={editedSets[0] ?? 0} onChange={value => setEditedSets([value])} label={t('Wynik testu')} />
                  </div>
                  <div className="rounded-2xl bg-primary/10 p-4">
                    <p className="text-sm font-semibold">
                      {state.started && summary.next!.level > snapshot.level
                        ? t('Awans: {level}!', { level: levelLabel(summary.next!.level) })
                        : t('Twój poziom: {level}', { level: levelLabel(summary.next!.level) })}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t('Wynik testu {range} · zaczynasz od dnia 1.', { range: levelRange(levelForMax(summary.maxSet)) })}
                    </p>
                    {summary.maxSet >= PUSHUP_GOAL && (
                      <p className="mt-2 text-sm font-semibold text-volt">{t('{goal} pompek w jednej serii — cel osiągnięty!', { goal: PUSHUP_GOAL })}</p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="mt-6">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('Serie — popraw, jeśli coś się nie policzyło')}</p>
                  <ol className="divide-y divide-border/50 rounded-2xl bg-card">
                    {editedSets.map((reps, index) => {
                      const goal = snapshot.targets?.[index];
                      return (
                        <li key={index} className="flex items-center justify-between px-4 py-2">
                          <span className="text-sm">
                            <span className="font-semibold">{t('Seria {n}', { n: index + 1 })}</span>
                            {goal !== undefined && (
                              <span className={cn('ml-2 text-xs', reps >= goal ? 'text-muted-foreground' : 'text-destructive')}>
                                {t('cel {reps}', { reps: index === (snapshot.targets?.length ?? 0) - 1 ? `${goal}+` : goal })}
                              </span>
                            )}
                          </span>
                          <Stepper
                            value={reps}
                            label={t('Seria {n}', { n: index + 1 })}
                            onChange={value => setEditedSets(current => current.map((old, i) => (i === index ? value : old)))}
                          />
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}

              {snapshot.mode === 'training' && summary.next && (
                <div className="mt-5">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t('Jak poszło?')}</p>
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('Ocena trudności')}>
                    {(['easy', 'ok', 'hard'] as const).map(value => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={feedback === value}
                        onClick={() => {
                          haptic('tap');
                          setFeedback(value);
                        }}
                        className={cn(
                          'rounded-2xl border px-2 py-3 text-sm font-semibold',
                          feedback === value ? 'border-primary bg-primary/10' : 'border-border bg-card'
                        )}
                      >
                        {FEEDBACK_LABELS[value]}
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 rounded-2xl bg-card p-3 text-sm">
                    {!summary.completed
                      ? t('Nie wszystkie serie wyszły — następnym razem powtórzysz ten dzień. To normalne, siła przyjdzie.')
                      : summary.next.needsTest
                        ? t('Poziom ukończony! Po dniu odpoczynku zrób test.')
                        : summary.next.day === snapshot.day
                          ? t('Powtórzysz ten dzień, żeby wzmocnić podstawy.')
                          : t('Następny trening: {level}, dzień {day}.', { level: levelLabel(summary.next.level), day: summary.next.day })}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-6 space-y-2">
              <Button
                size="lg"
                className="w-full"
                onClick={() => void save()}
                disabled={saving || (snapshot.mode !== 'test' && summary.total === 0)}
              >
                {saving ? <Loader2 className="animate-spin" /> : <Check />}
                {t('Zapisz')}
              </Button>
              <Button variant="ghost" className="w-full text-muted-foreground" onClick={() => setConfirmQuit(true)}>
                {t('Odrzuć')}
              </Button>
            </div>
          </div>
        )}
      </main>

      <AlertDialog open={confirmQuit} onOpenChange={setConfirmQuit}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{phase === 'summary' ? t('Odrzucić wynik?') : t('Przerwać trening?')}</AlertDialogTitle>
            <AlertDialogDescription>{t('Ta sesja nie zostanie zapisana.')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Wróć')}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground"
              onClick={() => {
                timer.reset();
                stopSpeaking();
                goBack();
              }}
            >
              {phase === 'summary' ? t('Odrzuć') : t('Przerwij')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
