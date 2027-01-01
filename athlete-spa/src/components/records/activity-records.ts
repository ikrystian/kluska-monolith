import useSWR from 'swr';
import { swrFetcher } from '@/lib/db-hooks';
import { formatPaceSec } from '@/lib/run-pace';
import type { PersonalRecord } from '@/lib/types';
import { formatDate, formatDecimal, formatNumber, t } from '@/i18n';

/** Shape of `/api/athlete/workouts/:id/records`. */
export interface WorkoutRecordDetail {
  type: PersonalRecord['type'];
  exerciseId: string;
  exerciseName: string;
  value: number;
  reps?: number;
  /** Position of the record set in the log, both 0-based. */
  exerciseIndex: number;
  setIndex: number;
  previous: { value: number; reps?: number; date: string };
}

/** Shape of `/api/athlete/running/:id/records`. */
export interface RunRecordDetail {
  type: 'longest_distance' | 'longest_time' | 'best_pace' | 'fastest_segment';
  /** km, seconds, s/km or seconds, by type. */
  value: number;
  distanceKm?: number;
  startKm?: number;
  /** `estimated`: taken from that run's average pace, as it has no GPS trail. */
  previous: { value: number; date: string; estimated?: boolean };
}

/** One record, ready to print. */
export interface RecordItem {
  key: string;
  title: string;
  detail?: string;
  value: string;
  /** Improvement over the previous best. */
  gain?: string;
  previous?: string;
}

export function useWorkoutRecords(logId: string | null) {
  return useSWR<WorkoutRecordDetail[]>(logId ? `/api/athlete/workouts/${logId}/records` : null, swrFetcher);
}

export function useRunRecords(runId: string | null, source: 'app' | 'strava' = 'app') {
  const query = source === 'strava' ? '?source=strava' : '';
  return useSWR<RunRecordDetail[]>(runId ? `/api/athlete/running/${runId}/records${query}` : null, swrFetcher);
}

const previousLine = (value: string, date: string) =>
  t('Poprzednio: {value} · {date}', { value, date: formatDate(date, 'd MMM yyyy') });

function typeLabel(type: PersonalRecord['type']): string {
  if (type === 'max_weight') return t('Maksymalny ciężar');
  if (type === 'max_reps') return t('Maksymalna liczba powtórzeń');
  return t('Czas maksymalny');
}

function amount(type: PersonalRecord['type'], value: number): string {
  const number = formatNumber(value, { maximumFractionDigits: 2 });
  if (type === 'max_weight') return `${number} kg`;
  if (type === 'max_reps') return t('{count} powt.', { count: number });
  return `${number} s`;
}

const setValue = (type: PersonalRecord['type'], value: number, reps?: number) =>
  reps === undefined ? amount(type, value) : `${amount(type, value)} × ${reps}`;

export function workoutRecordItem(record: WorkoutRecordDetail): RecordItem {
  const { type, value, reps, previous } = record;
  const percent = formatNumber(((value - previous.value) / previous.value) * 100, { maximumFractionDigits: 1 });
  const label = typeLabel(type);
  return {
    key: record.exerciseId,
    title: record.exerciseName,
    detail: record.setIndex >= 0 ? `${label} · ${t('Seria {number}', { number: record.setIndex + 1 })}` : label,
    value: setValue(type, value, reps),
    gain: `+${amount(type, value - previous.value)} (+${percent}%)`,
    previous: previousLine(setValue(type, previous.value, previous.reps), previous.date),
  };
}

/** Records saved with the workout itself: no previous result, but there without another request. */
export function storedRecordItems(records: PersonalRecord[]): RecordItem[] {
  return records.map(record => ({
    key: record.exerciseId,
    title: record.exerciseName,
    detail: typeLabel(record.type),
    value: setValue(record.type, record.value, record.reps),
  }));
}

/** `4:05`, `1:02:30` */
function clock(totalSeconds: number): string {
  const seconds = Math.round(totalSeconds);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

function segmentTitle(km: number): string {
  if (km === 1) return t('Najszybszy 1 km');
  if (km === 5) return t('Najszybsze 5 km');
  if (km === 10) return t('Najszybsze 10 km');
  return km < 30 ? t('Najszybszy półmaraton') : t('Najszybszy maraton');
}

export function runRecordItem(record: RunRecordDetail): RecordItem {
  const { type, value, previous } = record;
  const gain = Math.abs(value - previous.value);

  switch (type) {
    case 'longest_distance':
      return {
        key: type,
        title: t('Najdłuższy bieg'),
        value: `${formatDecimal(value, 2)} km`,
        gain: `+${formatDecimal(gain, 2)} km`,
        previous: previousLine(`${formatDecimal(previous.value, 2)} km`, previous.date),
      };
    case 'longest_time':
      return {
        key: type,
        title: t('Najdłuższy czas biegu'),
        value: clock(value),
        gain: `+${clock(gain)}`,
        previous: previousLine(clock(previous.value), previous.date),
      };
    case 'best_pace':
      return {
        key: type,
        title: t('Najlepsze średnie tempo'),
        detail: t('Wśród biegów od 3 km'),
        value: `${formatPaceSec(value)} /km`,
        gain: `−${clock(gain)} /km`,
        previous: previousLine(`${formatPaceSec(previous.value)} /km`, previous.date),
      };
    case 'fastest_segment': {
      const km = record.distanceKm ?? 1;
      const from = record.startKm ?? 0;
      return {
        key: `${type}:${km}`,
        title: segmentTitle(km),
        detail: t('Odcinek {from}–{to} km · {pace} /km', {
          from: formatDecimal(from, 1),
          to: formatDecimal(from + km, 1),
          pace: formatPaceSec(value / km),
        }),
        value: clock(value),
        gain: `−${clock(gain)}`,
        previous: previousLine(`${previous.estimated ? '~' : ''}${clock(previous.value)}`, previous.date),
      };
    }
  }
}
