import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Photos of an athlete's body, kept apart from the rest of the uploads in
 * `upload-data/private/<ownerId>/`. An `<img>` can't say who is asking, so the
 * API hands out signed links together with the measurement, to whoever may read
 * it. A link works for one to two days; a bare address only for its owner.
 * Files sent in a chat live the same way in `private/<conversationId>/`: nobody
 * has that id, so apart from admins only the links open them.
 */
const PRIVATE_PATH = /^\/upload-data\/private\/([a-f\d]{24})\/[\w-]+\.\w+$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export const privateFolder = (ownerId: string) => `private/${ownerId}`;

const bare = (url: string) => url.split('?')[0];

/** Whose private photo the address points at; `null` for any other address. */
export function privateUploadOwner(url: string): string | null {
  return PRIVATE_PATH.exec(bare(url))?.[1] ?? null;
}

function signatureOf(path: string, expires: number): string {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error('NEXTAUTH_SECRET is required');
  return createHmac('sha256', secret).update(`private-upload:${path}:${expires}`).digest('base64url');
}

/** Changes when the links do. */
export const linkDay = (now: number = Date.now()) => Math.floor(now / DAY_MS);

/** Whole days keep the link the same all day, so the browser can reuse the photo it already has. */
export function signedUploadUrl(url: string, now: number = Date.now()): string {
  const path = bare(url);
  const expires = (linkDay(now) + 2) * DAY_MS;
  return `${path}?expires=${expires}&signature=${signatureOf(path, expires)}`;
}

export function hasValidSignature(path: string, query: URLSearchParams, now: number = Date.now()): boolean {
  const expires = Number(query.get('expires'));
  const given = Buffer.from(query.get('signature') ?? '');
  if (!Number.isSafeInteger(expires) || expires <= now) return false;
  const expected = Buffer.from(signatureOf(path, expires));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * A measurement with links that open its photos. Only the owner's own files are
 * signed: the field is free text, so it could name somebody else's.
 */
export function withPhotoLinks<T extends Record<string, any>>(measurement: T): T {
  if (!Array.isArray(measurement.photoURLs) || measurement.photoURLs.length === 0) return measurement;
  const ownerId = String(measurement.ownerId ?? '');
  return {
    ...measurement,
    photoURLs: measurement.photoURLs.map((url: unknown) =>
      typeof url === 'string' && privateUploadOwner(url) === ownerId ? signedUploadUrl(url) : url
    ),
  };
}

/** The addresses as they are stored: a link read earlier comes back without its signature. */
export function withoutSignatures(urls: unknown): unknown {
  if (!Array.isArray(urls)) return urls;
  return urls.map(url => (typeof url === 'string' && privateUploadOwner(url) ? bare(url) : url));
}
