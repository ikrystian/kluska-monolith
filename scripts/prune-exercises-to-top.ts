import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import { groupExerciseVariants } from './group-exercise-variants';

/**
 * Porównuje wszystkie publiczne ćwiczenia w bazie danych, wybiera ~1000
 * najważniejszych i najbardziej popularnych (z zachowaniem różnorodności
 * partii mięśniowych, kategorii oraz integralności referencji w logach/planach)
 * i usuwa pozostałe mniej znane lub zduplikowane warianty.
 *
 * Ćwiczenia prywatne użytkowników (`ownerId` !== 'public') są zawsze zachowane.
 * Po usunięciu ponownie przelicza `popularity` oraz grupowanie `variantOf`,
 * aby nie pozostały żadne osierocone referencje.
 *
 *   npx tsx scripts/prune-exercises-to-top.ts                # podgląd (dry-run)
 *   npx tsx scripts/prune-exercises-to-top.ts --apply        # zapis do bazy
 *   npx tsx scripts/prune-exercises-to-top.ts --target 1000  # docelowa łączna liczba
 */

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const argValue = (flag: string) => {
  const index = args.indexOf(flag);
  return index > -1 ? args[index + 1] : undefined;
};
const TARGET_TOTAL = Number(argValue('--target')) || 1000;

