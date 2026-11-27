import { isValidObjectId, type Model } from 'mongoose';

/**
 * Zapytania o ćwiczenia pogrupowane w "ćwiczenie główne + warianty"
 * (`variantOf`, patrz lib/exercise-variants) — dla stronicowanego okna wyboru
 * ćwiczenia w aplikacji mobilnej, które nie ma całej biblioteki w pamięci.
 */

type Filter = Record<string, unknown>;

/** Ćwiczenie, które nie jest wariantem innego. */
const IS_MAIN: Filter = { variantOf: { $in: [null, ''] } };

export interface MainExercisesQuery {
  filter: Filter;
  /** ID ćwiczenia głównego → ile jego wariantów pasuje do filtra listy. */
  matchingVariants: Map<string, number>;
}

/**
 * Zamienia filtr listy na "ćwiczenia główne": pasujące same albo przez
 * któryś z wariantów (wpisane "klęcząc" zwraca arnoldki siedząc, pod którymi
 * jest wariant klęcząc). `filter` musi już być zawężony do tego, co
 * użytkownik może czytać.
 */
export async function mainExercisesQuery(model: Model<any>, filter: Filter): Promise<MainExercisesQuery> {
  // find (nie aggregate), żeby Mongoose rzutował wartości filtra jak w zwykłym odczycie.
  const variants: { variantOf?: unknown }[] = await model
    .find({ $and: [filter, { variantOf: { $nin: [null, ''] } }] })
    .select('variantOf')
    .lean();
  const matchingVariants = new Map<string, number>();
  for (const { variantOf } of variants) {
    if (typeof variantOf !== 'string' || !isValidObjectId(variantOf)) continue;
    matchingVariants.set(variantOf, (matchingVariants.get(variantOf) ?? 0) + 1);
  }
  const mainIds = [...matchingVariants.keys()];
  return {
    filter: { $and: [IS_MAIN, mainIds.length ? { $or: [filter, { _id: { $in: mainIds } }] } : filter] },
    matchingVariants,
  };
}

/**
 * Dopisuje ćwiczeniom głównym `variantCount` (żeby okno wyboru pokazało
 * "Pokaż warianty (N)" bez pobierania samych wariantów) i — gdy podane —
 * `matchingVariantCount` z `mainExercisesQuery`.
 */
export async function attachVariantCounts<T extends { id: string; variantOf?: string | null }>(
  model: Model<any>,
  docs: T[],
  matchingVariants?: Map<string, number>
): Promise<(T & { variantCount?: number; matchingVariantCount?: number })[]> {
  const ids = docs.filter((doc) => !doc.variantOf).map((doc) => doc.id);
  if (ids.length === 0) return docs;
  const counts: { _id: string; n: number }[] = await model.aggregate([
    { $match: { variantOf: { $in: ids } } },
    { $group: { _id: '$variantOf', n: { $sum: 1 } } },
  ]);
  if (counts.length === 0) return docs;
  const byId = new Map(counts.map((row) => [row._id, row.n]));
  return docs.map((doc) => {
    const variantCount = byId.get(doc.id);
    if (!variantCount) return doc;
    const matchingVariantCount = matchingVariants?.get(doc.id);
    return { ...doc, variantCount, ...(matchingVariantCount ? { matchingVariantCount } : {}) };
  });
}
