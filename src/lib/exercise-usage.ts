import { isValidObjectId } from 'mongoose';
import { Exercise, WorkoutLog } from '@/models';
import { cached, cacheKeys } from '@/lib/server-cache';

const USAGE_TTL_MS = 60_000;

export interface ExerciseWorkoutUsageMap {
  /** ID ćwiczenia → liczba ukończonych treningów, w których wystąpiło. */
  byId: Record<string, number>;
  /** ID ćwiczenia głównego → suma użyć wszystkich jego wariantów. */
  variantSumByParent: Record<string, number>;
}

async function computeExerciseWorkoutUsage(): Promise<ExerciseWorkoutUsageMap> {
  // Liczymy unikalne ukończone treningi per exerciseId (wielokrotne serie tego samego ćwiczenia w 1 logu liczą się raz).
  const rows = await WorkoutLog.aggregate<{ _id: string; count: number }>([
    { $match: { status: 'completed' } },
    { $unwind: '$exercises' },
    { $match: { 'exercises.exerciseId': { $nin: [null, ''] } } },
    { $group: { _id: { exerciseId: '$exercises.exerciseId', logId: '$_id' } } },
    { $group: { _id: '$_id.exerciseId', count: { $sum: 1 } } },
  ]);

  const byId: Record<string, number> = {};
  const objectIds: string[] = [];

  for (const row of rows) {
    const id = String(row._id);
    if (!id) continue;
    byId[id] = row.count;
    if (isValidObjectId(id)) objectIds.push(id);
  }

  const variantSumByParent: Record<string, number> = {};
  if (objectIds.length > 0) {
    const variants = await Exercise.find({
      _id: { $in: objectIds },
      variantOf: { $nin: [null, ''] },
    })
      .select('_id variantOf')
      .lean();

    for (const v of variants) {
      const parentId = typeof v.variantOf === 'string' ? v.variantOf : '';
      if (!parentId) continue;
      const count = byId[String(v._id)] ?? 0;
      if (count > 0) {
        variantSumByParent[parentId] = (variantSumByParent[parentId] ?? 0) + count;
      }
    }
  }

  return { byId, variantSumByParent };
}

/** Zwraca zcache'owaną mapę liczby ukończonych treningów dla ćwiczeń. */
export function getExerciseWorkoutUsage(): Promise<ExerciseWorkoutUsageMap> {
  return cached(`${cacheKeys.exerciseWorkoutUsage}:map`, { ttlMs: USAGE_TTL_MS }, computeExerciseWorkoutUsage);
}

/** Zwraca wynik punktowy użycia w treningach na potrzeby sortowania. */
export function workoutUsageScore(
  id: string,
  usage: ExerciseWorkoutUsageMap,
  includeVariants: boolean
): number {
  return (usage.byId[id] ?? 0) + (includeVariants ? (usage.variantSumByParent[id] ?? 0) : 0);
}

/** Dopisuje do dokumentów ćwiczeń liczbę użyć w ukończonych treningach. */
export function attachWorkoutUsage<T extends { id: string; variantOf?: string | null }>(
  docs: T[],
  usage: ExerciseWorkoutUsageMap,
  includeVariantUsage: boolean
): (T & { workoutUsageCount: number; variantWorkoutUsageCount?: number })[] {
  return docs.map((doc) => {
    const workoutUsageCount = usage.byId[doc.id] ?? 0;
    const variantWorkoutUsageCount =
      includeVariantUsage && !doc.variantOf ? usage.variantSumByParent[doc.id] : undefined;
    return {
      ...doc,
      workoutUsageCount,
      ...(variantWorkoutUsageCount ? { variantWorkoutUsageCount } : {}),
    };
  });
}
