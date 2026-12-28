import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { mkdir, readFile, writeFile } from 'fs/promises';
import net from 'net';
import path from 'path';
import mongoose from 'mongoose';
import { getRequestUser } from '@/lib/api-auth';
import { createRateLimiter, tooManyRequests } from '@/lib/rate-limit';

export const runtime = 'nodejs';

const OPENROUTER_IMAGES_URL = 'https://openrouter.ai/api/v1/images';
const IMAGE_MODEL = 'black-forest-labs/flux-3-1-image';
const PERSON_IMAGE_URL = 'https://bpcoders.pl/20261020_065019.jpg';
/** Panel admina (`preset: 'admin'`): inny model i jedno zdjęcie źródłowe. */
const ADMIN_IMAGE_MODEL = 'meta/muse-image';
const ADMIN_SOURCE_IMAGE_URL = 'https://bpcoders.pl/image.jpg';

const UPLOAD_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), 'upload-data');
const PUBLIC_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), 'public');
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 20_000;
const MAX_REDIRECTS = 5;

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/** Every image is paid for: per user and hour. */
const generations = createRateLimiter({ limit: 30, windowMs: 60 * 60_000 });

class ImageInputError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function detectImageMime(buffer: Buffer, fallbackMime?: string | null): string | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  if (buffer.length >= 6 && buffer.subarray(0, 4).toString('ascii') === 'GIF8') {
    return 'image/gif';
  }

  const normalized = fallbackMime?.split(';')[0].trim().toLowerCase();
  if (normalized && normalized.startsWith('image/') && normalized !== 'image/svg+xml') {
    return normalized;
  }
  return null;
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || host.endsWith('.local')) return true;

  const ipVersion = net.isIP(host);
  if (ipVersion === 4) {
    const [a, b] = host.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  } else if (ipVersion === 6) {
    if (host === '::1' || host === '::') return true;
    if (host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) return true;
    if (host.startsWith('::ffff:')) {
      return isPrivateOrLoopbackHost(host.slice('::ffff:'.length));
    }
  }
  return false;
}

type LocalAsset =
  | { kind: 'file'; dir: string; relative: string }
  | { kind: 'gridfs'; fileId: string };

function resolveOwnAsset(source: string, request: Request): LocalAsset | null {
  let pathname = '';
  if (source.startsWith('/') && !source.startsWith('//')) {
    try {
      pathname = new URL(source, 'http://local.invalid').pathname;
    } catch {
      return null;
    }
  } else if (/^https?:\/\//i.test(source)) {
    let parsed: URL;
    try {
      parsed = new URL(source);
    } catch {
      return null;
    }

    const ownHosts = new Set<string>(['localhost', '127.0.0.1', '::1']);
    try {
      ownHosts.add(new URL(request.url).hostname);
    } catch {
      // ignore
    }
    const hostHeader = request.headers.get('host');
    if (hostHeader) ownHosts.add(hostHeader.split(':')[0]);
    const forwardedHost = request.headers.get('x-forwarded-host');
    if (forwardedHost) {
      for (const h of forwardedHost.split(',')) {
        ownHosts.add(h.trim().split(':')[0]);
      }
    }
    for (const envUrl of [process.env.APP_URL, process.env.NEXTAUTH_URL]) {
      if (envUrl) {
        try {
          ownHosts.add(new URL(envUrl).hostname);
        } catch {
          // ignore
        }
      }
    }

    if (!ownHosts.has(parsed.hostname)) return null;
    pathname = parsed.pathname;
  } else {
    return null;
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }

  if (decoded.startsWith('/upload-data/')) {
    return { kind: 'file', dir: UPLOAD_DIR, relative: decoded.slice('/upload-data/'.length) };
  }
  const gridfsMatch = decoded.match(/^\/api\/images\/([a-fA-F0-9]{24})$/);
  if (gridfsMatch) {
    return { kind: 'gridfs', fileId: gridfsMatch[1] };
  }
  return { kind: 'file', dir: PUBLIC_DIR, relative: decoded.slice(1) };
}

