import { v4 as uuidv4 } from 'uuid';

export type ImportedSurveyStatus = 'draft' | 'active';

export interface ImportedSurveyQuestion {
  id: string;
  type: 'open' | 'closed';
  text: string;
  options: string[];
  required: boolean;
}

export interface ImportedSurvey {
  title: string;
  description: string;
  /** Status zapisany w pliku; `null`, gdy plik go nie podaje (wybiera trener). */
  status: ImportedSurveyStatus | null;
  questions: ImportedSurveyQuestion[];
}

export type SurveyImportResult = { survey: ImportedSurvey } | { error: string };

export const MAX_SURVEY_FILE_BYTES = 512 * 1024;
const MAX_TITLE = 200;
const MAX_DESCRIPTION = 2000;
const MAX_QUESTIONS = 100;
const MAX_QUESTION_TEXT = 500;
const MAX_OPTIONS = 30;
const MAX_OPTION_TEXT = 200;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseQuestion(raw: unknown, index: number): ImportedSurveyQuestion | string {
  const label = `Pytanie ${index + 1}`;
  if (!isRecord(raw)) return `${label}: oczekiwano obiektu.`;

  if (raw.type !== 'open' && raw.type !== 'closed') {
    return `${label}: pole "type" musi mieć wartość "open" albo "closed".`;
  }
  if (typeof raw.text !== 'string' || !raw.text.trim()) return `${label}: brak treści w polu "text".`;
  const text = raw.text.trim();
  if (text.length > MAX_QUESTION_TEXT) return `${label}: treść może mieć maksymalnie ${MAX_QUESTION_TEXT} znaków.`;

  if (raw.required !== undefined && typeof raw.required !== 'boolean') {
    return `${label}: pole "required" musi być wartością true albo false.`;
  }

  let options: string[] = [];
  if (raw.type === 'closed') {
    if (!Array.isArray(raw.options) || raw.options.some(option => typeof option !== 'string')) {
      return `${label}: pole "options" musi być listą tekstów.`;
    }
    // Powtórzona opcja nic nie wnosi, więc zostaje jedna.
    options = [...new Set((raw.options as string[]).map(option => option.trim()).filter(Boolean))];
    if (options.length < 2) return `${label}: pytanie zamknięte potrzebuje co najmniej 2 różnych opcji.`;
    if (options.length > MAX_OPTIONS) return `${label}: maksymalnie ${MAX_OPTIONS} opcji.`;
    if (options.some(option => option.length > MAX_OPTION_TEXT)) {
      return `${label}: opcja może mieć maksymalnie ${MAX_OPTION_TEXT} znaków.`;
    }
  }

  // Identyfikatory pytań nadajemy sami: odpowiedzi odwołują się do nich, więc nie mogą się powtarzać między ankietami.
  return { id: uuidv4(), type: raw.type, text, options, required: raw.required ?? true };
}

/** Zamienia zawartość pliku JSON na ankietę gotową do zapisu albo zwraca czytelny błąd po polsku. */
export function parseSurveyJson(text: string): SurveyImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'Plik nie jest poprawnym JSON-em.' };
  }
  if (!isRecord(data)) return { error: 'Plik musi zawierać jeden obiekt ankiety.' };

  if (typeof data.title !== 'string' || !data.title.trim()) return { error: 'Brak tytułu w polu "title".' };
  const title = data.title.trim();
  if (title.length > MAX_TITLE) return { error: `Tytuł może mieć maksymalnie ${MAX_TITLE} znaków.` };

  if (data.description !== undefined && typeof data.description !== 'string') {
    return { error: 'Pole "description" musi być tekstem.' };
  }
  const description = (data.description ?? '').trim();
  if (description.length > MAX_DESCRIPTION) return { error: `Opis może mieć maksymalnie ${MAX_DESCRIPTION} znaków.` };

  if (data.status !== undefined && data.status !== 'draft' && data.status !== 'active') {
    return { error: 'Pole "status" musi mieć wartość "draft" albo "active".' };
  }

  if (!Array.isArray(data.questions) || data.questions.length === 0) {
    return { error: 'Ankieta musi mieć co najmniej jedno pytanie w polu "questions".' };
  }
  if (data.questions.length > MAX_QUESTIONS) return { error: `Ankieta może mieć maksymalnie ${MAX_QUESTIONS} pytań.` };

  const questions: ImportedSurveyQuestion[] = [];
  for (const [index, raw] of data.questions.entries()) {
    const question = parseQuestion(raw, index);
    if (typeof question === 'string') return { error: question };
    questions.push(question);
  }

  return { survey: { title, description, status: data.status ?? null, questions } };
}
