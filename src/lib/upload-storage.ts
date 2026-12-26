import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import path from 'path';

/** On-disk upload folder (repo root / upload-data). */
export const UPLOAD_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), 'upload-data');

/**
 * Hard cap per file — comfortably covers 100 MB exercise media. Requests also
 * pass through `proxy.ts`, so `proxyClientMaxBodySize` in next.config.ts must
 * stay above this value or larger bodies arrive cut off.
 */
export const MAX_UPLOAD_SIZE = 128 * 1024 * 1024;

/** Writes the bytes under a fresh random name (in `folder`, when given) and returns the path they are served from. */
export async function storeUpload(buffer: Buffer, extension: string, folder = ''): Promise<string> {
  const directory = path.join(/* turbopackIgnore: true */ UPLOAD_DIR, folder);
  await mkdir(/* turbopackIgnore: true */ directory, { recursive: true });
  const filename = `${randomUUID()}.${extension}`;
  await writeFile(path.join(/* turbopackIgnore: true */ directory, filename), buffer);
  return ['/upload-data', folder, filename].filter(Boolean).join('/');
}

export interface DetectedMedia {
  kind: 'image' | 'video';
  extension: string;
}

/**
 * Recognises a photo or video by its leading bytes. Automations often send
 * files as `application/octet-stream`, so the declared type can't be relied on.
 * SVG is deliberately not recognised: it can carry scripts.
 */
export function detectMedia(buffer: Buffer): DetectedMedia | null {
  const ascii = (start: number, end: number) => buffer.toString('latin1', start, end);

  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { kind: 'image', extension: 'jpg' };
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return { kind: 'image', extension: 'png' };
  if (ascii(0, 4) === 'GIF8') return { kind: 'image', extension: 'gif' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { kind: 'image', extension: 'webp' };
  if (buffer.readUInt32BE(0) === 0x1a45dfa3) return { kind: 'video', extension: 'webm' };

  if (ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12);
    if (brand === 'avif' || brand === 'avis') return { kind: 'image', extension: 'avif' };
    // HEIC/HEIF photos and audio-only M4A share this container; most browsers show neither.
    if (/^(hei|hev|mif1|msf1|M4A|M4B)/.test(brand)) return null;
    return { kind: 'video', extension: brand === 'qt  ' ? 'mov' : 'mp4' };
  }
  return null;
}