async function fetchExternalBuffer(urlString: string, label: string): Promise<{ buffer: Buffer; contentType: string | null; finalUrl: string }> {
  let currentUrl = urlString;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      let parsed: URL;
      try {
        parsed = new URL(currentUrl);
      } catch {
        throw new ImageInputError(`${label}: nieprawidłowy adres URL.`, 400);
      }

      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new ImageInputError(`${label}: obsługiwane są tylko adresy HTTP/HTTPS.`, 400);
      }
      if (isPrivateOrLoopbackHost(parsed.hostname)) {
        throw new ImageInputError(`${label}: niedozwolony adres lokalny lub prywatny.`, 400);
      }

      const res = await fetch(parsed.toString(), {
        redirect: 'manual',
        cache: 'no-store',
        signal: controller.signal,
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          throw new ImageInputError(`${label}: nieprawidłowe przekierowanie.`, 502);
        }
        currentUrl = new URL(location, parsed).toString();
        continue;
      }

      if (!res.ok) {
        throw new ImageInputError(`${label}: nie udało się pobrać pliku (HTTP ${res.status}).`, 502);
      }

      const declaredLength = Number(res.headers.get('content-length') ?? 0);
      if (declaredLength > MAX_IMAGE_BYTES) {
        throw new ImageInputError(`${label}: plik przekracza limit 20 MB.`, 400);
      }

      const contentType = res.headers.get('content-type');
      const normalizedType = contentType?.split(';')[0].trim().toLowerCase();
      if (
        normalizedType &&
        !normalizedType.startsWith('image/') &&
        normalizedType !== 'application/octet-stream'
      ) {
        throw new ImageInputError(`${label}: adres nie wskazuje na obrazek (${normalizedType}).`, 400);
      }

      const buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
        throw new ImageInputError(`${label}: nieprawidłowy rozmiar pliku obrazka.`, 400);
      }

      return { buffer, contentType, finalUrl: parsed.toString() };
    }

    throw new ImageInputError(`${label}: zbyt wiele przekierowań.`, 502);
  } finally {
    clearTimeout(timeout);
  }
}

async function loadImageAsDataUrl(source: string, request: Request, label: string): Promise<string> {
  if (source.startsWith('data:')) {
    const match = source.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      throw new ImageInputError(`${label}: nieprawidłowy format data URL obrazka.`, 400);
    }
    return `data:${match[1].toLowerCase()};base64,${match[2].replace(/\s+/g, '')}`;
  }

  const localAsset = resolveOwnAsset(source, request);
  if (localAsset) {
    if (localAsset.kind === 'file') {
      const absolute = path.resolve(/* turbopackIgnore: true */ localAsset.dir, localAsset.relative);
      if (absolute !== localAsset.dir && !absolute.startsWith(localAsset.dir + path.sep)) {
        throw new ImageInputError(`${label}: nieprawidłowa ścieżka pliku.`, 400);
      }
      let buffer: Buffer;
      try {
        buffer = await readFile(/* turbopackIgnore: true */ absolute);
      } catch {
        throw new ImageInputError(`${label}: nie znaleziono pliku obrazka na serwerze.`, 400);
      }
      if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
        throw new ImageInputError(`${label}: nieprawidłowy rozmiar pliku obrazka.`, 400);
      }
      const extMime = MIME_BY_EXT[path.extname(absolute).toLowerCase()] ?? null;
      const mime = detectImageMime(buffer, extMime);
      if (!mime) {
        throw new ImageInputError(`${label}: obecnie ustawione medium nie jest obsługiwanym obrazkiem.`, 400);
      }
      return `data:${mime};base64,${buffer.toString('base64')}`;
    }

    const { getMongoDb } = await import('@/lib/mongodb');
    const db = await getMongoDb();
    const bucket = new mongoose.mongo.GridFSBucket(db, { bucketName: 'images' });
    const stream = bucket.openDownloadStream(new mongoose.mongo.ObjectId(localAsset.fileId));
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    for await (const chunk of stream) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > MAX_IMAGE_BYTES) {
        throw new ImageInputError(`${label}: plik przekracza limit 20 MB.`, 400);
      }
      chunks.push(buf);
    }
    const buffer = Buffer.concat(chunks);
    const mime = detectImageMime(buffer);
    if (!mime) {
      throw new ImageInputError(`${label}: obecnie ustawione medium nie jest obsługiwanym obrazkiem.`, 400);
    }
    return `data:${mime};base64,${buffer.toString('base64')}`;
  }

  const { buffer, contentType, finalUrl } = await fetchExternalBuffer(source, label);
  let extMime: string | null = null;
  try {
    extMime = MIME_BY_EXT[path.extname(new URL(finalUrl).pathname).toLowerCase()] ?? null;
  } catch {
    // ignore
  }
  const mime = detectImageMime(buffer, contentType ?? extMime);
  if (!mime) {
    throw new ImageInputError(`${label}: plik nie jest obsługiwanym obrazkiem.`, 400);
  }
  return `data:${mime};base64,${buffer.toString('base64')}`;
}

