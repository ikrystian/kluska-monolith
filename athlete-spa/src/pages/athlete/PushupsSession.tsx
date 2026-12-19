import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Check, Hand, Loader2, Minus, Play, Plus, SkipForward, Smartphone, Target, Trophy, Volume2, VolumeX, X, Zap } from 'lucide-react';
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
import { photos, PHOTO_FOCUS } from '@/lib/photos';
import { cn } from '@/lib/utils';
import type { PushupFeedback } from '@/models/types';
import {
  DAYS_PER_LEVEL,
  PUSHUP_GOAL,
  estimateMinutes,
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
  levelLabel,
  levelRange,
  pushupsCount,
} from '@/components/pushups/pushups-format';
import { SetStrip, Stepper } from '@/components/pushups/pushups-ui';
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

/** Ring that empties as the rest runs out; turns to the result colour for the last seconds. */
function RestRing({ progress, closing, children }: { progress: number; closing: boolean; children: ReactNode }) {
  const radius = 120;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative grid aspect-square w-[min(76vw,19rem)] place-items-center">
      <svg viewBox="0 0 256 256" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx="128" cy="128" r={radius} fill="none" stroke="hsl(var(--border))" strokeWidth="4" />
        <circle
          cx="128"
          cy="128"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * Math.min(1, Math.max(0, progress))}
          className={cn('transition-[stroke-dashoffset] duration-300 ease-linear', closing ? 'text-volt' : 'text-primary')}
        />
      </svg>
      <div className="relative text-center">{children}</div>
    </div>
  );
}

