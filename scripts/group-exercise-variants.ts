import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type mongoose from 'mongoose';

/**
 * Grupuje publiczne ćwiczenia w "ćwiczenie główne + warianty" i zapisuje
 * w każdym wariancie `variantOf` = ID ćwiczenia głównego. Okno wyboru ćwiczenia
 * pokazuje wtedy tylko ćwiczenia główne, a warianty po kliknięciu
 * "Pokaż warianty".
 *
 * Klucz grupy to angielska nazwa źródłowa (`original_name`) bez sprzętu,
 * pozycji (siedząc/stojąc/klęcząc/leżąc), strony (jednorącz, naprzemiennie),
 * chwytu i dopisków wersji ("v. 2", nawiasy). Np. wszystkie poniższe trafiają
 * do grupy "arnold press":
 *   dumbbell seated arnold press, dumbbell kneeling arnold press,
 *   dumbbell standing single arm arnold press, kettlebell arnold press,
 *   dumbbell alternate arnold press
 * Ćwiczeniem głównym zostaje najpopularniejsze w grupie (`popularity`,
 * potem najkrótsza nazwa).
 *
 * Skrypt liczy grupy od zera i nadpisuje `variantOf` publicznych ćwiczeń
 * (także ręcznie ustawione). Własne ćwiczenia sportowców i trenerów pomija.
 *
 *   npx tsx scripts/group-exercise-variants.ts             # podgląd, bez zapisu
 *   npx tsx scripts/group-exercise-variants.ts --apply     # zapis do bazy
 *   npx tsx scripts/group-exercise-variants.ts --top 80    # ile grup wypisać
 *   npx tsx scripts/group-exercise-variants.ts --json athlete-spa/opengym-exercises-pl.json
 *                                                         # podgląd z pliku openGym, bez bazy
 */

const args = process.argv.slice(2);
const APPLY = args.includes('--apply');
const argValue = (flag: string) => {
  const index = args.indexOf(flag);
  return index > -1 ? args[index + 1] : undefined;
};
const TOP = Number(argValue('--top')) || 60;
const JSON_PATH = argValue('--json');

// --- Klucz grupy ---------------------------------------------------------

/** Sprzęt (najpierw dłuższe frazy). Usuwany razem z "with/on (a/the)" przed nim. */
const EQUIPMENT = [
  'olympic barbell', 'ez barbell', 'ez bar', 'ez-bar', 'trap bar', 'hex bar', 'safety bar',
  'smith machine', 'leverage machine', 'lever', 'sled machine', 'sled',
  'resistance bands?', 'mini bands?', 'bands?', 'banded',
  'suspension trainer', 'suspension straps?', 'suspension', 'suspender', 'trx',
  'stability ball', 'exercise ball', 'swiss ball', 'gym ball', 'bosu ball', 'bosu',
  'medicine ball', 'weight plate', 'plate loaded', 'plates?',
  'dumbbells?', 'barbells?', 'kettlebells?', 'cable', 'landmine', 'sandbag',
  'body ?weight', 'weighted', 'assisted', 'machine',
];

/** Pozycja, strona i chwyt — to, czym warianty różnią się od ćwiczenia głównego. */
const MODIFIERS = [
  'half kneeling', 'tall kneeling', 'kneeling', 'seated', 'sitting', 'standing',
  '(one|single|1)[ -](arm|hand|handed|leg|legged)', 'two[ -](arm|hand)', 'double[ -]arm',
  'alternat(e|ing)', 'unilateral', 'bilateral', 'alternate[ -]arm',
  '(close|wide|narrow|neutral|parallel|reverse|overhand|underhand|mixed|hammer)[ -]grip',
  'pronated', 'supinated', 'male', 'female', 'form check', 'pov',
];

const EQUIPMENT_RX = new RegExp(`\\b(?:(?:with|on|using) (?:an? |the )?)?(?:${EQUIPMENT.join('|')})\\b`, 'g');
const MODIFIER_RX = new RegExp(`\\b(?:${MODIFIERS.join('|')})\\b`, 'g');
/** Słowa, które po wycięciu reszty zostają na brzegu ("on", "with"...). */
const DANGLING_RX = /^(?:with|on|and|to|a|an|the|in|using)\s+|\s+(?:with|on|and|to|a|an|the|in|using)$/;