/** Ręczne oceny klasyków (klucz: `original_name` lowercase). */
const CURATED: Record<string, number> = {
  // Wielki trójbój i absolutne fundamenty
  'barbell bench press': 100,
  'barbell full squat': 99,
  'barbell deadlift': 98,
  'pull-up': 97,
  'push-up': 96,
  'cable wide grip lat pulldown': 95,
  'dumbbell bench press': 94,
  'dumbbell biceps curl': 94,
  'cable seated row': 93,
  'barbell bent over row': 93,
  'dumbbell lateral raise': 93,
  'barbell incline bench press': 92,
  'dumbbell incline bench press': 92,
  'sled 45° leg press': 92,
  'barbell romanian deadlift': 91,
  'barbell hip thrust': 91,
  'front plank': 91,
  'dumbbell seated shoulder press': 90,
  'barbell standing military press': 90,
  'cable pushdown (with rope attachment)': 90,
  'lever leg extension': 90,
  'dumbbell hammer curl': 90,
  'barbell curl': 90,
  'cable pulldown': 89,
  'lever lying leg curl': 89,
  'cable triceps pushdown (v-bar)': 89,
  'dumbbell one arm bent over row': 89,
  'lever seated leg press': 88,
  'lever seated leg curl': 88,
  'lever chest press': 88,
  'chin-up': 88,
  'chest dip': 88,
  'triceps dip': 87,
  'dumbbell lunge': 87,
  'dumbbell bulgarian split squat': 87,
  'dumbbell goblet squat': 87,
  'crunch floor': 87,
  'dumbbell romanian deadlift': 86,
  'barbell front squat': 86,
  'walking lunge': 86,
  'lever pec deck fly': 86,
  'run on treadmill': 86,
  'barbell sumo deadlift': 85,
  'ez barbell curl': 85,
  'dumbbell fly': 85,
  'cable standing crossover': 85,
  'sled hack squat': 85,
  'squat': 85,
  'dumbbell shrug': 84,
  'standing calf raise': 84,
  'cable standing face pull (with rope)': 84,
  'cable lateral raise': 84,
  'side plank': 84,
  'hanging leg raise': 84,
  'kettlebell swing': 84,
  'hyperextension': 84,
  'barbell lying triceps extension skull crusher': 84,
  'barbell close-grip bench press': 84,
  'barbell preacher curl': 84,
  'lunge': 84,
  'burpee': 83,
  'bench dip on floor': 83,
  'lever hack squat': 83,
  'barbell shrug': 82,
  'lever seated calf raise': 82,
  'cable standing face pull': 82,
  'lying leg raise': 82,
  'russian twist': 82,
  'bicycle crunch': 82,
  'mountain climber': 82,
  'jump rope': 82,
  'air squat': 82,
  'barbell lunge': 82,
  'barbell glute bridge': 82,
  'cable kneeling crunch': 82,
  'cable curl': 82,
  'dumbbell concentration curl': 82,
  'cable overhead triceps extension (rope attachment)': 82,
  'lever seated reverse fly': 82,
  'dumbbell arnold press': 82,
  'lever seated row': 82,
  'lever t bar row': 82,
  'lever shoulder press': 82,
  'lever seated hip abduction': 82,
  'trap bar deadlift': 82,
  'kettlebell goblet squat': 82,
  'dumbbell rear delt fly': 81,
  'dumbbell reverse fly': 80,
  'jumping jack': 80,
  'walking': 80,
  'walking on treadmill': 80,
  'walking on incline treadmill': 80,
  'rowing (with rowing machine)': 80,
  'farmers walk': 80,
  '45 degrees back extension': 80,
  'smith squat': 80,
  'smith bench press': 80,
  'inverted row': 80,
  'dead bug': 80,
  'sit up': 80,
  'dumbbell kickback': 80,
  'dumbbell seated triceps extension': 80,
  'cable seated wide-grip row': 80,
  'cable straight arm pulldown': 80,
  'diamond push-up': 80,
  'incline push-up': 80,
  'assisted pull-up': 80,
  'lever seated hip adduction': 80,
  'reverse crunch': 80,
  'dumbbell step-up': 80,
  'dumbbell incline fly': 80,
  'dumbbell standing overhead press': 80,
  'barbell seated overhead press': 80,
  'cable middle fly': 80,
  'stationary bike walk': 80,
  'cable hammer curl': 80,
  'dumbbell incline curl': 80,
  'cable low seated row': 80,
  'dumbbell preacher curl': 79,
  'lever seated fly': 79,
  'cable kickback': 78,
  'dumbbell lying leg curl': 78,
  'dumbbell glute bridge': 78,
  'bird dog': 78,
  'decline push-up': 78,
  'jump squat': 78,
  'jump box': 78,
  'dumbbell pullover': 78,
  'smith incline bench press': 78,
  'barbell decline bench press': 78,
  'walk elliptical cross trainer': 78,
  'lever seated crunch': 78,
  'dumbbell hip thrust': 78,
  'barbell squat': 78,
  'dumbbell chest supported row': 78,
  'run': 76,
  'barbell good morning': 76,
  'superman': 76,
  'barbell upright row': 76,
  'close-grip push-up': 76,
  'lever assisted chin-up': 76,
  'barbell thruster': 76,
  'dumbbell thruster': 76,
  'power clean': 76,
  'barbell rack pull': 76,
  'dumbbell deadlift': 76,
  'dumbbell standing calf raise': 76,
  'cable donkey kickback': 76,
  'cable seated crunch': 76,
  'flutter kicks': 76,
  'battling ropes': 76,
  'barbell pendlay row': 76,
  'cable rope seated row': 76,
  'cable kneeling glute kickback': 76,
  'sled calf press on leg press': 76,
  'nordic hamstring curl': 75,
  'handstand push-up': 74,
  'hanging toes to bar': 74,
  'kettlebell deadlift': 74,
  'sit (wall)': 74,
  'high knee run': 74,
  'dumbbell squat': 74,
  'dumbbell sumo squat': 74,
  'sumo squat': 74,
  'barbell split squat': 74,
  'split squat': 74,
  'side lunge': 74,
  'step up': 74,
  'dumbbell incline row': 74,
  'lever seated calf press': 74,
  'sprint': 74,
  'cable hip abduction (toe out)': 72,
  'barbell clean and jerk': 72,
  'barbell snatch': 72,
  'dumbbell renegade row': 72,
  'dumbbell upright row': 72,
  'band pull apart': 72,
  'walking on stepmill': 72,
  'ski ergometer': 72,
  'dumbbell front squat': 72,
  'dumbbell side lunge': 72,
  'wall ball': 72,
  'push press': 72,
  'landmine press': 72,
  'barbell pullover': 72,
  'dumbbell spider curl': 72,
  'band hip abduction': 72,
  'muscle-up (on vertical bar)': 70,
  'cable horizontal pallof press': 70,
  'kneeling hip flexor stretch': 70,
  'downward facing dog': 70,
  'barbell wrist curl': 70,
  'sissy squat': 70,
  'barbell box squat': 70,
  'alternate heel touchers': 70,
  'bear crawl': 70,
  'dumbbell push press': 70,
  'cable upright row': 70,
  'band assisted dip': 70,
  'hip abduction': 70,
  'l-sit on floor': 68,
  'quadriceps stretch': 68,
  'barbell hack squat': 68,
  'cossack squats': 66,
  'glute ham raise v. 2': 66,

  // Rozszerzone klasyki ze wszystkich kategorii (siła, kalistenika, kettlebell, cardio, mobilność, stretching, rehab, szyja)
  // Klatka i barki
  'dumbbell decline bench press': 76,
  'dumbbell lying on floor chest press': 74,
  'barbell floor chest press': 74,
  'smith decline bench press': 70,
  'lever incline chest press': 78,
  'lever decline chest press': 74,
  'cable incline fly': 74,
  'cable low fly': 74,
  'cable standing chest press': 72,
  'cable seated chest press': 72,
  'dumbbell front raise': 78,
  'cable front raise': 74,
  'barbell front raise': 70,
  'ez barbell anti gravity press': 64,
  'smith behind neck press': 66,
  'smith seated shoulder press': 74,
  'dumbbell lying external shoulder rotation': 72,
  'cable external rotation': 70,
  'cable internal rotation': 68,
  'band external rotation': 68,
  'pike push up': 74,
  'wide hand push up': 72,
  'archer push up': 68,
  'clap push up': 68,
  'scapula push-up': 68,
  'ring dips': 72,
  'barbell pause bench press': 70,

  // Plecy i dwugłowe/pośladki
  'barbell stiff leg deadlift': 78,
  'dumbbell stiff leg deadlift': 74,
  'barbell deadlift from deficit': 70,
  'barbell jefferson deadlift': 66,
  'barbell lying seal row on rack': 72,
  'lever lat pulldown': 78,
  'lever high row': 74,
  'lever reverse t-bar row': 72,
  'cable close grip front lat pulldown': 78,
  'cable neutral grip lat pulldown': 76,
  'cable underhand pulldown': 74,
  'cable one arm lat pulldown': 72,
  'cable pull through': 76,
  'lever reverse hyperextension': 72,
  'reverse hyperextension on bench': 70,
  'assisted chin-up': 74,
  'ring row': 70,
  'suspension row': 70,
  'smith bent over row': 70,
  'smith shrug': 70,
  'smith deadlift': 70,
  'smith hip thrust': 74,
  'smith romanian deadlift': 70,

  // Nogi i łydki
  'barbell full zercher squat': 70,
  'barbell pause squat': 68,
  'barbell overhead squat': 72,
  'smith full squat': 74,
  'smith lunge': 72,
  'smith bulgarian split squat': 72,
  'smith calf raise': 72,
  'dumbbell reverse lunge': 76,
  'barbell reverse lunge': 74,
  'curtsy lunge': 70,
  'dumbbell curtsy lunge': 70,
  'pistol squat': 72,
  'lever calf raise': 74,
  'donkey calf raise': 72,
  'barbell seated calf raise': 70,
  'cable hip adduction': 72,
  'side plank clamshell': 70,
  'monster walk': 70,
  'glute kickback': 72,

  // Ramiona i przedramiona
  'ez barbell close-grip bench press': 72,
  'ez barbell skullcrusher': 78,
  'dumbbell skull crusher': 74,
  'cable triceps pushdown': 84,
  'cable overhead triceps extension': 78,
  'dumbbell one arm triceps extension': 74,
  'lever triceps extension': 76,
  'lever bicep curl': 76,
  'lever preacher curl': 74,
  'ez barbell preacher curl': 78,
  'ez barbell spider curl': 72,
  'dumbbell zottman curl': 72,
  'barbell reverse curl': 72,
  'ez barbell reverse curl': 70,
  'dumbbell reverse curl': 70,
  'barbell reverse wrist curl': 68,
  'dumbbell wrist curl': 68,
  'dumbbell farmers carry': 76,
  'kettlebell farmers walk': 72,
  'wrist roller': 68,

  // Brzuch i core
  'cable reverse woodchop': 72,
  'cable woodchop': 72,
  'dumbbell lying woodchop': 68,
  'cable side bend': 72,
  'dumbbell side bend': 72,
  'lever twist': 70,
  'barbell rollerout': 70,
  'hollow hold': 72,
  'hollow rock': 70,
  'v-up': 74,
  'leg raise dragon flag': 72,
  'supine windshield wipers': 70,
  'ab tuck': 68,
  'jackknife sit-up': 70,
  'decline crunch': 74,
  'decline sit-up': 72,
  'weighted crunch': 74,
  'exercise ball crunch': 72,
  'wheel rollout with wall support': 70,
  'front lever': 68,

  // Kettlebell & Funkcjonalne / Olimpijskie / Cardio
  'kettlebell turkish get up (squat style)': 74,
  'kettlebell half turkish get up': 70,
  'kettlebell clean and press': 74,
  'kettlebell snatch': 72,
  'kettlebell windmill': 70,
  'kettlebell one arm row': 72,
  'kettlebell press': 72,
  'kettlebell lunge': 70,
  'kettlebell sumo squat': 70,
  'medicine ball overhead slam': 72,
  'medicine ball russian twist': 70,
  'power sled push': 72,
  'assault bike run': 76,
  'cycle cross trainer': 74,
  'lever stepper': 74,
  'bicycle recline walk': 70,
  'squat thrust': 70,
  'skater hops': 68,
  'box jump through the arms': 70,
  'barbell hang clean': 72,
  'barbell power snatch': 72,
  'barbell hang snatch': 70,
  'barbell clean pull': 68,

  // Stretching, Mobilność, Joga, Rehab, Szyja
  'cat cow stretch': 72,
  'cobra yoga pose': 70,
  'child pose': 70,
  'pigeon pose': 70,
  'double pigeon pose': 66,
  'upward facing dog': 68,
  'sun salutation a': 68,
  'warrior pose i virabhadrasana': 66,
  'hamstring stretch': 72,
  'calves stretch': 70,
  'lying calf stretch': 68,
  'kneeling chest stretch': 70,
  'triceps stretch': 70,
  'abdominal stretch': 68,
  'lying glute stretch': 70,
  'adductor stretch': 70,
  'wrist flexor stretch': 68,
  'upper back stretch': 70,
  'reverse shoulder stretch': 68,
  'dead hang stretch': 72,
  'barbell jefferson curl': 70,
  'pvc overhead squat': 70,
  'squat mobility': 70,
  'arm circles': 68,
  'lying neck extension': 68,
  'lying neck flexion': 68,
  'lever neck extension (plate loaded)': 68,
  'chin tuck': 66,
  'neck extension stretch': 66,
};

