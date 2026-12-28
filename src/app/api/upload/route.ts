import { NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { UnreadableImageError, withoutHiddenData } from '@/lib/media-metadata';
import { privateFolder } from '@/lib/private-uploads';
import { detectMedia, MAX_UPLOAD_SIZE, storeUpload } from '@/lib/upload-storage';
import { clientIp } from '@/lib/request-meta';
import { MAX_FILES_PER_UPLOAD, refuseUpload } from '@/lib/usage-limits';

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
 * The bytes to store: without the place and time a phone writes into them, or
 * `null` for an image we can't read. That is mostly HEIC, which browsers
 * wouldn't show anyway; BMP has nothing to hide.
 */
async function readUpload(file: File): Promise<Buffer | null> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const media = detectMedia(buffer);
  if (file.type.startsWith('image/') && file.type !== 'image/bmp' && media?.kind !== 'image') return null;
  if (!media) return buffer;
  try {
    return await withoutHiddenData(buffer, media);
  } catch (error) {
    if (error instanceof UnreadableImageError) return null;
    throw error;
  }
}

/**
 * Stores uploaded images/audio/video on the local filesystem under `upload-data/` and
 * returns the public path(s) they are served from (`/upload-data/<file>`).
 *
 * Accepts a single `file` field or repeated `files` fields (multipart). With
 * `private=1` they are photos of the caller's own body: kept in a folder that is
 * not public (lib/private-uploads).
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
  if (inputs.length > MAX_FILES_PER_UPLOAD) {
    return NextResponse.json({ error: `Wyślij najwyżej ${MAX_FILES_PER_UPLOAD} plików naraz.` }, { status: 400 });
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

  const refused = refuseUpload(user, clientIp(request.headers), inputs.map(file => file.size));
  if (refused) return refused;

  // All are read before any is stored, so a refused request leaves nothing behind.
  const contents: Buffer[] = [];
  for (const file of inputs) {
    const content = await readUpload(file);
    if (!content) {
      return NextResponse.json(
        { error: `Nie udało się odczytać zdjęcia „${file.name}”. Zapisz je jako JPG i wyślij ponownie.` },
        { status: 415 },
      );
    }
    contents.push(content);
  }

  const folder = form.get('private') === '1' ? privateFolder(user.id) : undefined;
  const files = [] as { url: string; name: string; size: number; type: string }[];
  for (const [index, file] of inputs.entries()) {
    files.push({
      url: await storeUpload(contents[index], extensionFor(file), folder),
      name: file.name,
      size: contents[index].length,
      type: file.type,
    });
  }

  return NextResponse.json({ url: files[0].url, files });
}
