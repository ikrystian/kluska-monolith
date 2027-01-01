/**
 * Generuje ikony odznak przez OpenRouter (meta/muse-image-2), usuwa tło
 * i wgrywa każdą ikonę do istniejącej odznaki (pole `iconUrl`).
 *
 *   npx tsx scripts/generate-badge-icons.ts                    wszystkie odznaki: generuj + wgraj
 *   npx tsx scripts/generate-badge-icons.ts --only-missing     pomija odznaki, które już mają ikonę
 *   npx tsx scripts/generate-badge-icons.ts --limit 3          tylko pierwsze 3 odznaki
 *   npx tsx scripts/generate-badge-icons.ts --dry-run          tylko zapis plików lokalnie, bez uploadu
 *   npx tsx scripts/generate-badge-icons.ts --style-ref <plik|URL>
 *                                                              wspólny obrazek stylu (image-to-image)
 *   npx tsx scripts/generate-badge-icons.ts --self-test        sprawdza usuwanie tła, bez API
 *
 * Zmienne (.env lub env.local):
 *   OPEN_ROUTER_API_KEY    klucz OpenRouter
 *   BADGE_ADMIN_EMAIL      konto administratora (do logowania przez /api/auth/token)
 *   BADGE_ADMIN_PASSWORD   hasło tego konta
 *   BADGE_API_URL          opcjonalnie, domyślnie http://localhost:3000
 *
 * Pliki zapisują się w scripts/output/badge-icons/<id>.png (gitignore).
 * Skrypt działa sekwencyjnie i po błędzie jednej odznaki idzie dalej.
 */
import dotenv from 'dotenv';
import path from 'path';
import { mkdir, readFile, writeFile } from 'fs/promises';
import sharp from 'sharp';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), 'env.local') });

const OPENROUTER_IMAGES_URL = 'https://openrouter.ai/api/v1/images';
const IMAGE_MODEL = 'meta/muse-image-2';
const OUTPUT_DIR = path.resolve(process.cwd(), 'scripts/output/badge-icons');
const ICON_SIZE = 512;
const KEY_COLOR = '#00FF00';

const args = process.argv.slice(2);
const hasFlag = (name: string) => args.includes(name);
const optionValue = (name: string) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};

/* ------------------------------------------------------------------ prompt */

/** Jeden styl dla całego zestawu: to on sprawia, że ikony wyglądają spójnie. */
const STYLE =
  'A single achievement badge icon for a fitness app, in one consistent style across a whole set: ' +
  'a bold, centered medallion emblem with a clean metallic rim, simple flat-vector shading with soft gradients, ' +
  'thick clean outlines, high contrast, readable at small sizes, same camera angle and size for every icon. ' +
  'No text, letters or numbers anywhere.';

const BACKGROUND =
  `Background: perfectly flat, solid, uniform ${KEY_COLOR} green, with no shadow, no floor, no vignette, ` +
  'no gradient and no lighting on the background. The emblem itself must not contain any pure green.';

const CATEGORY_MOTIF: Record<string, string> = {
  consistency: 'a flame or a calendar streak motif',
  performance: 'a lightning bolt or a trophy motif',
  social: 'a pair of hands or a group silhouette motif',
  milestone: 'a star or a mountain peak motif',
};

/** Akcent kolorystyczny zależy od rzadkości, reszta stylu jest wspólna. */
const RARITY_ACCENT: Record<string, string> = {
  common: 'bronze and brushed steel accents',
  rare: 'cobalt blue accents',
  epic: 'violet and amethyst accents',
  legendary: 'polished gold accents with a subtle warm glow',
};

interface AdminBadge {
  id: string;
  name: string;
  description: string;
  category: string;
  rarity: string;
  iconUrl?: string | null;
}

