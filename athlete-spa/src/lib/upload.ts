/**
 * Local file uploads (athlete SPA side).
 *
 * Files are POSTed to the backend's `/api/upload`, stored on the server under
 * its `upload-data/` folder, and served back from `/upload-data/<filename>`.
 * The relative path is what gets persisted; wrap it in `resolveMediaUrl()`
 * before using it as an `<img src>` since this SPA runs on another origin.
 */

import { apiFetch } from '@/lib/api-client';
import { shrinkPhoto } from '@/lib/photo-resize';
import { t } from '@/i18n';

export interface UploadedFile {
  url: string;
  name: string;
  size: number;
  type: string;
}

/** More than any screen of the app shows. */
const PHOTO_MAX_SIDE = 2048;

export class UnreadablePhotoError extends Error {}

/**
 * Camera photos are re-encoded before they leave the phone: the original is
 * several times heavier and says where it was taken. Other pictures go as they
 * are (they may be transparent or animated); the server cleans those.
 */
export async function preparePhoto(file: File): Promise<File> {
  const isHeic = /^image\/hei[cf]$/.test(file.type);
  if (!isHeic && file.type !== 'image/jpeg') return file;
  try {
    return await shrinkPhoto(file, PHOTO_MAX_SIDE);
  } catch {
    // HEIC opens only in Apple's browsers: nobody else would see it.
    if (isHeic) throw new UnreadablePhotoError(t('Nie udało się odczytać tego zdjęcia. Wybierz inne.'));
    return file;
  }
}

interface UploadOptions {
  /** For photos that are only an extra: a weak signal must not hold up saving what they were taken for. */
  timeoutMs?: number;
  /** Photos of the athlete's body: only they and the trainer they share the measurement with can open them. */
  isPrivate?: boolean;
}

/** Uploads one or more files and returns metadata for each stored file. */
export async function uploadClientFiles(files: File[], { timeoutMs, isPrivate }: UploadOptions = {}): Promise<UploadedFile[]> {
  if (files.length === 0) return [];

  const body = new FormData();
  // One at a time: a decoded photo takes tens of megabytes of memory.
  for (const file of files) body.append('files', await preparePhoto(file));
  if (isPrivate) body.append('private', '1');

  const abort = new AbortController();
  const timer = timeoutMs ? setTimeout(() => abort.abort(), timeoutMs) : undefined;
  const res = await apiFetch('/api/upload', { method: 'POST', body, signal: abort.signal }).finally(() => clearTimeout(timer));
  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    throw new Error(payload?.error || t('Nie udało się przesłać pliku (HTTP {status}).', { status: res.status }));
  }

  const data = (await res.json()) as { files: UploadedFile[] };
  return data.files;
}

/**
 * Normalises a stored image reference. New uploads store a `/upload-data/...`
 * path; older rows created under UploadThing stored a bare file key which
 * still resolves against the UploadThing CDN. Pair with `resolveMediaUrl()`.
 */
export function resolveStoredImageUrl(value: string | null | undefined): string {
  if (!value) return '';
  if (/^(https?:|data:|blob:|\/)/.test(value)) return value;
  return `https://utfs.io/f/${value}`;
}
