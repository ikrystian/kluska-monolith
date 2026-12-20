import { SETUP_GROUPS } from '@/components/shared/exercises/setup';

/** Wartość "all" oznacza brak filtra; pola wielokrotnego wyboru są tablicami (puste = bez filtra). */
export interface ExerciseLibraryFilters {
  search: string;
  muscleGroup: string;
  type: string[];
  equipment: string[];
  category: string[];
  /** Tylko ćwiczenia, których admin nie oznaczył jako kompletne (panel admina). */
  onlyIncomplete?: boolean;
  /** Tylko ćwiczenia oznaczone jako kompletne; wyklucza się z onlyIncomplete (panel admina). */
  onlyComplete?: boolean;
  /** Tylko ćwiczenia opublikowane (panel admina). */
  onlyPublished?: boolean;
}

export const EMPTY_EXERCISE_FILTERS: ExerciseLibraryFilters = {
  search: '',
  muscleGroup: 'all',
  type: [],
  equipment: [],
  category: [],
};

/** Liczby niebędących wariantami ćwiczeń dla poszczególnych opcji filtrów. */
export interface ExerciseNonVariantFacets {
  muscleGroup: Record<string, number>;
  type: Record<string, number>;
  equipment: Record<string, number>;
  category: Record<string, number>;
  totals: {
    muscleGroup: number;
    type: number;
    equipment: number;
    category: number;
  };
}

export function countExtraFilters(filters: ExerciseLibraryFilters): number {
  return filters.type.length + filters.category.length + filters.equipment.length;
}

export function hasActiveExerciseFilters(filters: ExerciseLibraryFilters): boolean {
  return (
    filters.search.trim() !== '' ||
    (Boolean(filters.muscleGroup) && filters.muscleGroup !== 'all') ||
    countExtraFilters(filters) > 0 ||
    Boolean(filters.onlyIncomplete) ||
    Boolean(filters.onlyComplete) ||
    Boolean(filters.onlyPublished)
  );
}

export function toggleFilterPick(picks: string[], value: string): string[] {
  return picks.includes(value) ? picks.filter((item) => item !== value) : [...picks, value];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const isSet = (value: string) => Boolean(value) && value !== 'all';

/** Buduje filtr Mongo na podstawie pól dokumentu ćwiczenia. */
export function buildExerciseFilter(filters: ExerciseLibraryFilters): Record<string, unknown> {
  const conds: Record<string, unknown>[] = [];

  const term = filters.search.trim();
  if (term) {
    // RegExp nie przechodzi przez JSON — wysyłamy $regex jako string.
    const rx = { $regex: escapeRegExp(term), $options: 'i' };
    conds.push({
      $or: [
        { name: rx },
        { original_name: rx },
        { openGymId: rx },
        { 'translations.en.name': rx },
        { 'translations.pl.name': rx },
        { 'translations.de.name': rx },
        { muscleGroup: rx },
        { 'mainMuscleGroups.name': rx },
        { 'secondaryMuscleGroups.name': rx },
        { setup: { $elemMatch: { group: { $ne: SETUP_GROUPS.animation }, value: rx } } },
      ],
    });
  }

  if (isSet(filters.muscleGroup)) {
    conds.push({
      $or: [{ 'mainMuscleGroups.name': filters.muscleGroup }, { muscleGroup: filters.muscleGroup }],
    });
  }

  if (filters.type.length > 0) {
    conds.push({
      type: filters.type.length === 1 ? filters.type[0] : { $in: filters.type },
    });
  }

  const setupFilters: [string, string[]][] = [
    [SETUP_GROUPS.equipment, filters.equipment],
    [SETUP_GROUPS.category, filters.category],
  ];
  for (const [group, values] of setupFilters) {
    if (values.length > 0) {
      conds.push({
        setup: {
          $elemMatch: {
            group,
            value: values.length === 1 ? values[0] : { $in: values },
          },
        },
      });
    }
  }

  // Brak pola w starszych dokumentach znaczy „nie”, stąd $ne zamiast false.
  if (filters.onlyIncomplete) conds.push({ completed: { $ne: true } });
  if (filters.onlyComplete) conds.push({ completed: true });
  if (filters.onlyPublished) conds.push({ published: true });

  return conds.length ? { $and: conds } : {};
}

/** Kolejność listy: najpopularniejsze, najczęściej w treningach, alfabetycznie albo od ostatnio edytowanych. */
export type ExerciseSort = 'popularity' | 'workoutUsage' | 'name' | 'updatedAt';

export const EXERCISE_SORT_QUERY: Record<ExerciseSort, Record<string, 1 | -1>> = {
  popularity: { popularity: -1, name: 1, _id: 1 },
  workoutUsage: { workoutUsage: -1, popularity: -1, name: 1, _id: 1 },
  name: { name: 1, _id: 1 },
  updatedAt: { updatedAt: -1, _id: -1 },
};
