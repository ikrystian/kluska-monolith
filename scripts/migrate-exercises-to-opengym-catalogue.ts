import dotenv from 'dotenv';
import fs from 'fs/promises';
import path from 'path';
import mongoose from 'mongoose';
import { parseOpenGymExercises, buildExerciseDoc, type BuiltExercise } from '../src/lib/import-opengym-exercises';
import { exerciseSnapshot } from '../src/lib/workout-log-exercises';
import { popularityFor } from './assign-exercise-popularity';
import { groupExerciseVariants } from './group-exercise-variants';

/**
 * Zastępuje obecne publiczne ćwiczenia w MongoDB pełnym katalogiem z openGym
 * (`scripts/data/opengym-exercises-pl.json`), migruje ćwiczenia prywatne do
 * zaktualizowanej struktury oraz przemapowuje/odświeża referencje w `workouts`,
 * `workoutplans`, `workoutlogs`, `personalrecords` i `users.favoriteExerciseIds`.
 *
 *   npx tsx scripts/migrate-exercises-to-opengym-catalogue.ts          # dry run
 *   npx tsx scripts/migrate-exercises-to-opengym-catalogue.ts --apply  # zapis do bazy
 */

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const APPLY = process.argv.includes('--apply');
const UPLOAD_DIR = path.resolve(process.cwd(), 'upload-data');
const DATA_FILE = path.resolve(process.cwd(), 'scripts/data/opengym-exercises-pl.json');

function extractOpenGymIdFromMedia(url: unknown): string | null {
  if (typeof url !== 'string') return null;
  const m = url.match(/\/upload-data\/og-([a-z0-9]+)-(?:img|anim)\./i);
  return m ? m[1] : null;
}

function splitSteps(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, '').trim())
    .filter(Boolean);
}

function normalizeLookupName(name: string): string {
  return name.toLowerCase().replace(/\s+/g, ' ').trim();
}

const LEGACY_NAME_TO_OPENGYM_EN: Record<string, string> = {
  'wyciskanie na płaskiej': 'barbell bench press',
  'rozpietki': 'dumbbell fly',
  'przysiad ze sztangą na plecach': 'barbell full squat',
  'podciąganie na drążku nachwytem': 'pull-up',
  'wyciskanie sztangi na ławce poziomej': 'barbell bench press',
  'plank (deska)': 'front plank',
  'incline dumbbell press': 'dumbbell incline bench press',
  'dips - klatka piersiowa': 'chest dip',
  'dumbbell lateral raises': 'dumbbell lateral raise',
  'skullcrushers': 'barbell lying triceps extension skull crusher',
  'adductor machine': 'lever seated hip adduction',
  'standing calf raise': 'standing calf raise',
  'pull-ups': 'pull-up',
  'bench press': 'barbell bench press',
  'dumbbell supinating curl': 'dumbbell biceps curl',
  'back squat': 'barbell full squat',
  'barbell row': 'barbell bent over row',
  'plank (deska izometryczna)': 'front plank',
  'abductor machine': 'lever seated hip abduction',
  'dead bug': 'dead bug',
  'cable crossover': 'cable standing crossover',
  'triceps pushdown': 'cable pushdown (with rope attachment)',
};