function buildPrompt(badge: AdminBadge): string {
  const motif = CATEGORY_MOTIF[badge.category] ?? 'a symbolic motif';
  const accent = RARITY_ACCENT[badge.rarity] ?? RARITY_ACCENT.common;
  return [
    STYLE,
    `Subject: an achievement badge called "${badge.name}". ${badge.description}`,
    `Central motif: ${motif}, interpreted to match the subject.`,
    `Colour accent: ${accent}.`,
    BACKGROUND,
  ].join(' ');
}

/* ------------------------------------------------------- background removal */

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Usuwa zielone tło. Piksel jest tłem, gdy jest zielony i jest połączony z krawędzią
 * obrazka, więc zielone akcenty wewnątrz odznaki zostają. Krawędzie dostają
 * miękkie przejście i odbarwienie zieleni, żeby nie zostawała zielona obwódka.
 * Na koniec kadr jest przycinany do obiektu, wyśrodkowany w kwadracie i zmniejszony do 512 px.
 */
export async function removeGreenBackground(input: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const width = info.width;
  const height = info.height;
  const count = width * height;

  // keep: 1 = obiekt, 0 = zielone tło (spill = ile zieleni ponad czerwień i błękit).
  const keep = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    const spill = data[o + 1] - Math.max(data[o], data[o + 2]);
    keep[i] = 1 - clamp((spill - 30) / 50, 0, 1);
  }

  // Flood fill od krawędzi po pikselach, które wyglądają na tło.
  const isBackground = new Uint8Array(count);
  const stack = new Int32Array(count);
  let top = 0;
  const seed = (i: number) => {
    if (!isBackground[i] && keep[i] < 0.5) {
      isBackground[i] = 1;
      stack[top++] = i;
    }
  };
  for (let x = 0; x < width; x++) {
    seed(x);
    seed((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    seed(y * width);
    seed(y * width + width - 1);
  }
  while (top > 0) {
    const i = stack[--top];
    const x = i % width;
    const y = (i - x) / width;
    if (x > 0) seed(i - 1);
    if (x < width - 1) seed(i + 1);
    if (y > 0) seed(i - width);
    if (y < height - 1) seed(i + width);
  }

  const rgba = Buffer.alloc(count * 4);
  let minX = width, minY = height, maxX = -1, maxY = -1;
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    let alpha = isBackground[i] ? 0 : keep[i] < 0.5 ? 1 : keep[i];
    let r = data[o], g = data[o + 1], b = data[o + 2];
    // Odbarwienie tylko na krawędziach; wewnętrzna zieleń zostaje.
    if (alpha > 0 && alpha < 1) {
      const limit = Math.max(r, b);
      if (g > limit) g = limit;
    }
    rgba[o] = r;
    rgba[o + 1] = g;
    rgba[o + 2] = b;
    rgba[o + 3] = Math.round(alpha * 255);
    if (alpha > 0.05) {
      const x = i % width;
      const y = (i - x) / width;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < 0) throw new Error('Po usunięciu tła nie został żaden obiekt.');

  // Kwadrat z marginesem 10 %, obiekt na środku.
  const boxW = maxX - minX + 1;
  const boxH = maxY - minY + 1;
  const side = Math.ceil(Math.max(boxW, boxH) * 1.1);
  const offsetX = Math.floor((side - boxW) / 2);
  const offsetY = Math.floor((side - boxH) / 2);
  const square = Buffer.alloc(side * side * 4);
  for (let y = 0; y < boxH; y++) {
    const src = ((minY + y) * width + minX) * 4;
    const dst = ((offsetY + y) * side + offsetX) * 4;
    rgba.copy(square, dst, src, src + boxW * 4);
  }

  return sharp(square, { raw: { width: side, height: side, channels: 4 } })
    .resize(ICON_SIZE, ICON_SIZE, { kernel: 'lanczos3', fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
}

/* ------------------------------------------------------------ self-test */

async function selfTest() {
  // 256 px: zielone tło, czerwone koło, zielona dziura w środku koła.
  const size = 256;
  const raw = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      const d = Math.hypot(x - 128, y - 128);
      const inCircle = d < 80;
      const inHole = d < 10;
      const green = !inCircle || inHole;
      raw[o] = green ? 0 : 200;
      raw[o + 1] = green ? 255 : 30;
      raw[o + 2] = green ? 0 : 30;
      raw[o + 3] = 255;
    }
  }
  const input = await sharp(raw, { raw: { width: size, height: size, channels: 4 } }).png().toBuffer();
  const output = await removeGreenBackground(input);
  const result = await sharp(output).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alphaAt = (x: number, y: number) => result.data[(y * result.info.width + x) * 4 + 3];
  const greenAt = (x: number, y: number) => result.data[(y * result.info.width + x) * 4 + 1];
  const mid = result.info.width / 2;

  const checks: Array<[string, boolean]> = [
    [`rozmiar ${ICON_SIZE}px`, result.info.width === ICON_SIZE && result.info.height === ICON_SIZE],
    ['narożnik przezroczysty', alphaAt(0, 0) === 0 && alphaAt(ICON_SIZE - 1, ICON_SIZE - 1) === 0],
    ['środek koła nieprzezroczysty', alphaAt(mid, mid + 60) === 255],
    ['zielona dziura w środku zostaje', alphaAt(mid, mid) === 255 && greenAt(mid, mid) === 255],
  ];
  let failed = 0;
  for (const [label, ok] of checks) {
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${label}`);
    if (!ok) failed++;
  }
  if (failed) process.exitCode = 1;
}

/* --------------------------------------------------------------- OpenRouter */

async function fileToDataUrl(source: string): Promise<string> {
  let buffer: Buffer;
  let mime: string;
  if (/^https?:\/\//i.test(source)) {
    const res = await fetch(source, { signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Nie udało się pobrać ${source} (HTTP ${res.status}).`);
    buffer = Buffer.from(await res.arrayBuffer());
    mime = (res.headers.get('content-type') ?? 'image/png').split(';')[0].trim();
  } else {
    buffer = await readFile(path.resolve(source));
    const ext = path.extname(source).toLowerCase();
    mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png';
  }
  return `data:${mime};base64,${buffer.toString('base64')}`;
}

