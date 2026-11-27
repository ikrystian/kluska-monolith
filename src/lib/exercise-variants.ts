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
