import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { mkdir, readFile, writeFile } from 'fs/promises';
import net from 'net';
import path from 'path';
import mongoose from 'mongoose';

export const runtime = 'nodejs';

const OPENROUTER_CHAT_URL = 'https://openrouter.ai/api/v1/chat/completions';
const IMAGE_MODEL = 'google/gemini-2.5-flash-image';
const PERSON_IMAGE_URL = 'https://bpcoders.pl/20261020_065019.jpg';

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

function extractRawImageUrl(data: Record<string, unknown>): string | null {
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const message = (choices[0] as Record<string, unknown> | undefined)?.message as
    | Record<string, unknown>
    | undefined;
  if (!message) return null;

  const images = Array.isArray(message.images) ? message.images : [];
  const firstImage = images[0] as Record<string, unknown> | undefined;
  const nestedUrl = (firstImage?.image_url as Record<string, unknown> | undefined)?.url;
  if (typeof nestedUrl === 'string' && nestedUrl) return nestedUrl;
  if (typeof firstImage?.url === 'string' && firstImage.url) return firstImage.url;

  const content = message.content;
  if (Array.isArray(content)) {
    for (const part of content) {
      if (part && typeof part === 'object' && (part as Record<string, unknown>).type === 'image_url') {
        const partUrl = ((part as Record<string, unknown>).image_url as Record<string, unknown> | undefined)?.url;
        if (typeof partUrl === 'string' && partUrl) return partUrl;
      }
    }
  }

  if (typeof content === 'string') {
    const markdownMatch = content.match(/!\[.*?\]\((data:image\/[^)]+|https?:\/\/[^)]+)\)/);
    if (markdownMatch?.[1]) return markdownMatch[1];

    const dataMatch = content.match(/(data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+)/i);
    if (dataMatch?.[1]) return dataMatch[1];

    const urlMatch = content.match(/(https?:\/\/[^\s)]+)/);
    if (urlMatch?.[1]) return urlMatch[1];
  }

  return null;
}

async function persistGeneratedImage(rawImageUrl: string): Promise<string> {
  let buffer: Buffer;
  let mime: string | null = null;

  if (rawImageUrl.startsWith('data:')) {
    const match = rawImageUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) {
      throw new Error('Model zwrócił nieprawidłowy data URL obrazka.');
    }
    buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
    mime = detectImageMime(buffer, match[1].toLowerCase());
  } else {
    const downloaded = await fetchExternalBuffer(rawImageUrl, 'Wygenerowany obrazek');
    buffer = downloaded.buffer;
    mime = detectImageMime(buffer, downloaded.contentType);
  }

  const ext = (mime && EXT_BY_MIME[mime]) || 'png';
  const filename = `ai-img-${randomUUID()}.${ext}`;
  await mkdir(/* turbopackIgnore: true */ UPLOAD_DIR, { recursive: true });
  await writeFile(path.join(/* turbopackIgnore: true */ UPLOAD_DIR, filename), buffer);
  return `/upload-data/${filename}`;
}

/**
 * POST /api/generate-image
 * Expects JSON body: { exerciseName?: string, currentImageUrl?: string, prompt?: string }
 * Returns: { imageUrl: string }
 * Uses OpenRouter (google/gemini-2.5-flash-image) with direct inline image files.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const exerciseName = (
      typeof body?.exerciseName === 'string'
        ? body.exerciseName
        : typeof body?.prompt === 'string'
          ? body.prompt
          : ''
    ).trim();
    const currentImageUrl =
      typeof body?.currentImageUrl === 'string' ? body.currentImageUrl.trim() : '';

    if (!exerciseName) {
      return NextResponse.json({ error: 'Nazwa ćwiczenia jest wymagana.' }, { status: 400 });
    }

    const apiKey = process.env.OPEN_ROUTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'Missing OPEN_ROUTER_API_KEY' }, { status: 500 });
    }

    const [currentImageDataUrl, personImageDataUrl] = await Promise.all([
      currentImageUrl
        ? loadImageAsDataUrl(currentImageUrl, request, 'Obecny obrazek ćwiczenia')
        : Promise.resolve(null),
      loadImageAsDataUrl(PERSON_IMAGE_URL, request, 'Zdjęcie osoby'),
    ]);

    const promptText = currentImageDataUrl
      ? `wygeneruj realistyczne zdjęcie (nie ilustrację ani rysunek) jako miniaturkę do ćwiczenia. Z pierwszego załączonego obrazu weź wyłącznie pozycję ciała, ruch, sprzęt i informację które mięśnie pracują; ignoruj jego styl graficzny i kolory. Ćwiczenie ma wykonywać osoba z drugiego załączonego zdjęcia — zachowaj dokładnie tę osobę, fotorealizm, kolorystykę, oświetlenie i estetykę z drugiego załączonego zdjęcia. Na czerwono zaznacz na ciele mięśnie, które pracują przy tym ćwiczeniu. ćwiczenie to: ${exerciseName}`
      : `wygeneruj realistyczne zdjęcie (nie ilustrację ani rysunek) jako miniaturkę do ćwiczenia. Ćwiczenie ma wykonywać osoba z załączonego zdjęcia — zachowaj dokładnie tę osobę, fotorealizm, kolorystykę, oświetlenie i estetykę z załączonego zdjęcia. Na czerwono zaznacz na ciele mięśnie, które pracują przy tym ćwiczeniu. ćwiczenie to: ${exerciseName}`;

    const messageContent: Array<
      | { type: 'text'; text: string }
      | { type: 'image_url'; image_url: { url: string } }
    > = [{ type: 'text', text: promptText }];

    if (currentImageDataUrl) {
      messageContent.push({ type: 'image_url', image_url: { url: currentImageDataUrl } });
    }
    messageContent.push({ type: 'image_url', image_url: { url: personImageDataUrl } });

    const response = await fetch(OPENROUTER_CHAT_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: IMAGE_MODEL,
        provider: { require_parameters: true },
        modalities: ['image', 'text'],
        messages: [
          {
            role: 'user',
            content: messageContent,
          },
        ],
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
    const rawImageUrl = extractRawImageUrl(data);
    if (!rawImageUrl) {
      console.error('Could not extract image URL from OpenRouter response');
      return NextResponse.json({ error: 'Model nie zwrócił obrazka.' }, { status: 502 });
    }

    const imageUrl = await persistGeneratedImage(rawImageUrl);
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
