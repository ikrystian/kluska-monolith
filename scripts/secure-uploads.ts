/**
 * Porządkuje pliki wgrane, zanim serwer zaczął robić to sam przy wysyłaniu:
 *   1. usuwa ze zdjęć i filmów użytkowników miejsce, czas i model telefonu,
 *   2. przenosi zdjęcia sylwetki do upload-data/private/<sportowiec>, skąd
 *      otwiera je tylko właściciel i trener, któremu udostępnił pomiar.
 *
 * Uruchamiać na serwerze, w katalogu aplikacji (pliki muszą leżeć w ./upload-data),
 * po wdrożeniu wersji, która zna folder `private`. Można uruchamiać wielokrotnie,
 * np. ponownie po jakimś czasie: starsze wersje aplikacji na telefonach nadal
 * wysyłają zdjęcia sylwetki do folderu publicznego.
 *
 * Użycie:
 *   npm run uploads:secure -- --dry-run   (tylko podgląd, bez zapisu)
 *   npm run uploads:secure
 */
import dotenv from 'dotenv';
import { mkdir, readFile, rename, stat, writeFile } from 'fs/promises';
import mongoose from 'mongoose';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const DRY_RUN = process.argv.includes('--dry-run');

async function main() {
  const uri = process.env.MONGO_DB_URI;
  if (!uri) throw new Error('Brak MONGO_DB_URI w .env.');
  await mongoose.connect(uri);
  if (DRY_RUN) console.log('Podgląd: niczego nie zapisuję.\n');

  const { BodyMeasurement } = await import('../src/models/BodyMeasurement');
  const { detectMedia, UPLOAD_DIR } = await import('../src/lib/upload-storage');
  const { withoutHiddenData } = await import('../src/lib/media-metadata');
  const { collectUserFiles, isFileUsed } = await import('../src/lib/user-files');
  const { privateFolder } = await import('../src/lib/private-uploads');
  const exists = (file: string) => stat(file).then(info => info.isFile(), () => false);

  /* ---------- 1. Ukryte dane ---------- */

  const names = await collectUserFiles();
  const cleaned = { photos: 0, videos: 0, clean: 0, missing: 0, failed: [] as string[] };
  for (const name of names) {
    const file = path.join(UPLOAD_DIR, name);
    if (!(await exists(file))) {
      cleaned.missing += 1;
      continue;
    }
    const before = await readFile(file);
    const media = detectMedia(before);
    if (!media) {
      cleaned.clean += 1;
      continue;
    }
    try {
      const after = await withoutHiddenData(Buffer.from(before), media);
      if (after.equals(before)) {
        cleaned.clean += 1;
        continue;
      }
      cleaned[media.kind === 'video' ? 'videos' : 'photos'] += 1;
      if (DRY_RUN) continue;
      // Obok i na miejsce dopiero w całości, żeby przerwanie skryptu nie zostawiło połowy pliku.
      await writeFile(`${file}.tmp`, after);
      await rename(`${file}.tmp`, file);
    } catch {
      cleaned.failed.push(name);
    }
  }
  console.log(`Pliki użytkowników: ${names.length}`);
  console.log(`  ${DRY_RUN ? 'do wyczyszczenia' : 'wyczyszczone'}: ${cleaned.photos} zdjęć, ${cleaned.videos} filmów`);
  console.log(`  bez ukrytych danych: ${cleaned.clean}, brak pliku na dysku: ${cleaned.missing}`);
  if (cleaned.failed.length > 0) console.log(`  nie udało się odczytać: ${cleaned.failed.join(', ')}`);

  /* ---------- 2. Zdjęcia sylwetki ---------- */

  const moved = { done: 0, shared: 0, missing: 0 };
  const measurements = await BodyMeasurement.find({ 'photoURLs.0': { $exists: true } }).select('ownerId photoURLs').lean();
  const seen = new Set<string>();
  for (const { ownerId, photoURLs = [] } of measurements) {
    for (const url of photoURLs) {
      const name = /^\/upload-data\/([\w-]+\.\w+)$/.exec(url)?.[1];
      if (!name || seen.has(`${ownerId}/${name}`)) continue;
      seen.add(`${ownerId}/${name}`);

      const folder = privateFolder(ownerId);
      const from = path.join(UPLOAD_DIR, name);
      const to = path.join(UPLOAD_DIR, folder, name);
      // Plik już u właściciela, a pomiar ma stary adres: poprzednie uruchomienie przerwano w połowie.
      const interrupted = !(await exists(from)) && (await exists(to));
      if (!interrupted && !(await exists(from))) {
        moved.missing += 1;
        continue;
      }
      // To samo zdjęcie np. w poście: autor już je pokazał, a przeniesione zniknęłoby z posta.
      const usedElsewhere =
        !interrupted &&
        (await isFileUsed(name, (model, owner) =>
          model.modelName === BodyMeasurement.modelName ? { [owner]: { $ne: ownerId } } : null
        ));
      if (usedElsewhere) {
        moved.shared += 1;
        continue;
      }
      moved.done += 1;
      if (DRY_RUN) continue;

      await mkdir(path.dirname(to), { recursive: true });
      if (!interrupted) await rename(from, to);
      try {
        await BodyMeasurement.updateMany(
          { ownerId, photoURLs: url },
          { $set: { 'photoURLs.$[photo]': `/upload-data/${folder}/${name}` } },
          { arrayFilters: [{ photo: url }], timestamps: false }
        );
      } catch (error) {
        if (!interrupted) await rename(to, from);
        throw error;
      }
    }
  }
  console.log(`\nZdjęcia sylwetki ${DRY_RUN ? 'do przeniesienia' : 'przeniesione'}: ${moved.done}`);
  if (moved.shared > 0) console.log(`  zostają na miejscu, bo są też gdzie indziej (np. w poście): ${moved.shared}`);
  if (moved.missing > 0) console.log(`  brak pliku na dysku: ${moved.missing}`);
}

main()
  .catch(error => {
    console.error('Przerwano:', error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