const EQUIPMENT_SCORE: Record<string, number> = {
  sztanga: 8,
  hantle: 8,
  wyciąg: 8,
  'maszyna dźwigniowa': 8,
  'masa ciała': 7,
  'maszyna Smitha': 6,
  'sztanga łamana': 6,
  kettlebell: 6,
  suwnica: 6,
  'sztanga trap': 5,
  'sztanga olimpijska': 5,
  orbitrek: 5,
  'rower stacjonarny': 5,
  stepmill: 4,
  'ergometr narciarski': 4,
  'guma oporowa': 4,
  guma: 4,
  'z obciążeniem': 4,
  'z odciążeniem': 3,
  landmine: 3,
  'talerz obciążeniowy': 3,
  lina: 4,
  'kółko do ćwiczeń': 4,
  'taśmy TRX': 3,
  'piłka lekarska': 2,
  'piłka stabilizacyjna': 1,
  bosu: 0,
  wałek: -2,
  'piłka do masażu': -3,
};
const OTHER_EQUIPMENT = -4;

const CATEGORY_SCORE: Record<string, number> = {
  siłowe: 8,
  kalistenika: 7,
  cardio: 6,
  izometria: 4,
  plyometria: 3,
  'podnoszenie olimpijskie': 3,
  rozciąganie: 3,
  mobilność: 3,
  joga: 1,
  rehabilitacja: 1,
  pilates: 0,
  'sporty walki': -2,
};

