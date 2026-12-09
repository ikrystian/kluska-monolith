import { getLanguage } from '@/i18n';
import type { Exercise } from '@/models/types/exercise';

type LocalizableExercise = Pick<
  Exercise,
  'name' | 'original_name' | 'description' | 'original_description' | 'instructions' | 'translations'
>;

function formatSteps(steps: string[]): string {
  return steps
    .map((step, i) => {
      const trimmed = step.trim();
      if (!trimmed) return '';
      return /^\d+[.)]\s/.test(trimmed) ? trimmed : `${i + 1}. ${trimmed}`;
    })
    .filter(Boolean)
    .join('\n');
}

/** Zwraca nazwę ćwiczenia w aktywnym języku aplikacji (pl / en / de) z fallbackiem. */
export function getExerciseName(exercise: LocalizableExercise | null | undefined): string {
  if (!exercise) return '';
  const lang = getLanguage();
  if (lang === 'en') {
    return exercise.translations?.en?.name || exercise.original_name || exercise.name;
  }
  if (lang === 'de') {
    return exercise.translations?.de?.name || exercise.translations?.en?.name || exercise.original_name || exercise.name;
  }
  return exercise.translations?.pl?.name || exercise.name;
}

/** Zwraca krótki opis ćwiczenia w aktywnym języku aplikacji z fallbackiem. */
export function getExerciseDescription(exercise: LocalizableExercise | null | undefined): string {
  if (!exercise) return '';
  const lang = getLanguage();
  if (lang === 'en') {
    return exercise.translations?.en?.description || exercise.original_description || exercise.description || '';
  }
  if (lang === 'de') {
    return (
      exercise.translations?.de?.description ||
      exercise.translations?.en?.description ||
      exercise.original_description ||
      exercise.description ||
      ''
    );
  }
  return exercise.translations?.pl?.description || exercise.description || '';
}

/** Zwraca instrukcję krok po kroku w aktywnym języku aplikacji z fallbackiem. */
export function getExerciseInstructions(exercise: LocalizableExercise | null | undefined): string {
  if (!exercise) return '';
  const lang = getLanguage();
  if (lang === 'en') {
    if (exercise.translations?.en?.instructions?.length) {
      return formatSteps(exercise.translations.en.instructions);
    }
    return exercise.instructions || exercise.original_description || exercise.description || '';
  }
  if (lang === 'de') {
    if (exercise.translations?.de?.instructions?.length) {
      return formatSteps(exercise.translations.de.instructions);
    }
    if (exercise.translations?.en?.instructions?.length) {
      return formatSteps(exercise.translations.en.instructions);
    }
    return exercise.instructions || exercise.description || '';
  }
  if (exercise.translations?.pl?.instructions?.length) {
    return formatSteps(exercise.translations.pl.instructions);
  }
  return exercise.instructions || exercise.description || '';
}
