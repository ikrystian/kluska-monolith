import { MuscleGroupName } from '@/models/types/enums';
import type { ExerciseMuscleMap, ExerciseTranslations } from '@/models/types/exercise';
import type { DownloadedMedia } from '@/lib/import-exercise-media';

/**
 * Importer ćwiczeń z katalogu openGym (https://github.com/DuarteSantos8/openGym/tree/main/catalogue)
 * do modelu `Exercise`.
 *
 * Zachowuje obecny schemat aplikacji (`name`, `mainMuscleGroups`, `secondaryMuscleGroups`,
 * `setup`, `instructions`, `description`, `mediaUrl`, `type`, `ownerId`) oraz zapisuje pełne
 * metadane katalogowe openGym (`openGymId`, `bodyPart`, `equipment`, `machineKind`, `target`,
 * `secondaryMuscles`, `category`, `hold`, `assisted`, `track`, `needs`, `muscleMap`, ...)
 * wraz z tłumaczeniami wielojęzycznymi (`translations`: `en`, `pl`, `de`).
 */

// openGym muscle key -> app's MuscleGroupName enum value
const MUSCLE_TO_GROUP: Record<string, MuscleGroupName> = {
  abductors: MuscleGroupName.Abductors,
  abs: MuscleGroupName.Core,
  abdominals: MuscleGroupName.Core,
  adductors: MuscleGroupName.Adductors,
  'ankle stabilizers': MuscleGroupName.Hips,
  ankles: MuscleGroupName.Hips,
  back: MuscleGroupName.Back,
  biceps: MuscleGroupName.Biceps,
  brachialis: MuscleGroupName.Biceps,
  calves: MuscleGroupName.Calves,
  'cardiovascular system': MuscleGroupName.FullBody,
  chest: MuscleGroupName.Chest,
  core: MuscleGroupName.Core,
  deltoids: MuscleGroupName.Shoulders,
  delts: MuscleGroupName.Shoulders,
  'front delts': MuscleGroupName.Shoulders,
  'front-delts': MuscleGroupName.Shoulders,
  'side delts': MuscleGroupName.Shoulders,
  'side-delts': MuscleGroupName.Shoulders,
  'rear delts': MuscleGroupName.RearDelts,
  'rear-delts': MuscleGroupName.RearDelts,
  feet: MuscleGroupName.Hips,
  forearms: MuscleGroupName.Forearms,
  forearm: MuscleGroupName.Forearms,
  glutes: MuscleGroupName.Glutes,
  gluteal: MuscleGroupName.Glutes,
  'grip muscles': MuscleGroupName.Forearms,
  groin: MuscleGroupName.Hips,
  hamstrings: MuscleGroupName.Hamstrings,
  hamstring: MuscleGroupName.Hamstrings,
  hands: MuscleGroupName.Forearms,
  'hip flexors': MuscleGroupName.Hips,
  'hip-flexors': MuscleGroupName.Hips,
  'inner thighs': MuscleGroupName.Adductors,
  'latissimus dorsi': MuscleGroupName.Back,
  lats: MuscleGroupName.Back,
  'levator scapulae': MuscleGroupName.Traps,
  'lower abs': MuscleGroupName.Core,
  'lower back': MuscleGroupName.LowerBack,
  'lower-back': MuscleGroupName.LowerBack,
  obliques: MuscleGroupName.Core,
  pectorals: MuscleGroupName.Chest,
  quadriceps: MuscleGroupName.Quads,
  quads: MuscleGroupName.Quads,
  'rear deltoids': MuscleGroupName.RearDelts,
  rhomboids: MuscleGroupName.Back,
  'rotator cuff': MuscleGroupName.Shoulders,
  'serratus anterior': MuscleGroupName.Core,
  serratus: MuscleGroupName.Core,
  shins: MuscleGroupName.AnteriorTibialis,
  tibialis: MuscleGroupName.AnteriorTibialis,
  shoulders: MuscleGroupName.Shoulders,
  soleus: MuscleGroupName.Calves,
  spine: MuscleGroupName.Core,
  sternocleidomastoid: MuscleGroupName.Traps,
  trapezius: MuscleGroupName.Traps,
  traps: MuscleGroupName.Traps,
  triceps: MuscleGroupName.Triceps,
  'upper back': MuscleGroupName.Back,
  'upper-back': MuscleGroupName.Back,
  'upper chest': MuscleGroupName.Chest,
  'wrist extensors': MuscleGroupName.Forearms,
  'wrist flexors': MuscleGroupName.Forearms,
  wrists: MuscleGroupName.Forearms,
};

