import { formatDate, plural, t } from '@/i18n';
import type { PushupFeedback, PushupSession, PushupSessionKind } from '@/models/types';
import { getLevel } from '@/lib/pushups/plan';

/** The trainer lives in the Trening group, so it wears the training colour. */
export const PUSHUP_COLOR = 'hsl(var(--primary))';

export const KIND_LABELS: Record<PushupSessionKind, string> = {
  test: t('Test maksymalny'),
  training: t('Trening z planu'),
  free: t('Wolny trening'),
  start: t('Wybór poziomu'),
};

export const FEEDBACK_LABELS: Record<PushupFeedback, string> = {
  easy: t('Za łatwo'),
  ok: t('W sam raz'),
  hard: t('Za trudno'),
};

/** `6 · 8 · 5 · 5 · 7+` — the last set of a plan day is "at least". */
export function formatSets(sets: number[], lastIsMin = false): string {
  return sets.map((reps, index) => (lastIsMin && index === sets.length - 1 ? `${reps}+` : String(reps))).join(' · ');
}

/** `0–5`, `51–60`, `91+` */
export function levelRange(level: number): string {
  const info = getLevel(level);
  return info.max === null ? `${info.min}+` : `${info.min}–${info.max}`;
}

export function levelLabel(level: number): string {
  return t('Poziom {level}', { level });
}

export function dayLabel(day: number, days: number): string {
  return t('Dzień {day} z {days}', { day, days });
}

export function pushupsCount(count: number): string {
  return plural(count, 'pompka', 'pompki', 'pompek');
}

/** `1:05`, `12:40`, `1:02:03` */
export function formatClock(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return `${h > 0 ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

/** Title of a history entry: what it was, and where on the plan. */
export function sessionTitle(session: PushupSession): string {
  if (session.kind === 'training' && session.level && session.day) {
    return `${levelLabel(session.level)} · ${t('dzień {day}', { day: session.day })}`;
  }
  return KIND_LABELS[session.kind];
}

export function sessionSubtitle(session: PushupSession): string {
  const date = formatDate(session.date, 'EEEE, d MMM · HH:mm');
  if (session.kind === 'test') return `${date} · ${t('wynik {count}', { count: session.maxSet })}`;
  if (session.kind === 'start' && session.nextLevel) return `${date} · ${levelLabel(session.nextLevel)}`;
  return date;
}
