import { NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { MAX_UPLOAD_SIZE, storeUpload } from '@/lib/upload-storage';

export const runtime = 'nodejs';

/**
 * Images (including animated GIF), audio (running-cue sound files) and
 * MP4/WebM/MOV video (exercise animations, community posts) are accepted.
 */
const ALLOWED_TYPE_PREFIXES = ['image/', 'audio/', 'video/mp4', 'video/webm', 'video/quicktime'];

const EXTENSION_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/mp4': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/aac': 'aac',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

function extensionFor(file: File): string {
  const fromType = EXTENSION_BY_TYPE[file.type];
  if (fromType) return fromType;
  const fromName = file.name.includes('.')
    ? file.name.split('.').pop()!.toLowerCase().replace(/[^a-z0-9]/g, '')
    : '';
  // An unknown type must not smuggle an .svg in by name.
  return fromName && fromName !== 'svg' ? fromName : 'bin';
}

/**
 * Stores uploaded images/audio/video on the local filesystem under `upload-data/` and
 * returns the public path(s) they are served from (`/upload-data/<file>`).
 *
 * Accepts a single `file` field or repeated `files` fields (multipart).
 * Response shape covers every existing caller:
 *   { url, files: [{ url, name, size, type }] }
 */
export async function POST(request: Request) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Oczekiwano multipart/form-data.' }, { status: 400 });
  }

  const inputs = [...form.getAll('files'), ...form.getAll('file')].filter(
    (entry): entry is File => typeof entry === 'object' && entry !== null && 'arrayBuffer' in entry,
  );

  if (inputs.length === 0) {
    return NextResponse.json({ error: 'Nie przesłano żadnego pliku.' }, { status: 400 });
  }

  for (const file of inputs) {
    // SVG can carry scripts and would run on this domain when opened directly.
    if (/svg/i.test(file.type) || !ALLOWED_TYPE_PREFIXES.some(prefix => file.type.startsWith(prefix))) {
      return NextResponse.json(
        { error: `Nieobsługiwany typ pliku: ${file.type || 'nieznany'}.` },
        { status: 415 },
      );
    }
    if (file.size > MAX_UPLOAD_SIZE) {
      return NextResponse.json(
        { error: `Plik jest za duży (maks. ${Math.round(MAX_UPLOAD_SIZE / 1024 / 1024)} MB).` },
        { status: 413 },
      );
    }
  }

  const files = [] as { url: string; name: string; size: number; type: string }[];
  for (const file of inputs) {
    files.push({
      url: await storeUpload(Buffer.from(await file.arrayBuffer()), extensionFor(file)),
      name: file.name,
      size: file.size,
      type: file.type,
    });
  }

  return NextResponse.json({ url: files[0].url, files });
}