// openGym bodyPart -> wartość grupy setup "Część ciała".
const BODY_PART_TO_PL: Record<string, string> = {
  'upper legs': 'Uda',
  waist: MuscleGroupName.Core,
  back: MuscleGroupName.Back,
  shoulders: MuscleGroupName.Shoulders,
  'upper arms': 'Ramiona',
  chest: MuscleGroupName.Chest,
  'full body': MuscleGroupName.FullBody,
  'lower legs': MuscleGroupName.Calves,
  'lower arms': MuscleGroupName.Forearms,
  cardio: 'Cardio',
  neck: 'Szyja',
};

// openGym equipment -> polska wartość grupy setup "Sprzęt" (zgodna z setup.ts i słownikami athlete-spa).
const EQUIPMENT_TO_PL: Record<string, string> = {
  'body weight': 'masa ciała',
  dumbbell: 'hantle',
  cable: 'wyciąg',
  barbell: 'sztanga',
  'leverage machine': 'maszyna dźwigniowa',
  band: 'guma oporowa',
  'smith machine': 'maszyna Smitha',
  kettlebell: 'kettlebell',
  weighted: 'z obciążeniem',
  'stability ball': 'piłka stabilizacyjna',
  'ez barbell': 'sztanga łamana',
  assisted: 'z odciążeniem',
  'sled machine': 'saneczki obciążeniowe',
  'medicine ball': 'piłka lekarska',
  rope: 'lina',
  roller: 'wałek',
  'massage ball': 'piłka do masażu',
  'resistance band': 'guma oporowa',
  'bosu ball': 'bosu',
  'olympic barbell': 'sztanga olimpijska',
  'wheel roller': 'kółko do ćwiczeń',
  'upper body ergometer': 'ergometr górnych partii ciała',
  'skierg machine': 'ergometr narciarski',
  hammer: 'młot',
  'stationary bike': 'rower stacjonarny',
  tire: 'opona',
  'trap bar': 'sztanga trap',
  'elliptical machine': 'orbitrek',
  'stepmill machine': 'stepmill',
  'suspension trainer': 'taśmy TRX',
  sandbag: 'worek piaskowy',
  landmine: 'landmine',
  'weight plate': 'talara',
  clubbell: 'clubbell',
  macebell: 'macebell',
};

// openGym category -> polska wartość grupy setup "Kategoria".
const CATEGORY_TO_PL: Record<string, string> = {
  strength: 'siłowe',
  calisthenics: 'kalistenika',
  stretching: 'rozciąganie',
  mobility: 'mobilność',
  plyometrics: 'plyometria',
  isometric: 'izometria',
  cardio: 'cardio',
  yoga: 'joga',
  olympic: 'podnoszenie olimpijskie',
  pilates: 'pilates',
  rehab: 'rehabilitacja',
  combat: 'sporty walki',
};

const WEIGHT_EQUIPMENT = new Set([
  'assisted',
  'barbell',
  'cable',
  'clubbell',
  'dumbbell',
  'ez barbell',
  'hammer',
  'kettlebell',
  'landmine',
  'leverage machine',
  'macebell',
  'olympic barbell',
  'sandbag',
  'sled machine',
  'smith machine',
  'tire',
  'trap bar',
  'weight plate',
  'weighted',
]);

const DURATION_CATEGORIES = new Set([
  'isometric',
  'mobility',
  'pilates',
  'stretching',
  'yoga',
]);

export interface OpenGymTranslationEntry {
  name?: string;
  description?: string;
  instructions?: string[];
}

