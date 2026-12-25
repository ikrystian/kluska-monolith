import { SetType } from '@/lib/types';

/**
 * Supersets: neighbouring exercises that carry the same `supersetId` are done
 * in rounds (A1, B1, rest, A2, B2, rest…). Two make a superset, more a circuit.
 * An id that is not shared with a neighbour means nothing and is dropped by
 * `normalizeSupersets`.
 */

interface SetLike {
  type?: string;
  completed?: boolean;
  restTimeSeconds?: number;
}

export interface SeriesLike {
  supersetId?: string;
  sets?: SetLike[];
}

export interface SetRef {
  exerciseIndex: number;
  setIndex: number;
}

export interface OrderedSet extends SetRef {
  /** Whether a rest follows. Inside a round there is none. */
  rest: boolean;
}

const DEFAULT_REST_SECONDS = 60;

const newSupersetId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** A rest of 0 s is a choice; only a missing one gets the default. */
export const restSecondsOf = (set: SetLike | undefined): number => {
  const seconds = Number(set?.restTimeSeconds ?? DEFAULT_REST_SECONDS);
  return Number.isFinite(seconds) ? seconds : DEFAULT_REST_SECONDS;
};

/** Exercise indexes, split into supersets and exercises on their own. */
function groupsOf(series: SeriesLike[]): number[][] {
  const groups: number[][] = [];
  series.forEach((item, i) => {
    if (i > 0 && item.supersetId && item.supersetId === series[i - 1].supersetId) groups[groups.length - 1].push(i);
    else groups.push([i]);
  });
  return groups;
}

/** Drops ids of exercises left on their own; parts of a split superset become separate ones. */
export function normalizeSupersets<T extends SeriesLike>(series: T[], makeId: () => string = newSupersetId): T[] {
  const used = new Set<string>();
  const result = [...series];
  for (const group of groupsOf(series)) {
    const current = series[group[0]].supersetId;
    let id: string | undefined;
    if (group.length > 1 && current) {
      id = used.has(current) ? makeId() : current;
      used.add(id);
    }
    for (const i of group) {
      if (result[i].supersetId !== id) result[i] = { ...result[i], supersetId: id };
    }
  }
  return result;
}

export function isLinkedWithNext(series: SeriesLike[], index: number): boolean {
  const id = series[index]?.supersetId;
  return !!id && id === series[index + 1]?.supersetId;
}

/** Joins an exercise (with its superset) to the next one, or splits them. */
export function toggleSupersetLink<T extends SeriesLike>(
  series: T[],
  index: number,
  makeId: () => string = newSupersetId
): T[] {
  if (index < 0 || index >= series.length - 1) return series;
  const groups = groupsOf(series);
  const own = groups.find(group => group.includes(index)) ?? [index];
  const id = makeId();
  const members = isLinkedWithNext(series, index)
    ? own.filter(i => i > index)
    : [...own, ...(groups.find(group => group.includes(index + 1)) ?? [index + 1])];
  return normalizeSupersets(
    series.map((item, i) => (members.includes(i) ? { ...item, supersetId: id } : item)),
    makeId
  );
}

/** „A1”, „A2”, „B1”… for exercises in supersets, `null` for the others. */
export function supersetLabels(series: SeriesLike[]): (string | null)[] {
  const labels: (string | null)[] = series.map(() => null);
  let letter = 0;
  for (const group of groupsOf(series)) {
    if (group.length < 2) continue;
    group.forEach((exerciseIndex, i) => {
      labels[exerciseIndex] = `${String.fromCharCode(65 + (letter % 26))}${i + 1}`;
    });
    letter++;
  }
  return labels;
}

/**
 * The steps of a superset, each ending with a rest: every warm-up set, then the
 * rounds. Drop sets stay with the set they follow, so they share its step.
 */
