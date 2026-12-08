/**
 * Tworzy gotowe dania (SavedMeal) dla ISTNIEJĄCYCH przepisów ze Strefy wiedzy,
 * żeby dało się je znaleźć w dzienniczku kalorii. Nowe przepisy dodane przez API
 * lub formularz robią to same - skrypt jest tylko do uzupełnienia starszych.
 * Można uruchamiać wielokrotnie.
 *
 * Użycie:
 *   npm run db:sync:recipe-meals -- --dry-run   (tylko podgląd)
 *   npm run db:sync:recipe-meals
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';

import { Article } from '../src/models/Article';
import { syncRecipeMeal } from '../src/lib/recipe-meal';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const DRY_RUN = process.argv.includes('--dry-run');
let MONGO_DB_URI = process.env.MONGO_DB_URI;
if (!MONGO_DB_URI || MONGO_DB_URI.includes('<db_password>')) {
    console.log('⚠️ Brak poprawnego MONGO_DB_URI w .env - używam lokalnej bazy.');
    MONGO_DB_URI = 'mongodb://localhost:27017/kluska-monolith';
}

async function main() {
    await mongoose.connect(MONGO_DB_URI!);
    const articles = await Article.find({ status: 'published', 'recipe.calories': { $gt: 0 } }).lean();
    console.log(`Przepisy z kaloriami: ${articles.length}`);

    let synced = 0;
    for (const article of articles) {
        if (DRY_RUN) {
            console.log(`  [dry-run] ${article.title}`);
            continue;
        }
        if (await syncRecipeMeal(article)) synced += 1;
    }
    if (!DRY_RUN) console.log(`✅ Zsynchronizowano dania: ${synced}`);
    await mongoose.disconnect();
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
