/**
 * Maps `Exercise` documents (either openGym-imported with `muscleMap` or custom Polish
 * exercises with `mainMuscleGroups` / `secondaryMuscleGroups` / `muscleGroup`) onto
 * openGym's 21 canonical muscle slugs so the Stats body map, target ranges, fatigue,
 * and retained-strength models match openGym identically.
 */

export const OPENGYM_MUSCLES = [
  'trapezius',
  'front-delts',
  'side-delts',
  'rear-delts',
  'chest',
  'lats',
  'upper-back',
  'serratus',
  'biceps',
  'triceps',
  'forearm',
  'abs',
  'obliques',
  'lower-back',
  'gluteal',
  'quadriceps',
  'hamstring',
  'adductors',
  'hip-flexors',
  'calves',
  'tibialis',
] as const;

export type OpenGymMuscleSlug = (typeof OPENGYM_MUSCLES)[number];

const MUSCLE_SET = new Set<string>(OPENGYM_MUSCLES);

const GENERIC: Record<string, Record<string, number>> = {
  deltoids: { 'front-delts': 1, 'side-delts': 0.6, 'rear-delts': 0.4 },
};

const ALIAS: Record<string, string | null> = {
  // English / openGym keys
  abs: 'abs',
  abdominals: 'abs',
  core: 'abs',
  'lower abs': 'abs',
  pectorals: 'chest',
  chest: 'chest',
  'upper chest': 'chest',
  biceps: 'biceps',
  brachialis: 'biceps',
  triceps: 'triceps',
  glutes: 'gluteal',
  gluteal: 'gluteal',
  abductors: 'gluteal',
  delts: 'deltoids',
  deltoids: 'deltoids',
  shoulders: 'deltoids',
  'front delts': 'front-delts',
  'front-delts': 'front-delts',
  'side delts': 'side-delts',
  'side-delts': 'side-delts',
  'rear delts': 'rear-delts',
  'rear-delts': 'rear-delts',
  'rear deltoids': 'rear-delts',
  'rotator cuff': 'rear-delts',
  'upper back': 'upper-back',
  'upper-back': 'upper-back',
  rhomboids: 'upper-back',
  back: 'upper-back',
  lats: 'lats',
  'latissimus dorsi': 'lats',
  calves: 'calves',
  soleus: 'calves',
  quads: 'quadriceps',
  quadriceps: 'quadriceps',
  forearms: 'forearm',
  forearm: 'forearm',
  wrists: 'forearm',
  'wrist flexors': 'forearm',
  'wrist extensors': 'forearm',
  'grip muscles': 'forearm',
  hamstrings: 'hamstring',
  hamstring: 'hamstring',
  spine: 'lower-back',
  'lower back': 'lower-back',
  'lower-back': 'lower-back',
  traps: 'trapezius',
  trapezius: 'trapezius',
  'levator scapulae': 'trapezius',
  adductors: 'adductors',
  groin: 'adductors',
  'inner thighs': 'adductors',
  'serratus anterior': 'serratus',
  serratus: 'serratus',
  'hip flexors': 'hip-flexors',
  'hip-flexors': 'hip-flexors',
  obliques: 'obliques',
  shins: 'tibialis',
  tibialis: 'tibialis',
  ankles: null,
  feet: null,
  hands: null,
  'ankle stabilizers': null,
  sternocleidomastoid: null,
  'cardiovascular system': null,
};

const POLISH_GROUP_WEIGHTS: Record<string, Record<string, number>> = {
  'klatka piersiowa': { chest: 1 },
  plecy: { lats: 0.8, 'upper-back': 0.8 },
  kaptury: { trapezius: 1 },
  'dolny odcinek pleców': { 'lower-back': 1 },
  barki: { 'front-delts': 1, 'side-delts': 0.6, 'rear-delts': 0.4 },
  'tylne aktony barków': { 'rear-delts': 1 },
  biceps: { biceps: 1 },
  triceps: { triceps: 1 },
  przedramiona: { forearm: 1 },
  brzuch: { abs: 1 },
  pośladki: { gluteal: 1 },
  'czworogłowe uda': { quadriceps: 1 },
  'dwugłowe uda': { hamstring: 1 },
  łydki: { calves: 1 },
  przywodziciele: { adductors: 1 },
  odwodziciele: { gluteal: 0.6 },
  biodra: { 'hip-flexors': 1 },
  piszczele: { tibialis: 1 },
  'całe ciało': {
    chest: 0.2,
    lats: 0.1,
    'upper-back': 0.1,
    gluteal: 0.2,
    quadriceps: 0.2,
    hamstring: 0.1,
    abs: 0.1,
  },
};

const BY_BODYPART: Record<string, Record<string, number>> = {
  chest: { chest: 1 },
  back: { lats: 0.4, 'upper-back': 0.4, 'lower-back': 0.2 },
  shoulders: { 'front-delts': 0.4, 'side-delts': 0.4, 'rear-delts': 0.2 },
  'upper arms': { biceps: 0.5, triceps: 0.5 },
  'lower arms': { forearm: 1 },
  waist: { abs: 0.7, obliques: 0.3 },
  'upper legs': { quadriceps: 0.4, hamstring: 0.35, gluteal: 0.25 },
  'lower legs': { calves: 0.8, tibialis: 0.2 },
  neck: { trapezius: 1 },
  'full body': {
    chest: 0.2,
    lats: 0.1,
    'upper-back': 0.1,
    gluteal: 0.2,
    quadriceps: 0.2,
    hamstring: 0.1,
    abs: 0.1,
  },
  cardio: {},
};

