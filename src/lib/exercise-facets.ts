import { SETUP_GROUPS } from '@/components/shared/exercises/setup';
import {
  buildExerciseFilter,
  type ExerciseLibraryFilters,
  type ExerciseNonVariantFacets,
} from '@/lib/exercise-filters';
import { IS_MAIN } from '@/lib/exercise-variant-query';
import { cached, cacheKeys } from '@/lib/server-cache';
import { Exercise } from '@/models';

const FACETS_TTL_MS = 60_000;

type FacetDimension = 'muscleGroup' | 'type' | 'equipment' | 'category';

function combineWithMain(filter: Record<string, unknown>): Record<string, unknown> {
  return Object.keys(filter).length > 0 ? { $and: [IS_MAIN, filter] } : IS_MAIN;
}

function setupFacetStages(group: string) {
  return [
    {
      $project: {
        values: {
          $setUnion: [
            {
              $map: {
                input: {
                  $filter: {
                    input: { $ifNull: ['$setup', []] },
                    as: 'item',
                    cond: { $eq: ['$$item.group', group] },
                  },
                },
                as: 'item',
                in: '$$item.value',
              },
            },
            [],
          ],
        },
      },
    },
    { $unwind: '$values' },
    { $group: { _id: '$values', count: { $sum: 1 } } },
  ];
}

const DIMENSION_STAGES: Record<FacetDimension, any[]> = {
  muscleGroup: [
    {
      $project: {
        muscles: {
          $cond: {
            if: { $gt: [{ $size: { $ifNull: ['$mainMuscleGroups', []] } }, 0] },
            then: {
              $setUnion: [
                { $map: { input: '$mainMuscleGroups', as: 'mg', in: '$$mg.name' } },
                {
                  $cond: [
                    { $and: [{ $ne: ['$muscleGroup', null] }, { $ne: ['$muscleGroup', ''] }] },
                    ['$muscleGroup'],
                    [],
                  ],
                },
              ],
            },
            else: {
              $cond: [
                { $and: [{ $ne: ['$muscleGroup', null] }, { $ne: ['$muscleGroup', ''] }] },
                ['$muscleGroup'],
                [],
              ],
            },
          },
        },
      },
    },
    { $unwind: '$muscles' },
    { $group: { _id: '$muscles', count: { $sum: 1 } } },
  ],
  type: [{ $group: { _id: '$type', count: { $sum: 1 } } }],
  equipment: setupFacetStages(SETUP_GROUPS.equipment),
  category: setupFacetStages(SETUP_GROUPS.category),
};

function rowsToRecord(rows: { _id: unknown; count: number }[] | undefined): Record<string, number> {
  const result: Record<string, number> = {};
  for (const row of rows ?? []) {
    if (typeof row._id === 'string' && row._id) {
      result[row._id] = row.count;
    }
  }
  return result;
}

async function runFacets(filters: ExerciseLibraryFilters): Promise<ExerciseNonVariantFacets> {
  const matchByDimension: Record<FacetDimension, Record<string, unknown>> = {
    muscleGroup: combineWithMain(buildExerciseFilter({ ...filters, muscleGroup: 'all' })),
    type: combineWithMain(buildExerciseFilter({ ...filters, type: [] })),
    equipment: combineWithMain(buildExerciseFilter({ ...filters, equipment: [] })),
    category: combineWithMain(buildExerciseFilter({ ...filters, category: [] })),
  };

  // Grupujemy wymiary o identycznym filtrze bazowym (np. bez filtrów wszystkie 4 lecą jednym $facet).
  const groups = new Map<string, { match: Record<string, unknown>; dimensions: FacetDimension[] }>();
  for (const dim of ['muscleGroup', 'type', 'equipment', 'category'] as FacetDimension[]) {
    const match = matchByDimension[dim];
    const key = JSON.stringify(match);
    const existing = groups.get(key);
    if (existing) {
      existing.dimensions.push(dim);
    } else {
      groups.set(key, { match, dimensions: [dim] });
    }
  }

  const out: ExerciseNonVariantFacets = {
    muscleGroup: {},
    type: {},
    equipment: {},
    category: {},
    totals: { muscleGroup: 0, type: 0, equipment: 0, category: 0 },
  };

  await Promise.all(
    Array.from(groups.values()).map(async ({ match, dimensions }) => {
      const facetSpec: Record<string, any[]> = {
        total: [{ $count: 'count' }],
      };
      for (const dim of dimensions) {
        facetSpec[dim] = DIMENSION_STAGES[dim];
      }

      const [facetResult] = await Exercise.aggregate([
        { $match: match },
        { $facet: facetSpec },
      ]);

      const total = facetResult?.total?.[0]?.count ?? 0;
      for (const dim of dimensions) {
        out[dim] = rowsToRecord(facetResult?.[dim]);
        out.totals[dim] = total;
      }
    })
  );

  return out;
}

/**
 * Zwraca zcache'owane liczniki niebędących wariantami ćwiczeń dla każdej opcji
 * filtrów (partia mięśniowa, typ, sprzęt, kategoria), z uwzględnieniem pozostałych
 * aktywnych filtrów i wyszukiwania.
 */
export function getNonVariantExerciseFacets(filters: ExerciseLibraryFilters): Promise<ExerciseNonVariantFacets> {
  const normalized: ExerciseLibraryFilters = {
    search: filters.search.trim(),
    muscleGroup: filters.muscleGroup || 'all',
    type: [...filters.type].sort(),
    equipment: [...filters.equipment].sort(),
    category: [...filters.category].sort(),
    onlyIncomplete: Boolean(filters.onlyIncomplete),
    onlyComplete: Boolean(filters.onlyComplete),
    onlyPublished: Boolean(filters.onlyPublished),
  };
  return cached(
    `${cacheKeys.collection('exercises')}facets:${JSON.stringify(normalized)}`,
    { ttlMs: FACETS_TTL_MS },
    () => runFacets(normalized)
  );
}