const SYNONYMS: [RegExp, string][] = [
  [/\bpush ?ups?\b/g, 'push up'],
  [/\bpull ?ups?\b/g, 'pull up'],
  [/\bchin ?ups?\b/g, 'chin up'],
  [/\bsit ?ups?\b/g, 'sit up'],
  [/\bbiceps? curl\b/g, 'curl'],
  [/\btriceps?\b/g, 'triceps'],
];

/**
 * Klucz grupy wariantów z angielskiej nazwy ćwiczenia, np.
 * "dumbbell standing single arm arnold press" → "arnold press".
 */
export function variantGroupKey(originalName: string): string {
  let name = originalName.toLowerCase().trim();
  name = name
    .replace(/\(.*?\)/g, ' ') // dopiski w nawiasach: "(parallel grip)", "(with rope)"
    .replace(/\b(?:v\.?\s?\d+|version\s?\d+)\b/g, ' ') // "v. 2"
    .replace(/[–—]/g, ' ')
    .replace(/(\w)-(\w)/g, '$1 $2');
  for (const [pattern, replacement] of SYNONYMS) name = name.replace(pattern, replacement);

  const full = name.replace(/\s+/g, ' ').trim();
  let key = full.replace(EQUIPMENT_RX, ' ').replace(MODIFIER_RX, ' ').replace(/\s+/g, ' ').trim();
  for (let previous = ''; previous !== key; ) {
    previous = key;
    key = key.replace(DANGLING_RX, '').trim();
  }
  // Sama nazwa sprzętu/pozycji (np. "dumbbell") — zostaje własną grupą.
  return key || full;
}

// --- Grupowanie ----------------------------------------------------------

export interface GroupableExercise {
  id: string;
  name: string;
  original_name?: string;
  popularity?: number;
}

export interface VariantGroup<T extends GroupableExercise> {
  key: string;
  main: T;
  variants: T[];
}

/** Dzieli ćwiczenia na grupy; ćwiczenie główne = najpopularniejsze, potem najkrótsza nazwa. */
export function groupExerciseVariants<T extends GroupableExercise>(exercises: T[]): VariantGroup<T>[] {
  const byKey = new Map<string, T[]>();
  for (const exercise of exercises) {
    const key = variantGroupKey(exercise.original_name || exercise.name);
    const list = byKey.get(key);
    if (list) list.push(exercise);
    else byKey.set(key, [exercise]);
  }

  const rank = (exercise: T) => (exercise.original_name || exercise.name).length;
  return [...byKey].map(([key, members]) => {
    const sorted = [...members].sort(
      (a, b) =>
        (b.popularity ?? -1) - (a.popularity ?? -1) ||
        rank(a) - rank(b) ||
        a.name.localeCompare(b.name, 'pl') ||
        a.id.localeCompare(b.id)
    );
    return { key, main: sorted[0], variants: sorted.slice(1) };
  });
}

function printSummary<T extends GroupableExercise>(groups: VariantGroup<T>[]) {
  const total = groups.reduce((sum, group) => sum + 1 + group.variants.length, 0);
  const withVariants = groups.filter((group) => group.variants.length > 0);
  const variantCount = withVariants.reduce((sum, group) => sum + group.variants.length, 0);

  console.log(`\nĆwiczeń: ${total}`);
  console.log(`Grup (= ćwiczeń głównych na liście wyboru): ${groups.length}`);
  console.log(`Grup z wariantami: ${withVariants.length}, wariantów razem: ${variantCount}`);

  const sizes = new Map<string, number>();
  for (const group of groups) {
    const size = group.variants.length;
    const bucket = size === 0 ? '0' : size <= 2 ? '1-2' : size <= 5 ? '3-5' : size <= 10 ? '6-10' : size <= 20 ? '11-20' : '21+';
    sizes.set(bucket, (sizes.get(bucket) ?? 0) + 1);
  }
  console.log('Liczba wariantów w grupie:', Object.fromEntries(sizes));

  const label = (exercise: T) =>
    exercise.original_name && exercise.original_name !== exercise.name
      ? `${exercise.name}  —  ${exercise.original_name}`
      : exercise.name;

  console.log(`\nNajwiększe grupy (top ${TOP}):`);
  for (const group of [...withVariants].sort((a, b) => b.variants.length - a.variants.length).slice(0, TOP)) {
    console.log(`\n[${group.key}] ${group.variants.length} wariantów`);
    console.log(`  ★ ${label(group.main)}`);
    for (const variant of group.variants.slice(0, 12)) console.log(`    · ${label(variant)}`);
    if (group.variants.length > 12) console.log(`    … i ${group.variants.length - 12} więcej`);
  }
}

