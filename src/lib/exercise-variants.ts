import type { Exercise } from '@/models/types';

/**
 * Warianty ćwiczeń: wariant ma w `variantOf` ID ćwiczenia głównego (np.
 * "arnoldki z hantlami klęcząc" → "arnoldki z hantlami siedząc"). Okno wyboru
 * ćwiczenia pokazuje tylko ćwiczenia główne, a warianty po kliknięciu
 * "Pokaż warianty". Grupy nadaje scripts/group-exercise-variants.ts.
 */
export interface ExerciseVariantIndex {
  /** ID ćwiczenia głównego → jego warianty (w kolejności listy wejściowej). */
  variantsByMain: Map<string, Exercise[]>;
  /** ID wariantu → ID ćwiczenia głównego. */
  mainOf: Map<string, string>;
}

/**
 * Indeks wariantów dla pełnej listy ćwiczeń. Wariant, którego ćwiczenia
 * głównego nie ma na liście (usunięte, niewidoczne) albo które samo jest
 * wariantem, zostaje samodzielnym ćwiczeniem — nic nie znika z wyboru.
 */
export function indexExerciseVariants(exercises: Exercise[]): ExerciseVariantIndex {
  const byId = new Map(exercises.map((exercise) => [exercise.id, exercise]));
  const variantsByMain = new Map<string, Exercise[]>();
  const mainOf = new Map<string, string>();

  for (const exercise of exercises) {
    const mainId = exercise.variantOf;
    if (!mainId || mainId === exercise.id) continue;
    const main = byId.get(mainId);
    if (!main || main.variantOf) continue;
    mainOf.set(exercise.id, mainId);
    const list = variantsByMain.get(mainId);
    if (list) list.push(exercise);
    else variantsByMain.set(mainId, [exercise]);
  }

  return { variantsByMain, mainOf };
}

/** Ćwiczenie główne z wariantami, tak jak pokazuje je okno wyboru. */
export interface ExercisePickerGroup {
  main: Exercise;
  /** Wszystkie warianty (po "Pokaż warianty"), nie tylko pasujące do filtrów. */
  variants: Exercise[];
  /** Warianty pasujące do wyszukiwania i filtrów — do wyróżnienia na liście. */
  matchingVariantIds: Set<string>;
}

/**
 * Lista okna wyboru: same ćwiczenia główne, w kolejności wejściowej. Grupa
 * trafia na listę, gdy do filtrów pasuje ćwiczenie główne albo którykolwiek
 * z jego wariantów — wpisanie "klęcząc" pokaże arnoldki siedząc, pod którymi
 * jest wariant klęcząc.
 */
export function groupExercisesForPicker(
  exercises: Exercise[],
  index: ExerciseVariantIndex,
  matches: (exercise: Exercise) => boolean
): ExercisePickerGroup[] {
  const groups: ExercisePickerGroup[] = [];
  for (const exercise of exercises) {
    if (index.mainOf.has(exercise.id)) continue;
    const variants = index.variantsByMain.get(exercise.id) ?? [];
    const matchingVariantIds = new Set(variants.filter(matches).map((variant) => variant.id));
    if (matches(exercise) || matchingVariantIds.size > 0) {
      groups.push({ main: exercise, variants, matchingVariantIds });
    }
  }
  return groups;
}
