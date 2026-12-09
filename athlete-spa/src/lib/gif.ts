import { useEffect, useState } from 'react';

const NON_GIF_DATA_URL = /^data:image\/(?!gif\b)/i;
const NON_GIF_EXT = /\.(?:avif|bmp|heic|heif|ico|jpe?g|png|svg|tiff?|webp)(?:[?#]|$)/i;
const LOOP_IDENTIFIERS = ['NETSCAPE2.0', 'ANIMEXTS1.0'] as const;
const MAX_CACHE_ENTRIES = 32;

const processedBlobCache = new Map<string, Promise<Blob | null>>();

/** Returns true if the URL clearly points to a non-GIF image format. */
export function isDefinitelyNotGifUrl(url: string): boolean {
  if (NON_GIF_DATA_URL.test(url)) return true;
  if (url.startsWith('data:') || url.startsWith('blob:')) return false;
  return NON_GIF_EXT.test(url);
}

/** Checks whether the binary starts with a GIF87a or GIF89a header. */
export function isGifBytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 14 &&
    bytes[0] === 0x47 && // G
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x38 && // 8
    (bytes[4] === 0x37 || bytes[4] === 0x39) && // 7 or 9
    bytes[5] === 0x61 // a
  );
}

function matchesAscii(bytes: Uint8Array, offset: number, text: string): boolean {
  if (offset + text.length > bytes.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function skipSubBlocks(bytes: Uint8Array, start: number): number {
  let pos = start;
  while (pos < bytes.length) {
    const size = bytes[pos++];
    if (size === 0) return pos;
    pos += size;
    if (pos > bytes.length) return -1;
  }
  return -1;
}

/**
 * Strips NETSCAPE2.0 / ANIMEXTS1.0 loop application extensions from a GIF
 * binary so browsers play the animation exactly once and stop on the last frame.
 * Returns the original array untouched if not a valid GIF or no loop block exists.
 */
export function stripGifLoop(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  if (!isGifBytes(bytes)) return bytes as Uint8Array<ArrayBuffer>;

  const packed = bytes[10];
  let pos = 13;
  if ((packed & 0x80) !== 0) {
    pos += 3 * (1 << ((packed & 0x07) + 1));
  }
  if (pos >= bytes.length) return bytes as Uint8Array<ArrayBuffer>;

  const rangesToRemove: Array<[start: number, end: number]> = [];

  while (pos < bytes.length) {
    const introducer = bytes[pos++];
    if (introducer === 0x3b) {
      break;
    }
    if (introducer === 0x2c) {
      if (pos + 9 > bytes.length) return bytes as Uint8Array<ArrayBuffer>;
      const imgPacked = bytes[pos + 8];
      pos += 9;
      if ((imgPacked & 0x80) !== 0) {
        pos += 3 * (1 << ((imgPacked & 0x07) + 1));
      }
      if (pos >= bytes.length) return bytes as Uint8Array<ArrayBuffer>;
      pos += 1; // LZW minimum code size
      pos = skipSubBlocks(bytes, pos);
      if (pos < 0) return bytes as Uint8Array<ArrayBuffer>;
      continue;
    }
    if (introducer === 0x21) {
      const blockStart = pos - 1;
      if (pos >= bytes.length) return bytes as Uint8Array<ArrayBuffer>;
      const label = bytes[pos++];
      const isLoopExtension =
        label === 0xff &&
        pos + 12 <= bytes.length &&
        bytes[pos] === 11 &&
        LOOP_IDENTIFIERS.some(id => matchesAscii(bytes, pos + 1, id));

      pos = skipSubBlocks(bytes, pos);
      if (pos < 0) return bytes as Uint8Array<ArrayBuffer>;
      if (isLoopExtension) {
        rangesToRemove.push([blockStart, pos]);
      }
      continue;
    }
    return bytes as Uint8Array<ArrayBuffer>;
  }

  if (rangesToRemove.length === 0) return bytes as Uint8Array<ArrayBuffer>;

  const removedBytes = rangesToRemove.reduce((sum, [start, end]) => sum + (end - start), 0);
  const out = new Uint8Array(bytes.length - removedBytes);
  let srcOffset = 0;
  let dstOffset = 0;
  for (const [start, end] of rangesToRemove) {
    if (start > srcOffset) {
      const slice = bytes.subarray(srcOffset, start);
      out.set(slice, dstOffset);
      dstOffset += slice.length;
    }
    srcOffset = end;
  }
  if (srcOffset < bytes.length) {
    out.set(bytes.subarray(srcOffset), dstOffset);
  }
  return out;
}

async function fetchMediaBlob(url: string): Promise<Blob> {
  const isLocalScheme = url.startsWith('data:') || url.startsWith('blob:');
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.blob();
  } catch (err) {
    if (isLocalScheme) throw err;
    // Plain <img> loads elsewhere can cache the response without CORS headers;
    // bypass the cache once so the backend attaches Access-Control-Allow-Origin.
    const res = await fetch(url, { cache: 'reload' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.blob();
  }
}

/**
 * Loads a media URL and, if it is an animated GIF, strips its loop extension
 * so it plays once and freezes on the last frame. Returns null on fetch error.
 */
export function loadPlayOnceGifBlob(url: string): Promise<Blob | null> {
  const existing = processedBlobCache.get(url);
  if (existing) return existing;

  const task = (async (): Promise<Blob | null> => {
    try {
      const blob = await fetchMediaBlob(url);
      const buffer = await blob.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (!isGifBytes(bytes)) return blob;
      const stripped = stripGifLoop(bytes);
      return stripped === bytes ? blob : new Blob([stripped], { type: 'image/gif' });
    } catch {
      processedBlobCache.delete(url);
      return null;
    }
  })();

  if (processedBlobCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = processedBlobCache.keys().next().value;
    if (oldestKey !== undefined) processedBlobCache.delete(oldestKey);
  }
  processedBlobCache.set(url, task);
  return task;
}

/**
 * Resolves a media URL into a single-play object URL when `enabled` is true
 * and the media may be a GIF. Non-GIF extensions resolve synchronously.
 */
export function usePlayOnceMediaUrl(
  src: string | undefined,
  enabled: boolean
): { resolvedSrc: string | undefined; isResolving: boolean } {
  const needsAsync = Boolean(enabled && src && !isDefinitelyNotGifUrl(src));
  const requestKey = needsAsync ? src! : '';
  const [state, setState] = useState<{ key: string; url: string | null }>({ key: '', url: null });

  useEffect(() => {
    if (!requestKey) return;

    let cancelled = false;
    let objectUrl: string | null = null;

    loadPlayOnceGifBlob(requestKey).then(blob => {
      if (cancelled) return;
      if (!blob) {
        setState({ key: requestKey, url: requestKey });
        return;
      }
      objectUrl = URL.createObjectURL(blob);
      setState({ key: requestKey, url: objectUrl });
    });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [requestKey]);

  if (!src) return { resolvedSrc: undefined, isResolving: false };
  if (!needsAsync) return { resolvedSrc: src, isResolving: false };
  if (state.key !== requestKey || !state.url) return { resolvedSrc: undefined, isResolving: true };
  return { resolvedSrc: state.url, isResolving: false };
}