async function generateImage(prompt: string, styleRefUrl?: string): Promise<Buffer> {
  const apiKey = process.env.OPEN_ROUTER_API_KEY;
  if (!apiKey) throw new Error('Brak OPEN_ROUTER_API_KEY.');

  const body = {
    model: IMAGE_MODEL,
    prompt,
    n: 1,
    aspect_ratio: '1:1',
    resolution: '1K',
    output_format: 'png',
    response_format: 'b64_json',
    ...(styleRefUrl ? { input_references: [{ type: 'image_url', image_url: { url: styleRefUrl } }] } : {}),
  };

  // 429 i 5xx ponawiamy z rosnącą przerwą; inne błędy od razu.
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(OPENROUTER_IMAGES_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(180_000),
    });
    if (res.ok) {
      const json = (await res.json()) as { data?: Array<{ b64_json?: string; url?: string }> };
      const item = json.data?.[0];
      if (item?.b64_json) return Buffer.from(item.b64_json.replace(/\s+/g, ''), 'base64');
      if (item?.url) {
        const image = await fetch(item.url, { signal: AbortSignal.timeout(60_000) });
        if (!image.ok) throw new Error(`Pobranie wygenerowanego obrazka nie powiodło się (HTTP ${image.status}).`);
        return Buffer.from(await image.arrayBuffer());
      }
      throw new Error('OpenRouter nie zwrócił danych obrazka.');
    }

    const text = await res.text();
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= 4) throw new Error(`OpenRouter HTTP ${res.status}: ${text.slice(0, 300)}`);
    const wait = attempt * 15_000;
    console.log(`    OpenRouter HTTP ${res.status}, ponawiam za ${wait / 1000} s (próba ${attempt + 1}/4)`);
    await new Promise(resolve => setTimeout(resolve, wait));
  }
}

