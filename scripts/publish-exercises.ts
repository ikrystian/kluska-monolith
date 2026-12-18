import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';

/**
 * Oznacza ćwiczenia z biblioteki wspólnej (`ownerId: 'public'`) jako opublikowane.
 * API pokazuje użytkownikom tylko opublikowane ćwiczenia (poza ich własnymi),
 * więc po wprowadzeniu pola `published` istniejące ćwiczenia trzeba opublikować
 * jednorazowo — dalej robi to admin w /admin/exercises.
 *
 *   npx tsx scripts/publish-exercises.ts          # podgląd, bez zapisu
 *   npx tsx scripts/publish-exercises.ts --apply  # zapis do bazy
 */

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const APPLY = process.argv.includes('--apply');

async function main() {
  const uri = process.env.MONGO_DB_URI;
  if (!uri) throw new Error('Brak MONGO_DB_URI w .env');

  await mongoose.connect(uri);
  const collection = mongoose.connection.db!.collection('exercises');
  // Tylko ćwiczenia bez decyzji — nie nadpisujemy tych, które admin świadomie ukrył.
  const filter = { ownerId: 'public', published: { $exists: false } };

  const count = await collection.countDocuments(filter);
  console.log(`Ćwiczeń do opublikowania: ${count}`);

  if (APPLY && count > 0) {
    const { modifiedCount } = await collection.updateMany(filter, { $set: { published: true } });
    console.log(`Opublikowano: ${modifiedCount}`);
  } else if (!APPLY) {
    console.log('Podgląd — uruchom z --apply, żeby zapisać.');
  }

  await mongoose.disconnect();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
