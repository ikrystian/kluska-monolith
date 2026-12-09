/**
 * Zastępuje WSZYSTKIE ćwiczenia w bazie docelowej ćwiczeniami z paczki
 * utworzonej przez `scripts/exercises-export.ts`.
 *
 *   npm run db:exercises:import -- backups/exercises-<data>.tar.gz
 *   npm run db:exercises:import -- paczka.tar.gz --dry-run      # tylko plan, nic nie zmienia
 *   npm run db:exercises:import -- paczka.tar.gz --yes          # bez pytania o potwierdzenie
 *   npm run db:exercises:import -- paczka.tar.gz --uri "mongodb://..." --upload-dir /srv/kluska/upload-data
 *   npm run db:exercises:import -- backups/exercises-before-import-<data>.ndjson   # przywrócenie kopii
 *
 * Kroki:
 *   1. Obecne ćwiczenia z bazy docelowej są zapisywane do
 *      backups/exercises-before-import-<data>.ndjson (można je przywrócić tym samym skryptem).
 *   2. Pliki mediów z paczki są kopiowane do upload-data (istniejące pliki
 *      o tym samym rozmiarze są pomijane).
 *   3. Wszystkie dokumenty z kolekcji `exercises` są usuwane, a w ich miejsce
 *      wstawiane są ćwiczenia z paczki (z tymi samymi _id co w źródle).
 *   4. Odwołania do usuniętych ćwiczeń w innych kolekcjach (logi treningów,
 *      treningi, plany, rekordy, ulubione użytkowników…) są przepinane na nowe
 *      ćwiczenia: po tym samym _id, potem po openGymId, potem po nazwie.
 *      Odwołań, których nie da się dopasować, skrypt nie zmienia — wypisuje je.
 */
import 'dotenv/config';
import { BSON, MongoClient, ObjectId, type AnyBulkWriteOperation, type Document } from 'mongodb';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createInterface as createPromptInterface } from 'node:readline/promises';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';

const FORMAT = 'kluska-exercises-export';
const SUPPORTED_VERSION = 1;
const BATCH_SIZE = 500;

const { EJSON } = BSON;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    uri: { type: 'string' },
    'upload-dir': { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
    yes: { type: 'boolean', default: false },
  },
});

interface Header {
  t: 'header';
  format: string;
  version: number;
  exportedAt: Date;
  database: string;
  count: number;
  media: string[];
}

interface Bundle {
  header: Header;
  indexes: Document[];
  docs: Document[];
  mediaDir: string | null;
}

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
}

function maskUri(uri: string): string {
  return uri.replace(/:[^:@/]*@/, ':****@');
}

function normalizeName(name: unknown): string {
  return typeof name === 'string' ? name.trim().toLowerCase().replace(/\s+/g, ' ') : '';
}