const PATTERN_SCORE: [RegExp, number][] = [
  [/bench press|deadlift|\bsquat\b|pull-?up|chin-?up|push-?up|pulldown|leg press|hip thrust/, 13],
  [/\brow\b|\bcurl\b|leg extension|\bdips?\b|lunge|lateral raise|shoulder press|military press|overhead press/, 11],
  [/calf raise|crunch|plank|\bfly\b|pushdown|face pull|shrug|triceps extension|skull ?crusher|glute bridge|kickback|step-?up|leg raise/, 9],
  [/\bpress\b|\braise\b|\bextension\b|swing|burpee|thruster|clean|snatch|woodchop|rollout|stretch|mobility|carry|walk|\brun\b/, 6],
];

const NICHE_HEAVY =
  /\b(svend|tate|larsen|spoto|poliquin|hyght|ipsilateral|contralateral|partials|korean|impossible|90 degrees|hanging band|against chains|with chains|band suspended|curl press extension|negative|form check)\b/g;

const NICHE_LIGHT =
  /\b(pin|pause|deficit|isometric|hold|on stability ball|on exercise ball|on bosu ball|banded|with band|reverse band)\b/g;

const NOISE_RX =
  /\(form check\)|\bpov\)|\((?:left|right)\)|\bv\. ?\d|\bversion\b|\b(?:female|male)\b|\b(?:bottle|towel|chair|bed|table|sheet|broom|backpack|book|hydrotherapy|meditation)\b/i;

/** Grupy bazowe, dla których warto zostawić 3-6 wyraźnie różnych wariantów (sprzęt/kąt). */
const MAJOR_GROUPS = new Set([
  'bench press',
  'incline bench press',
  'decline bench press',
  'squat',
  'full squat',
  'front squat',
  'bulgarian split squat',
  'split squat',
  'deadlift',
  'romanian deadlift',
  'sumo deadlift',
  'bent over row',
  'row',
  't bar row',
  'pull up',
  'chin up',
  'lat pulldown',
  'push up',
  'chest press',
  'chest fly',
  'shoulder press',
  'military press',
  'lateral raise',
  'front raise',
  'reverse fly',
  'biceps curl',
  'hammer curl',
  'preacher curl',
  'incline biceps curl',
  'triceps pushdown',
  'triceps extension',
  'overhead triceps extension',
  'triceps extension skull crusher',
  'triceps dip',
  'chest dip',
  'lunge',
  'leg press',
  '45° leg press',
  'leg curl',
  'lying leg curl',
  'leg extension',
  'hip thrust',
  'glute bridge',
  'calf raise',
  'crunch',
  'front plank',
  'side plank',
  'shrug',
  'hyperextension',
  'upright row',
  'russian twist',
  'good morning',
  'hip abduction',
  'hip adduction',
  'leg raise',
  'lying leg raise [waist/abs]',
]);

