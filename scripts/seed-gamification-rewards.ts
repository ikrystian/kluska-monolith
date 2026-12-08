/**
 * Dodaje nagrody z `src/lib/gamification/rewards-catalog.ts` do sklepu grywalizacji.
 *
 *   npm run db:seed:rewards              dodaje brakujące nagrody
 *   npm run db:seed:rewards -- --dry-run  pokazuje, co zostałoby dodane
 *
 * Idempotentne: nagroda jest szukana po tytule. Istniejące nie są nadpisywane,
 * więc zmiany zrobione przez admina w panelu zostają. Nic nie usuwa.
 * `createdBy` dostaje id pierwszego konta administratora.
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';
import { REWARD_CATALOG } from '../src/lib/gamification/rewards-catalog';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const uri = process.env.MONGO_DB_URI;
  if (!uri) throw new Error('Brak MONGO_DB_URI w .env.');

  await mongoose.connect(uri);
  try {
    const db = mongoose.connection.db!;
    const admin = await db.collection('users').findOne({ role: 'admin' }, { sort: { createdAt: 1 } });
    if (!admin) throw new Error('Brak konta administratora — nie ma kto być autorem nagród.');

    const existing = new Set(
      (await db.collection('rewards').find({}, { projection: { title: 1 } }).toArray()).map(doc => doc.title)
    );
    const missing = REWARD_CATALOG.filter(reward => !existing.has(reward.title));

    console.log(`Katalog: ${REWARD_CATALOG.length} nagród, w bazie już jest ${REWARD_CATALOG.length - missing.length}, do dodania: ${missing.length}.`);
    if (dryRun) {
      missing.forEach(reward => console.log(`  + ${reward.tier.padEnd(8)} ${String(reward.fitCoinCost).padStart(5)} FC  ${reward.title}`));
      return;
    }

    if (missing.length > 0) {
      const now = new Date();
      await db.collection('rewards').insertMany(
        missing.map(reward => ({
          ...reward,
          currentRedemptions: 0,
          isActive: true,
          createdBy: String(admin._id),
          createdAt: now,
          updatedAt: now,
        }))
      );
    }
    console.log(`Dodano: ${missing.length}.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
