/**
 * Czyści HTML artykułów zapisanych, zanim model Article zaczął to robić sam.
 *
 *   npx tsx scripts/sanitize-articles.ts --dry-run   pokazuje, co by zniknęło
 *   npx tsx scripts/sanitize-articles.ts             zapisuje oczyszczoną treść
 */
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { sanitizeArticleHtml } from '../src/lib/sanitize-article';

dotenv.config({ quiet: true });
const dryRun = process.argv.includes('--dry-run');

/** Znaczniki i atrybuty z liczbą wystąpień — sam zapis encji czy odstępów nie jest istotną różnicą. */
function inventory(html: string): Map<string, number> {
  const found = new Map<string, number>();
  const add = (key: string) => found.set(key, (found.get(key) ?? 0) + 1);
  for (const [, tag, attributes] of html.matchAll(/<([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)) {
    add(`<${tag.toLowerCase()}>`);
    for (const [, name] of attributes.matchAll(/([\w:-]+)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+)/g)) {
      add(`${tag.toLowerCase()}[${name.toLowerCase()}]`);
    }
    for (const [, , style] of attributes.matchAll(/style\s*=\s*(["'])(.*?)\1/gi)) {
      for (const rule of style.split(';')) if (rule.includes(':')) add(`style ${rule.split(':')[0].trim().toLowerCase()}`);
    }
  }
  return found;
}

async function main() {
  const uri = process.env.MONGO_DB_URI;
  if (!uri) throw new Error('Brak MONGO_DB_URI.');
  await mongoose.connect(uri);
  console.log(`Baza: ${mongoose.connection.host}/${mongoose.connection.name}${dryRun ? ' (tylko podgląd)' : ''}`);

  const articles = mongoose.connection.collection('articles');
  let changed = 0;
  let total = 0;
  for await (const article of articles.find({}, { projection: { title: 1, content: 1 } })) {
    total += 1;
    const before = String(article.content ?? '');
    const after = sanitizeArticleHtml(before);
    if (after === before) continue;

    const kept = inventory(after);
    const removed = [...inventory(before)].filter(([key, count]) => (kept.get(key) ?? 0) < count);
    if (removed.length > 0) {
      changed += 1;
      console.log(`- ${article.title} (${article._id}): ${removed.map(([key, count]) => `${key} ×${count - (kept.get(key) ?? 0)}`).join(', ')}`);
    }
    if (!dryRun) await articles.updateOne({ _id: article._id, content: article.content }, { $set: { content: after } });
  }
  console.log(`Artykuły: ${total}, z usuniętymi elementami: ${changed}.`);
  await mongoose.disconnect();
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
