/**
 * Dodaje publiczne plany treningowe i ich szablony do ISTNIEJĄCEJ bazy danych.
 * Treść planów: scripts/data/training-plans.ts i training-plans-more.ts.
 *
 * Skrypt niczego nie usuwa. Szablony (po nazwie, wśród publicznych) i plany
 * (po nazwie, u danego trenera) dokłada albo aktualizuje, więc można go
 * uruchamiać wielokrotnie. Sportowiec, który rozpoczął plan, ma własną kopię
 * i późniejsze zmiany jej nie dotyczą.
 *
 * Grafiki muszą leżeć w upload-data na serwerze, z którego korzysta aplikacja.
 *
 * Użycie:
 *   npm run db:seed:plans -- --dry-run        (kontrola danych i podgląd zmian)
 *   npm run db:seed:plans
 *   npm run db:seed:plans -- --only-new       (dokłada brakujące, istniejących nie zmienia)
 *   npm run db:seed:plans -- --trainer <id>   (gdy trenerów jest więcej niż jeden)
 */
import dotenv from 'dotenv';
import { existsSync } from 'fs';
import mongoose from 'mongoose';
import path from 'path';
import { parseArgs } from 'util';

import { Exercise, type IExercise } from '../src/models/Exercise';
import { User } from '../src/models/User';
import { Workout, type IWorkout } from '../src/models/Workout';
import { WorkoutPlan, type IWorkoutPlan } from '../src/models/WorkoutPlan';
import { TrainingLevel } from '../src/models/types/enums';
import { REST_DAY, TRAINING_PLANS as BASE_PLANS, type TemplateSeed } from './data/training-plans';
import { MORE_TRAINING_PLANS } from './data/training-plans-more';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const { values: args } = parseArgs({
  options: {
    'dry-run': { type: 'boolean', default: false },
    'only-new': { type: 'boolean', default: false },
    trainer: { type: 'string' },
  },
});
const DRY_RUN = args['dry-run'];
const ONLY_NEW = args['only-new'];

const TRAINING_PLANS = [...BASE_PLANS, ...MORE_TRAINING_PLANS];

const toJson = <T>(value: T): T => JSON.parse(JSON.stringify(value));

const isTemplate = (day: TemplateSeed | typeof REST_DAY): day is TemplateSeed => day !== REST_DAY;

const templates = TRAINING_PLANS.flatMap((plan) =>
  plan.days.filter(isTemplate).map((template) => ({ template, level: plan.level })),
);

/** Błędy w samych danych, niezależne od bazy. */
function dataProblems(): string[] {
  const problems: string[] = [];
  const names = new Set<string>();
  for (const { template } of templates) {
    if (names.has(template.name)) problems.push(`Powtórzona nazwa szablonu: ${template.name}`);
    names.add(template.name);
  }
  for (const plan of TRAINING_PLANS) {
    if (plan.days.length !== 7) problems.push(`Plan „${plan.name}” ma ${plan.days.length} dni zamiast 7.`);
  }
  return problems;
}

function missingImages(): string[] {
  return [...TRAINING_PLANS, ...templates.map(({ template }) => template)]
    .filter(({ imageUrl }) => !existsSync(path.join(process.cwd(), imageUrl)))
    .map(({ name, imageUrl }) => `${name}: ${imageUrl}`);
}

/** Opublikowane ćwiczenia użyte w szablonach, po nazwie. */
async function loadExercises(): Promise<Map<string, IExercise>> {
  const series = templates.flatMap(({ template }) =>
    template.exerciseSeries.map((item) => ({ ...item, template: template.name })),
  );
  const names = [...new Set(series.map(({ exercise }) => exercise))];
  const docs = await Exercise.find({ name: { $in: names }, published: true }).lean<IExercise[]>();

  const problems: string[] = [];
  for (const name of names) {
    const count = docs.filter((doc) => doc.name === name).length;
    if (count === 0) problems.push(`Brak opublikowanego ćwiczenia: ${name}`);
    if (count > 1) problems.push(`Kilka opublikowanych ćwiczeń o tej samej nazwie: ${name}`);
  }

  const byName = new Map(docs.map((doc) => [doc.name, doc]));
  for (const { template, exercise, sets } of series) {
    const doc = byName.get(exercise);
    if (!doc) continue;
    const timed = doc.type === 'duration';
    if (sets.some((set) => (timed ? !set.duration : set.duration !== undefined || set.reps < 1))) {
      problems.push(`${template} / ${exercise}: serie nie pasują do typu ćwiczenia (${doc.type}).`);
    }
  }
  if (problems.length > 0) throw new Error(problems.join('\n'));
  return byName;
}

async function resolveTrainer(): Promise<{ id: string; name: string }> {
  const trainers = await User.find(args.trainer ? { _id: args.trainer, role: 'trainer' } : { role: 'trainer' })
    .select('name')
    .lean();
  if (trainers.length !== 1) {
    throw new Error(
      args.trainer
        ? `Nie ma trenera o id ${args.trainer}.`
        : `Trenerów w bazie: ${trainers.length}. Wskaż właściciela planów: --trainer <id>.`,
    );
  }
  return { id: String(trainers[0]._id), name: trainers[0].name };
}