/** One choice in a row of hairline-divided options (counting method, difficulty). */
function Choice({ selected, disabled, onClick, children, role = 'radio' }: { selected: boolean; disabled?: boolean; onClick: () => void; children: ReactNode; role?: string }) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'relative flex items-center justify-center gap-2 px-2 py-3 text-sm font-semibold transition-colors disabled:opacity-40',
        selected ? 'text-foreground' : 'text-muted-foreground active:bg-secondary'
      )}
    >
      {selected && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-primary" />}
      {children}
    </button>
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
  const counting = target !== null && !isLastSet;
  const setLabel =
    snapshot?.mode === 'training'
      ? isLastSet
        ? t('Ostatnia seria — co najmniej {reps}', { reps: target ?? 0 })
        : t('Seria {n} z {count}', { n: setIndex + 1, count: targets?.length ?? 0 })
      : snapshot?.mode === 'test'
        ? t('Ile dasz radę?')
        : t('Seria {n}', { n: setIndex + 1 });
  const goalReached = snapshot?.mode === 'test' && summary !== null && summary.maxSet >= PUSHUP_GOAL;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background pb-[env(safe-area-inset-bottom)] text-foreground">
      {/* Intro opens on a photo, like every first screen of the app. */}
      {phase === 'intro' && !isLoading && (
        <section className="on-photo relative isolate shrink-0 overflow-hidden bg-neutral-900">
          <img
            src={photos.startDark}
            alt=""
            aria-hidden
            className="absolute inset-0 -z-10 h-full w-full object-cover"
            style={{ objectPosition: PHOTO_FOCUS[photos.startDark] }}
          />
          <span aria-hidden className="photo-scrim absolute inset-0 -z-10" />
          <div className="flex min-h-[15rem] flex-col justify-end px-5 pb-5 pt-[calc(4rem+env(safe-area-inset-top))]">
            <p className="eyebrow">{mode === 'training' ? modeTitle : mode === 'test' ? t('Jedna seria, ile dasz radę') : t('Bez wpływu na plan')}</p>
            <h1 className="font-poster mt-2 text-[3.5rem]">
              {mode === 'training' ? t('Dzisiejszy trening') : mode === 'test' ? t('Test maksymalny') : t('Wolny trening')}
            </h1>
          </div>
        </section>
      )}

      {/* Top bar: floats over the intro photo, sits on the background elsewhere. */}
      <header
        className={cn(
          'z-10 flex h-14 shrink-0 items-center gap-2 px-3',
          phase === 'intro' && !isLoading ? 'on-photo absolute inset-x-0 top-[env(safe-area-inset-top)]' : 'mt-[env(safe-area-inset-top)]'
        )}
      >
        <button type="button" onClick={close} aria-label={t('Zamknij')} className="press grid h-11 w-11 place-items-center rounded-full active:bg-secondary/60">
          <X className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          {phase !== 'intro' && (
            <>
              <p className="eyebrow truncate">{snapshot?.mode === 'training' ? `${levelLabel(snapshot.level)} · ${dayLabel(snapshot.day, DAYS_PER_LEVEL)}` : modeTitle}</p>
              {active && <p className="num mt-0.5 text-[1.125rem]">{formatClock(elapsed)}</p>}
            </>
          )}
        </div>
        <button
          type="button"
          onClick={() => updateSettings({ voice: !settings.voice })}
          aria-label={settings.voice ? t('Wyłącz liczenie na głos') : t('Włącz liczenie na głos')}
          aria-pressed={settings.voice}
          className="press grid h-11 w-11 place-items-center rounded-full active:bg-secondary/60"
        >
          {settings.voice ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-muted-foreground" />}
        </button>
      </header>

      {/* The day's five sets: done ones in the result colour, the current one underlined. */}
      {targets && (phase === 'countdown' || phase === 'set' || phase === 'rest') && <SetStrip sets={targets} done={sets} current={setIndex} className="shrink-0" />}

      <main className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {phase === 'intro' &&
          (isLoading ? (
            <div className="grid flex-1 place-items-center">
              <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pb-4">
              <div className="flex-1">
                {mode === 'training' && (
                  <>
                    <SetStrip sets={dayPlan.sets} size="lg" />
                    <div className="grid grid-cols-3 divide-x divide-border border-b border-border">
                      {(
                        [
                          [t('Razem'), String(dayPlan.total)],
                          [t('Przerwa'), `${plannedRest} s`],
                          [t('Czas'), `~${estimateMinutes(dayPlan.sets, plannedRest)} min`],
                        ] as const
                      ).map(([label, value]) => (
                        <div key={label} className="px-3 py-3 first:pl-0">
                          <p className="eyebrow">{label}</p>
                          <p className="num mt-1 text-[1.5rem]">{value}</p>
                        </div>
                      ))}
                    </div>
                    <p className="font-deck mt-4 text-[1.0625rem] leading-snug text-muted-foreground">
                      {t('Serie kończą się same po ostatniej pompce. W ostatniej zrób tyle, ile dasz radę — co najmniej {reps}.', {
                        reps: dayPlan.sets[dayPlan.sets.length - 1],
                      })}
                    </p>
                  </>
                )}
                {mode === 'test' && (
                  <div className="space-y-2 pt-5">
                    <p className="font-deck text-[1.0625rem] leading-snug">
                      {t('Zrób tyle pompek, ile dasz radę, w jednej serii i w dobrej technice. Możesz chwilę odpocząć w podporze, ale nie klękaj.')}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {requested === 'training'
                        ? state.needsTest
                          ? t('Poziom ukończony — wynik testu ustawi kolejny.')
                          : t('Najpierw test: na jego podstawie dobierzemy poziom planu.')
                        : t('Wynik ustawi poziom planu od nowa, od dnia 1.')}
                    </p>
                  </div>
                )}
                {mode === 'free' && (
                  <div className="space-y-2 pt-5">
                    <p className="font-deck text-[1.0625rem] leading-snug">
                      {t('Licz dowolne serie bez planu. Wynik trafi do statystyk, ale nie przesunie planu.')}
                    </p>
                    <p className="text-sm text-muted-foreground">{t('Przerwa między seriami: {seconds} s.', { seconds: plannedRest })}</p>
                  </div>
                )}

                <div className="rule mt-6 pt-3">
                  <p className="eyebrow">{t('Liczenie')}</p>
                  <div className="mt-2 grid grid-cols-2 divide-x divide-border border-y border-border" role="radiogroup" aria-label={t('Liczenie')}>
                    {(
                      [
                        { id: 'tap', icon: Hand, label: t('Dotyk ekranu') },
                        { id: 'proximity', icon: Smartphone, label: t('Czujnik zbliżeniowy') },
                      ] as const
                    ).map(option => {
                      const disabled = option.id === 'proximity' && !proximityAvailable;
                      const selected = settings.countMethod === option.id && !disabled;
                      return (
                        <Choice key={option.id} selected={selected} disabled={disabled} onClick={() => updateSettings({ countMethod: option.id })}>
                          <option.icon className={cn('h-4 w-4 shrink-0', selected && 'text-primary')} />
                          {option.label}
                        </Choice>
                      );
                    })}
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">
                    {settings.countMethod === 'proximity' && proximityAvailable
                      ? t('Połóż telefon ekranem do góry pod klatką piersiową. Każde zejście w dół liczy się jako pompka.')
                      : t('Połóż telefon na podłodze pod twarzą i przy każdej pompce dotknij ekranu nosem lub klatką.')}
                  </p>
                  {!proximityAvailable && <p className="mt-1 text-xs text-muted-foreground">{t('Czujnik zbliżeniowy działa w aplikacji na Androida.')}</p>}
                </div>
              </div>

              <Button size="lg" className="mt-6 w-full" onClick={start}>
                {mode === 'test' ? <Target /> : mode === 'free' ? <Zap /> : <Play />}
                {t('Start')}
              </Button>
            </div>
          ))}

        {phase === 'countdown' && (
          <div className="grid flex-1 place-items-center px-5 text-center">
            <div>
              <p className="eyebrow">{t('Przygotuj się')}</p>
              <p key={countdown} className="font-poster mt-2 text-[10rem] tabular-nums animate-in zoom-in-50 fade-in duration-300">
                {Math.max(1, countdown)}
              </p>
              <p className="font-deck mt-2 text-[1.0625rem] text-muted-foreground">{countHint}</p>
            </div>
          </div>
        )}

        {phase === 'set' && (
          <>
            {/* The whole middle of the screen counts: a nose or a chest finds it without looking. */}
            <button
              type="button"
              aria-label={t('Policz pompkę')}
              onPointerDown={event => {
                event.preventDefault();
                addRep('tap');
              }}
              className="relative flex flex-1 touch-manipulation select-none flex-col items-center justify-center px-5 text-center transition-colors active:bg-secondary/50"
            >
              <span className="eyebrow">{setLabel}</span>
              <span key={count} className={cn('font-poster mt-2 block text-[11rem] tabular-nums animate-in zoom-in-95 duration-200', !counting && count > 0 && target !== null && count >= target && 'text-volt')}>
                {counting ? Math.max(0, (target ?? 0) - count) : count}
              </span>
              <span className="font-label mt-1 block text-[12px] font-semibold text-muted-foreground">
                {counting ? t('zostało') : target !== null && count < target ? t('cel: {reps}', { reps: target }) : t('powtórzeń')}
              </span>
              {target !== null && (
                <span aria-hidden className="mt-6 block h-1 w-48 bg-border">
                  <span className="block h-full bg-lime transition-[width] duration-200" style={{ width: `${Math.min(100, (count / Math.max(1, target)) * 100)}%` }} />
                </span>
              )}
              <span className="mt-6 block text-xs text-muted-foreground">{countHint}</span>
            </button>

            <div className="mx-auto flex w-full max-w-md shrink-0 items-center gap-3 border-t border-border px-5 py-4">
              <Button variant="outline" size="icon" className="h-12 w-12 shrink-0" onClick={removeRep} aria-label={t('Odejmij jedną')}>
                <Minus className="h-5 w-5" />
              </Button>
              <Button variant={isLastSet ? 'volt' : 'outline'} size="lg" className="flex-1" onClick={finishSet}>
                <Check />
                {isLastSet ? (snapshot?.mode === 'test' ? t('Zakończ test') : t('Zakończ serię')) : t('Nie dam rady więcej')}
              </Button>
            </div>
          </>
        )}

        {phase === 'rest' && (
          <div className="flex flex-1 flex-col items-center px-5 py-4">
            <p className="eyebrow">{t('Przerwa')}</p>
            <div className="my-auto">
              <RestRing progress={timer.progress} closing={timer.timeRemaining <= 5}>
                <p className="num text-[5.5rem]">{formatClock(timer.timeRemaining)}</p>
                <p className="font-deck mt-2 text-[1rem] text-muted-foreground">
                  {snapshot?.mode === 'training' && target !== null
                    ? isLastSet
                      ? t('Dalej: ostatnia seria, min. {reps}', { reps: target })
                      : t('Dalej: {reps} pompek', { reps: target })
                    : t('Ostatnia seria: {reps}', { reps: sets[sets.length - 1] ?? 0 })}
                </p>
              </RestRing>
            </div>
            <div className="flex w-full max-w-md gap-3">
              <Button variant="outline" size="lg" className="flex-1" onClick={() => timer.addTime(30)}>
                <Plus />
                {t('30 s')}
              </Button>
              <Button size="lg" className="flex-1" onClick={() => timer.skip()}>
                <SkipForward />
                {t('Pomiń')}
              </Button>
            </div>
            <button type="button" onClick={endEarly} className="press font-label mt-3 py-2 text-[11px] font-semibold text-muted-foreground active:text-foreground">
              {snapshot?.mode === 'free' ? t('Zakończ trening') : t('Zakończ wcześniej')}
            </button>
          </div>
        )}

        {phase === 'summary' && snapshot && summary && (
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-5 pb-4">
            <div className="flex-1">
              <p className="eyebrow flex items-center gap-1.5">
                {goalReached ? <Trophy className="h-3.5 w-3.5 text-volt" /> : <Check className="h-3.5 w-3.5 text-volt" />}
                {snapshot.mode === 'test' ? t('Twój wynik') : t('Razem')}
              </p>
              <p className="font-poster mt-1 text-[7rem] tabular-nums text-volt">{snapshot.mode === 'test' ? summary.maxSet : summary.total}</p>

              <div className="mt-2 grid grid-cols-3 divide-x divide-border border-y border-border">
                {(
                  [
                    [t('Czas'), formatClock(durationSec)],
                    [t('Serie'), String(editedSets.length)],
                    [t('Najlepsza'), String(summary.maxSet)],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="px-3 py-3 first:pl-0">
                    <p className="eyebrow">{label}</p>
                    <p className="num mt-1 text-[1.5rem]">{value}</p>
                  </div>
                ))}
              </div>

              {snapshot.mode === 'test' ? (
                <>
                  <div className="flex items-center justify-between border-b border-border py-3">
                    <span className="text-[15px] font-semibold">{t('Popraw wynik')}</span>
                    <Stepper value={editedSets[0] ?? 0} onChange={value => setEditedSets([value])} label={t('Wynik testu')} />
                  </div>
                  <div className="relative mt-5 pl-4">
                    <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-lime" />
                    <p className="font-display text-[1.5rem] font-extrabold uppercase leading-none">
                      {state.started && summary.next!.level > snapshot.level
                        ? t('Awans: {level}!', { level: levelLabel(summary.next!.level) })
                        : t('Twój poziom: {level}', { level: levelLabel(summary.next!.level) })}
                    </p>
                    <p className="mt-1.5 text-sm text-muted-foreground">
                      {t('Wynik testu {range} · zaczynasz od dnia 1.', { range: levelRange(levelForMax(summary.maxSet)) })}
                    </p>
                    {goalReached && <p className="mt-2 text-sm font-semibold text-volt">{t('{goal} pompek w jednej serii — cel osiągnięty!', { goal: PUSHUP_GOAL })}</p>}
                  </div>
                </>
              ) : (
                <div className="mt-5">
                  <p className="eyebrow mb-1">{t('Serie — popraw, jeśli coś się nie policzyło')}</p>
                  <ol className="divide-y divide-border border-y border-border">
                    {editedSets.map((reps, index) => {
                      const goal = snapshot.targets?.[index];
                      return (
                        <li key={index} className="flex items-center justify-between py-2">
                          <span>
                            <span className="font-label block text-[11px] font-semibold text-muted-foreground">{t('Seria {n}', { n: index + 1 })}</span>
                            {goal !== undefined && (
                              <span className={cn('text-xs', reps >= goal ? 'text-volt' : 'text-destructive')}>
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
                  <p className="eyebrow mb-1">{t('Jak poszło?')}</p>
                  <div className="grid grid-cols-3 divide-x divide-border border-y border-border" role="radiogroup" aria-label={t('Ocena trudności')}>
                    {(['easy', 'ok', 'hard'] as const).map(value => (
                      <Choice
                        key={value}
                        selected={feedback === value}
                        onClick={() => {
                          haptic('tap');
                          setFeedback(value);
                        }}
                      >
                        {FEEDBACK_LABELS[value]}
                      </Choice>
                    ))}
                  </div>
                  <div className="relative mt-4 pl-4">
                    <span aria-hidden className={cn('absolute inset-y-0 left-0 w-[3px]', summary.completed ? 'bg-lime' : 'bg-destructive')} />
                    <p className="font-deck text-[1.0625rem] leading-snug">
                      {!summary.completed
                        ? t('Nie wszystkie serie wyszły — następnym razem powtórzysz ten dzień. To normalne, siła przyjdzie.')
                        : summary.next.needsTest
                          ? t('Poziom ukończony! Po dniu odpoczynku zrób test.')
                          : summary.next.day === snapshot.day
                            ? t('Powtórzysz ten dzień, żeby wzmocnić podstawy.')
                            : t('Następny trening: {level}, dzień {day}.', { level: levelLabel(summary.next.level), day: summary.next.day })}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 space-y-2">
              <Button size="lg" className="w-full" onClick={() => void save()} disabled={saving || (snapshot.mode !== 'test' && summary.total === 0)}>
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
