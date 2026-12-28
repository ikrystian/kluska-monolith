import { APP_TZ } from './gamification/streaks';

/** Historia treningów jako CSV. Czyste funkcje — bez bazy. */

export type CsvLanguage = 'pl' | 'en' | 'de';

const HEADERS: Record<CsvLanguage, string[]> = {
  pl: ['Data', 'Trening', 'Czas treningu (min)', 'Ćwiczenie', 'Seria', 'Typ serii', 'Ciężar (kg)', 'Powtórzenia', 'RPE', 'Czas serii (s)', 'Ukończona', 'Notatka'],
  en: ['Date', 'Workout', 'Workout time (min)', 'Exercise', 'Set', 'Set type', 'Weight (kg)', 'Reps', 'RPE', 'Set time (s)', 'Completed', 'Note'],
  de: ['Datum', 'Training', 'Trainingszeit (min)', 'Übung', 'Satz', 'Satztyp', 'Gewicht (kg)', 'Wiederholungen', 'RPE', 'Satzzeit (s)', 'Abgeschlossen', 'Notiz'],
};
const YES_NO: Record<CsvLanguage, [string, string]> = { pl: ['tak', 'nie'], en: ['yes', 'no'], de: ['ja', 'nein'] };

export interface CsvWorkout {
  workoutName: string;
  startTime: Date | string;
  duration?: number | null;
  exercises?: {
    exercise?: { name?: string | null } | null;
    sets?: {
      number?: number | null;
      type?: string | null;
      weight?: number | null;
      reps?: number | null;
      rpe?: number | null;
      duration?: number | null;
      completed?: boolean | null;
      note?: string | null;
    }[] | null;
  }[] | null;
}

type Cell = string | number | null | undefined;

const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: APP_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});

/** Excel otwiera plik wprost tylko z separatorem i przecinkiem dziesiętnym swojego języka. */
function formatCell(value: Cell, lang: CsvLanguage): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    return lang === 'en' ? String(value) : String(value).replace('.', ',');
  }
  // Tekst zaczynający się jak formuła arkusz by wykonał.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";,\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const line = (cells: Cell[], lang: CsvLanguage) =>
  cells.map(cell => formatCell(cell, lang)).join(lang === 'en' ? ',' : ';') + '\r\n';

export const csvHeader = (lang: CsvLanguage): string => '\uFEFF' + line(HEADERS[lang], lang);

/** Wiersz na serię; trening bez serii (np. interwały) dostaje jeden wiersz. */
export function workoutRows(workout: CsvWorkout, lang: CsvLanguage): string {
  const start = [dateFormatter.format(new Date(workout.startTime)), workout.workoutName, workout.duration];
  const rows = (workout.exercises ?? []).flatMap(series =>
    (series.sets ?? []).map((set, index) =>
      line(
        [
          ...start,
          series.exercise?.name,
          set.number ?? index + 1,
          set.type,
          set.weight,
          set.reps,
          set.rpe,
          set.duration,
          YES_NO[lang][set.completed ? 0 : 1],
          set.note,
        ],
        lang
      )
    )
  );
  return rows.length > 0 ? rows.join('') : line([...start, ...Array<Cell>(HEADERS[lang].length - start.length).fill(null)], lang);
}