/**
 * To, co szablon zapamiętuje o ćwiczeniu: pola do wyświetlenia treningu i nazwy
 * w innych językach. Pełny opis aplikacja pobiera po id. Plan powiela każdy
 * dzień na wszystkie tygodnie, dlatego kopia jest krótka.
 */
const exerciseSnapshot = (exercise: IExercise) => ({
  _id: String(exercise._id),
  id: String(exercise._id),
  name: exercise.name,
  original_name: exercise.original_name,
  translations: Object.fromEntries(
    Object.entries(exercise.translations ?? {}).map(([language, { name }]) => [language, { name }]),
  ),
  type: exercise.type,
  equipment: exercise.equipment,
  muscleGroup: exercise.muscleGroup,
  mainMuscleGroups: exercise.mainMuscleGroups.map(({ name }) => ({ name })),
  secondaryMuscleGroups: exercise.secondaryMuscleGroups.map(({ name }) => ({ name })),
  setup: exercise.setup.map(({ group, value }) => ({ group, value })),
  instructions: exercise.instructions,
  description: exercise.description,
  mediaUrl: exercise.mediaUrl,
  image: exercise.image,
  imageHint: exercise.imageHint,
  ownerId: exercise.ownerId,
  popularity: exercise.popularity,
});

const templatePayload = (template: TemplateSeed, level: TrainingLevel, exercises: Map<string, IExercise>) => ({
  ...template,
  level,
  ownerId: 'public',
  status: 'published' as const,
  exerciseSeries: template.exerciseSeries.map((series) => ({
    ...series,
    exercise: toJson(exerciseSnapshot(exercises.get(series.exercise)!)),
    sets: series.sets.map((set, index) => ({ number: index + 1, weight: 0, ...set })),
  })),
});

/** Uzupełnia dokument i zapisuje go; na sucho kończy na walidacji. Z --only-new istniejący zostaje bez zmian. */
async function store(doc: IWorkout | IWorkoutPlan, payload: object, label: string) {
  if (ONLY_NEW && !doc.isNew) {
    console.log(`   = ${label} (${doc._id}) bez zmian`);
    return;
  }
  written += 1;
  const mark = doc.isNew ? '+' : '↻';
  doc.set(payload);
  await doc.validate();
  if (!DRY_RUN) await doc.save();
  console.log(`   ${mark} ${label} (${doc._id})`);
}

let written = 0;

async function seedTrainingPlans() {
  const uri = process.env.MONGO_DB_URI;
  if (!uri) throw new Error('Brak MONGO_DB_URI w .env.');

  const problems = dataProblems();
  if (problems.length > 0) throw new Error(problems.join('\n'));

  const missing = missingImages();
  if (missing.length > 0) {
    const message = `Brak plików grafik:\n  - ${missing.join('\n  - ')}`;
    if (!DRY_RUN) throw new Error(message);
    console.warn(`⚠️ ${message}`);
  }

  // Indeksy i kolekcje zakłada aplikacja; dzięki temu --dry-run tylko czyta.
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  const { host, port, name } = mongoose.connection;
  console.log(`✅ Połączono z bazą ${host}:${port}/${name}${DRY_RUN ? ' (DRY RUN - bez zapisu)' : ''}.`);

  try {
    const exercises = await loadExercises();
    const trainer = await resolveTrainer();

    // Od końca, żeby pierwszy szablon pierwszego planu był najnowszy: ekran
    // treningu pokazuje trzy najnowsze szablony.
    console.log('🏋️ Szablony treningów:');
    const days = new Map<string, object>();
    for (const { template, level } of [...templates].reverse()) {
      const doc = (await Workout.findOne({ name: template.name, ownerId: 'public' })) ?? new Workout();
      await store(doc, templatePayload(template, level, exercises), template.name);
      days.set(template.name, toJson(doc.toJSON()));
    }

    console.log(`📅 Plany publiczne (trener: ${trainer.name}):`);
    for (const { days: week, ...plan } of TRAINING_PLANS) {
      const doc =
        (await WorkoutPlan.findOne({ name: plan.name, trainerId: trainer.id, isPublic: true })) ?? new WorkoutPlan();
      const payload = {
        ...plan,
        trainerId: trainer.id,
        isPublic: true,
        isChallenge: false,
        isDraft: false,
        stages: [
          { name: 'Etap 1', weeks: [{ days: week.map((day) => (isTemplate(day) ? days.get(day.name)! : day)) }] },
        ],
      };
      await store(doc, payload, plan.name);
    }

    console.log(
      DRY_RUN
        ? 'ℹ️ DRY RUN - nic nie zostało zapisane. Uruchom bez --dry-run, aby zapisać.'
        : `✅ Zapisano dokumentów: ${written} (szablony i plany).`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

seedTrainingPlans().catch((error) => {
  console.error(`❌ ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
