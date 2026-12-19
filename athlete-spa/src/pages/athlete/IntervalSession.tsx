import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSWRConfig } from 'swr';
import { Check, Flag, Loader2, Pause, Play, RotateCcw, SkipBack, SkipForward, Volume2, VolumeX, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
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
import { useCreateDoc, useDoc, useUser } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { useIntervalTimers } from '@/hooks/useIntervalTimers';
import { useWakeLock } from '@/hooks/useWakeLock';
import { SCREEN_BACK_EVENT } from '@/hooks/useAndroidBackButton';
import { haptic } from '@/lib/haptics';
import { beep, speak, stopSpeaking, unlockAudio } from '@/lib/pushups/cues';
import { cancelCue, scheduleVibrationCue } from '@/lib/cue-audio';
import { getIntervalSettings, useIntervalSettings } from '@/lib/intervals/settings';
import { buildTimeline, formatDuration, type Segment, type SegmentKind } from '@/lib/intervals/timeline';
import {
  EFFORT_LABELS,
  configSnapshot,
  emptyProgress,
  isIntervalLog,
  summarizeRun,
  type RunProgress,
} from '@/lib/intervals/session-log';
import { clearActiveInterval, readActiveInterval, writeActiveInterval, type ActiveIntervalSession } from '@/lib/intervals/active-session';
import { SEGMENT_FILL } from '@/components/intervals/interval-colors';
import type { IntervalConfig, IntervalEffort, WorkoutLog } from '@/models/types';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

const BACK_PATH = '/athlete/log';
const TICK_MS = 100;
/** Background cues are scheduled natively for this many upcoming changes. */
const BACKGROUND_CUES = 40;
const cueId = (index: number) => `interval-cue-${index}`;

/** Work in the action colour, rest in the result colour, the rest on the plain background. */
const THEME: Record<SegmentKind, string> = {
  prepare: 'bg-background text-foreground',
  warmup: 'bg-background text-foreground',
  work: 'bg-primary text-primary-foreground',
  rest: 'bg-lime text-lime-foreground',
  setRest: 'bg-background text-foreground',
  cooldown: 'bg-background text-foreground',
};

/** Icon colour inside the solid play/pause disc: the screen's background colour. */
const INVERT: Record<SegmentKind, string> = {
  prepare: 'text-background',
  warmup: 'text-background',
  work: 'text-primary',
  rest: 'text-lime',
  setRest: 'text-background',
  cooldown: 'text-background',
};

type Status = 'running' | 'paused' | 'done';

interface Clock {
  index: number;
  /** Running: wall-clock end of the current segment. */
  endsAt: number;
  /** Paused: what was left of it. */
  remainingMs: number;
}

/** What is being run and where it came from — stored on the log when it is saved. */
interface Meta {
  key: string | null;
  logId: string | null;
  timerId?: string;
  presetKey?: string;
  name: string;
  config: IntervalConfig;
}

export default function IntervalSessionPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const key = params.get('key');
  const logParam = params.get('log');
  const resume = params.get('resume') === '1';
  const { user } = useUser();
  const { toast } = useToast();
  const { mutate } = useSWRConfig();
  const { createDoc, isLoading: saving } = useCreateDoc();
  const { find, isLoading: timersLoading } = useIntervalTimers();
  const entry = find(key);
  const { data: repeatLog, isLoading: repeatLoading } = useDoc<WorkoutLog>('workoutLogs', logParam);
  const [settings, updateSettings] = useIntervalSettings();

  // Fixed when the session starts, so an edit synced from elsewhere can't reshuffle it mid-way.
  const [meta, setMeta] = useState<Meta | null>(null);
  const [segments, setSegments] = useState<Segment[] | null>(null);
  const [status, setStatus] = useState<Status>('running');
  const [clock, setClock] = useState<Clock>({ index: 0, endsAt: 0, remainingMs: 0 });
  const [now, setNow] = useState(() => Date.now());
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [conflict, setConflict] = useState<ActiveIntervalSession | null>(null);
  const [missing, setMissing] = useState(false);
  const [effort, setEffort] = useState<IntervalEffort>('ok');
  const [notes, setNotes] = useState('');

  const initializedRef = useRef(false);
  const progressRef = useRef<RunProgress>({ spentMs: [], done: [], skipped: 0 });
  const startedAtRef = useRef(0);
  const finishedAtRef = useRef(0);
  const pausedMsRef = useRef(0);
  const pauseStartedAtRef = useRef(0);
  const lastBeepRef = useRef<{ index: number; second: number }>({ index: -1, second: -1 });
  const halfwayRef = useRef(-1);
  const statusRef = useRef(status);
  statusRef.current = status;
  const clockRef = useRef(clock);
  clockRef.current = clock;

  const announce = useCallback((segment: Segment, list: Segment[], index: number) => {
    const { beep: withBeep, voice } = getIntervalSettings();
    haptic(segment.kind === 'work' ? 'impact' : 'success');
    if (withBeep) beep(true);
    if (!voice) return;
    const isLastWork = segment.kind === 'work' && !list.slice(index + 1).some(next => next.kind === 'work');
    speak(isLastWork ? t('{label}. Ostatni interwał!', { label: segment.label }) : segment.label);
  }, []);

  const begin = useCallback(
    (nextMeta: Meta) => {
      const list = buildTimeline(nextMeta.config);
      unlockAudio();
      const at = Date.now();
      progressRef.current = emptyProgress(list);
      startedAtRef.current = at;
      finishedAtRef.current = 0;
      pausedMsRef.current = 0;
      lastBeepRef.current = { index: -1, second: -1 };
      halfwayRef.current = -1;
      setMeta(nextMeta);
      setSegments(list);
      setClock({ index: 0, endsAt: at + list[0].seconds * 1000, remainingMs: 0 });
      setNow(at);
      setStatus('running');
      setEffort('ok');
      setNotes('');
      announce(list[0], list, 0);
    },
    [announce]
  );

  /** Back to a session saved on the device — paused, the time it was away counted as a pause. */
  const restore = useCallback((active: ActiveIntervalSession) => {
    const at = Date.now();
    progressRef.current = active.progress;
    startedAtRef.current = active.startedAt;
    finishedAtRef.current = active.finishedAt ?? 0;
    lastBeepRef.current = { index: -1, second: -1 };
    halfwayRef.current = active.index;
    setMeta({ key: active.key, logId: active.logId, timerId: active.timerId, presetKey: active.presetKey, name: active.name, config: active.config });
    setSegments(active.segments);
    setNow(at);
    if (active.status === 'done') {
      pausedMsRef.current = active.pausedMs;
      setClock({ index: active.index, endsAt: 0, remainingMs: 0 });
      setStatus('done');
    } else {
      pausedMsRef.current = active.pausedMs + Math.max(0, at - active.savedAt);
      pauseStartedAtRef.current = at;
      setClock({ index: active.index, endsAt: 0, remainingMs: active.remainingMs });
      setStatus('paused');
    }
  }, []);

  // Pick what to run: a session left on the device, a log to repeat, or a timer.
  useEffect(() => {
    if (initializedRef.current) return;
    const active = readActiveInterval();
    const matches = !!active && (resume || (!!logParam && active.logId === logParam) || (!!key && !logParam && active.key === key));
    if (active && matches) {
      initializedRef.current = true;
      restore(active);
      return;
    }
    let next: Meta | null = null;
    if (logParam) {
      if (repeatLoading) return;
      if (repeatLog && isIntervalLog(repeatLog)) {
        const { interval } = repeatLog;
        next = { key: interval.timerKey ?? null, logId: repeatLog.id, timerId: interval.timerId, presetKey: interval.presetKey, name: repeatLog.workoutName, config: interval.config };
      }
    } else if (key) {
      if (!entry && timersLoading) return;
      if (entry) next = { key: entry.key, logId: null, timerId: entry.doc && !entry.preset ? entry.doc.id : undefined, presetKey: entry.preset?.key, name: entry.config.name, config: entry.config };
    }
    initializedRef.current = true;
    if (!next) {
      setMissing(true);
      return;
    }
    // Starting something else while a session waits unfinished: ask first.
    if (active && active.status !== 'done') {
      setConflict(active);
      setMeta(next);
      return;
    }
    begin(next);
  }, [key, logParam, resume, entry, timersLoading, repeatLog, repeatLoading, begin, restore]);

  const running = status === 'running' && !!segments;
  useWakeLock(status !== 'done' && !!segments);

  /** Books the time a segment ran; `natural` — it reached its end. */
  const recordLeave = useCallback(
    (index: number, elapsedMs: number, natural: boolean) => {
      const list = segments;
      if (!list?.[index]) return;
      const full = list[index].seconds * 1000;
      const progress = progressRef.current;
      progress.spentMs[index] = natural ? full : Math.max(progress.spentMs[index] ?? 0, Math.min(full, elapsedMs));
      if (natural || elapsedMs >= full - 500) progress.done[index] = true;
    },
    [segments]
  );

  const finish = useCallback(
    (natural: boolean) => {
      const at = Date.now();
      if (statusRef.current === 'paused' && pauseStartedAtRef.current) pausedMsRef.current += at - pauseStartedAtRef.current;
      finishedAtRef.current = at;
      setStatus('done');
      stopSpeaking();
      if (!natural) return;
      haptic('celebrate');
      if (getIntervalSettings().beep) {
        beep(true);
        window.setTimeout(() => beep(true), 220);
      }
      if (getIntervalSettings().voice) window.setTimeout(() => speak(t('Koniec. Dobra robota!')), 450);
    },
    []
  );

  // The clock: wall-clock based, so a throttled or backgrounded tab catches up instead of drifting.
  useEffect(() => {
    if (!running || !segments) return;
    const id = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      const prev = clockRef.current;
      if (time < prev.endsAt) return;
      let index = prev.index;
      let endsAt = prev.endsAt;
      while (time >= endsAt) {
        recordLeave(index, Infinity, true);
        index += 1;
        if (index >= segments.length) {
          window.clearInterval(id);
          finish(true);
          return;
        }
        endsAt += segments[index].seconds * 1000;
      }
      const nextClock = { index, endsAt, remainingMs: 0 };
      clockRef.current = nextClock;
      setClock(nextClock);
      // Only the segment the athlete lands in is announced — a catch-up doesn't fire a burst of cues.
      announce(segments[index], segments, index);
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [running, segments, announce, finish, recordLeave]);

  const segment = segments?.[clock.index];
  const remainingMs = status === 'running' ? Math.max(0, clock.endsAt - now) : status === 'paused' ? clock.remainingMs : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const currentRemaining = () => (statusRef.current === 'running' ? Math.max(0, clockRef.current.endsAt - Date.now()) : clockRef.current.remainingMs);

  // 3-2-1 before every change, and "half-way" in long efforts.
  useEffect(() => {
    if (!running || !segment) return;
    if (remainingSec >= 1 && remainingSec <= 3 && segment.seconds > 3) {
      if (lastBeepRef.current.index !== clock.index || lastBeepRef.current.second !== remainingSec) {
        lastBeepRef.current = { index: clock.index, second: remainingSec };
        if (settings.beep) beep(false);
        haptic('tap');
      }
    }
    if (segment.kind === 'work' && segment.seconds >= 60 && halfwayRef.current !== clock.index && remainingSec <= segment.seconds / 2 && remainingSec > 3) {
      halfwayRef.current = clock.index;
      if (settings.voice) speak(t('Połowa'));
    }
  }, [running, segment, remainingSec, clock.index, settings.beep, settings.voice]);

  // Keep the session on the device (about once a second), so a killed app comes back to it.
  useEffect(() => {
    if (!meta || !segments || conflict) return;
    const at = Date.now();
    writeActiveInterval({
      version: 1,
      key: meta.key,
      logId: meta.logId,
      timerId: meta.timerId,
      presetKey: meta.presetKey,
      name: meta.name,
      config: meta.config,
      segments,
      index: clock.index,
      remainingMs: status === 'running' ? Math.max(0, clock.endsAt - at) : clock.remainingMs,
      status,
      startedAt: startedAtRef.current,
      pausedMs: pausedMsRef.current + (status === 'paused' && pauseStartedAtRef.current ? at - pauseStartedAtRef.current : 0),
      finishedAt: finishedAtRef.current || undefined,
      progress: progressRef.current,
      savedAt: at,
    });
  }, [meta, segments, conflict, status, clock, remainingSec]);

  // With the app in the background the WebView timer stops: the phone vibrates at each change instead.
  useEffect(() => {
    if (!running || !segments) return;
    const scheduled: string[] = [];
    const cancelAll = () => {
      scheduled.splice(0).forEach(cancelCue);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        let at = clock.endsAt;
        for (let i = clock.index + 1; i <= Math.min(segments.length, clock.index + BACKGROUND_CUES); i++) {
          const id = cueId(i);
          if (!scheduleVibrationCue(id, at)) break;
          scheduled.push(id);
          if (i < segments.length) at += segments[i].seconds * 1000;
        }
      } else {
        cancelAll();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      cancelAll();
    };
  }, [running, segments, clock.index, clock.endsAt]);

  useEffect(() => () => stopSpeaking(), []);

  const pause = () => {
    if (status !== 'running') return;
    const at = Date.now();
    pauseStartedAtRef.current = at;
    setClock(prev => ({ ...prev, remainingMs: Math.max(0, prev.endsAt - at) }));
    setStatus('paused');
    stopSpeaking();
    haptic('tap');
  };

  const resumeClock = () => {
    if (status !== 'paused') return;
    unlockAudio();
    const at = Date.now();
    if (pauseStartedAtRef.current) pausedMsRef.current += at - pauseStartedAtRef.current;
    pauseStartedAtRef.current = 0;
    setClock(prev => ({ ...prev, endsAt: at + prev.remainingMs }));
    setNow(at);
    setStatus('running');
    haptic('tap');
  };

  const jumpTo = (index: number) => {
    if (!segments || !segment) return;
    const elapsed = segment.seconds * 1000 - currentRemaining();
    recordLeave(clock.index, elapsed, false);
    if (index > clock.index && !progressRef.current.done[clock.index]) progressRef.current.skipped += 1;
    if (index >= segments.length) {
      finish(false);
      return;
    }
    const target = Math.max(0, index);
    const length = segments[target].seconds * 1000;
    const at = Date.now();
    setClock({ index: target, endsAt: at + length, remainingMs: length });
    setNow(at);
    lastBeepRef.current = { index: -1, second: -1 };
    if (status === 'running') announce(segments[target], segments, target);
    else haptic('tap');
  };

  // Back: restart the segment, or step to the previous one in its first seconds.
  const back = () => {
    if (!segment) return;
    const elapsed = segment.seconds * 1000 - remainingMs;
    jumpTo(elapsed > 2000 ? clock.index : clock.index - 1);
  };

  /** "Zakończ" mid-session: what was done goes to the summary, ready to save. */
  const endEarly = () => {
    if (!segment) return;
    recordLeave(clock.index, segment.seconds * 1000 - currentRemaining(), false);
    setConfirmQuit(false);
    finish(false);
  };

  const discard = () => {
    clearActiveInterval();
    stopSpeaking();
    navigate(BACK_PATH, { replace: true });
  };

  const restart = () => {
    if (!meta) return;
    begin(meta);
  };

  const close = () => {
    if (!segments) {
      navigate(BACK_PATH, { replace: true });
      return;
    }
    if (status === 'done') {
      setConfirmDiscard(true);
      return;
    }
    if (status === 'running') pause();
    setConfirmQuit(true);
  };

  // Android back: never drop a session (or an unsaved summary) by accident.
  useEffect(() => {
    const onBack = (event: Event) => {
      if (!initializedRef.current || missing) return;
      event.preventDefault();
      if (statusRef.current === 'done') setConfirmDiscard(true);
      else setConfirmQuit(true);
    };
    window.addEventListener(SCREEN_BACK_EVENT, onBack);
    return () => window.removeEventListener(SCREEN_BACK_EVENT, onBack);
  }, [missing]);

  // Space pauses, arrows skip — for a laptop or a tablet with a keyboard.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (confirmQuit || status === 'done' || !segments) return;
      if (event.key === ' ') {
        event.preventDefault();
        if (status === 'running') pause();
        else resumeClock();
      } else if (event.key === 'ArrowRight') jumpTo(clock.index + 1);
      else if (event.key === 'ArrowLeft') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /* ---------- Derived ---------- */

  const totals = useMemo(() => {
    if (!segments) return null;
    const total = segments.reduce((sum, item) => sum + item.seconds, 0);
    const works = segments.filter(item => item.kind === 'work');
    const maxRound = Math.max(0, ...segments.map(item => item.round));
    const maxSet = Math.max(0, ...segments.map(item => item.set));
    return { total, workCount: works.length, maxRound, maxSet };
  }, [segments]);

  const elapsedTotalSec = useMemo(() => {
    if (!segments || !segment) return 0;
    const before = segments.slice(0, clock.index).reduce((sum, item) => sum + item.seconds, 0);
    return before + segment.seconds - remainingMs / 1000;
  }, [segments, segment, clock.index, remainingMs]);

  /* ---------- Save ---------- */

  const summary = status === 'done' && segments ? summarizeRun(segments, progressRef.current) : null;
  const prepareIndex = segments?.findIndex(item => item.kind === 'prepare') ?? -1;
  const activeSec =
    status === 'done'
      ? Math.max(
          0,
          Math.round((finishedAtRef.current - startedAtRef.current - pausedMsRef.current - (prepareIndex >= 0 ? progressRef.current.spentMs[prepareIndex] ?? 0 : 0)) / 1000)
        )
      : 0;

  const save = async () => {
    if (!user || !meta || !summary) return;
    const body = {
      athleteId: user.uid,
      workoutName: meta.name,
      startTime: new Date(startedAtRef.current).toISOString(),
      endTime: new Date(finishedAtRef.current).toISOString(),
      duration: Math.max(1, Math.round(activeSec / 60)),
      exercises: [],
      status: 'completed',
      entryType: 'session',
      ...(notes.trim() ? { feedback: notes.trim().slice(0, 2000) } : {}),
      interval: {
        ...(meta.key ? { timerKey: meta.key } : {}),
        ...(meta.timerId ? { timerId: meta.timerId } : {}),
        ...(meta.presetKey ? { presetKey: meta.presetKey } : {}),
        config: configSnapshot(meta.config),
        plannedSec: summary.plannedSec,
        elapsedSec: activeSec,
        workSec: summary.workSec,
        restSec: summary.restSec,
        pausedSec: Math.round(pausedMsRef.current / 1000),
        workDone: summary.workDone,
        workTotal: summary.workTotal,
        completed: summary.completed,
        skipped: progressRef.current.skipped,
        doneMask: summary.doneMask,
        effort,
      },
    };
    try {
      const saved = (await createDoc('workoutLogs', body)) as { id: string; __offline?: boolean };
      clearActiveInterval();
      haptic('success');
      void mutate(cacheKey => typeof cacheKey === 'string' && cacheKey.startsWith('/api/db/workoutLogs'));
      if (saved.__offline) {
        toast({ title: t('Zapisano offline'), description: t('Trening trafi do historii, gdy wrócisz do sieci.') });
        navigate(BACK_PATH, { replace: true });
      } else {
        navigate(`/athlete/history/${saved.id}?summary=1`, { replace: true, state: { title: meta.name } });
      }
    } catch {
      haptic('warning');
      toast({ title: t('Błąd'), description: t('Nie udało się zapisać treningu.'), variant: 'destructive' });
    }
  };

  /* ---------- Render ---------- */

  const conflictDialog = (
    <AlertDialog open={!!conflict}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('Masz niezakończone interwały')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('„{name}” czeka w połowie. Wrócić do niego czy zacząć „{next}” od nowa?', { name: conflict?.name ?? '', next: meta?.name ?? '' })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel
            onClick={() => {
              const next = meta;
              setConflict(null);
              clearActiveInterval();
              if (next) begin(next);
            }}
          >
            {t('Zacznij nowe')}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              const active = conflict;
              setConflict(null);
              if (active) restore(active);
            }}
          >
            {t('Wróć do niego')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  const discardDialog = (
    <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('Odrzucić ten trening?')}</AlertDialogTitle>
          <AlertDialogDescription>{t('Sesja nie trafi do historii i nie policzy się do postępów.')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('Wróć')}</AlertDialogCancel>
          <AlertDialogAction onClick={discard} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            {t('Odrzuć')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  if (!segments || !segment || !totals || !meta) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-background p-6 text-center">
        {missing ? (
          <>
            <p className="text-[15px] font-semibold">{t('Nie znaleziono interwału.')}</p>
            <Button onClick={() => navigate(BACK_PATH, { replace: true })}>{t('Wróć')}</Button>
          </>
        ) : (
          <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
        )}
        {conflictDialog}
      </div>
    );
  }

  if (status === 'done' && summary) {
    const workRatio = summary.workTotal > 0 ? summary.workDone / summary.workTotal : 0;
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-background text-foreground">
        <header className="mt-[env(safe-area-inset-top)] flex h-14 shrink-0 items-center px-3">
          <button type="button" onClick={close} aria-label={t('Zamknij')} className="press grid h-11 w-11 place-items-center rounded-full active:bg-secondary/60">
            <X className="h-5 w-5" />
          </button>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
          <span className={cn('grid h-14 w-14 place-items-center rounded-full', summary.completed ? 'bg-lime text-lime-foreground' : 'bg-secondary text-foreground')}>
            {summary.completed ? <Check className="h-7 w-7" strokeWidth={3} /> : <Flag className="h-6 w-6" />}
          </span>
          <p className="eyebrow mt-5">{meta.name}</p>
          <h1 className="font-poster mt-2 text-[3.5rem]">{summary.completed ? t('Gotowe!') : t('Zatrzymano')}</h1>

          <div className="mt-5 grid grid-cols-3 divide-x divide-border border-y border-border">
            {(
              [
                [t('Czas'), formatDuration(activeSec)],
                [t('Praca'), formatDuration(summary.workSec)],
                [t('Interwały'), `${summary.workDone}/${summary.workTotal}`],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="px-3 py-3 first:pl-0">
                <p className="eyebrow">{label}</p>
                <p className="num mt-1 text-[1.75rem]">{value}</p>
              </div>
            ))}
          </div>

          {/* What ran, segment by segment: full colour done, faded skipped or not reached. */}
          <div aria-hidden className="mt-4 flex h-2.5 gap-px overflow-hidden rounded-full">
            {segments.map((item, index) =>
              item.kind === 'prepare' ? null : (
                <span
                  key={index}
                  className={cn(SEGMENT_FILL[item.kind], !progressRef.current.done[index] && 'opacity-25')}
                  style={{ flexGrow: item.seconds, flexBasis: 0, minWidth: 1 }}
                />
              )
            )}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            {summary.completed
              ? t('Cały trening od początku do końca.')
              : t('Zrobione {percent}% interwałów.', { percent: Math.round(workRatio * 100) })}
          </p>

          <h2 className="font-label mt-6 text-[11px] font-semibold text-muted-foreground">{t('Jak było?')}</h2>
          <div role="radiogroup" aria-label={t('Jak było?')} className="mt-2 grid grid-cols-3 divide-x divide-border border-y border-border">
            {(['easy', 'ok', 'hard'] as const).map(value => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={effort === value}
                onClick={() => {
                  setEffort(value);
                  haptic('tap');
                }}
                className={cn('relative py-3 text-sm font-semibold transition-colors', effort === value ? 'text-foreground' : 'text-muted-foreground active:bg-secondary')}
              >
                {effort === value && <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-primary" />}
                {EFFORT_LABELS[value]}
              </button>
            ))}
          </div>
          <Textarea
            value={notes}
            onChange={event => setNotes(event.target.value)}
            placeholder={t('Notatka (opcjonalnie) — np. ćwiczenia, tętno, samopoczucie')}
            aria-label={t('Notatka')}
            rows={2}
            className="mt-4"
          />
        </main>
        <div className="grid shrink-0 gap-2 border-t border-border px-5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
          <Button size="lg" className="h-14 text-base" disabled={saving || !user || summary.workSec === 0} onClick={() => void save()}>
            {saving && <Loader2 className="animate-spin" />}
            {t('Zapisz trening')}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={restart} disabled={saving}>
              <RotateCcw /> {t('Jeszcze raz')}
            </Button>
            <Button variant="ghost" onClick={() => setConfirmDiscard(true)} disabled={saving} className="text-muted-foreground">
              {t('Odrzuć')}
            </Button>
          </div>
        </div>
        {discardDialog}
      </div>
    );
  }

  const paused = status === 'paused';
  const next = segments[clock.index + 1];
  const workNumber = segment.kind === 'work' ? segments.slice(0, clock.index + 1).filter(item => item.kind === 'work').length : 0;
  const segmentProgress = 1 - remainingMs / (segment.seconds * 1000);
  const roundLabel =
    segment.round > 0
      ? totals.maxSet > 1
        ? t('Seria {set}/{sets} · runda {round}/{rounds}', { set: segment.set, sets: totals.maxSet, round: segment.round, rounds: totals.maxRound })
        : totals.maxRound > 1
          ? t('Runda {round}/{rounds}', { round: segment.round, rounds: totals.maxRound })
          : null
      : segment.kind === 'setRest'
        ? t('Po serii {set}/{sets}', { set: segment.set, sets: totals.maxSet })
        : null;
  const controlButton = 'grid h-16 w-16 place-items-center rounded-full bg-current/10 press active:bg-current/20';

  return (
    <div className={cn('fixed inset-0 z-50 flex flex-col pb-[env(safe-area-inset-bottom)] transition-colors duration-300', THEME[segment.kind])}>
      <header className="mt-[env(safe-area-inset-top)] flex h-14 shrink-0 items-center gap-2 px-3">
        <button type="button" onClick={close} aria-label={t('Zamknij')} className="press grid h-11 w-11 place-items-center rounded-full active:bg-black/10">
          <X className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="font-label truncate text-[11px] font-semibold opacity-75">{meta.name}</p>
          <p className="num mt-0.5 text-[1.125rem]">
            {formatDuration(elapsedTotalSec)} <span className="opacity-60">/ {formatDuration(totals.total)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            const on = !(settings.voice || settings.beep);
            updateSettings({ voice: on, beep: on });
          }}
          aria-label={settings.voice || settings.beep ? t('Wyłącz dźwięk') : t('Włącz dźwięk')}
          aria-pressed={settings.voice || settings.beep}
          className="press grid h-11 w-11 place-items-center rounded-full active:bg-black/10"
        >
          {settings.voice || settings.beep ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 opacity-60" />}
        </button>
      </header>

      {/* The whole session as a strip; the current segment fills as it runs. */}
      <div aria-hidden className="mx-4 flex h-1.5 shrink-0 gap-px overflow-hidden rounded-full bg-black/10">
        {segments.map((item, index) => (
          <span
            key={index}
            className={cn('relative overflow-hidden', index < clock.index ? 'bg-current' : index === clock.index ? 'bg-current/25' : 'bg-current/15')}
            style={{ flexGrow: item.seconds, flexBasis: 0, minWidth: 1 }}
          >
            {index === clock.index && <span className="absolute inset-y-0 left-0 bg-current" style={{ width: `${segmentProgress * 100}%` }} />}
          </span>
        ))}
      </div>

      <main className="flex min-h-0 flex-1 flex-col items-center justify-center px-5 text-center">
        <p className="font-label text-[13px] font-semibold opacity-80">
          {roundLabel ?? ' '}
          {segment.kind === 'work' && totals.workCount > 1 && (
            <span className="opacity-75">
              {roundLabel ? ' · ' : ''}
              {t('interwał {n}/{count}', { n: workNumber, count: totals.workCount })}
            </span>
          )}
        </p>
        <h1 className="font-poster mt-3 line-clamp-2 text-[clamp(2.75rem,13vw,4.5rem)] leading-[0.9]">{segment.label}</h1>
        <p
          className={cn('num mt-2 tabular-nums leading-none', paused && 'animate-pulse')}
          style={{ fontSize: remainingSec >= 3600 ? 'min(22vw, 9rem)' : 'min(36vw, 15rem)' }}
          aria-live="off"
        >
          {formatDuration(remainingSec)}
        </p>
        {paused && <p className="font-label mt-2 text-[13px] font-semibold">{t('Pauza')}</p>}
      </main>

      <div className="mx-5 flex shrink-0 items-center gap-3 border-t border-current/15 py-3">
        {next ? (
          <>
            <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-current/30', SEGMENT_FILL[next.kind])} />
            <span className="font-label text-[11px] font-semibold opacity-70">{t('Dalej')}</span>
            <span className="min-w-0 flex-1 truncate text-left text-[15px] font-semibold">{next.label}</span>
            <span className="num text-[1.125rem]">{formatDuration(next.seconds)}</span>
          </>
        ) : (
          <span className="font-label text-[11px] font-semibold opacity-70">{t('Ostatni odcinek')}</span>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-center gap-6 pb-6 pt-2">
        <button type="button" onClick={back} aria-label={t('Wstecz')} className={controlButton}>
          <SkipBack className="h-6 w-6" />
        </button>
        <button type="button" onClick={paused ? resumeClock : pause} aria-label={paused ? t('Wznów') : t('Pauza')} className="grid h-24 w-24 place-items-center rounded-full bg-current press">
          {paused ? <Play className={cn('h-10 w-10 translate-x-0.5 fill-current', INVERT[segment.kind])} /> : <Pause className={cn('h-10 w-10 fill-current', INVERT[segment.kind])} />}
        </button>
        <button type="button" onClick={() => jumpTo(clock.index + 1)} aria-label={t('Pomiń')} className={controlButton}>
          <SkipForward className="h-6 w-6" />
        </button>
      </div>

      <AlertDialog open={confirmQuit} onOpenChange={setConfirmQuit}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Zakończyć interwały?')}</AlertDialogTitle>
            <AlertDialogDescription>{t('Możesz zapisać to, co już zrobione, albo odrzucić sesję.')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:flex-col sm:space-x-0">
            <AlertDialogAction onClick={endEarly}>{t('Zakończ i podsumuj')}</AlertDialogAction>
            <AlertDialogAction
              onClick={event => {
                event.preventDefault();
                setConfirmQuit(false);
                setConfirmDiscard(true);
              }}
              className="bg-transparent text-destructive hover:bg-destructive/10"
            >
              {t('Odrzuć sesję')}
            </AlertDialogAction>
            <AlertDialogCancel>{t('Kontynuuj')}</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {discardDialog}
      {conflictDialog}
    </div>
  );
}