export interface OpenGymExercise {
  id: string;
  name: string;
  // Nowy format z openGym/catalogue
  bodyPart?: string;
  equipment?: string;
  machineKind?: string;
  target?: string;
  secondaryMuscles?: string[];
  category?: string;
  hold?: boolean;
  assisted?: boolean;
  track?: 'distance';
  needs?: string[];
  description?: string;
  instructions?: string[] | string;
  muscleMap?: ExerciseMuscleMap;
  femaleVariant?: string;
  maleVariant?: string;
  textSource?: string;
  translations?: {
    en?: OpenGymTranslationEntry;
    pl?: OpenGymTranslationEntry;
    de?: OpenGymTranslationEntry;
  };
  // Starsze pola (fallback kompatybilności)
  name_pl?: string;
  category_pl?: string;
  body_part?: string;
  body_part_pl?: string;
  equipment_pl?: string;
  target_muscle?: string;
  target_muscle_pl?: string;
  main_muscle_group?: string | null;
  main_muscle_group_pl?: string | null;
  secondary_muscles?: string[];
  secondary_muscles_pl?: string[];
  how_to?: string[];
  how_to_pl?: string[];
  description_en?: string;
  image_url?: string;
  animation_url?: string;
}

/** Mapa grupy mięśniowej openGym -> enum aplikacji (null gdy brak odwzorowania). */
export function mapMuscleToGroup(muscle: string | null | undefined): MuscleGroupName | null {
  if (!muscle) return null;
  return MUSCLE_TO_GROUP[muscle.toLowerCase()] ?? null;
}

/** Wyznacza typ ćwiczenia z flagi `hold`, kategorii i sprzętu. */
export function inferExerciseType(
  category: string,
  equipment: string,
  hold?: boolean
): 'weight' | 'duration' | 'reps' {
  if (hold) return 'duration';
  if (WEIGHT_EQUIPMENT.has(equipment)) return 'weight';
  if (DURATION_CATEGORIES.has(category)) return 'duration';
  return 'reps';
}

function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

function muscleGroupsFrom(keys: (string | null | undefined)[]): { name: string }[] {
  return unique(
    keys.map(mapMuscleToGroup).filter((g): g is MuscleGroupName => g !== null)
  ).map((name) => ({ name }));
}

function capitalizeFirst(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function formatSteps(steps: string[] | string | undefined): string {
  if (!steps) return '';
  if (typeof steps === 'string') return steps.trim();
  return steps
    .map((step, i) => {
      const clean = step.trim();
      if (!clean) return '';
      return /^\d+[.)]\s/.test(clean) ? clean : `${i + 1}. ${clean}`;
    })
    .filter(Boolean)
    .join('\n');
}

function toStepsArray(steps: string[] | string | undefined): string[] | undefined {
  if (!steps) return undefined;
  if (Array.isArray(steps)) {
    const cleaned = steps.map((s) => s.trim()).filter(Boolean);
    return cleaned.length ? cleaned : undefined;
  }
  const split = steps
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, '').trim())
    .filter(Boolean);
  return split.length ? split : undefined;
}

export interface ParsedExercise {
  id: string;
  name: string;
  original_name: string;
  category: string;
  category_pl: string;
  body_part: string;
  body_part_pl: string;
  equipment: string;
  equipment_pl: string;
  machineKind?: string;
  target: string;
  secondaryMuscles: string[];
  hold?: boolean;
  assisted?: boolean;
  track?: 'distance';
  needs?: string[];
  femaleVariant?: string;
  maleVariant?: string;
  textSource?: string;
  muscleMap?: ExerciseMuscleMap;
  image_url: string;
  animation_url: string;
  description: string;
  original_description: string;
  instructions: string;
  translations: ExerciseTranslations;
  mainMuscleKeys: (string | null)[];
  secondaryMuscleKeys: string[];
}

const DEFAULT_STILL_BASE = 'https://raw.githubusercontent.com/DuarteSantos8/openGym/main/catalogue/media/still/';
const DEFAULT_CLIP_BASE = 'https://raw.githubusercontent.com/DuarteSantos8/openGym/main/catalogue/media/clip/';

