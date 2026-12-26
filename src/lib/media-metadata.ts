import sharp from 'sharp';
import type { DetectedMedia } from '@/lib/upload-storage';

/**
 * Phones write into a photo or a video where and when it was taken, and anyone
 * who gets the file can read it. Everything stored for others to see goes
 * through here first; the picture itself stays the same.
 */

/** The photo can't be decoded, so what is hidden in it can't be removed either. */
export class UnreadableImageError extends Error {}

/** Room for the 108 MP photos some phones take; a tiny file claiming more is there to eat memory. */
const MAX_PIXELS = 120_000_000;

/** The same picture without its description. A file that carries none comes back untouched. */
export async function withoutHiddenData(buffer: Buffer, media: DetectedMedia): Promise<Buffer> {
  if (media.kind === 'image') return media.extension === 'gif' ? buffer : cleanPhoto(buffer);
  if (media.extension !== 'webm') blankDescriptions(buffer, 0, buffer.length);
  return buffer;
}

async function cleanPhoto(buffer: Buffer): Promise<Buffer> {
  const open = () => sharp(buffer, { animated: true, limitInputPixels: MAX_PIXELS, failOn: 'none' });
  try {
    const { format, exif, xmp, iptc } = await open().metadata();
    if (!exif && !xmp && !iptc) return buffer;

    // sharp drops all of it on output. Turned upright first: which way is up was written there too.
    const upright = open().rotate();
    if (format === 'png') return await upright.png().toBuffer();
    if (format === 'webp') return await upright.webp({ quality: 90 }).toBuffer();
    if (format === 'heif') return await upright.avif({ quality: 70 }).toBuffer();
    return await upright.jpeg({ quality: 90 }).toBuffer();
  } catch (error) {
    throw new UnreadableImageError('The image could not be read', { cause: error });
  }
}

/**
 * MP4 and MOV are nested boxes: 4 bytes of size, 4 of type, then the content.
 * What the phone says about the recording (place, device, time) sits in `udta`
 * and `meta` boxes. Each becomes an equally long `free` box, which players skip,
 * so no other part of the file moves.
 */
function blankDescriptions(buffer: Buffer, start: number, end: number): void {
  let at = start;
  while (at + 8 <= end) {
    const type = buffer.toString('latin1', at + 4, at + 8);
    let size = buffer.readUInt32BE(at);
    let header = 8;
    if (size === 1 && at + 16 <= end) {
      size = Number(buffer.readBigUInt64BE(at + 8));
      header = 16;
    } else if (size === 0) {
      size = end - at;
    }
    if (size < header || at + size > end) return;

    if (type === 'moov' || type === 'trak') {
      blankDescriptions(buffer, at + header, at + size);
    } else if (type === 'udta' || type === 'meta') {
      buffer.write('free', at + 4, 'latin1');
      buffer.fill(0, at + header, at + size);
    }
    at += size;
  }
}
