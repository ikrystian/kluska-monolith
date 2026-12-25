import { SetType } from '@/lib/types';
import { calculatePlates } from '@/lib/plates';

export interface WarmupSet {
  type: SetType;
  weight: number;
  reps: number;
  restTimeSeconds: number;
  completed: false;
}

/** Share of the working weight and the reps of each warm-up set. */
const STEPS = [
  { share: 0.4, reps: 8 },
  { share: 0.6, reps: 5 },
  { share: 0.8, reps: 3 },
] as const;
const REST_SECONDS = 60;
/** Without a bar (dumbbells, machines) there are no plates to fit, just common steps. */
const NO_BAR_STEP = 2.5;

function loadable(target: number, barWeight: number): number | null {
  if (barWeight <= 0) return Math.round(target / NO_BAR_STEP) * NO_BAR_STEP;
  const { achievable, belowBar } = calculatePlates(target, barWeight);
  return belowBar ? null : achievable;
}

/**
 * Warm-up sets building up to `workingWeight`, in weights that can be loaded.
 * A light working weight gets fewer sets, or none.
 */
export function warmupSets(workingWeight: number, barWeight: number): WarmupSet[] {
  if (!Number.isFinite(workingWeight) || workingWeight <= 0) return [];
  const sets: WarmupSet[] = [];
  for (const { share, reps } of STEPS) {
    // Rounded first: 0.6 * 100 must not fall just under a loadable weight.
    const weight = loadable(Math.round(workingWeight * share * 100) / 100, barWeight);
    if (weight === null || weight <= 0 || weight >= workingWeight) continue;
    if (sets.length > 0 && weight <= sets[sets.length - 1].weight) continue;
    sets.push({ type: SetType.WarmUpSet, weight, reps, restTimeSeconds: REST_SECONDS, completed: false });
  }
  return sets;
}

interface SetLike {
  type?: string;
  weight?: number;
  completed?: boolean;
}

const firstWorkingWeight = (sets: SetLike[]) =>
  Number(sets.find(set => set.type !== SetType.WarmUpSet && Number(set.weight) > 0)?.weight) || 0;

/**
 * The warm-up to offer for an exercise as it stands: none once it has one or a
 * set is done. Without a planned weight it builds up to the last workout's.
 */
export function warmupFor(sets: SetLike[], previousSets: SetLike[] | undefined, barWeight: number): WarmupSet[] {
  if (sets.length === 0 || sets.some(set => set?.completed || set?.type === SetType.WarmUpSet)) return [];
  return warmupSets(firstWorkingWeight(sets) || firstWorkingWeight(previousSets ?? []), barWeight);
}