function readBundle(file: string, workDir: string): Bundle {
  let ndjsonPath = file;
  let mediaDir: string | null = null;

  if (file.endsWith('.tar.gz') || file.endsWith('.tgz')) {
    const tar = spawnSync('tar', ['-xzf', file, '-C', workDir], { stdio: 'inherit' });
    if (tar.status !== 0) throw new Error('Nie udało się rozpakować archiwum (tar).');
    ndjsonPath = path.join(workDir, 'exercises.ndjson');
    mediaDir = path.join(workDir, 'media');
    if (!existsSync(ndjsonPath)) throw new Error('W archiwum brakuje pliku exercises.ndjson.');
  }

  let header: Header | undefined;
  const indexes: Document[] = [];
  const docs: Document[] = [];
  for (const line of readFileSync(ndjsonPath, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const rec = EJSON.parse(line) as Record<string, any>;
    if (!header) {
      if (rec.t !== 'header' || rec.format !== FORMAT) {
        throw new Error('Plik nie wygląda na eksport ćwiczeń z kluska (brak poprawnego nagłówka).');
      }
      if (rec.version > SUPPORTED_VERSION) {
        throw new Error(`Wersja formatu ${rec.version} jest nowsza niż obsługiwana (${SUPPORTED_VERSION}).`);
      }
      header = rec as Header;
    } else if (rec.t === 'index') {
      indexes.push(rec.spec);
    } else if (rec.t === 'doc') {
      docs.push(rec.d);
    }
  }
  if (!header) throw new Error('Plik jest pusty.');
  if (docs.length !== header.count) {
    throw new Error(`Paczka jest niekompletna: ${docs.length} z ${header.count} ćwiczeń.`);
  }
  return { header, indexes, docs, mediaDir };
}

/** Dopasowuje stare ćwiczenia bazy docelowej do nowych: _id → openGymId → nazwa. */
function buildRemap(oldDocs: Document[], newDocs: Document[]) {
  const newIds = new Set(newDocs.map((d) => String(d._id)));
  const unique = (key: (d: Document) => string) => {
    const map = new Map<string, string | null>();
    for (const d of newDocs) {
      const k = key(d);
      if (!k) continue;
      map.set(k, map.has(k) ? null : String(d._id)); // null = niejednoznaczne
    }
    return map;
  };
  const byOpenGym = unique((d) => (d.openGymId ? String(d.openGymId) : ''));
  const byName = unique((d) => normalizeName(d.name));
  const byOriginalName = unique((d) => normalizeName(d.original_name));

  const remap = new Map<string, string>();
  const unresolved = new Map<string, string>(); // stare _id → nazwa
  let sameId = 0;
  for (const d of oldDocs) {
    const id = String(d._id);
    if (newIds.has(id)) {
      sameId++;
      continue;
    }
    const target =
      (d.openGymId && byOpenGym.get(String(d.openGymId))) ||
      byName.get(normalizeName(d.name)) ||
      (d.original_name && byOriginalName.get(normalizeName(d.original_name))) ||
      null;
    if (target) remap.set(id, target);
    else unresolved.set(id, String(d.name ?? '?'));
  }
  return { remap, unresolved, sameId };
}

/** Zwraca kopię wartości z podmienionymi id ćwiczeń (string i ObjectId). */
function rewrite(
  value: unknown,
  remap: Map<string, string>,
  unresolved: Map<string, string>,
  stats: { replaced: number; dangling: Set<string> },
): unknown {
  if (value == null) return value;
  if (typeof value === 'string') {
    const target = remap.get(value);
    if (target) {
      stats.replaced++;
      return target;
    }
    if (unresolved.has(value)) stats.dangling.add(value);
    return value;
  }
  if (value instanceof ObjectId) {
    const id = value.toHexString();
    const target = remap.get(id);
    if (target) {
      stats.replaced++;
      return new ObjectId(target);
    }
    if (unresolved.has(id)) stats.dangling.add(id);
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => rewrite(v, remap, unresolved, stats));
  if (typeof value === 'object' && (value as any)._bsontype === undefined && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = rewrite(v, remap, unresolved, stats);
    return out;
  }
  return value;
}

interface RefPlan {
  collection: string;
  ops: AnyBulkWriteOperation<Document>[];
  replaced: number;
}

async function planReferenceUpdates(
  client: MongoClient,
  remap: Map<string, string>,
  unresolved: Map<string, string>,
) {
  const db = client.db();
  const names = (await db.listCollections({}, { nameOnly: true }).toArray())
    .map((c) => c.name)
    .filter((n) => n !== 'exercises' && !n.startsWith('system.') && !n.toLowerCase().startsWith('health'))
    .sort();

  const plans: RefPlan[] = [];
  const dangling = new Map<string, Map<string, number>>(); // kolekcja → stare id → liczba dokumentów
  if (remap.size === 0 && unresolved.size === 0) return { plans, dangling };

  for (const name of names) {
    const plan: RefPlan = { collection: name, ops: [], replaced: 0 };
    for await (const doc of db.collection(name).find({})) {
      const stats = { replaced: 0, dangling: new Set<string>() };
      const $set: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(doc)) {
        if (key === '_id') continue;
        const before = stats.replaced;
        const next = rewrite(value, remap, unresolved, stats);
        if (stats.replaced > before) $set[key] = next;
      }
      if (stats.replaced > 0) {
        plan.ops.push({ updateOne: { filter: { _id: doc._id }, update: { $set } } });
        plan.replaced += stats.replaced;
      }
      if (stats.dangling.size) {
        const perCol = dangling.get(name) ?? new Map<string, number>();
        for (const id of stats.dangling) perCol.set(id, (perCol.get(id) ?? 0) + 1);
        dangling.set(name, perCol);
      }
    }
    if (plan.ops.length) plans.push(plan);
  }
  return { plans, dangling };
}