function stepsOf(series: SeriesLike[], group: number[]): SetRef[][] {
  const warmups: SetRef[][] = [];
  const rounds: SetRef[][] = [];
  for (const exerciseIndex of group) {
    let round = -1;
    let last: SetRef[] | null = null;
    (series[exerciseIndex].sets ?? []).forEach((set, setIndex) => {
      const ref = { exerciseIndex, setIndex };
      if (set?.type === SetType.DropSet && last) {
        last.push(ref);
        return;
      }
      if (set?.type === SetType.WarmUpSet) {
        last = [ref];
        warmups.push(last);
        return;
      }
      round++;
      last = rounds[round] ??= [];
      last.push(ref);
    });
  }
  return [...warmups, ...rounds.filter(Boolean)];
}

/** Every set of the workout in the order it is done. */
export function orderedSets(series: SeriesLike[]): OrderedSet[] {
  return groupsOf(series).flatMap(group => {
    if (group.length === 1) {
      return (series[group[0]].sets ?? []).map((_, setIndex) => ({ exerciseIndex: group[0], setIndex, rest: true }));
    }
    return stepsOf(series, group).flatMap(step => step.map((ref, i) => ({ ...ref, rest: i === step.length - 1 })));
  });
}

export const nextOpenSet = (series: SeriesLike[]): OrderedSet | undefined =>
  orderedSets(series).find(ref => !series[ref.exerciseIndex].sets?.[ref.setIndex]?.completed);

export interface AfterSet {
  /** Where the superset goes on; `null` outside supersets and when it is done. */
  next: SetRef | null;
  /** Rest to take now; `null` in the middle of a round. */
  restSeconds: number | null;
}

/** What follows a set that has just been checked off, in whatever order the round was done. */
export function afterSet(series: SeriesLike[], exerciseIndex: number, setIndex: number): AfterSet {
  const setAt = (ref: SetRef) => series[ref.exerciseIndex]?.sets?.[ref.setIndex];
  const group = groupsOf(series).find(indexes => indexes.includes(exerciseIndex));
  if (!group || group.length === 1) return { next: null, restSeconds: restSecondsOf(setAt({ exerciseIndex, setIndex })) };

  const isOpen = (ref: SetRef) =>
    !(ref.exerciseIndex === exerciseIndex && ref.setIndex === setIndex) && !setAt(ref)?.completed;
  const steps = stepsOf(series, group);
  const step = steps.find(refs => refs.some(ref => ref.exerciseIndex === exerciseIndex && ref.setIndex === setIndex)) ?? [];
  const openInStep = step.find(isOpen);
  if (openInStep) return { next: openInStep, restSeconds: null };
  return { next: steps.flat().find(isOpen) ?? null, restSeconds: restSecondsOf(setAt(step[step.length - 1])) };
}

interface SeriesForm {
  getValues: (name: 'exerciseSeries') => SeriesLike[];
  setValue: (name: `exerciseSeries.${number}.supersetId`, value: string | undefined, options?: { shouldDirty?: boolean }) => void;
}

/** Writes changed ids only, so the rest of the form stays as it is. */
function writeSupersetIds(form: SeriesForm, ids: (string | undefined)[]) {
  form.getValues('exerciseSeries').forEach((item, i) => {
    if (item.supersetId !== ids[i]) form.setValue(`exerciseSeries.${i}.supersetId`, ids[i], { shouldDirty: true });
  });
}

export function toggleSupersetInForm(form: SeriesForm, index: number) {
  writeSupersetIds(form, toggleSupersetLink(form.getValues('exerciseSeries'), index).map(item => item.supersetId));
}

/**
 * Call right before the exercises are removed or moved. `order` lists today's
 * indexes the way they will stand afterwards.
 */
export function prepareSupersetsForOrder(form: SeriesForm, order: number[]) {
  const series = form.getValues('exerciseSeries');
  const ids = series.map(item => item.supersetId);
  normalizeSupersets(order.map(i => series[i])).forEach((item, position) => {
    ids[order[position]] = item.supersetId;
  });
  writeSupersetIds(form, ids);
}

export const orderWithout = (count: number, index: number) =>
  Array.from({ length: count }, (_, i) => i).filter(i => i !== index);

export function orderWithMove(count: number, from: number, to: number): number[] {
  const order = orderWithout(count, from);
  order.splice(to, 0, from);
  return order;
}