type ExtractedImage = {
  b64Json?: string;
  url?: string;
  mediaType?: string;
};

function decodeDataImageUrl(dataUrl: string): { buffer: Buffer; mime: string | null } {
  const match = dataUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    throw new Error('Model zwrócił nieprawidłowy data URL obrazka.');
  }
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  return { buffer, mime: detectImageMime(buffer, match[1].toLowerCase()) };
}

function extractGeneratedImage(data: Record<string, unknown>): ExtractedImage | null {
  const items = Array.isArray(data.data) ? data.data : [];
  const firstItem = items[0] as Record<string, unknown> | undefined;
  if (firstItem) {
    const mediaType =
      typeof firstItem.media_type === 'string' && firstItem.media_type ? firstItem.media_type : undefined;
    if (typeof firstItem.b64_json === 'string' && firstItem.b64_json) {
      return { b64Json: firstItem.b64_json, mediaType };
    }
    if (typeof firstItem.url === 'string' && firstItem.url) {
      return { url: firstItem.url, mediaType };
    }
  }

  return null;
}

async function persistGeneratedImage(image: ExtractedImage): Promise<string> {
  let buffer: Buffer;
  let mime: string | null = null;

  if (image.b64Json) {
    if (image.b64Json.startsWith('data:')) {
      ({ buffer, mime } = decodeDataImageUrl(image.b64Json));
    } else {
      buffer = Buffer.from(image.b64Json.replace(/\s+/g, ''), 'base64');
      mime = detectImageMime(buffer, image.mediaType);
    }
  } else if (image.url) {
    if (image.url.startsWith('data:')) {
      ({ buffer, mime } = decodeDataImageUrl(image.url));
    } else {
      const downloaded = await fetchExternalBuffer(image.url, 'Wygenerowany obrazek');
      buffer = downloaded.buffer;
      mime = detectImageMime(buffer, downloaded.contentType ?? image.mediaType);
    }
  } else {
    throw new Error('Model nie zwrócił danych obrazka.');
  }

  if (buffer.length === 0) {
    throw new Error('Model zwrócił pusty obrazek.');
  }

  const ext = (mime && EXT_BY_MIME[mime]) || 'png';
  const filename = `ai-img-${randomUUID()}.${ext}`;
  await mkdir(/* turbopackIgnore: true */ UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(/* turbopackIgnore: true */ UPLOAD_DIR, filename), buffer);
  return `/upload-data/${filename}`;
}

/**
 * POST /api/generate-image
 * Expects JSON body: { exerciseName?: string, description?: string, currentImageUrl?: string, prompt?: string }
 * Returns: { imageUrl: string }
 * Uses OpenRouter Images API (`black-forest-labs/flux-3-1-image`) with reference images.
 * `preset: 'admin'` (admins only) uses `meta/muse-image` with ADMIN_SOURCE_IMAGE_URL as the
 * only source image; `currentImageUrl` is ignored then.
 */
