import { SetType } from './types';

/** Najdłuższa notatka do serii (znaki). */
export const SET_NOTE_MAX_LENGTH = 200;

/** Gotowe długości przerwy po serii w menu serii (sekundy). */
export const REST_PRESETS = [30, 45, 60, 90, 120, 150, 180] as const;

/** Drop set schodzi z ciężarem o ok. 20%, zaokrąglając do 2,5 kg. */
const DROP_FACTOR = 0.8;
const DROP_STEP_KG = 2.5;

/** „45 s", „1:30", „2:00" — długość przerwy. */
export function formatRest(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total} s`;
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

interface SetLike {
  type?: SetType;
  reps?: number;
  weight?: number;
  duration?: number;
  restTimeSeconds?: number;
}

/**
 * Seria drop set dodawana zaraz po `source`: ciężar niższy o ok. 20%
 * (zaokrąglony do 2,5 kg), te same powtórzenia, nieodhaczona.
 */
export function dropSetFrom<T extends SetLike>(source: T): T & { type: SetType; completed: false } {
  const weight = Number(source.weight) || 0;
  const dropped = weight > 0 ? Math.max(0, Math.round((weight * DROP_FACTOR) / DROP_STEP_KG) * DROP_STEP_KG) : 0;
  return {
    ...source,
    type: SetType.DropSet,
    weight: dropped,
    rpe: undefined,
    note: undefined,
    completed: false,
  };
}

/** Krótki opis serii do nagłówka menu: „80 kg × 8", „12 powt.", „45 s". */
export function describeSet(
  set: SetLike,
  exerciseType: 'weight' | 'reps' | 'duration',
  repsLabel: string
): string {
  if (exerciseType === 'duration') return set.duration ? `${set.duration} s` : '';
  const reps = Number(set.reps) || 0;
  if (exerciseType === 'reps') return reps ? `${reps} ${repsLabel}` : '';
  const weight = Number(set.weight) || 0;
  if (!weight && !reps) return '';
  return `${weight} kg × ${reps}`;
}