// --- Podgląd z pliku openGym ----------------------------------------------

function previewFromJson(file: string) {
  const raw = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), file), 'utf8')) as {
    exercises: { id: string; name: string; name_pl?: string; translations?: { pl?: { name?: string } } }[];
  };
  const exercises = raw.exercises.map((e) => ({
    id: String(e.id),
    name: e.translations?.pl?.name || e.name_pl || e.name,
    original_name: e.name,
  }));
  printSummary(groupExerciseVariants(exercises));
}

// --- Baza ----------------------------------------------------------------

interface ExerciseDoc {
  _id: mongoose.Types.ObjectId;
  name: string;
  original_name?: string;
  ownerId?: string | null;
  popularity?: number;
  variantOf?: string | null;
}

async function main() {
  if (JSON_PATH) {
    previewFromJson(JSON_PATH);
    return;
  }

  // Ładowane dopiero tu: podgląd z pliku (--json) działa bez zależności projektu.
  const { default: dotenv } = await import('dotenv');
  const { default: mongoose } = await import('mongoose');
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });

  const uri = process.env.MONGO_DB_URI;
  if (!uri) throw new Error('Brak MONGO_DB_URI w .env');
  await mongoose.connect(uri);
  try {
    await syncVariants(mongoose);
  } finally {
    await mongoose.disconnect();
  }
}

async function syncVariants(mongoose: typeof import('mongoose').default) {
  const collection = mongoose.connection.db!.collection<ExerciseDoc>('exercises');

  const docs = await collection
    .find(
      { $or: [{ ownerId: 'public' }, { ownerId: { $exists: false } }, { ownerId: null }] },
      { projection: { name: 1, original_name: 1, ownerId: 1, popularity: 1, variantOf: 1 } }
    )
    .toArray();

  const groups = groupExerciseVariants(docs.map((doc) => ({ ...doc, id: String(doc._id) })));
  printSummary(groups);

  // Docelowy stan: ćwiczenie główne bez `variantOf`, warianty wskazują na główne.
  const target = new Map<string, string | null>();
  for (const group of groups) {
    target.set(group.main.id, null);
    for (const variant of group.variants) target.set(variant.id, group.main.id);
  }
  const changes = docs.filter((doc) => (doc.variantOf ?? null) !== (target.get(String(doc._id)) ?? null));
  console.log(`\nDo zmiany: ${changes.length} z ${docs.length}`);

  if (!APPLY) {
    console.log('Podgląd — nic nie zapisano. Uruchom z --apply, aby zapisać.');
  } else if (changes.length) {
    const BATCH = 500;
    for (let i = 0; i < changes.length; i += BATCH) {
      const ops = changes.slice(i, i + BATCH).map((doc) => {
        const variantOf = target.get(String(doc._id)) ?? null;
        return {
          updateOne: {
            filter: { _id: doc._id },
            update: variantOf ? { $set: { variantOf } } : { $unset: { variantOf: '' as const } },
          },
        };
      });
      const result = await collection.bulkWrite(ops, { ordered: false });
      console.log(`Zapisano ${Math.min(i + BATCH, changes.length)}/${changes.length} (zmienione: ${result.modifiedCount})`);
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