export async function POST(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.isGuest) {
      return NextResponse.json({ error: 'Generowanie obrazków wymaga konta.' }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    const isAdminPreset = body?.preset === 'admin';
    if (isAdminPreset && user.role !== 'admin') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    const exerciseName = (
      typeof body?.exerciseName === 'string'
        ? body.exerciseName
        : typeof body?.prompt === 'string'
          ? body.prompt
          : ''
    ).trim();
    const description =
      typeof body?.description === 'string' ? body.description.trim() : '';
    const currentImageUrl =
      !isAdminPreset && typeof body?.currentImageUrl === 'string' ? body.currentImageUrl.trim() : '';

    if (!exerciseName && !description) {
      return NextResponse.json(
        { error: 'Nazwa lub opis ćwiczenia są wymagane.' },
        { status: 400 }
      );
    }

    const apiKey = process.env.OPEN_ROUTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'Missing OPEN_ROUTER_API_KEY' }, { status: 500 });
    }

    const wait = generations.take(user.id);
    if (wait > 0) return tooManyRequests(wait, 'Osiągnięto limit generowania obrazków. Spróbuj ponownie później.');

    const [currentImageDataUrl, personImageDataUrl] = await Promise.all([
      currentImageUrl
        ? loadImageAsDataUrl(currentImageUrl, request, 'Obecny obrazek ćwiczenia')
        : Promise.resolve(null),
      loadImageAsDataUrl(isAdminPreset ? ADMIN_SOURCE_IMAGE_URL : PERSON_IMAGE_URL, request, 'Zdjęcie osoby'),
    ]);

    const exerciseDetails = [
      exerciseName ? `nazwa ćwiczenia: ${exerciseName}` : '',
      description ? `opis ćwiczenia: ${description}` : '',
    ]
      .filter(Boolean)
      .join('. ');

    const promptText = currentImageDataUrl
      ? `wygeneruj realistyczne zdjęcie (nie ilustrację ani rysunek) jako miniaturkę do ćwiczenia. Z pierwszego załączonego zdjęcia zachowaj jedynie układ kadru i pozycję ciała; ignoruj osobę, styl graficzny, tło i kolory z pierwszego zdjęcia. Ćwiczenie ma wykonywać osoba z drugiego załączonego zdjęcia — zachowaj dokładnie tę osobę, fotorealizm, kolorystykę, oświetlenie i estetykę z drugiego załączonego zdjęcia. Na czerwono zaznacz na ciele mięśnie, które pracują przy tym ćwiczeniu. Nie dodawaj do obrazka zadnych napisow. ${exerciseDetails}`
      : `wygeneruj realistyczne zdjęcie (nie ilustrację ani rysunek) jako miniaturkę do ćwiczenia. Ćwiczenie ma wykonywać osoba z załączonego zdjęcia — zachowaj dokładnie tę osobę, fotorealizm, kolorystykę, oświetlenie i estetykę z załączonego zdjęcia. Na czerwono zaznacz na ciele mięśnie, które pracują przy tym ćwiczeniu. Nie dodawaj do obrazka zadnych napisow. ${exerciseDetails}`;

    const inputReferences: Array<{ type: 'image_url'; image_url: { url: string } }> = [];
    if (currentImageDataUrl) {
      inputReferences.push({ type: 'image_url', image_url: { url: currentImageDataUrl } });
    }
    inputReferences.push({ type: 'image_url', image_url: { url: personImageDataUrl } });

    const response = await fetch(OPENROUTER_IMAGES_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: isAdminPreset ? ADMIN_IMAGE_MODEL : IMAGE_MODEL,
        prompt: promptText,
        n: 1,
        aspect_ratio: '1:1',
        // muse-image nie obsługuje `resolution`.
        ...(isAdminPreset ? {} : { resolution: '1K' }),
        response_format: 'b64_json',
        input_references: inputReferences,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('OpenRouter API error:', response.status, errorText.slice(0, 500));
      return NextResponse.json(
        { error: 'Nie udało się wygenerować obrazka.', details: errorText },
        { status: 502 }
      );
    }

    const data = (await response.json()) as Record<string, unknown>;
    const generatedImage = extractGeneratedImage(data);
    if (!generatedImage) {
      console.error('Could not extract image from OpenRouter response');
      return NextResponse.json({ error: 'Model nie zwrócił obrazka.' }, { status: 502 });
    }

    const imageUrl = await persistGeneratedImage(generatedImage);
    return NextResponse.json({ imageUrl });
  } catch (err) {
    if (err instanceof ImageInputError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error('generate-image error:', err);
    return NextResponse.json(
      { error: 'Internal server error', details: err instanceof Error ? err.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
