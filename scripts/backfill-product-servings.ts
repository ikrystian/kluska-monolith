/**
 * Uzupełnia miary domowe (sztuka, szklanka, łyżka…) w produktach zapisanych w
 * cache wyszukiwarki, zanim pole `servings` istniało. Pyta model AI o całe
 * paczki produktów naraz (bez wyszukiwania w sieci). Produkty, dla których
 * model nie zwrócił żadnej sensownej miary, dostają pustą listę, więc kolejne
 * uruchomienia ich nie powtarzają. Niczego nie usuwa ani nie nadpisuje miar,
 * które już istnieją - można uruchamiać wielokrotnie.
 *
 * Użycie:
 *   npx tsx scripts/backfill-product-servings.ts --dry-run   (tylko podgląd, bez zapisu)
 *   npx tsx scripts/backfill-product-servings.ts --limit=50  (tylko 50 produktów)
 *   npx tsx scripts/backfill-product-servings.ts [--batch=15]
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import path from 'path';

import CustomProduct from '../src/models/CustomProduct';
import { suggestServingsForProducts } from '../src/lib/openrouter-food';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const DRY_RUN = process.argv.includes('--dry-run');
const numberFlag = (name: string, fallback: number) => {
    const value = Number(process.argv.find((arg) => arg.startsWith(`--${name}=`))?.split('=')[1]);
    return Number.isInteger(value) && value > 0 ? value : fallback;
};
const LIMIT = numberFlag('limit', Infinity);
const BATCH = numberFlag('batch', 15);

let MONGO_DB_URI = process.env.MONGO_DB_URI;
if (!MONGO_DB_URI || MONGO_DB_URI.includes('<db_password>')) {
    console.log('⚠️ Brak poprawnego MONGO_DB_URI w .env - używam lokalnej bazy.');
    MONGO_DB_URI = 'mongodb://localhost:27017/kluska-monolith';
}

async function main() {
    await mongoose.connect(MONGO_DB_URI!);

    const pending = await CustomProduct.find({ source: 'ai', servings: { $exists: false } })
        .sort({ createdAt: -1 })
        .limit(Number.isFinite(LIMIT) ? LIMIT : 0)
        .lean();
    console.log(`Produktów bez miar domowych: ${pending.length}${DRY_RUN ? ' (dry-run - nic nie zapisuję)' : ''}`);

    let filled = 0;
    let empty = 0;
    let failed = 0;

    for (let start = 0; start < pending.length; start += BATCH) {
        const batch = pending.slice(start, start + BATCH);
        const names = batch.map((product) => (product.brand && !product.name.toLowerCase().includes(product.brand.toLowerCase()) ? `${product.name} (${product.brand})` : product.name));

        let suggestions;
        try {
            suggestions = await suggestServingsForProducts(names);
        } catch (error) {
            // Left untouched, so the next run retries this batch
            failed += batch.length;
            console.error(`✗ Paczka ${start + 1}-${start + batch.length} nie powiodła się:`, (error as Error).message);
            continue;
        }

        for (const [index, product] of batch.entries()) {
            const servings = suggestions[index];
            if (servings.length > 0) filled++;
            else empty++;
            console.log(`  ${servings.length > 0 ? '✓' : '–'} ${names[index]}: ${servings.map((item) => `${item.label} = ${item.grams} g`).join(', ') || 'brak miar'}`);
            if (!DRY_RUN) {
                await CustomProduct.updateOne({ _id: product._id, servings: { $exists: false } }, { $set: { servings } });
            }
        }
    }

    console.log(`\nGotowe: ${filled} z miarami, ${empty} bez miar, ${failed} do ponowienia.`);
    await mongoose.disconnect();
}

main().catch(async (error) => {
    console.error(error);
    await mongoose.disconnect();
    process.exit(1);
});