/** Czyta i normalizuje plik JSON z katalogiem openGym. */
export function parseOpenGymExercises(raw: unknown): ParsedExercise[] {
  if (!raw || typeof raw !== 'object') throw new Error('Nieprawidłowa struktura pliku JSON');
  const root = raw as {
    exercises?: unknown[];
    media?: { image_base_url?: string; animation_base_url?: string };
  };
  if (!Array.isArray(root.exercises)) throw new Error('Brak tablicy "exercises" w pliku JSON');

  const imageBase = root.media?.image_base_url || DEFAULT_STILL_BASE;
  const animBase = root.media?.animation_base_url || DEFAULT_CLIP_BASE;

  return root.exercises.map((entry) => {
    const e = entry as OpenGymExercise;
    const id = String(e.id ?? '').trim();

    const bodyPart = (e.bodyPart || e.body_part || '').trim();
    const equipment = (e.equipment || '').trim();
    const category = (e.category || '').trim();
    const target = (e.target || e.target_muscle || '').trim();
    const secondary = Array.isArray(e.secondaryMuscles)
      ? e.secondaryMuscles
      : Array.isArray(e.secondary_muscles)
        ? e.secondary_muscles
        : [];

    const enSteps =
      toStepsArray(e.translations?.en?.instructions) ??
      toStepsArray(e.instructions) ??
      toStepsArray(e.how_to) ??
      toStepsArray(e.description_en);
    const plSteps =
      toStepsArray(e.translations?.pl?.instructions) ??
      toStepsArray(e.how_to_pl);
    const deSteps = toStepsArray(e.translations?.de?.instructions);

    const enName = (e.translations?.en?.name || e.name || '').trim();
    const plRawName = (e.translations?.pl?.name || e.name_pl || '').trim();
    const deRawName = (e.translations?.de?.name || '').trim();

    const displayName = capitalizeFirst(plRawName || enName);
    const enDesc = (e.translations?.en?.description || e.description_en || (Array.isArray(e.instructions) ? e.description : '') || e.description || '').trim();
    const plDesc = (e.translations?.pl?.description || '').trim();
    const deDesc = (e.translations?.de?.description || '').trim();

    const translations: ExerciseTranslations = {
      en: {
        name: capitalizeFirst(enName),
        ...(enDesc ? { description: enDesc } : {}),
        ...(enSteps ? { instructions: enSteps } : {}),
      },
    };
    if (plRawName || plDesc || plSteps) {
      translations.pl = {
        ...(plRawName ? { name: capitalizeFirst(plRawName) } : {}),
        ...(plDesc ? { description: plDesc } : {}),
        ...(plSteps ? { instructions: plSteps } : {}),
      };
    }
    if (deRawName || deDesc || deSteps) {
      translations.de = {
        ...(deRawName ? { name: capitalizeFirst(deRawName) } : {}),
        ...(deDesc ? { description: deDesc } : {}),
        ...(deSteps ? { instructions: deSteps } : {}),
      };
    }

    const mainKeys: (string | null)[] = target
      ? [target, e.main_muscle_group ?? null]
      : [...(e.muscleMap?.primaries ?? []), e.main_muscle_group ?? null];

    const instructionsStr = formatSteps(plSteps ?? enSteps ?? e.instructions ?? e.description);

    return {
      id,
      name: displayName || enName,
      original_name: enName,
      category,
      category_pl: CATEGORY_TO_PL[category] || e.category_pl || category,
      body_part: bodyPart,
      body_part_pl: BODY_PART_TO_PL[bodyPart] || e.body_part_pl || bodyPart,
      equipment,
      equipment_pl: EQUIPMENT_TO_PL[equipment] || e.equipment_pl || equipment,
      machineKind: e.machineKind,
      target,
      secondaryMuscles: secondary,
      hold: e.hold,
      assisted: e.assisted,
      track: e.track,
      needs: e.needs,
      femaleVariant: e.femaleVariant,
      maleVariant: e.maleVariant,
      textSource: e.textSource,
      muscleMap: e.muscleMap,
      image_url: e.image_url || (id ? `${imageBase}${id}.webp` : ''),
      animation_url: e.animation_url || (id ? `${animBase}${id}.mp4` : ''),
      description: plDesc || enDesc,
      original_description: enDesc,
      instructions: instructionsStr,
      translations,
      mainMuscleKeys: mainKeys,
      secondaryMuscleKeys: secondary,
    };
  });
}

export interface BuiltExercise {
  name: string;
  mainMuscleGroups: { name: string }[];
  secondaryMuscleGroups: { name: string }[];
  setup: { group: string; value: string }[];
  instructions: string;
  description: string;
  mediaUrl: string;
  muscleGroup: string | undefined;
  image: string;
  imageHint: string;
  ownerId: 'public';
  type: 'weight' | 'duration' | 'reps';
  openGymId: string;
  original_name: string;
  original_description?: string;
  bodyPart?: string;
  equipment?: string;
  machineKind?: string;
  target?: string;
  secondaryMuscles?: string[];
  category?: string;
  hold?: boolean;
  assisted?: boolean;
  track?: 'distance';
  needs?: string[];
  femaleVariant?: string;
  maleVariant?: string;
  textSource?: string;
  muscleMap?: ExerciseMuscleMap;
  translations: ExerciseTranslations;
}

