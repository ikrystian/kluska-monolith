import { isValidObjectId, type Model } from 'mongoose';

/**
 * Zapytania o ćwiczenia pogrupowane w "ćwiczenie główne + warianty"
 * (`variantOf`, patrz lib/exercise-variants) — dla stronicowanego okna wyboru
 * ćwiczenia w aplikacji mobilnej, które nie ma całej biblioteki w pamięci.
 */

type Filter = Record<string, unknown>;

/** Ćwiczenie, które nie jest wariantem innego. */
export const IS_MAIN: Filter = { variantOf: { $in: [null, ''] } };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isMuscleGroupLeaf(cond: unknown): boolean {
  if (!isPlainObject(cond)) return false;
  const keys = Object.keys(cond);
  if (keys.length !== 1) return false;
  const key = keys[0];
  if (key !== 'mainMuscleGroups.name' && key !== 'muscleGroup') return false;
  return typeof cond[key] === 'string';
}

/** Warunek „Kompletne” (`true`) albo „Niekompletne” (`{ $ne: true }`) z `buildExerciseFilter`. */
function isCompletedLeaf(cond: Filter): boolean {
  if (Object.keys(cond).length !== 1 || !('completed' in cond)) return false;
  const value = cond.completed;
  return value === true || (isPlainObject(value) && Object.keys(value).length === 1 && value.$ne === true);
}

/**
 * Wyciąga z filtra warunki, które musi spełniać każda pokazana pozycja z osobna
 * (ćwiczenie główne i warianty): wybraną partię mięśniową (dokładne dopasowanie,
 * z pominięciem `$regex` z wyszukiwarki tekstowej) oraz oznaczenie kompletne/niekompletne.
 */
export function extractStrictFilter(filter: Filter): Filter | null {
  if (!isPlainObject(filter)) return null;
  if (isMuscleGroupLeaf(filter) || isCompletedLeaf(filter)) return filter;
  if (Array.isArray(filter.$or) && filter.$or.length > 0 && filter.$or.every(isMuscleGroupLeaf)) {
    return { $or: filter.$or };
  }
  if (Array.isArray(filter.$and)) {
    const found = filter.$and
      .map((part) => (isPlainObject(part) ? extractStrictFilter(part) : null))
      .filter((part): part is Filter => part !== null);
    if (found.length === 1) return found[0];
    if (found.length > 1) return { $and: found };
  }
  return null;
}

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
 *
 * Gdy w filtrze wybrano partię mięśniową albo kompletne/niekompletne
 * (`strictFilter`), ćwiczenie główne, które tego nie spełnia, nie jest wciągane
 * na listę przez swoje warianty — zamiast tego pasujące warianty trafiają na listę bezpośrednio.
 */
export async function mainExercisesQuery(
  model: Model<any>,
  filter: Filter,
  strictFilter: Filter | null = extractStrictFilter(filter),
  scope: Filter = {}
): Promise<MainExercisesQuery> {
  // Ćwiczenia główne dociągane po id wariantów też muszą być dla użytkownika widoczne.
  const scoped = (cond: Filter): Filter => (Object.keys(scope).length ? { $and: [cond, scope] } : cond);

  // find (nie aggregate), żeby Mongoose rzutował wartości filtra jak w zwykłym odczycie.
  const variants: { _id: unknown; variantOf?: unknown }[] = await model
    .find({ $and: [filter, { variantOf: { $nin: [null, ''] } }] })
    .select('_id variantOf')
    .lean();

  const parentIds = [
    ...new Set(
      variants
        .map((v) => v.variantOf)
        .filter((id): id is string => typeof id === 'string' && isValidObjectId(id))
    ),
  ];

  const allowedParents = strictFilter
    ? new Set(
        (
          await (parentIds.length
            ? model.find({ $and: [{ _id: { $in: parentIds } }, IS_MAIN, strictFilter, scope] }).select('_id').lean()
            : Promise.resolve([]))
        ).map((doc: { _id: unknown }) => String(doc._id))
      )
    : null;

  const matchingVariants = new Map<string, number>();
  const orphanVariantIds: unknown[] = [];

  for (const { _id, variantOf } of variants) {
    const parentId = typeof variantOf === 'string' && isValidObjectId(variantOf) ? variantOf : null;
    if (!parentId) continue;
    if (allowedParents && !allowedParents.has(parentId)) {
      orphanVariantIds.push(_id);
      continue;
    }
    matchingVariants.set(parentId, (matchingVariants.get(parentId) ?? 0) + 1);
  }

  const mainIds = [...matchingVariants.keys()];
  const mainBranch: Filter = {
    $and: [IS_MAIN, mainIds.length ? { $or: [filter, scoped({ _id: { $in: mainIds } })] } : filter],
  };
  const effectiveFilter = orphanVariantIds.length
    ? { $or: [mainBranch, { _id: { $in: orphanVariantIds } }] }
    : mainBranch;

  return {
    filter: effectiveFilter,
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
  matchingVariants?: Map<string, number>,
  strictFilter?: Filter | null,
  scope: Filter = {}
): Promise<(T & { variantCount?: number; matchingVariantCount?: number })[]> {
  const ids = docs.filter((doc) => !doc.variantOf).map((doc) => doc.id);
  if (ids.length === 0) return docs;
  // Liczymy tylko warianty widoczne dla użytkownika (np. opublikowane).
  const conds: Filter[] = [{ variantOf: { $in: ids } }];
  if (strictFilter) conds.push(strictFilter);
  if (Object.keys(scope).length) conds.push(scope);
  const matchStage: Filter = conds.length === 1 ? conds[0] : { $and: conds };
  const counts: { _id: string; n: number }[] = await model.aggregate([
    { $match: matchStage },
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