const SECONDARY_WEIGHT = 0.4;

function addSlugWeight(out: Record<string, number>, raw: string, weight: number) {
  const key = raw.toLowerCase().trim();
  if (!key || !(weight > 0)) return;
  const slug = MUSCLE_SET.has(key) || GENERIC[key] ? key : ALIAS[key];
  if (slug) {
    if (GENERIC[slug]) {
      for (const [head, share] of Object.entries(GENERIC[slug])) {
        const scaled = Math.round(weight * share * 100) / 100;
        out[head] = Math.max(out[head] || 0, scaled);
      }
      return;
    }
    if (MUSCLE_SET.has(slug)) {
      out[slug] = Math.max(out[slug] || 0, weight);
      return;
    }
  }
  const pl = POLISH_GROUP_WEIGHTS[key];
  if (pl) {
    for (const [s, share] of Object.entries(pl)) {
      const scaled = Math.round(weight * share * 100) / 100;
      out[s] = Math.max(out[s] || 0, scaled);
    }
  }
}

export interface ResolvableExerciseLike {
  muscleMap?: {
    bodyPart?: string;
    primaries?: string[];
    secondaries?: string[];
    weights?: Record<string, number>;
  };
  mainMuscleGroups?: Array<{ name?: string }>;
  secondaryMuscleGroups?: Array<{ name?: string }>;
  muscleGroup?: string;
  bodyPart?: string;
  target?: string;
  secondaryMuscles?: string[];
}

export function resolveExerciseMuscleWeights(exercise: ResolvableExerciseLike | null | undefined): {
  weights: Record<string, number>;
  primaries: string[];
} {
  if (!exercise) return { weights: {}, primaries: [] };
  const weights: Record<string, number> = {};
  const primariesSet = new Set<string>();

  const map = exercise.muscleMap;
  if (map?.weights && typeof map.weights === 'object') {
    for (const [raw, val] of Object.entries(map.weights)) {
      const n = Number(val);
      if (Number.isFinite(n) && n > 0 && n <= 1) {
        addSlugWeight(weights, raw, n);
        if (n >= 0.8) {
          const tmp: Record<string, number> = {};
          addSlugWeight(tmp, raw, 1);
          Object.keys(tmp).forEach((s) => primariesSet.add(s));
        }
      }
    }
  }

  if (Object.keys(weights).length === 0 && map) {
    for (const raw of map.primaries || []) {
      addSlugWeight(weights, raw, 1);
      const tmp: Record<string, number> = {};
      addSlugWeight(tmp, raw, 1);
      Object.keys(tmp).forEach((s) => primariesSet.add(s));
    }
    for (const raw of map.secondaries || []) {
      addSlugWeight(weights, raw, SECONDARY_WEIGHT);
    }
  }

  if (Object.keys(weights).length === 0 && exercise.target) {
    addSlugWeight(weights, exercise.target, 1);
    const tmp: Record<string, number> = {};
    addSlugWeight(tmp, exercise.target, 1);
    Object.keys(tmp).forEach((s) => primariesSet.add(s));
    for (const raw of exercise.secondaryMuscles || []) {
      addSlugWeight(weights, raw, SECONDARY_WEIGHT);
    }
  }

  if (Object.keys(weights).length === 0) {
    for (const mg of exercise.mainMuscleGroups || []) {
      if (mg?.name) {
        addSlugWeight(weights, mg.name, 1);
        const tmp: Record<string, number> = {};
        addSlugWeight(tmp, mg.name, 1);
        Object.keys(tmp).forEach((s) => primariesSet.add(s));
      }
    }
    for (const mg of exercise.secondaryMuscleGroups || []) {
      if (mg?.name) addSlugWeight(weights, mg.name, SECONDARY_WEIGHT);
    }
  }

  if (Object.keys(weights).length === 0 && exercise.muscleGroup) {
    addSlugWeight(weights, exercise.muscleGroup, 1);
    const tmp: Record<string, number> = {};
    addSlugWeight(tmp, exercise.muscleGroup, 1);
    Object.keys(tmp).forEach((s) => primariesSet.add(s));
  }

  if (Object.keys(weights).length === 0) {
    const bp = (map?.bodyPart || exercise.bodyPart || '').toLowerCase().trim();
    if (BY_BODYPART[bp]) {
      Object.assign(weights, BY_BODYPART[bp]);
    }
  }

  // Fallback primaries: strongest weight(s)
  if (primariesSet.size === 0 && Object.keys(weights).length > 0) {
    const maxW = Math.max(...Object.values(weights));
    for (const [slug, w] of Object.entries(weights)) {
      if (w >= maxW - 1e-6) primariesSet.add(slug);
    }
  }

  return { weights, primaries: Array.from(primariesSet) };
}