async function confirm(): Promise<void> {
  if (values.yes) return;
  if (!process.stdin.isTTY) {
    throw new Error('Brak terminala do potwierdzenia. Dodaj --yes, aby uruchomić bez pytania.');
  }
  const rl = createPromptInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question('\nWpisz TAK, aby kontynuować: ');
    if (answer.trim() !== 'TAK') throw new Error('Przerwano — nic nie zostało zmienione.');
  } finally {
    rl.close();
  }
}

function copyMedia(bundle: Bundle, uploadDir: string) {
  let copied = 0;
  let skipped = 0;
  const missing: string[] = [];
  if (!bundle.mediaDir) return { copied, skipped, missing };
  mkdirSync(uploadDir, { recursive: true });
  for (const name of bundle.header.media) {
    const src = path.join(bundle.mediaDir, name);
    const dest = path.join(uploadDir, name);
    if (name.includes('..') || !existsSync(src)) {
      missing.push(name);
      continue;
    }
    if (existsSync(dest) && statSync(dest).size === statSync(src).size) {
      skipped++;
      continue;
    }
    mkdirSync(path.dirname(dest), { recursive: true });
    copyFileSync(src, dest);
    copied++;
  }
  return { copied, skipped, missing };
}

async function main() {
  const file = positionals[0];
  if (!file) {
    throw new Error('Podaj ścieżkę do paczki, np. npm run db:exercises:import -- backups/exercises.tar.gz');
  }
  if (!existsSync(file)) throw new Error(`Nie znaleziono pliku: ${file}`);

  const uri = values.uri ?? process.env.MONGO_DB_URI;
  if (!uri) throw new Error('Brak adresu bazy: ustaw MONGO_DB_URI w .env albo podaj --uri.');
  const uploadDir = path.resolve(values['upload-dir'] ?? 'upload-data');
  const dryRun = values['dry-run'] === true;

  const workDir = mkdtempSync(path.join(os.tmpdir(), 'kluska-exercises-import-'));
  const client = new MongoClient(uri);

  try {
    const bundle = readBundle(path.resolve(file), workDir);
    await client.connect();
    const db = client.db();
    const col = db.collection('exercises');
    const oldDocs = await col.find({}).toArray();

    const { remap, unresolved, sameId } = buildRemap(oldDocs, bundle.docs);
    console.log('🔎 Analiza odwołań do ćwiczeń w innych kolekcjach…');
    const { plans, dangling } = await planReferenceUpdates(client, remap, unresolved);

    console.log(`\n📦 Paczka:  ${path.resolve(file)}`);
    console.log(`   Eksport z: ${new Date(bundle.header.exportedAt).toISOString()} (baza "${bundle.header.database}")`);
    console.log(`   Ćwiczenia: ${bundle.docs.length}, pliki mediów: ${bundle.header.media.length}`);
    console.log(`🎯 Cel:     ${maskUri(uri)} → baza "${db.databaseName}"`);
    console.log(`🖼  Media → ${uploadDir}`);
    console.log(`\n⚠️  Zostanie USUNIĘTYCH ${oldDocs.length} obecnych ćwiczeń i wstawionych ${bundle.docs.length} nowych.`);
    console.log(`   Obecne ćwiczenia dopasowane do nowych:`);
    console.log(`     - po tym samym _id:            ${sameId}`);
    console.log(`     - po openGymId / nazwie:       ${remap.size} (odwołania zostaną przepięte)`);
    console.log(`     - bez odpowiednika:            ${unresolved.size}`);

    if (plans.length) {
      console.log('\n🔗 Przepięcie odwołań:');
      for (const p of plans) {
        console.log(`     - ${p.collection.padEnd(24)}: ${p.ops.length} dokumentów, ${p.replaced} odwołań`);
      }
    }
    if (dangling.size) {
      console.log('\n⚠️  Odwołania do ćwiczeń bez odpowiednika (zostaną bez zmian, będą wskazywać na usunięte ćwiczenie):');
      for (const [colName, ids] of dangling) {
        for (const [id, n] of ids) {
          console.log(`     - ${colName.padEnd(24)}: "${unresolved.get(id)}" (${id}) w ${n} dokumentach`);
        }
      }
    }

    if (dryRun) {
      console.log('\nℹ️  --dry-run: nic nie zostało zmienione.');
      return;
    }

    await confirm();

    // 1. Kopia obecnych ćwiczeń (w formacie tego skryptu, bez mediów).
    const backupFile = path.resolve('backups', `exercises-before-import-${timestamp()}.ndjson`);
    mkdirSync(path.dirname(backupFile), { recursive: true });
    const oldIndexes = (await col.indexes())
      .filter((idx) => idx.name !== '_id_')
      .map(({ v: _v, ns: _ns, ...spec }) => spec);
    const backupLines = [
      {
        t: 'header',
        format: FORMAT,
        version: SUPPORTED_VERSION,
        exportedAt: new Date(),
        database: db.databaseName,
        count: oldDocs.length,
        media: [],
      },
      ...oldIndexes.map((spec) => ({ t: 'index', spec })),
      ...oldDocs.map((d) => ({ t: 'doc', d })),
    ];
    writeFileSync(
      backupFile,
      backupLines.map((l) => EJSON.stringify(l, { relaxed: false })).join('\n') + '\n',
    );
    console.log(`\n💾 Kopia obecnych ćwiczeń: ${backupFile}`);

    // 2. Media.
    const media = copyMedia(bundle, uploadDir);
    console.log(`🖼  Media: skopiowano ${media.copied}, pominięto istniejące ${media.skipped}`);
    if (media.missing.length) console.warn(`   ⚠️  brak w paczce: ${media.missing.length} plików`);

    // 3. Podmiana ćwiczeń.
    const deleted = await col.deleteMany({});
    console.log(`🗑  Usunięto ćwiczeń: ${deleted.deletedCount}`);
    let inserted = 0;
    for (let i = 0; i < bundle.docs.length; i += BATCH_SIZE) {
      const res = await col.insertMany(bundle.docs.slice(i, i + BATCH_SIZE), { ordered: true });
      inserted += res.insertedCount;
    }
    console.log(`➕ Wstawiono ćwiczeń: ${inserted}`);
    for (const spec of bundle.indexes) {
      const { key, ...options } = spec;
      try {
        await col.createIndex(key, options);
      } catch (err) {
        console.warn(`   ⚠️  Indeks ${spec.name}: ${(err as Error).message}`);
      }
    }

    // 4. Odwołania w innych kolekcjach.
    for (const p of plans) {
      for (let i = 0; i < p.ops.length; i += BATCH_SIZE) {
        await db.collection(p.collection).bulkWrite(p.ops.slice(i, i + BATCH_SIZE), { ordered: false });
      }
      console.log(`🔗 ${p.collection.padEnd(24)}: przepięto ${p.replaced} odwołań w ${p.ops.length} dokumentach`);
    }

    console.log('\n🎉 Import ćwiczeń zakończony.');
    console.log('   Uruchom ponownie aplikację, aby wyczyścić cache biblioteki ćwiczeń w pamięci serwera.');
  } finally {
    rmSync(workDir, { recursive: true, force: true });
    await client.close();
  }
}

main().catch((err) => {
  console.error(`❌ ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