/** Minimalne pule dla zróżnicowanych kategorii, aby dieta treningowa nie była jednostronna. */
const CATEGORY_MIN_QUOTAS: Record<string, number> = {
  cardio: 45,
  stretching: 45,
  mobility: 35,
  calisthenics: 130,
  isometric: 35,
  plyometrics: 25,
  olympic: 20,
  yoga: 12,
  rehab: 5,
};

interface ExerciseDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
  original_name?: string;
  ownerId?: string | null;
  popularity?: number;
  variantOf?: string | null;
  bodyPart?: string;
  target?: string;
  equipment?: string;
  category?: string;
  openGymId?: string;
  femaleVariant?: string;
  maleVariant?: string;
  setup?: { group: string; value: string }[];
}

function setupValue(doc: ExerciseDoc, group: string): string | undefined {
  return doc.setup?.find((item) => item.group === group)?.value;
}

function isPublic(doc: ExerciseDoc): boolean {
  return !doc.ownerId || doc.ownerId === 'public';
}

function scoreExercise(doc: ExerciseDoc): number {
  const original = (doc.original_name || doc.name).toLowerCase().trim();
  if (CURATED[original] !== undefined) return CURATED[original];

  let score = 34;

  const equipment = setupValue(doc, 'Sprzęt');
  if (equipment) score += EQUIPMENT_SCORE[equipment] ?? OTHER_EQUIPMENT;

  const category = setupValue(doc, 'Kategoria');
  if (category) score += CATEGORY_SCORE[category] ?? 0;

  score += PATTERN_SCORE.find(([pattern]) => pattern.test(original))?.[1] ?? 0;

  const cleanWords = original.replace(/\(.*?\)/g, ' ').split(/\s+/).filter(Boolean).length;
  if (cleanWords <= 3) score += 4;
  else score -= Math.min(20, (cleanWords - 3) * 3);

  const parenMatches = original.match(/\(([^)]+)\)/g) ?? [];
  for (const pm of parenMatches) {
    if (/\b(rope|v-bar|plate loaded|ez bar|sz bar)\b/.test(pm)) score -= 1;
    else score -= 5;
  }

  if (/\b(with|and|to|into|complex)\b/.test(original)) score -= 6;
  if (/\b(one|single) (arm|leg)\b|\balternat(e|ing)\b|\bunilateral\b/.test(original)) score -= 3;

  score -= (original.match(NICHE_HEAVY)?.length ?? 0) * 12;
  score -= (original.match(NICHE_LIGHT)?.length ?? 0) * 6;

  return Math.max(1, Math.min(65, Math.round(score)));
}

async function collectReferencedExerciseIds(db: mongoose.mongo.Db): Promise<Set<string>> {
  const refIds = new Set<string>();
  const add = (val: unknown) => {
    if (!val) return;
    const s = String(val).trim();
    if (mongoose.isValidObjectId(s)) refIds.add(s);
  };

  const workouts = await db
    .collection('workouts')
    .find({}, { projection: { 'exerciseSeries.exercise._id': 1, 'exerciseSeries.exercise.id': 1 } })
    .toArray();
  for (const w of workouts) {
    for (const s of w.exerciseSeries ?? []) {
      add(s?.exercise?._id ?? s?.exercise?.id);
    }
  }

  const plans = await db.collection('workoutplans').find({}, { projection: { stages: 1 } }).toArray();
  for (const p of plans) {
    for (const st of p.stages ?? []) {
      for (const wk of st.weeks ?? []) {
        for (const day of wk.days ?? []) {
          for (const s of day?.exerciseSeries ?? []) {
            add(s?.exercise?._id ?? s?.exercise?.id);
          }
        }
      }
    }
  }

  const logs = await db
    .collection('workoutlogs')
    .find({}, { projection: { 'exercises.exerciseId': 1, 'exercises.exercise._id': 1 } })
    .toArray();
  for (const l of logs) {
    for (const s of l.exercises ?? []) {
      add(s?.exerciseId ?? s?.exercise?._id);
    }
  }

  for (const id of await db.collection('personalrecords').distinct('exerciseId')) add(id);
  for (const id of await db.collection('goals').distinct('exerciseId')) add(id);
  for (const id of await db.collection('users').distinct('favoriteExerciseIds')) add(id);
  for (const id of await db.collection('plannedworkouts').distinct('exercises.exerciseId')) add(id);
  for (const id of await db.collection('trainingsessions').distinct('exercises.exerciseId')) add(id);

  return refIds;
}