/* ------------------------------------------------------------------ API */

async function login(baseUrl: string): Promise<string> {
  const email = process.env.BADGE_ADMIN_EMAIL;
  const password = process.env.BADGE_ADMIN_PASSWORD;
  if (!email || !password) throw new Error('Ustaw BADGE_ADMIN_EMAIL i BADGE_ADMIN_PASSWORD.');

  const res = await fetch(`${baseUrl}/api/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const json = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
  if (!res.ok || !json.token) throw new Error(`Logowanie nie powiodło się (HTTP ${res.status}): ${json.error ?? ''}`);
  return json.token;
}

async function listBadges(baseUrl: string, token: string): Promise<AdminBadge[]> {
  const res = await fetch(`${baseUrl}/api/gamification/admin/badges`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Nie udało się pobrać odznak (HTTP ${res.status}).`);
  return (await res.json()) as AdminBadge[];
}

async function uploadIcon(baseUrl: string, token: string, png: Buffer, fileName: string): Promise<string> {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(png)], { type: 'image/png' }), fileName);
  const res = await fetch(`${baseUrl}/api/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !json.url) throw new Error(`Upload nie powiódł się (HTTP ${res.status}): ${json.error ?? ''}`);
  return json.url;
}

async function setBadgeIcon(baseUrl: string, token: string, badgeId: string, iconUrl: string): Promise<void> {
  const res = await fetch(`${baseUrl}/api/gamification/admin/badges/${badgeId}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ iconUrl }),
  });
  if (!res.ok) throw new Error(`Zapis iconUrl nie powiódł się (HTTP ${res.status}).`);
}

/* ------------------------------------------------------------------ main */

async function main() {
  if (hasFlag('--self-test')) return selfTest();

  const dryRun = hasFlag('--dry-run');
  const onlyMissing = hasFlag('--only-missing');
  const limit = Number(optionValue('--limit') ?? Infinity);
  const styleRefSource = optionValue('--style-ref');
  const baseUrl = (process.env.BADGE_API_URL ?? 'http://localhost:3000').replace(/\/$/, '');

  const token = await login(baseUrl);
  const all = await listBadges(baseUrl, token);
  const badges = all.filter(badge => !onlyMissing || !badge.iconUrl).slice(0, limit);
  const styleRef = styleRefSource ? await fileToDataUrl(styleRefSource) : undefined;

  await mkdir(OUTPUT_DIR, { recursive: true });
  console.log(
    `Odznak w bazie: ${all.length}, do przetworzenia: ${badges.length}` +
      `${dryRun ? ' (dry-run: bez uploadu)' : ''}${styleRef ? ' (ze wspólnym stylem)' : ''}.`,
  );

  let done = 0;
  const failures: string[] = [];
  for (const [index, badge] of badges.entries()) {
    const label = `[${index + 1}/${badges.length}] ${badge.name} (${badge.rarity})`;
    console.log(label);
    try {
      const raw = await generateImage(buildPrompt(badge), styleRef);
      const icon = await removeGreenBackground(raw);
      const localPath = path.join(OUTPUT_DIR, `${badge.id}.png`);
      await writeFile(localPath, icon);
      console.log(`    zapisano ${localPath}`);

      if (!dryRun) {
        const url = await uploadIcon(baseUrl, token, icon, `${badge.id}.png`);
        await setBadgeIcon(baseUrl, token, badge.id, url);
        console.log(`    wgrano i przypięto: ${url}`);
      }
      done++;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(`${badge.name}: ${message}`);
      console.error(`    BŁĄD: ${message}`);
    }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  console.log(`\nGotowe: ${done}, błędy: ${failures.length}.`);
  failures.forEach(failure => console.log(`  - ${failure}`));
  if (failures.length) process.exitCode = 1;
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
