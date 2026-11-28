/**
 * Authenticated encryption for small secrets kept in the database (today: the
 * Google Health refresh token) and a keyed hash for identifiers that have to
 * be comparable but must never be stored raw (Google account id, Health
 * Connect install id).
 *
 * Pure module: `node:crypto` only — no `server-only`, no database, no
 * `@/lib/env` — so `scripts/health-check.ts` can exercise it directly.
 *
 * Keys: `HEALTH_TOKEN_ENC_KEYS=kid:base64[,kid:base64…]`, 32 bytes each. The
 * first entry seals; every entry can open, which is what makes rotation
 * possible (prepend the new key, keep the old one until every value has been
 * re-sealed).
 *
 * Hashes are made with the LAST entry — the oldest key. A hash cannot be
 * re-made the way a token is re-sealed (the raw identifier is not stored), so
 * it must not change when a sealing key is prepended: every Google account
 * would look new (the "already linked" check and the grant ledger would count
 * it twice) and every phone would look unregistered. Dropping the last entry
 * re-keys all hashes for the same reason — keep it for as long as hashes
 * have to match, even once nothing is sealed under it.
 *
 * Sealed format: `v1:<kid>:<iv>:<tag>:<ciphertext>`, parts in canonical
 * base64url, AES-256-GCM with a random 96-bit IV. The AAD ties a ciphertext to
 * its owner, so a value copied onto another user's row does not open.
 *
 * Nothing here logs, and no error message carries key material or plaintext.
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';

export type SecretBoxErrorCode = 'no_key' | 'bad_key' | 'bad_format' | 'unknown_kid' | 'auth_failed';

const ERROR_MESSAGES: Record<SecretBoxErrorCode, string> = {
  no_key: 'No encryption key is configured',
  bad_key: 'An encryption key entry is malformed',
  bad_format: 'The sealed value is malformed',
  unknown_kid: 'The sealed value names a key that is not in the keyring',
  auth_failed: 'The sealed value failed authentication',
};

export class SecretBoxError extends Error {
  readonly code: SecretBoxErrorCode;

  constructor(code: SecretBoxErrorCode) {
    super(ERROR_MESSAGES[code]);
    this.name = 'SecretBoxError';
    this.code = code;
  }
}

/**
 * A parsed key set. Deliberately holds only key ids: the key bytes live in a
 * module-private map, so a keyring that ends up in a log line, an error or a
 * JSON response cannot leak them.
 */
export interface Keyring {
  /** Id of the key that seals (the first configured entry). */
  readonly activeKid: string;
  /** Every key id that can open, active one first. The last one hashes. */
  readonly kids: readonly string[];
}

const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const VERSION = 'v1';
const KID_RE = /^[a-z0-9_-]{1,16}$/i;
/** Standard or URL-safe alphabet; padding optional. */
const BASE64_RE = /^[A-Za-z0-9+/_-]+={0,2}$/;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;

const keyMaterial = new WeakMap<Keyring, ReadonlyMap<string, Buffer>>();

/**
 * Parses `kid:base64[,kid:base64…]`. Throws `no_key` when nothing is
 * configured and `bad_key` for a malformed entry, a wrong key length, a
 * placeholder key or a repeated kid — a half-usable keyring is worse than none.
 */
export function parseKeyring(raw: string | undefined): Keyring {
  const entries = (raw ?? '')
    .split(',')
    .map(entry => entry.trim())
    .filter(Boolean);
  if (entries.length === 0) throw new SecretBoxError('no_key');

  const keys = new Map<string, Buffer>();
  for (const entry of entries) {
    const colon = entry.indexOf(':');
    if (colon < 0) throw new SecretBoxError('bad_key');
    const kid = entry.slice(0, colon);
    const encoded = entry.slice(colon + 1);
    if (!KID_RE.test(kid) || !BASE64_RE.test(encoded) || keys.has(kid)) throw new SecretBoxError('bad_key');
    const key = Buffer.from(encoded, 'base64');
    if (key.length !== KEY_BYTES) throw new SecretBoxError('bad_key');
    // One repeated byte (`AAAA…`) is a placeholder copied from an example, not a key.
    if (key.every(byte => byte === key[0])) throw new SecretBoxError('bad_key');
    keys.set(kid, key);
  }

  const kids = [...keys.keys()];
  const keyring: Keyring = Object.freeze({ activeKid: kids[0], kids: Object.freeze(kids) });
  keyMaterial.set(keyring, keys);
  return keyring;
}

let cached: { raw: string; keyring: Keyring } | undefined;

/**
 * Keyring from `HEALTH_TOKEN_ENC_KEYS`, read lazily so that importing this
 * module never fails a build or a script that does not touch secrets. Cached
 * per raw value: changing the variable (tests, rotation) takes effect at once.
 */
export function getHealthKeyring(): Keyring {
  const raw = process.env.HEALTH_TOKEN_ENC_KEYS ?? '';
  if (!cached || cached.raw !== raw) cached = { raw, keyring: parseKeyring(raw) };
  return cached.keyring;
}