/** Mapuje pojedyncze ćwiczenie openGym na dokument zgodny z modelem Exercise. */
export function buildExerciseDoc(
  ex: ParsedExercise,
  media?: Partial<DownloadedMedia>
): BuiltExercise {
  let mainGroups = muscleGroupsFrom(ex.mainMuscleKeys);
  if (mainGroups.length === 0 && ex.muscleMap?.primaries?.length) {
    mainGroups = muscleGroupsFrom(ex.muscleMap.primaries);
  }
  const secondaryKeys = ex.secondaryMuscleKeys.filter(
    (k) => !ex.mainMuscleKeys.includes(k)
  );
  const secondaryGroups = muscleGroupsFrom(secondaryKeys);
  const mainNames = new Set(mainGroups.map((g) => g.name));

  const setup: { group: string; value: string }[] = [];
  if (ex.body_part_pl) setup.push({ group: 'Część ciała', value: ex.body_part_pl });
  if (ex.equipment_pl) setup.push({ group: 'Sprzęt', value: ex.equipment_pl });
  if (ex.category_pl) setup.push({ group: 'Kategoria', value: ex.category_pl });

  const type = inferExerciseType(ex.category, ex.equipment, ex.hold);

  // Lokalne pliki mają pierwszeństwo; oryginalne URL-e są tylko fallbackiem,
  // gdyby pobranie się nie powiodło.
  const localImage = media?.imageUrl;
  const localAnimation = media?.animationUrl;
  const mediaUrl = localImage || ex.image_url;

  if (localAnimation) {
    setup.push({ group: 'Animacja', value: localAnimation });
  }

  return {
    name: ex.name,
    mainMuscleGroups: mainGroups,
    secondaryMuscleGroups: secondaryGroups.filter((g) => !mainNames.has(g.name)),
    setup,
    instructions: ex.instructions,
    description: ex.description,
    mediaUrl,
    muscleGroup: mainGroups[0]?.name,
    image: mediaUrl,
    imageHint: (ex.original_name || ex.name).toLowerCase(),
    ownerId: 'public',
    type,
    openGymId: ex.id,
    original_name: ex.original_name,
    ...(ex.original_description ? { original_description: ex.original_description } : {}),
    ...(ex.body_part ? { bodyPart: ex.body_part } : {}),
    ...(ex.equipment ? { equipment: ex.equipment } : {}),
    ...(ex.machineKind ? { machineKind: ex.machineKind } : {}),
    ...(ex.target ? { target: ex.target } : {}),
    ...(ex.secondaryMuscles.length ? { secondaryMuscles: ex.secondaryMuscles } : {}),
    ...(ex.category ? { category: ex.category } : {}),
    ...(ex.hold !== undefined ? { hold: ex.hold } : {}),
    ...(ex.assisted !== undefined ? { assisted: ex.assisted } : {}),
    ...(ex.track ? { track: ex.track } : {}),
    ...(ex.needs?.length ? { needs: ex.needs } : {}),
    ...(ex.femaleVariant ? { femaleVariant: ex.femaleVariant } : {}),
    ...(ex.maleVariant ? { maleVariant: ex.maleVariant } : {}),
    ...(ex.textSource ? { textSource: ex.textSource } : {}),
    ...(ex.muscleMap ? { muscleMap: ex.muscleMap } : {}),
    translations: ex.translations,
  };
}

/** Przygotowuje dokumenty do wsadu. Pomija duplikaty po openGymId (albo nazwie, gdy brak id). */
export function buildExerciseDocs(parsed: ParsedExercise[]): BuiltExercise[] {
  const seen = new Set<string>();
  const docs: BuiltExercise[] = [];
  for (const ex of parsed) {
    if (!ex.name) continue;
    const key = ex.id ? `id:${ex.id}` : `name:${ex.name.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    docs.push(buildExerciseDoc(ex));
  }
  return docs;
}
