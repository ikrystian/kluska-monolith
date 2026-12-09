/**
 * Eksportuje wszystkie ćwiczenia (kolekcja `exercises`) razem z plikami mediów,
 * do których się odwołują (`/upload-data/...`), do jednej paczki .tar.gz.
 *
 *   npm run db:exercises:export                           # → backups/exercises-<data>.tar.gz
 *   npm run db:exercises:export -- backups/cwiczenia.tar.gz
 *   npm run db:exercises:export -- --uri "mongodb://..."  # inna baza niż MONGO_DB_URI z .env
 *   npm run db:exercises:export -- --upload-dir /srv/kluska/upload-data
 *
 * Zawartość paczki:
 *   exercises.ndjson  — nagłówek, indeksy i dokumenty (Extended JSON, typy BSON zachowane)
 *   media/<plik>      — pliki z upload-data użyte przez ćwiczenia
 *
 * Import na produkcji: npm run db:exercises:import -- backups/exercises-<data>.tar.gz
 */
import 'dotenv/config';
import { BSON, MongoClient } from 'mongodb';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

const EXERCISES_EXPORT_FORMAT = 'kluska-exercises-export';
const EXPORT_VERSION = 1;
const MEDIA_RE = /\/upload-data\/([^"'\\?#\s]+)/g;

const { EJSON } = BSON;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    uri: { type: 'string' },
    'upload-dir': { type: 'string' },
  },
});

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

function maskUri(uri: string): string {
  return uri.replace(/:[^:@/]*@/, ':****@');
}

async function main() {
  const uri = values.uri ?? process.env.MONGO_DB_URI;
  if (!uri) {
    throw new Error('Brak adresu bazy: ustaw MONGO_DB_URI w .env albo podaj --uri.');
  }
  const uploadDir = path.resolve(values['upload-dir'] ?? 'upload-data');
  const outFile = path.resolve(
    positionals[0] ?? path.join('backups', `exercises-${timestamp()}.tar.gz`),
  );
  if (!outFile.endsWith('.tar.gz')) {
    throw new Error('Plik wynikowy musi mieć rozszerzenie .tar.gz');
  }
  mkdirSync(path.dirname(outFile), { recursive: true });

  console.log('🚀 Eksport ćwiczeń');
  console.log(`📡 Źródło: ${maskUri(uri)}`);
  console.log(`🖼  Media:  ${uploadDir}`);
  console.log(`💾 Plik:   ${outFile}`);

  const client = new MongoClient(uri);
  await client.connect();
  const workDir = mkdtempSync(path.join(os.tmpdir(), 'kluska-exercises-'));

  try {
    const db = client.db();
    const col = db.collection('exercises');
    const docs = await col.find({}).sort({ _id: 1 }).toArray();
    const indexes = (await col.indexes())
      .filter((idx) => idx.name !== '_id_')
      .map(({ v: _v, ns: _ns, ...spec }) => spec);

    const media = new Set<string>();
    for (const doc of docs) {
      for (const m of JSON.stringify(doc).matchAll(MEDIA_RE)) media.add(m[1]);
    }

    const mediaDir = path.join(workDir, 'media');
    mkdirSync(mediaDir);
    const missing: string[] = [];
    const copied: string[] = [];
    for (const name of [...media].sort()) {
      const src = path.join(uploadDir, name);
      if (name.includes('..') || !existsSync(src)) {
        missing.push(name);
        continue;
      }
      const dest = path.join(mediaDir, name);
      mkdirSync(path.dirname(dest), { recursive: true });
      copyFileSync(src, dest);
      copied.push(name);
    }

    const lines = [
      {
        t: 'header',
        format: EXERCISES_EXPORT_FORMAT,
        version: EXPORT_VERSION,
        exportedAt: new Date(),
        database: db.databaseName,
        count: docs.length,
        media: copied,
      },
      ...indexes.map((spec) => ({ t: 'index', spec })),
      ...docs.map((d) => ({ t: 'doc', d })),
    ];
    writeFileSync(
      path.join(workDir, 'exercises.ndjson'),
      lines.map((l) => EJSON.stringify(l, { relaxed: false })).join('\n') + '\n',
    );

    const tar = spawnSync('tar', ['-czf', outFile, '-C', workDir, 'exercises.ndjson', 'media'], {
      stdio: 'inherit',
    });
    if (tar.status !== 0) throw new Error('Nie udało się utworzyć archiwum (tar).');

    console.log(`\n  ✓ ćwiczenia:     ${docs.length}`);
    console.log(`  ✓ indeksy:       ${indexes.length}`);
    console.log(`  ✓ pliki mediów:  ${copied.length}`);
    if (missing.length) {
      console.warn(`  ⚠️  brakujące pliki mediów (${missing.length}) — nie trafiły do paczki:`);
      for (const name of missing.slice(0, 20)) console.warn(`     - ${name}`);
      if (missing.length > 20) console.warn(`     … i ${missing.length - 20} więcej`);
    }
    console.log(`\n🎉 Gotowe: ${outFile}`);
    console.log(`   Import: npm run db:exercises:import -- "${path.relative(process.cwd(), outFile)}"`);
  } finally {
    rmSync(workDir, { recursive: true, force: true });
    await client.close();
  }
}

main().catch((err) => {
  console.error(`❌ ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