/** `true` when a usable key is configured. Never throws — callers answer `config_error` instead. */
export function hasHealthKeyring(): boolean {
  try {
    getHealthKeyring();
    return true;
  } catch {
    return false;
  }
}

function keysOf(keyring: Keyring): ReadonlyMap<string, Buffer> {
  const keys = keyMaterial.get(keyring);
  // Only `parseKeyring` can make a keyring; a look-alike object has no key bytes.
  if (!keys) throw new SecretBoxError('bad_key');
  return keys;
}

function activeKey(keyring: Keyring): Buffer {
  const key = keysOf(keyring).get(keyring.activeKid);
  if (!key) throw new SecretBoxError('bad_key');
  return key;
}

/** The key that hashes: the last (oldest) entry, see the file header. */
function hashKey(keyring: Keyring): Buffer {
  const key = keysOf(keyring).get(keyring.kids[keyring.kids.length - 1]);
  if (!key) throw new SecretBoxError('bad_key');
  return key;
}

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

function fromBase64Url(part: string, allowEmpty = false): Buffer {
  if (part === '' ? !allowEmpty : !BASE64URL_RE.test(part)) throw new SecretBoxError('bad_format');
  const bytes = Buffer.from(part, 'base64url');
  // The decoder ignores a dangling character and spare trailing bits, so one
  // value would have many spellings; only the one `seal` writes is accepted.
  if (bytes.toString('base64url') !== part) throw new SecretBoxError('bad_format');
  return bytes;
}

/**
 * Encrypts `plaintext` with the active key. `aad` must be given again,
 * unchanged, to `open`; an empty one would bind the value to nothing and is
 * refused. Bad arguments throw a `TypeError` with a fixed text — Node's own
 * message would quote the value it was given.
 */
export function seal(plaintext: string, aad: string, keyring: Keyring = getHealthKeyring()): string {
  if (typeof plaintext !== 'string') throw new TypeError('seal: plaintext must be a string');
  if (!isNonEmptyString(aad)) throw new TypeError('seal: aad must be a non-empty string');
  const key = activeKey(keyring);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    VERSION,
    keyring.activeKid,
    iv.toString('base64url'),
    tag.toString('base64url'),
    ciphertext.toString('base64url'),
  ].join(':');
}

/**
 * Decrypts a value made by `seal`. Throws `SecretBoxError`: `bad_format` for
 * anything that is not a v1 value, `unknown_kid` when its key was retired and
 * `auth_failed` for a wrong AAD or any tampering.
 */
export function open(sealed: string, aad: string, keyring: Keyring = getHealthKeyring()): string {
  const parts = typeof sealed === 'string' ? sealed.split(':') : [];
  if (parts.length !== 5 || parts[0] !== VERSION || !KID_RE.test(parts[1])) throw new SecretBoxError('bad_format');

  const iv = fromBase64Url(parts[2]);
  const tag = fromBase64Url(parts[3]);
  const ciphertext = fromBase64Url(parts[4], true);
  // A full-length tag is required: GCM with a truncated tag is far easier to forge.
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) throw new SecretBoxError('bad_format');

  const key = keysOf(keyring).get(parts[1]);
  if (!key) throw new SecretBoxError('unknown_kid');
  // `seal` never writes a value without an AAD, so none can match.
  if (!isNonEmptyString(aad)) throw new SecretBoxError('auth_failed');

  try {
    const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    throw new SecretBoxError('auth_failed');
  }
}

/**
 * Hex HMAC-SHA256 of `purpose:value` under the oldest key (see the file
 * header). Used where an identifier has to be matched later but must not be
 * readable in the database (the Google account behind a connection, a phone's
 * install id). `purpose` separates the uses, so the same raw value never
 * yields the same hash twice.
 *
 * Throws a `TypeError` for an empty or non-string value: hashing "nothing"
 * would give every caller with a missing id the same hash, i.e. one shared
 * account or device.
 */
export function keyedHash(value: string, purpose: string, keyring: Keyring = getHealthKeyring()): string {
  if (!isNonEmptyString(value)) throw new TypeError('keyedHash: value must be a non-empty string');
  // Without a `:` of its own the purpose cannot run into the value (`a` + `b:c` vs `a:b` + `c`).
  if (!isNonEmptyString(purpose) || purpose.includes(':')) throw new TypeError('keyedHash: invalid purpose');
  return createHmac('sha256', hashKey(keyring)).update(`${purpose}:${value}`, 'utf8').digest('hex');
}

/**
 * AAD of a stored refresh token: a token moved to another user or provider
 * must not open. Throws a `TypeError` for a missing part or one holding a
 * `:` — `undefined:google-health:refresh` would be the same for every user.
 */
export function tokenAad(userId: string, provider: string): string {
  for (const part of [userId, provider]) {
    if (!isNonEmptyString(part) || part.includes(':')) throw new TypeError('tokenAad: invalid user id or provider');
  }
  return `${userId}:${provider}:refresh`;
}