async function main() {
  const uri = process.env.MONGO_DB_URI;
  if (!uri) throw new Error('Brak MONGO_DB_URI w .env');
  await mongoose.connect(uri);
  const db = mongoose.connection.db!;

  const allDocs = await db.collection<ExerciseDoc>('exercises').find({}).toArray();
  const privateDocs = allDocs.filter((d) => !isPublic(d));
  const publicDocs = allDocs.filter((d) => isPublic(d));
  const referencedIds = await collectReferencedExerciseIds(db);

  const publicTarget = Math.max(100, TARGET_TOTAL - privateDocs.length);
  console.log(
    `Baza: ${allDocs.length} ćwiczeń (${publicDocs.length} publicznych, ${privateDocs.length} prywatnych).`
  );
  console.log(`Referencjonowane ID (zawsze zachowane): ${referencedIds.size}`);
  console.log(`Cel publicznych ćwiczeń do zachowania: ${publicTarget} (łącznie z prywatnymi: ${publicTarget + privateDocs.length})`);

  // Zidentyfikuj wtórne kopie żeńskie i dokładne duplikaty nazw
  const femaleTargets = new Set(publicDocs.map((d) => d.femaleVariant).filter(Boolean));
  const scores = new Map<string, number>();
  for (const d of publicDocs) {
    scores.set(String(d._id), scoreExercise(d));
  }

  // Deduplikacja dokładnych duplikatów `original_name`
  const bestByOrigName = new Map<string, ExerciseDoc>();
  const exactDuplicateIds = new Set<string>();
  for (const d of publicDocs) {
    const id = String(d._id);
    const key = (d.original_name || d.name).toLowerCase().trim();
    const prev = bestByOrigName.get(key);
    if (!prev) {
      bestByOrigName.set(key, d);
    } else {
      const prevRef = referencedIds.has(String(prev._id));
      const currRef = referencedIds.has(id);
      const prevScore = scores.get(String(prev._id)) ?? 0;
      const currScore = scores.get(id) ?? 0;
      if ((currRef && !prevRef) || (currRef === prevRef && currScore > prevScore)) {
        if (!prevRef) exactDuplicateIds.add(String(prev._id));
        bestByOrigName.set(key, d);
      } else if (!currRef) {
        exactDuplicateIds.add(id);
      }
    }
  }

  // Filtrujemy czyste kandydatury (poza tymi, które są w referencedIds — te zawsze zachowujemy)
  const cleanCandidates: ExerciseDoc[] = [];
  let excludedNoise = 0;
  let excludedFemaleDup = 0;
  let excludedExactDup = 0;

  for (const d of publicDocs) {
    const id = String(d._id);
    if (referencedIds.has(id)) {
      cleanCandidates.push(d);
      continue;
    }
    if (exactDuplicateIds.has(id)) {
      excludedExactDup++;
      continue;
    }
    if (d.openGymId && femaleTargets.has(d.openGymId)) {
      excludedFemaleDup++;
      continue;
    }
    const orig = (d.original_name || '').toLowerCase();
    if (NOISE_RX.test(orig)) {
      excludedNoise++;
      continue;
    }
    cleanCandidates.push(d);
  }

  console.log(
    `Odfiltrowano przed porównaniem: ${excludedExactDup} dokładnych duplikatów, ${excludedFemaleDup} kopii femaleVariant, ${excludedNoise} szumu/POV/wersji/form-check.`
  );
  console.log(`Czysta pula kandydatów do porównania: ${cleanCandidates.length}`);

  // Grupujemy czystą pulę w grupy wariantów, aby nie dopuścić do zalania listy np. 50 wariantami jednego ćwiczenia
  const groups = groupExerciseVariants(
    cleanCandidates.map((d) => ({
      ...d,
      id: String(d._id),
      popularity: scores.get(String(d._id)) ?? 0,
    }))
  );

  interface RankedCandidate {
    doc: ExerciseDoc;
    id: string;
    groupKey: string;
    baseScore: number;
    effectiveScore: number;
    groupRank: number;
    isReferenced: boolean;
  }

  const ranked: RankedCandidate[] = [];
  for (const g of groups) {
    const members = [g.main, ...g.variants];
    const isMajor = MAJOR_GROUPS.has(g.key);
    const seenEquipments = new Set<string>();

    members.forEach((m, idx) => {
      const id = m.id;
      const doc = cleanCandidates.find((d) => String(d._id) === id)!;
      const baseScore = scores.get(id) ?? 0;
      const isReferenced = referencedIds.has(id);
      const eq = doc.equipment || 'other';
      const isNewEquip = !seenEquipments.has(eq);
      seenEquipments.add(eq);

      let effectiveScore = baseScore;
      if (idx > 0) {
        if (isMajor) {
          // Dla dużych klasycznych grup zachowujemy najistotniejsze warianty sprzętowe/kątowe (do ~5-6),
          // ale mocno karzemy kolejne duplikaty na tym samym sprzęcie.
          const stepPenalty = isNewEquip ? idx * 3.5 : idx * 9 + 6;
          const capPenalty = idx >= 6 ? (idx - 5) * 12 : 0;
          effectiveScore = baseScore - stepPenalty - capPenalty;
        } else {
          // Dla mniejszych grup wystarczy 1 główny wariant (+ ewentualnie 1 wyraźnie inny sprzętowy, jeśli bardzo mocny)
          const stepPenalty = isNewEquip && idx === 1 ? 8 : idx * 16 + 8;
          effectiveScore = baseScore - stepPenalty;
        }
      }

      ranked.push({
        doc,
        id,
        groupKey: g.key,
        baseScore,
        effectiveScore,
        groupRank: idx,
        isReferenced,
      });
    });
  }

  const selectedIds = new Set<string>();
  const addSelected = (c: RankedCandidate) => {
    selectedIds.add(c.id);
  };

  // 1. Zawsze zachowaj referencjonowane ćwiczenia (integralność logów/planów/PR/ulubionych)
  for (const c of ranked) {
    if (c.isReferenced) addSelected(c);
  }

  // 2. Zawsze zachowaj klasyki z wysoką oceną (>= 68)
  const sortedByEffective = [...ranked].sort(
    (a, b) =>
      b.effectiveScore - a.effectiveScore ||
      b.baseScore - a.baseScore ||
      (a.doc.original_name || a.doc.name).length - (b.doc.original_name || b.doc.name).length ||
      a.doc.name.localeCompare(b.doc.name, 'pl')
  );

  for (const c of sortedByEffective) {
    if (selectedIds.size >= publicTarget) break;
    if (c.baseScore >= 68 && c.effectiveScore >= 56) {
      addSelected(c);
    }
  }

  // 3. Zadbaj o minimalne pokrycie każdej kategorii (żeby nie zniknęły rozciąganie, mobilność, cardio, joga, rehab itp.)
  for (const [cat, minCount] of Object.entries(CATEGORY_MIN_QUOTAS)) {
    const currentCatCount = [...selectedIds].filter(
      (id) => ranked.find((r) => r.id === id)?.doc.category === cat
    ).length;
    if (currentCatCount >= minCount) continue;

    let need = minCount - currentCatCount;
    for (const c of sortedByEffective) {
      if (need <= 0 || selectedIds.size >= publicTarget) break;
      if (selectedIds.has(c.id)) continue;
      if (c.doc.category === cat && c.groupRank <= 1) {
        addSelected(c);
        need--;
      }
    }
  }

  // 4. Uzupełnij do docelowej liczby najlepszymi pozostałymi kandydatami
  for (const c of sortedByEffective) {
    if (selectedIds.size >= publicTarget) break;
    if (!selectedIds.has(c.id)) {
      addSelected(c);
    }
  }

  const keptPublic = publicDocs.filter((d) => selectedIds.has(String(d._id)));
  const deletedPublic = publicDocs.filter((d) => !selectedIds.has(String(d._id)));

  // Raport
  const countBy = (arr: ExerciseDoc[], field: keyof ExerciseDoc) => {
    const m: Record<string, number> = {};
    for (const d of arr) {
      const k = String(d[field] ?? 'none');
      m[k] = (m[k] ?? 0) + 1;
    }
    return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]));
  };

  console.log('\n=== WYNIK PORÓWNANIA ===');
  console.log(`Zachowane publiczne: ${keptPublic.length} (+ ${privateDocs.length} prywatne = ${keptPublic.length + privateDocs.length})`);
  console.log(`Do usunięcia: ${deletedPublic.length}`);
  console.log('Kategorie (zachowane):', countBy(keptPublic, 'category'));
  console.log('Partie ciała (zachowane):', countBy(keptPublic, 'bodyPart'));
  console.log('Sprzęt top 15 (zachowane):', Object.fromEntries(Object.entries(countBy(keptPublic, 'equipment')).slice(0, 15)));

  const keptGroups = new Map<string, number>();
  for (const r of ranked) {
    if (selectedIds.has(r.id)) keptGroups.set(r.groupKey, (keptGroups.get(r.groupKey) ?? 0) + 1);
  }
  console.log(
    'Największe grupy wariantów (zachowane, top 15):',
    Object.fromEntries([...keptGroups.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15))
  );

  const keptRanked = ranked
    .filter((r) => selectedIds.has(r.id))
    .sort((a, b) => b.effectiveScore - a.effectiveScore || b.baseScore - a.baseScore);
  console.log('\n--- Najniżej ocenione z ZACHOWANYCH (ostatnie 30 przed odcięciem) ---');
  for (const r of keptRanked.slice(-30)) {
    console.log(
      `  [base:${r.baseScore} eff:${r.effectiveScore.toFixed(1)} r:${r.groupRank}${r.isReferenced ? ' REF' : ''}] ${r.doc.name} (${r.doc.original_name}) | ${r.doc.category} | ${r.doc.equipment}`
    );
  }

  const droppedClean = ranked
    .filter((r) => !selectedIds.has(r.id))
    .sort((a, b) => b.effectiveScore - a.effectiveScore || b.baseScore - a.baseScore);
  console.log('\n--- Najwyżej ocenione z USUWANYCH (pierwsze 35 odrzuconych) ---');
  for (const r of droppedClean.slice(0, 35)) {
    console.log(
      `  [base:${r.baseScore} eff:${r.effectiveScore.toFixed(1)} r:${r.groupRank}] ${r.doc.name} (${r.doc.original_name}) | ${r.doc.category} | ${r.doc.equipment}`
    );
  }

  if (!APPLY) {
    console.log('\n🔍 Podgląd (dry-run) — nic nie zmieniono w bazie. Uruchom z --apply, aby wykonać.');
    await mongoose.disconnect();
    return;
  }

  // Wykonanie zmian w bazie
  console.log('\n🚀 Usuwanie mniej znanych ćwiczeń i aktualizacja metadanych...');
  const deleteIds = deletedPublic.map((d) => d._id);
  const delResult = await db.collection('exercises').deleteMany({ _id: { $in: deleteIds } });
  console.log(`  ✅ Usunięto z bazy: ${delResult.deletedCount} ćwiczeń.`);

  // Zaktualizuj popularity na zachowanych publicznych ćwiczeniach
  const BATCH = 500;
  const popOps = keptPublic
    .map((d) => {
      const nextPop = scores.get(String(d._id)) ?? d.popularity ?? 50;
      return d.popularity !== nextPop
        ? { updateOne: { filter: { _id: d._id }, update: { $set: { popularity: nextPop } } } }
        : null;
    })
    .filter((op): op is NonNullable<typeof op> => op !== null);

  for (let i = 0; i < popOps.length; i += BATCH) {
    await db.collection('exercises').bulkWrite(popOps.slice(i, i + BATCH), { ordered: false });
  }
  console.log(`  ✅ Zaktualizowano popularity dla ${popOps.length} ćwiczeń.`);

  // Przelicz variantOf na pozostałych publicznych ćwiczeniach, żeby nie było wiszących referencji
  const remainingPublic = await db
    .collection<ExerciseDoc>('exercises')
    .find({ $or: [{ ownerId: 'public' }, { ownerId: { $exists: false } }, { ownerId: null }] })
    .toArray();
  const finalGroups = groupExerciseVariants(
    remainingPublic.map((d) => ({
      ...d,
      id: String(d._id),
      popularity: scores.get(String(d._id)) ?? d.popularity ?? 0,
    }))
  );
  const targetVariantOf = new Map<string, string | null>();
  for (const g of finalGroups) {
    targetVariantOf.set(g.main.id, null);
    for (const v of g.variants) targetVariantOf.set(v.id, g.main.id);
  }

  const varOps = remainingPublic
    .filter((d) => (d.variantOf ?? null) !== (targetVariantOf.get(String(d._id)) ?? null))
    .map((d) => {
      const v = targetVariantOf.get(String(d._id)) ?? null;
      return {
        updateOne: {
          filter: { _id: d._id },
          update: v ? { $set: { variantOf: v } } : { $unset: { variantOf: '' as const } },
        },
      };
    });
  for (let i = 0; i < varOps.length; i += BATCH) {
    await db.collection('exercises').bulkWrite(varOps.slice(i, i + BATCH), { ordered: false });
  }
  console.log(
    `  ✅ Przeliczono variantOf: ${finalGroups.length} grup głównych, zaktualizowano ${varOps.length} dokumentów.`
  );

  const finalTotal = await db.collection('exercises').countDocuments();
  console.log(`\n🎉 Gotowe! Łączna liczba ćwiczeń w bazie: ${finalTotal}`);
  await mongoose.disconnect();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(async (error) => {
    console.error(error);
    await mongoose.disconnect();
    process.exit(1);
  });
}
