/** Plate denominations found on a typical gym rack, heaviest first (kg). */
export const AVAILABLE_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

export interface PlateBreakdown {
  /** Plates for one side, heaviest first. */
  plates: number[];
  /** Weight actually achievable with the available denominations. */
  achievable: number;
  /** Target minus achievable; non-zero when the target can't be loaded exactly. */
  remainder: number;
  /** Target is below the bar alone. */
  belowBar: boolean;
}

/**
 * Which plates go on each side of the bar to reach `target`.
 *
 * Greedy from the heaviest denomination down, which is optimal here because
 * every plate divides evenly into the ones above it — and it also matches how
 * a bar is actually loaded, big plates innermost.
 */
export function calculatePlates(target: number, barWeight: number): PlateBreakdown {
  if (!Number.isFinite(target) || target <= 0) {
    return { plates: [], achievable: barWeight, remainder: 0, belowBar: false };
  }

  if (target < barWeight) {
    return { plates: [], achievable: barWeight, remainder: 0, belowBar: true };
  }

  // Everything is per side, so the bar's contribution is split in half too.
  let perSide = (target - barWeight) / 2;
  const plates: number[] = [];

  for (const plate of AVAILABLE_PLATES) {
    // Floating point: 2.5 * 3 can land at 7.499999, so compare with a margin
    // smaller than the finest denomination.
    while (perSide + 1e-9 >= plate) {
      plates.push(plate);
      perSide -= plate;
    }
  }

  const loadedPerSide = plates.reduce((sum, plate) => sum + plate, 0);
  const achievable = barWeight + loadedPerSide * 2;

  return {
    plates,
    achievable: Math.round(achievable * 100) / 100,
    remainder: Math.round((target - achievable) * 100) / 100,
    belowBar: false,
  };
}