async function main() {
  const uri = process.env.MONGO_DB_URI;
  if (!uri) throw new Error('Brak MONGO_DB_URI w .env');

  await mongoose.connect(uri);
  const db = mongoose.connection.db!;

  // 1. Wczytaj katalog openGym oraz dostępne lokalne media w upload-data/
  const rawJson = JSON.parse(await fs.readFile(DATA_FILE, 'utf8'));
  const parsed = parseOpenGymExercises(rawJson);
  const uploadFiles = new Set(await fs.readdir(UPLOAD_DIR));

  const seenIds = new Set<string>();
  const builtDocs: (BuiltExercise & { _id?: mongoose.Types.ObjectId; popularity?: number; variantOf?: string })[] = [];

  for (const ex of parsed) {
    if (!ex.id || seenIds.has(ex.id)) continue;
    seenIds.add(ex.id);
    const imgFile = `og-${ex.id}-img.webp`;
    const animFile = `og-${ex.id}-anim.mp4`;
    const media = {
      imageUrl: uploadFiles.has(imgFile) ? `/upload-data/${imgFile}` : undefined,
      animationUrl: uploadFiles.has(animFile) ? `/upload-data/${animFile}` : undefined,
    };
    const doc = buildExerciseDoc(ex, media);
    builtDocs.push(doc);
  }

  console.log(`📚 Katalog openGym: ${builtDocs.length} ćwiczeń`);

  // 2. Wczytaj obecne ćwiczenia z bazy i dopasuj istniejące ID
  const existingDocs = await db.collection('exercises').find({}).toArray();
  const publicExisting = existingDocs.filter((d) => !d.ownerId || d.ownerId === 'public');
  const privateExisting = existingDocs.filter((d) => d.ownerId && d.ownerId !== 'public');
  console.log(`🗄️  W bazie obecnie: ${publicExisting.length} publicznych, ${privateExisting.length} prywatnych`);

  // Mapa istniejących publicznych po openGymId (z mediaUrl/image) i po original_name
  const existingByOpenGymId = new Map<string, any>();
  const existingByOrigName = new Map<string, any>();
  for (const doc of publicExisting) {
    const ogId = doc.openGymId || extractOpenGymIdFromMedia(doc.mediaUrl) || extractOpenGymIdFromMedia(doc.image);
    if (ogId && !existingByOpenGymId.has(ogId)) existingByOpenGymId.set(ogId, doc);
    if (typeof doc.original_name === 'string') {
      const key = normalizeLookupName(doc.original_name);
      if (!existingByOrigName.has(key)) existingByOrigName.set(key, doc);
    }
  }

  const usedIds = new Set<string>();
  const oldIdToNewDoc = new Map<string, any>();
  let reusedIds = 0;

  for (const doc of builtDocs) {
    let matched = existingByOpenGymId.get(doc.openGymId);
    if (!matched && doc.original_name) {
      matched = existingByOrigName.get(normalizeLookupName(doc.original_name));
    }
    let assignedId: mongoose.Types.ObjectId;
    if (matched && !usedIds.has(String(matched._id))) {
      assignedId = matched._id;
      usedIds.add(String(matched._id));
      reusedIds++;
    } else {
      assignedId = new mongoose.Types.ObjectId();
    }
    doc._id = assignedId;
    doc.popularity = popularityFor({
      _id: assignedId,
      name: doc.name,
      original_name: doc.original_name,
      setup: doc.setup,
    });
    if (matched) {
      oldIdToNewDoc.set(String(matched._id), doc);
    }
  }

  // Dodatkowe dopasowanie ewentualnych duplikatów ze starej bazy do nowych dokumentów
  const newByOpenGymId = new Map(builtDocs.map((d) => [d.openGymId, d]));
  const newByOrigName = new Map<string, any>();
  const newByPlName = new Map<string, any>();
  for (const d of builtDocs) {
    const enKey = normalizeLookupName(d.original_name);
    if (!newByOrigName.has(enKey)) newByOrigName.set(enKey, d);
    const plKey = normalizeLookupName(d.name);
    if (!newByPlName.has(plKey)) newByPlName.set(plKey, d);
  }
  for (const old of publicExisting) {
    const oldId = String(old._id);
    if (oldIdToNewDoc.has(oldId)) continue;
    const ogId = old.openGymId || extractOpenGymIdFromMedia(old.mediaUrl) || extractOpenGymIdFromMedia(old.image);
    const target =
      (ogId && newByOpenGymId.get(ogId)) ||
      (old.original_name && newByOrigName.get(normalizeLookupName(old.original_name))) ||
      (old.name && newByPlName.get(normalizeLookupName(old.name)));
    if (target) oldIdToNewDoc.set(oldId, target);
  }

  // 3. Pogrupuj warianty (variantOf)
  const groups = groupExerciseVariants(
    builtDocs.map((d) => ({
      id: String(d._id),
      name: d.name,
      original_name: d.original_name,
      popularity: d.popularity,
      bodyPart: d.bodyPart,
      target: d.target,
      category: d.category,
    }))
  );
  const variantTargetById = new Map<string, string>();
  for (const g of groups) {
    for (const v of g.variants) variantTargetById.set(v.id, g.main.id);
  }
  for (const d of builtDocs) {
    const v = variantTargetById.get(String(d._id));
    if (v) d.variantOf = v;
  }

  console.log(`🔗 Dopasowano istniejące _id: ${reusedIds}/${builtDocs.length}, nowe _id: ${builtDocs.length - reusedIds}`);
  console.log(`🌿 Grup wariantów: ${groups.length}, wariantów z variantOf: ${variantTargetById.size}`);

  // 4. Przygotuj migrację prywatnych ćwiczeń
  const migratedPrivate: { _id: any; $set: Record<string, any> }[] = [];
  for (const priv of privateExisting) {
    const trimmedName = String(priv.name ?? '').trim();
    const instructionsText = typeof priv.instructions === 'string' ? priv.instructions.trim() : '';
    const descText = typeof priv.description === 'string' ? priv.description.trim() : '';
    const steps = splitSteps(instructionsText || descText);
    const plTrans: Record<string, any> = { name: trimmedName };
    if (descText && descText !== instructionsText) plTrans.description = descText;
    if (steps.length) plTrans.instructions = steps;

    const $set: Record<string, any> = {
      name: trimmedName,
      translations: { pl: plTrans },
      updatedAt: new Date(),
    };
    migratedPrivate.push({ _id: priv._id, $set });
    oldIdToNewDoc.set(String(priv._id), { ...priv, ...$set });
  }

  function resolveExerciseDoc(oldId: string, snapshot?: any): any | null {
    if (oldId && oldIdToNewDoc.has(oldId)) return oldIdToNewDoc.get(oldId);
    const rawName = String(snapshot?.name ?? '').trim();
    const rawOrig = String(snapshot?.original_name ?? '').trim();
    if (rawOrig) {
      const hit = newByOrigName.get(normalizeLookupName(rawOrig));
      if (hit) return hit;
    }
    if (rawName) {
      const norm = normalizeLookupName(rawName);
      if (newByPlName.has(norm)) return newByPlName.get(norm);
      if (newByOrigName.has(norm)) return newByOrigName.get(norm);
      if (LEGACY_NAME_TO_OPENGYM_EN[norm]) {
        const mapped = newByOrigName.get(LEGACY_NAME_TO_OPENGYM_EN[norm]);
        if (mapped) return mapped;
      }
      // Wyciągnij treść w nawiasie, np. "Wyciskanie ... (Incline Dumbbell Press)"
      const paren = rawName.match(/\(([^)]+)\)\s*$/);
      if (paren) {
        const inner = normalizeLookupName(paren[1]);
        if (LEGACY_NAME_TO_OPENGYM_EN[inner]) {
          const mapped = newByOrigName.get(LEGACY_NAME_TO_OPENGYM_EN[inner]);
          if (mapped) return mapped;
        }
        if (newByOrigName.has(inner)) return newByOrigName.get(inner);
      }
      // Nazwa bez nawiasu na końcu
      const withoutParen = normalizeLookupName(rawName.replace(/\([^)]*\)\s*$/, ''));
      if (LEGACY_NAME_TO_OPENGYM_EN[withoutParen]) {
        const mapped = newByOrigName.get(LEGACY_NAME_TO_OPENGYM_EN[withoutParen]);
        if (mapped) return mapped;
      }
      if (newByPlName.has(withoutParen)) return newByPlName.get(withoutParen);
    }
    return null;
  }

  function workoutExercisePayload(doc: any) {
    return {
      ...exerciseSnapshot(doc),
      id: String(doc._id),
      image: doc.image ?? doc.mediaUrl,
      imageHint: doc.imageHint,
      ownerId: doc.ownerId ?? 'public',
      popularity: doc.popularity,
      ...(doc.variantOf ? { variantOf: doc.variantOf } : {}),
    };
  }

  // 5. Przelicz zmiany w workouts, workoutplans, workoutlogs, personalrecords, users
  const workouts = await db.collection('workouts').find({}).toArray();
  const workoutUpdates: { _id: any; exerciseSeries: any[] }[] = [];
  let workoutMatched = 0;
  let workoutUnmatched = 0;
  for (const w of workouts) {
    let changed = false;
    const nextSeries = (w.exerciseSeries ?? []).map((s: any) => {
      const oldId = String(s.exercise?._id ?? s.exercise?.id ?? '');
      const resolved = resolveExerciseDoc(oldId, s.exercise);
      if (!resolved) {
        workoutUnmatched++;
        return s;
      }
      workoutMatched++;
      changed = true;
      return { ...s, exercise: workoutExercisePayload(resolved) };
    });
    if (changed) workoutUpdates.push({ _id: w._id, exerciseSeries: nextSeries });
  }

  const plans = await db.collection('workoutplans').find({}).toArray();
  const planUpdates: { _id: any; stages: any[] }[] = [];
  let planMatched = 0;
  let planUnmatched = 0;
  for (const p of plans) {
    let changed = false;
    const stages = (p.stages ?? []).map((st: any) => ({
      ...st,
      weeks: (st.weeks ?? []).map((wk: any) => ({
        ...wk,
        days: (wk.days ?? []).map((day: any) => {
          if (!day || typeof day !== 'object' || !Array.isArray(day.exerciseSeries)) return day;
          const nextSeries = day.exerciseSeries.map((s: any) => {
            const oldId = String(s.exercise?._id ?? s.exercise?.id ?? '');
            const resolved = resolveExerciseDoc(oldId, s.exercise);
            if (!resolved) {
              planUnmatched++;
              return s;
            }
            planMatched++;
            changed = true;
            return { ...s, exercise: workoutExercisePayload(resolved) };
          });
          return { ...day, exerciseSeries: nextSeries };
        }),
      })),
    }));
    if (changed) planUpdates.push({ _id: p._id, stages });
  }

  const logs = await db.collection('workoutlogs').find({}).toArray();
  const logUpdates: { _id: any; exercises: any[] }[] = [];
  let logMatched = 0;
  const logUnmatchedNames: string[] = [];
  for (const l of logs) {
    let changed = false;
    const nextExercises = (l.exercises ?? []).map((s: any) => {
      const oldId = String(s.exerciseId ?? s.exercise?._id ?? s.exercise?.id ?? '');
      const resolved = resolveExerciseDoc(oldId, s.exercise);
      if (!resolved) {
        logUnmatchedNames.push(`${oldId} (${s.exercise?.name ?? '?'})`);
        return s;
      }
      logMatched++;
      changed = true;
      return {
        ...s,
        exerciseId: String(resolved._id),
        exercise: exerciseSnapshot(resolved),
      };
    });
    if (changed) logUpdates.push({ _id: l._id, exercises: nextExercises });
  }

  const prs = await db.collection('personalrecords').find({}).toArray();
  const prUpdates: { _id: any; exerciseId: string; exerciseName: string }[] = [];
  for (const pr of prs) {
    const resolved = resolveExerciseDoc(String(pr.exerciseId ?? ''), { name: pr.exerciseName });
    if (resolved) {
      prUpdates.push({ _id: pr._id, exerciseId: String(resolved._id), exerciseName: resolved.name });
    }
  }

  const usersWithFavs = await db
    .collection('users')
    .find({ favoriteExerciseIds: { $exists: true, $ne: [] } })
    .toArray();
  const userUpdates: { _id: any; favoriteExerciseIds: string[] }[] = [];
  for (const u of usersWithFavs) {
    const nextFavs = [
      ...new Set(
        (u.favoriteExerciseIds as string[]).map((id) => {
          const resolved = oldIdToNewDoc.get(String(id));
          return resolved ? String(resolved._id) : String(id);
        })
      ),
    ];
    userUpdates.push({ _id: u._id, favoriteExerciseIds: nextFavs });
  }

  console.log('\n📊 Podsumowanie migracji:');
  console.log(`  - workouts: ${workoutUpdates.length} do aktualizacji (dopasowano ${workoutMatched}, niedopasowano ${workoutUnmatched})`);
  console.log(`  - workoutplans: ${planUpdates.length} do aktualizacji (dopasowano ${planMatched}, niedopasowano ${planUnmatched})`);
  console.log(`  - workoutlogs: ${logUpdates.length} do aktualizacji (dopasowano ${logMatched}, niedopasowano ${logUnmatchedNames.length})`);
  if (logUnmatchedNames.length) {
    console.log('    Niedopasowane wpisy logów:', [...new Set(logUnmatchedNames)]);
  }
  console.log(`  - personalrecords: ${prUpdates.length}/${prs.length} do aktualizacji`);
  console.log(`  - users (favoriteExerciseIds): ${userUpdates.length} do aktualizacji`);

  if (!APPLY) {
    console.log('\n🔍 Dry run zakończony — nic nie zapisano. Uruchom z --apply, aby zapisać zmiany.');
    await mongoose.disconnect();
    return;
  }

  // Zapis do bazy
  console.log('\n🚀 Zapisywanie zmian w MongoDB...');
  const now = new Date();
  const docsToInsert = builtDocs.map((d) => ({
    ...d,
    createdAt: now,
    updatedAt: now,
  }));

  await db.collection('exercises').deleteMany({
    $or: [{ ownerId: 'public' }, { ownerId: { $exists: false } }, { ownerId: null }],
  });

  const BATCH = 500;
  for (let i = 0; i < docsToInsert.length; i += BATCH) {
    await db.collection('exercises').insertMany(docsToInsert.slice(i, i + BATCH), { ordered: false });
  }
  console.log(`  ✅ Wstawiono ${docsToInsert.length} publicznych ćwiczeń openGym.`);

  for (const priv of migratedPrivate) {
    await db.collection('exercises').updateOne({ _id: priv._id }, { $set: priv.$set });
  }
  console.log(`  ✅ Zmigrowano ${migratedPrivate.length} prywatnych ćwiczeń.`);

  for (const w of workoutUpdates) {
    await db.collection('workouts').updateOne({ _id: w._id }, { $set: { exerciseSeries: w.exerciseSeries } });
  }
  for (const p of planUpdates) {
    await db.collection('workoutplans').updateOne({ _id: p._id }, { $set: { stages: p.stages } });
  }
  for (const l of logUpdates) {
    await db.collection('workoutlogs').updateOne({ _id: l._id }, { $set: { exercises: l.exercises } });
  }
  for (const pr of prUpdates) {
    await db.collection('personalrecords').updateOne(
      { _id: pr._id },
      { $set: { exerciseId: pr.exerciseId, exerciseName: pr.exerciseName } }
    );
  }
  for (const u of userUpdates) {
    await db.collection('users').updateOne(
      { _id: u._id },
      { $set: { favoriteExerciseIds: u.favoriteExerciseIds } }
    );
  }

  console.log('  ✅ Zaktualizowano workouts, workoutplans, workoutlogs, personalrecords oraz favoriteExerciseIds.');
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error('❌ Błąd migracji:', err);
  await mongoose.disconnect();
  process.exit(1);
});
