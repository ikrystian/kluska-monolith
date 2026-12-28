import type { IntervalConfig, IntervalStep, IntervalTimer } from '@/models/types';
import { plural, t } from '@/i18n';
import { INTERVAL_PRESETS, type IntervalPreset } from './presets';

/**
 * Turns an interval config into the flat list of segments the stopwatch runs
 * through, plus the numbers the cards and the editor show (total time, work
 * time, "20/10 × 8").
 */

export type SegmentKind = 'prepare' | 'warmup' | 'work' | 'rest' | 'setRest' | 'cooldown';

export interface Segment {
  kind: SegmentKind;
  seconds: number;
  /** Text read out and shown big: the step's label or the phase name. */
  label: string;
  /** 1-based; 0 for warm-up / cool-down / prepare. */
  round: number;
  set: number;
  /** Index of the step within the round (work / rest only). */
  step: number;
}

/** "Get ready" before the first segment — not part of the timer's own length. */
export const PREPARE_SECONDS = 5;

export const SEGMENT_LABELS: Record<SegmentKind, string> = {
  prepare: t('Przygotuj się'),
  warmup: t('Rozgrzewka'),
  work: t('Praca'),
  rest: t('Przerwa'),
  setRest: t('Przerwa między seriami'),
  cooldown: t('Schłodzenie'),
};

export const stepLabel = (step: IntervalStep) => step.label?.trim() || SEGMENT_LABELS[step.kind];

export function buildTimeline(config: IntervalConfig, withPrepare = true): Segment[] {
  const segments: Segment[] = [];
  const push = (kind: SegmentKind, seconds: number, extra: Partial<Segment> = {}) => {
    if (seconds > 0) segments.push({ kind, seconds, label: SEGMENT_LABELS[kind], round: 0, set: 0, step: -1, ...extra });
  };

  if (withPrepare) push('prepare', PREPARE_SECONDS);
  push('warmup', config.warmupSec);

  const steps = config.steps.filter(step => step.seconds > 0);
  const sets = Math.max(1, config.sets);
  const rounds = Math.max(1, config.rounds);
  // The trailing rests of the very last round can go, so it runs straight into what follows.
  let lastWork = steps.length - 1;
  while (lastWork >= 0 && steps[lastWork].kind === 'rest') lastWork--;

  for (let set = 1; set <= sets; set++) {
    for (let round = 1; round <= rounds; round++) {
      const lastRound = round === rounds;
      steps.forEach((step, index) => {
        if (config.skipLastRest && lastRound && index > lastWork) return;
        push(step.kind, step.seconds, { label: stepLabel(step), round, set, step: index });
      });
    }
    if (set < sets) push('setRest', config.setRestSec, { set });
  }

  push('cooldown', config.cooldownSec);
  return segments;
}

export interface IntervalStats {
  totalSec: number;
  workSec: number;
  /** Work segments in the whole session. */
  workCount: number;
}

export function intervalStats(config: IntervalConfig): IntervalStats {
  const segments = buildTimeline(config, false);
  return {
    totalSec: segments.reduce((sum, segment) => sum + segment.seconds, 0),
    workSec: segments.filter(segment => segment.kind === 'work').reduce((sum, segment) => sum + segment.seconds, 0),
    workCount: segments.filter(segment => segment.kind === 'work').length,
  };
}

/** "1:05", "12:00", "1:02:30". */
export function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

/** Card / list length: "4 min", "1 h 5 min", "45 s". */
export function formatLength(totalSec: number): string {
  if (totalSec < 60) return t('{n} s', { n: totalSec });
  const minutes = Math.round(totalSec / 60);
  if (minutes < 60) return t('{n} min', { n: minutes });
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? t('{h} h {m} min', { h, m }) : t('{h} h', { h });
}

/** Step length in the shortest readable form: "20 s", "4 min", "1:30". */
export function formatStepLength(seconds: number): string {
  if (seconds < 60) return t('{n} s', { n: seconds });
  if (seconds % 60 === 0) return t('{n} min', { n: seconds / 60 });
  return formatDuration(seconds);
}

/** The shape in one line: "20/10 × 8", "3 × (40/20 × 6)", "10 kroków × 3". */
export function intervalFormula(config: IntervalConfig): string {
  const steps = config.steps;
  const round =
    steps.length <= 2
      ? steps.map(step => (step.seconds % 60 === 0 && step.seconds >= 60 ? `${step.seconds / 60}′` : String(step.seconds))).join('/')
      : plural(steps.length, 'krok', 'kroki', 'kroków');
  const rounds = config.rounds > 1 ? `${round} × ${config.rounds}` : round;
  return config.sets > 1 ? `${config.sets} × (${rounds})` : rounds;
}

/** What the training screen lists: the athlete's own timers and the presets (with the athlete's version in place of a changed one). */
export interface IntervalEntry {
  /** Stable React key and session-URL parameter. */
  key: string;
  config: IntervalConfig;
  /** The athlete's document, if any (own timer or changed preset). */
  doc?: IntervalTimer;
  preset?: IntervalPreset;
  tag: string;
}

export function mergeIntervals(docs: IntervalTimer[] | null | undefined): { own: IntervalEntry[]; presets: IntervalEntry[] } {
  const overrides = new Map<string, IntervalTimer>();
  const own: IntervalEntry[] = [];
  for (const doc of docs ?? []) {
    if (doc.presetKey) {
      // Two edits of one preset (offline replays): the newest wins.
      const current = overrides.get(doc.presetKey);
      if (!current || (doc.updatedAt ?? '') > (current.updatedAt ?? '')) overrides.set(doc.presetKey, doc);
    } else {
      own.push({ key: `id:${doc.id}`, config: doc, doc, tag: t('Twój') });
    }
  }
  own.sort((a, b) => (b.doc?.updatedAt ?? '').localeCompare(a.doc?.updatedAt ?? ''));
  const presets = INTERVAL_PRESETS.map(preset => {
    const doc = overrides.get(preset.key);
    return { key: `preset:${preset.key}`, config: doc ?? preset, doc, preset, tag: preset.tag };
  });
  return { own, presets };
}

/** Clamps whatever came from the editor or the server into something the stopwatch can run. */
export function sanitizeInterval(config: IntervalConfig): IntervalConfig {
  const clamp = (value: unknown, min: number, max: number, fallback: number) => {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  const steps = (config.steps ?? [])
    .map(step => ({
      kind: step.kind === 'rest' ? ('rest' as const) : ('work' as const),
      seconds: clamp(step.seconds, 1, 7200, 30),
      ...(step.label?.trim() ? { label: step.label.trim().slice(0, 60) } : {}),
    }))
    .slice(0, 50);
  return {
    name: (config.name ?? '').trim().slice(0, 80) || t('Mój interwał'),
    description: (config.description ?? '').trim().slice(0, 500),
    warmupSec: clamp(config.warmupSec, 0, 7200, 0),
    steps: steps.length > 0 ? steps : [{ kind: 'work', seconds: 30 }],
    rounds: clamp(config.rounds, 1, 100, 1),
    sets: clamp(config.sets, 1, 20, 1),
    setRestSec: clamp(config.setRestSec, 0, 7200, 0),
    cooldownSec: clamp(config.cooldownSec, 0, 7200, 0),
    skipLastRest: config.skipLastRest !== false,
  };
}
