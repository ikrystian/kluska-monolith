/**
 * Checks the pure logic of the health sync — no database, no network.
 *   node_modules/.bin/tsx scripts/health-check.ts
 *
 * Covers the token sealing, civil-date maths, read-time resolution, write
 * planning and the upload schemas, plus text-scan guards that keep health data
 * out of the generic `/api/db` routes, the social and public API, ads, the
 * admin panel, gamification and the AI prompts. Exits with code 1 when any
 * check fails.
 */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspect } from 'node:util';
import {
  getHealthKeyring,
  hasHealthKeyring,
  keyedHash,
  open,
  parseKeyring,
  seal,
  SecretBoxError,
  tokenAad,
  type SecretBoxErrorCode,
} from '../src/lib/secret-box';
import {
  addDays,
  civilToDateKey,
  compareDateKeys,
  dateKeyFromOffset,
  dateKeyInZone,
  dateKeyToCivil,
  DEFAULT_TIME_ZONE,
  diffDays,
  isDateKey,
  isValidTimeZone,
  parseGoogleDuration,
  parseInt64,
  splitDateRange,
  utcMidnight,
} from '../src/lib/health/civil';
import {
  appRunInterval,
  isSameWorkout,
  resolveBody,
  resolveDaily,
  resolveSleep,
  resolveWorkouts,
  stravaRunInterval,
} from '../src/lib/health/resolve';
import {
  bodySampleEqual,
  bodySampleInScope,
  bodySampleKey,
  NO_PRUNE_SCOPE,
  planDailyWrite,
  planKeyedWrite,
  sleepEqual,
  sleepInScope,
  workoutEqual,
  workoutInScope,
  type DailyFieldResult,
  type DailyWritePlan,
} from '../src/lib/health/write-plan';
import { normalizeIngest, parseIngest, parseRange } from '../src/lib/health/schemas';
import {
  DAILY_FIELDS,
  GOOGLE_DEVICE_KEY,
  HEALTH_CONNECT_PERMISSIONS,
  INGEST_LIMITS,
  VALUE_BOUNDS,
  type DailyField,
  type HealthBodySampleRow,
  type HealthDailyRow,
  type HealthRowKey,
  type HealthSleepRow,
  type HealthWorkoutRow,
} from '../src/lib/health/types';
import { collectPages, createGoogleHealthClient, GoogleHealthApiError } from '../src/lib/health/google/client';
import {
  fetchBodySamples,
  fetchDailyPoints,
  fetchDailyRollup,
  fetchExercise,
  fetchSleep,
  parseBodySamples,
  parseDailyPoints,
  parseExercise,
  parseRollupPoints,
  parseSleep,
} from '../src/lib/health/google/fetchers';

let passed = 0;
let failed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`  ok  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${name}`);
    console.log(String(error instanceof Error ? error.stack ?? error.message : error).replace(/^/gm, '      '));
  }
}

const at = (iso: string) => new Date(iso);
const MINUTE_MS = 60_000;

/** Seeded pseudo-random numbers (mulberry32): a property check has to fail the same way twice. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T>(random: () => number, items: readonly T[]): T => items[Math.floor(random() * items.length)];
function shuffled<T>(random: () => number, items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// One user, two sources: Google (no device) and two phones uploading Health Connect.
const google: HealthRowKey = {
  ownerId: 'user-1',
  source: 'google-health',
  deviceKey: GOOGLE_DEVICE_KEY,
  connectionId: 'conn-google',
};
const phone = (deviceKey = 'device-a'): HealthRowKey => ({
  ownerId: 'user-1',
  source: 'health-connect',
  deviceKey,
  connectionId: 'conn-hc',
});

// ---------------------------------------------------------------------------
console.log('Secret box');
// ---------------------------------------------------------------------------

function throwsCode(fn: () => unknown, code: SecretBoxErrorCode) {
  assert.throws(fn, (error: unknown) => {
    assert.ok(error instanceof SecretBoxError, 'expected a SecretBoxError');
    assert.equal(error.code, code);
    return true;
  });
}

const rawKey1 = randomBytes(32).toString('base64');
const rawKey2 = randomBytes(32).toString('base64url');
const ring1 = parseKeyring(`k1:${rawKey1}`);
const ring2 = parseKeyring(`k2:${rawKey2}, k1:${rawKey1}`);
const aad = tokenAad('user-1', 'google-health');
const secret = '1//refresh-token-zażółć';
const sealed = seal(secret, aad, ring1);

check('round trip; format v1:<kid>:<iv>:<tag>:<ciphertext>; fresh IV every time', () => {
  assert.equal(aad, 'user-1:google-health:refresh');
  assert.match(sealed, /^v1:k1:[A-Za-z0-9_-]{16}:[A-Za-z0-9_-]{22}:[A-Za-z0-9_-]+$/);
  assert.equal(open(sealed, aad, ring1), secret);
  assert.notEqual(seal(secret, aad, ring1), sealed);
  assert.equal(open(seal('', aad, ring1), aad, ring1), '');
  assert.ok(!sealed.includes(secret));
});
check('wrong AAD does not open (token moved to another user or provider)', () => {
  throwsCode(() => open(sealed, tokenAad('user-2', 'google-health'), ring1), 'auth_failed');
  throwsCode(() => open(sealed, tokenAad('user-1', 'other'), ring1), 'auth_failed');
});
check('tampered tag, ciphertext or IV does not open', () => {
  const flip = (part: string) => (part[0] === 'A' ? 'B' : 'A') + part.slice(1);
  const parts = sealed.split(':');
  for (const index of [2, 3, 4]) {
    const tampered = parts.map((part, i) => (i === index ? flip(part) : part)).join(':');
    throwsCode(() => open(tampered, aad, ring1), 'auth_failed');
  }
});
check('unknown kid and malformed values are told apart', () => {
  throwsCode(() => open(sealed, aad, parseKeyring(`k2:${rawKey2}`)), 'unknown_kid');
  throwsCode(() => open('not-a-sealed-value', aad, ring1), 'bad_format');
  throwsCode(() => open(sealed.replace(/^v1/, 'v2'), aad, ring1), 'bad_format');
  throwsCode(() => open(sealed.split(':').slice(0, 4).join(':'), aad, ring1), 'bad_format');
  // A truncated tag must be refused outright, not verified against fewer bits.
  const parts = sealed.split(':');
  parts[3] = parts[3].slice(0, 11);
  throwsCode(() => open(parts.join(':'), aad, ring1), 'bad_format');
});
check('rotation: the first key seals, an older key in the ring still opens', () => {
  assert.equal(ring2.activeKid, 'k2');
  assert.deepEqual(ring2.kids, ['k2', 'k1']);
  assert.equal(open(sealed, aad, ring2), secret);
  const resealed = seal(secret, aad, ring2);
  assert.ok(resealed.startsWith('v1:k2:'));
  assert.equal(open(resealed, aad, ring2), secret);
  throwsCode(() => open(resealed, aad, ring1), 'unknown_kid');
});
check('keyring parsing: no key, malformed entries', () => {
  throwsCode(() => parseKeyring(undefined), 'no_key');
  throwsCode(() => parseKeyring(' , '), 'no_key');
  throwsCode(() => parseKeyring(rawKey1), 'bad_key');
  throwsCode(() => parseKeyring(`k1:${randomBytes(31).toString('base64')}`), 'bad_key');
  throwsCode(() => parseKeyring(`k1:${randomBytes(33).toString('base64')}`), 'bad_key');
  throwsCode(() => parseKeyring(`bad kid:${rawKey1}`), 'bad_key');
  throwsCode(() => parseKeyring(`a-kid-longer-than-16:${rawKey1}`), 'bad_key');
  throwsCode(() => parseKeyring(`k1:${rawKey1},k1:${rawKey2}`), 'bad_key');
  throwsCode(() => parseKeyring('k1:not base64 at all!'), 'bad_key');
});
check('a keyring never shows its keys', () => {
  const dump = JSON.stringify(ring2) + inspect(ring2, { depth: 5, showHidden: true });
  assert.ok(!dump.includes(rawKey1) && !dump.includes(rawKey2));
  assert.ok(!dump.includes(Buffer.from(rawKey1, 'base64').toString('hex')));
  // A look-alike object is not a keyring.
  throwsCode(() => seal(secret, aad, { activeKid: 'k1', kids: ['k1'] }), 'bad_key');
});
check('keyedHash is stable, hex, and differs by purpose, value and key', () => {
  const hash = keyedHash('google-user-123', 'account', ring1);
  assert.match(hash, /^[0-9a-f]{64}$/);
  assert.equal(keyedHash('google-user-123', 'account', ring1), hash);
  assert.notEqual(keyedHash('google-user-123', 'device', ring1), hash);
  assert.notEqual(keyedHash('google-user-124', 'account', ring1), hash);
  assert.notEqual(keyedHash('google-user-123', 'account', parseKeyring(`k2:${rawKey2}`)), hash);
});
check('keyedHash survives rotation: a prepended sealing key does not re-key the hashes', () => {
  const hash = keyedHash('google-user-123', 'account', ring1);
  // ring2 = k2 (new, seals), k1 (oldest, hashes).
  assert.equal(ring2.activeKid, 'k2');
  assert.equal(keyedHash('google-user-123', 'account', ring2), hash);
  assert.equal(keyedHash('install-0001', 'device', ring2), keyedHash('install-0001', 'device', ring1));
  // Only a different oldest key changes them.
  assert.notEqual(keyedHash('google-user-123', 'account', parseKeyring(`k1:${rawKey1},k2:${rawKey2}`)), hash);
});
check('keyedHash refuses a missing value and a purpose that could run into the value', () => {
  for (const bad of ['', undefined, null, 42, {}]) {
    assert.throws(() => keyedHash(bad as unknown as string, 'account', ring1), TypeError, inspect(bad));
  }
  for (const bad of ['', 'a:b', ':', undefined, 7]) {
    assert.throws(() => keyedHash('google-user-123', bad as unknown as string, ring1), TypeError, inspect(bad));
  }
});
check('every seal draws a fresh IV', () => {
  const ivs = new Set<string>();
  for (let i = 0; i < 2000; i++) ivs.add(seal(secret, aad, ring1).split(':')[2]);
  assert.equal(ivs.size, 2000);
});
check('only the spelling seal writes is accepted: no dangling characters, spare bits or padding', () => {
  const parts = sealed.split(':');
  const withPart = (index: number, value: string) => parts.map((part, i) => (i === index ? value : part)).join(':');
  // A dangling 17th character decodes to the same 12 bytes.
  throwsCode(() => open(withPart(2, `${parts[2]}A`), aad, ring1), 'bad_format');
  // The 22nd tag character carries 4 spare bits; setting one changes no byte.
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const spare = alphabet[alphabet.indexOf(parts[3][21]) ^ 1];
  assert.deepEqual(Buffer.from(parts[3].slice(0, 21) + spare, 'base64url'), Buffer.from(parts[3], 'base64url'));
  throwsCode(() => open(withPart(3, parts[3].slice(0, 21) + spare), aad, ring1), 'bad_format');
  throwsCode(() => open(withPart(4, `${parts[4]}=`), aad, ring1), 'bad_format');
  throwsCode(() => open(`${sealed}:`, aad, ring1), 'bad_format');
  throwsCode(() => open(` ${sealed}`, aad, ring1), 'bad_format');
  throwsCode(() => open(`${sealed}\n`, aad, ring1), 'bad_format');
  throwsCode(() => open(withPart(1, 'k 1'), aad, ring1), 'bad_format');
  for (const bad of [undefined, null, 42, {}, ['v1', 'k1']]) {
    throwsCode(() => open(bad as unknown as string, aad, ring1), 'bad_format');
  }
});
check('the kid is not a free label: another key of the ring does not open the value', () => {
  throwsCode(() => open(sealed.replace(/^v1:k1:/, 'v1:k2:'), aad, ring2), 'auth_failed');
});
check('the AAD is compared whole, and an empty or missing one is refused', () => {
  for (const wrong of ['user-1:google-health:refres', 'user-1:google-health:refresh ', 'user-1:google-health', 'USER-1:google-health:refresh', '']) {
    throwsCode(() => open(sealed, wrong, ring1), 'auth_failed');
  }
  throwsCode(() => open(sealed, undefined as unknown as string, ring1), 'auth_failed');
  assert.throws(() => seal(secret, '', ring1), TypeError);
  assert.throws(() => seal(secret, undefined as unknown as string, ring1), TypeError);
  // `undefined:google-health:refresh` would be one AAD for every user.
  for (const [userId, provider] of [['', 'google-health'], [undefined, 'google-health'], ['user-1', ''], ['user:1', 'google-health'], ['user-1', 'a:b']]) {
    assert.throws(() => tokenAad(userId as string, provider as string), TypeError);
  }
});
check('no error carries the plaintext, the AAD or a key', () => {
  const marker = 4815162342;
  const texts: string[] = [];
  const failing = (fn: () => unknown) => {
    try {
      fn();
    } catch (error) {
      texts.push(error instanceof Error ? `${error.name}: ${error.message}\n${error.stack}\n${inspect(error)}` : String(error));
      return;
    }
    assert.fail('expected a throw');
  };
  failing(() => seal(marker as unknown as string, aad, ring1));
  failing(() => seal(secret, marker as unknown as string, ring1));
  failing(() => keyedHash(marker as unknown as string, 'account', ring1));
  failing(() => keyedHash('google-user-123', `p:${marker}`, ring1));
  failing(() => tokenAad(`user:${marker}`, 'google-health'));
  failing(() => open(sealed, tokenAad('user-2', 'google-health'), ring1));
  failing(() => open(`${sealed}A`, aad, ring1));
  failing(() => open(seal(secret, aad, ring2), aad, ring1));
  failing(() => parseKeyring(`k1:${rawKey1},k2:${rawKey2.slice(0, 30)}`));
  assert.equal(texts.length, 9);
  const forbidden = [String(marker), secret, aad, 'user-2', rawKey1, rawKey2, rawKey2.slice(0, 30)];
  for (const text of texts) {
    for (const value of forbidden) assert.ok(!text.includes(value), `an error text contains ${JSON.stringify(value.slice(0, 6))}…`);
  }
});
check('keyring parsing refuses short, long, hex and placeholder keys, and a ring with one bad entry', () => {
  for (const bytes of [1, 8, 16, 24, 31, 33, 48, 64]) {
    throwsCode(() => parseKeyring(`k1:${randomBytes(bytes).toString('base64')}`), 'bad_key');
    throwsCode(() => parseKeyring(`k1:${randomBytes(bytes).toString('base64url')}`), 'bad_key');
  }
  throwsCode(() => parseKeyring('k1:'), 'bad_key');
  throwsCode(() => parseKeyring(`:${rawKey1}`), 'bad_key');
  throwsCode(() => parseKeyring(`k1:${randomBytes(32).toString('hex')}`), 'bad_key'); // 64 hex digits are 48 bytes of base64
  throwsCode(() => parseKeyring(`k1:${'A'.repeat(43)}=`), 'bad_key'); // 32 zero bytes: an example, not a key
  throwsCode(() => parseKeyring(`k1:${Buffer.alloc(32, 0x41).toString('base64')}`), 'bad_key');
  throwsCode(() => parseKeyring(`k1:${rawKey1.slice(0, 22)} ${rawKey1.slice(22)}`), 'bad_key');
  throwsCode(() => parseKeyring(`k1:${rawKey1.slice(0, 22)}=${rawKey1.slice(22)}`), 'bad_key');
  throwsCode(() => parseKeyring(`k1:${rawKey1},k2:${rawKey2.slice(0, 30)}`), 'bad_key');
  throwsCode(() => parseKeyring(`k1:${rawKey1},k2`), 'bad_key');
  // Padding is optional, both alphabets are read.
  assert.deepEqual(parseKeyring(`k1:${rawKey1.replace(/=+$/, '')}`).kids, ['k1']);
  assert.equal(open(sealed, aad, parseKeyring(`k1:${Buffer.from(rawKey1, 'base64').toString('base64url')}`)), secret);
});
check('env keyring is lazy, follows the variable and never throws from hasHealthKeyring', () => {
  const before = process.env.HEALTH_TOKEN_ENC_KEYS;
  try {
    delete process.env.HEALTH_TOKEN_ENC_KEYS;
    assert.equal(hasHealthKeyring(), false);
    throwsCode(() => getHealthKeyring(), 'no_key');
    process.env.HEALTH_TOKEN_ENC_KEYS = 'k1:garbage';
    assert.equal(hasHealthKeyring(), false);
    process.env.HEALTH_TOKEN_ENC_KEYS = `k1:${rawKey1}`;
    assert.equal(hasHealthKeyring(), true);
    assert.equal(getHealthKeyring(), getHealthKeyring());
    assert.equal(open(sealed, aad), secret);
    process.env.HEALTH_TOKEN_ENC_KEYS = `k2:${rawKey2},k1:${rawKey1}`;
    assert.equal(getHealthKeyring().activeKid, 'k2');
    assert.equal(open(seal(secret, aad), aad), secret);
  } finally {
    if (before === undefined) delete process.env.HEALTH_TOKEN_ENC_KEYS;
    else process.env.HEALTH_TOKEN_ENC_KEYS = before;
  }
});

// ---------------------------------------------------------------------------
console.log('Civil dates');
// ---------------------------------------------------------------------------

check('date keys are strict and real calendar dates', () => {
  for (const good of ['2026-02-28', '2028-02-29', '2026-12-31']) assert.equal(isDateKey(good), true, good);
  for (const bad of ['2026-02-29', '2026-02-30', '2026-13-01', '2026-00-10', '2026-2-28', '20261128', '2026-11-28T00:00:00Z', '', 20261128, null, undefined]) {
    assert.equal(isDateKey(bad), false, String(bad));
  }
});
check('spring DST in Europe/Warsaw (2026-03-29, a 23-hour day) around midnight', () => {
  assert.equal(DEFAULT_TIME_ZONE, 'Europe/Warsaw');
  assert.equal(dateKeyInZone('2026-03-28T22:59:59Z'), '2026-03-28'); // 23:59:59 CET
  assert.equal(dateKeyInZone('2026-03-28T23:00:00Z'), '2026-03-29'); // 00:00 CET
  assert.equal(dateKeyInZone('2026-03-29T21:59:59Z'), '2026-03-29'); // 23:59:59 CEST
  assert.equal(dateKeyInZone('2026-03-29T22:00:00Z'), '2026-03-30'); // 00:00 CEST
});
check('autumn DST in Europe/Warsaw (2026-10-25, a 25-hour day) around midnight', () => {
  assert.equal(dateKeyInZone('2026-10-24T21:59:59Z'), '2026-10-24'); // 23:59:59 CEST
  assert.equal(dateKeyInZone('2026-10-24T22:00:00Z'), '2026-10-25'); // 00:00 CEST
  assert.equal(dateKeyInZone('2026-10-25T22:59:59Z'), '2026-10-25'); // 23:59:59 CET
  assert.equal(dateKeyInZone('2026-10-25T23:00:00Z'), '2026-10-26'); // 00:00 CET
});
check('other zones, Date and epoch inputs, fallback for an unknown zone', () => {
  assert.equal(dateKeyInZone(at('2026-11-10T03:00:00Z'), 'America/New_York'), '2026-11-09');
  assert.equal(dateKeyInZone(at('2026-11-10T03:00:00Z').getTime(), 'Asia/Tokyo'), '2026-11-10');
  assert.equal(dateKeyInZone('2026-11-09T23:30:00Z', 'Mars/Olympus'), '2026-11-10');
  assert.equal(isValidTimeZone('Europe/Warsaw'), true);
  assert.equal(isValidTimeZone('UTC'), true);
  for (const bad of ['Mars/Olympus', '', 'x'.repeat(65), 42, null, undefined]) assert.equal(isValidTimeZone(bad), false);
  assert.throws(() => dateKeyInZone('not a date'), RangeError);
});
check('fixed offsets, day arithmetic across DST and year ends', () => {
  assert.equal(dateKeyFromOffset(at('2026-11-27T23:30:00Z'), 60), '2026-11-28');
  assert.equal(dateKeyFromOffset(at('2026-11-28T03:00:00Z'), -300), '2026-11-27');
  assert.equal(addDays('2026-03-28', 1), '2026-03-29');
  assert.equal(addDays('2026-03-29', 1), '2026-03-30');
  assert.equal(addDays('2026-10-25', 1), '2026-10-26');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(diffDays('2026-10-26', '2026-10-24'), 2);
  assert.equal(diffDays('2026-11-28', '2026-08-30'), 90);
  assert.equal(diffDays('2026-08-30', '2026-11-28'), -90);
  assert.deepEqual(['2026-11-02', '2026-10-31', '2026-11-01'].sort(compareDateKeys), ['2026-10-31', '2026-11-01', '2026-11-02']);
  assert.equal(utcMidnight('2026-11-28').toISOString(), '2026-11-28T00:00:00.000Z');
  assert.throws(() => addDays('2026-02-30', 1), RangeError);
});
check('splitDateRange: 91 days with a 90-day limit is two chunks', () => {
  // 90 days of history "until tomorrow": [2026-08-30, 2026-11-29).
  assert.equal(diffDays('2026-11-29', '2026-08-30'), 91);
  assert.deepEqual(splitDateRange('2026-08-30', '2026-11-29', 90), [
    { from: '2026-08-30', toExclusive: '2026-11-28' },
    { from: '2026-11-28', toExclusive: '2026-11-29' },
  ]);
  assert.deepEqual(splitDateRange('2026-08-30', '2026-11-28', 90), [{ from: '2026-08-30', toExclusive: '2026-11-28' }]);
});
check('splitDateRange: 30 days with a 14-day limit; empty and degenerate ranges', () => {
  assert.deepEqual(splitDateRange('2026-10-29', '2026-11-28', 14), [
    { from: '2026-10-29', toExclusive: '2026-11-12' },
    { from: '2026-11-12', toExclusive: '2026-11-26' },
    { from: '2026-11-26', toExclusive: '2026-11-28' },
  ]);
  assert.deepEqual(splitDateRange('2026-11-28', '2026-11-28', 14), []);
  assert.deepEqual(splitDateRange('2026-11-29', '2026-11-28', 14), []);
  assert.deepEqual(splitDateRange('garbage', '2026-11-28', 14), []);
  assert.equal(splitDateRange('2026-11-25', '2026-11-28', 0).length, 3); // never loops forever
});
check('parseInt64: int64 arrives as a JSON string', () => {
  assert.equal(parseInt64('8421'), 8421);
  assert.equal(parseInt64('-5'), -5);
  assert.equal(parseInt64('0'), 0);
  assert.equal(parseInt64(8421), 8421);
  assert.equal(parseInt64(0), 0);
  for (const bad of ['', ' 12', '12abc', '1e3', '0x10', '--1', 'NaN', NaN, Infinity, -Infinity, null, undefined, true, {}, [], ['1']]) {
    assert.equal(parseInt64(bad), undefined, inspect(bad));
  }
});
check('parseGoogleDuration: seconds with an "s" suffix', () => {
  assert.equal(parseGoogleDuration('1800s'), 1800);
  assert.equal(parseGoogleDuration('-14400s'), -14400);
  assert.equal(parseGoogleDuration('0.5s'), 0.5);
  assert.equal(parseGoogleDuration('0s'), 0);
  assert.equal(parseGoogleDuration('3.000000001s'), 3.000000001);
  for (const bad of ['1800', 's', '1800 s', '1e3s', 'PT30M', '', 1800, null, undefined]) {
    assert.equal(parseGoogleDuration(bad), undefined, inspect(bad));
  }
});
check('civilToDateKey: omitted subfields mean "not a day"', () => {
  assert.equal(civilToDateKey({ year: 2026, month: 11, day: 28 }), '2026-11-28');
  assert.equal(civilToDateKey({ year: 2026, month: 3, day: 9 }), '2026-03-09');
  assert.equal(civilToDateKey({ year: 2026, month: 11 }), undefined);
  assert.equal(civilToDateKey({ year: 2026, day: 28 }), undefined);
  assert.equal(civilToDateKey({ month: 11, day: 28 }), undefined);
  assert.equal(civilToDateKey({ year: 2026, month: 0, day: 28 }), undefined);
  assert.equal(civilToDateKey({ year: 2026, month: 2, day: 30 }), undefined);
  assert.equal(civilToDateKey({}), undefined);
  assert.equal(civilToDateKey(undefined), undefined);
  assert.deepEqual(dateKeyToCivil('2026-03-09'), { year: 2026, month: 3, day: 9 });
});
check('day arithmetic at month ends and in leap years; addDays and diffDays agree', () => {
  assert.equal(addDays('2026-01-31', 1), '2026-02-01');
  assert.equal(addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2028-02-29', 1), '2028-03-01');
  assert.equal(addDays('2028-03-01', -1), '2028-02-29');
  assert.equal(addDays('2100-02-28', 1), '2100-03-01'); // 2100 is not a leap year
  assert.equal(addDays('2000-02-28', 1), '2000-02-29'); // 2000 is
  assert.equal(addDays('2026-01-31', 30), '2026-03-02');
  assert.equal(addDays('2026-03-31', -31), '2026-02-28');
  assert.equal(addDays('2026-11-28', 0), '2026-11-28');
  assert.equal(addDays('2026-11-28', 1.9), '2026-11-29'); // whole days only
  assert.equal(diffDays('2028-03-01', '2028-02-28'), 2);
  assert.equal(diffDays('2027-01-01', '2026-01-01'), 365);
  assert.equal(diffDays('2029-01-01', '2028-01-01'), 366);
  // Across both DST switches, a year end and a leap day.
  for (const start of ['2026-03-27', '2026-10-23', '2027-12-30', '2028-02-27']) {
    for (let n = -40; n <= 40; n++) {
      const moved = addDays(start, n);
      assert.equal(isDateKey(moved), true, moved);
      assert.equal(diffDays(moved, start), n);
      assert.equal(addDays(moved, -n), start);
    }
  }
  assert.throws(() => addDays('2026-11-28', Number.NaN), RangeError);
  assert.throws(() => diffDays('2026-11-28', '2026-11-31'), RangeError);
});
check('the civil day at the DST switch itself and in zones with odd offsets', () => {
  // Europe/Warsaw skips 02:00–03:00 on 2026-03-29 and repeats it on 2026-10-25.
  assert.equal(dateKeyInZone('2026-03-29T00:59:59Z'), '2026-03-29'); // 01:59:59 CET
  assert.equal(dateKeyInZone('2026-03-29T01:00:00Z'), '2026-03-29'); // 03:00 CEST
  assert.equal(dateKeyInZone('2026-10-25T00:30:00Z'), '2026-10-25'); // 02:30 CEST
  assert.equal(dateKeyInZone('2026-10-25T01:30:00Z'), '2026-10-25'); // 02:30 CET, the same wall time again
  // America/New_York switches on 2026-03-08 and 2026-11-01.
  assert.equal(dateKeyInZone('2026-03-08T04:59:59Z', 'America/New_York'), '2026-03-07');
  assert.equal(dateKeyInZone('2026-03-08T05:00:00Z', 'America/New_York'), '2026-03-08');
  assert.equal(dateKeyInZone('2026-03-09T03:59:59Z', 'America/New_York'), '2026-03-08'); // a 23-hour day
  assert.equal(dateKeyInZone('2026-03-09T04:00:00Z', 'America/New_York'), '2026-03-09');
  assert.equal(dateKeyInZone('2026-11-02T04:59:59Z', 'America/New_York'), '2026-11-01'); // a 25-hour day
  assert.equal(dateKeyInZone('2026-11-02T05:00:00Z', 'America/New_York'), '2026-11-02');
  assert.equal(dateKeyInZone('2026-11-27T18:14:59Z', 'Asia/Kathmandu'), '2026-11-27'); // +05:45
  assert.equal(dateKeyInZone('2026-11-27T18:15:00Z', 'Asia/Kathmandu'), '2026-11-28');
  assert.equal(dateKeyInZone('2026-11-28T09:59:59Z', 'Pacific/Kiritimati'), '2026-11-28'); // +14:00
  assert.equal(dateKeyInZone('2026-11-28T10:00:00Z', 'Pacific/Kiritimati'), '2026-11-29');
  assert.equal(dateKeyInZone('2026-11-28T11:59:59Z', 'Etc/GMT+12'), '2026-11-27'); // −12:00
  // The civil date never depends on the machine's own zone: a date key in, the same key out at noon UTC.
  for (const key of ['2026-03-29', '2026-10-25', '2028-02-29']) assert.equal(dateKeyInZone(`${key}T12:00:00Z`, 'UTC'), key);
});
check('splitDateRange: no gaps, no overlaps, the last chunk ends at the exclusive end', () => {
  for (const from of ['2026-01-30', '2026-03-27', '2026-10-23', '2027-12-25', '2028-02-01']) {
    for (const length of [1, 2, 13, 14, 15, 28, 29, 89, 90, 91, 180, 181, 365, 366]) {
      for (const maxDays of [1, 2, 7, 14, 30, 90, 400]) {
        const toExclusive = addDays(from, length);
        const chunks = splitDateRange(from, toExclusive, maxDays);
        const label = `${from} + ${length} by ${maxDays}`;
        assert.equal(chunks.length, Math.ceil(length / maxDays), label);
        assert.equal(chunks[0].from, from, label);
        assert.equal(chunks[chunks.length - 1].toExclusive, toExclusive, label);
        chunks.forEach((chunk, index) => {
          const days = diffDays(chunk.toExclusive, chunk.from);
          assert.ok(days >= 1 && days <= maxDays, label);
          // Each chunk starts where the previous one ended; only the last may be short.
          if (index > 0) assert.equal(chunk.from, chunks[index - 1].toExclusive, label);
          if (index < chunks.length - 1) assert.equal(days, maxDays, label);
        });
      }
    }
  }
});
check('splitDateRange: limits that are not a usable number of days', () => {
  const whole = [{ from: '2026-11-01', toExclusive: '2026-11-28' }];
  assert.deepEqual(splitDateRange('2026-11-01', '2026-11-28', Infinity), whole); // "no limit" is one chunk, not 27
  assert.deepEqual(splitDateRange('2026-11-01', '2026-11-28', 27), whole);
  assert.deepEqual(splitDateRange('2026-11-01', '2026-11-28', 1000), whole);
  for (const bad of [0, -5, Number.NaN, -Infinity, 0.5]) {
    assert.equal(splitDateRange('2026-11-25', '2026-11-28', bad).length, 3, String(bad)); // one day at a time
  }
  assert.equal(splitDateRange('2026-11-25', '2026-11-28', 1.9).length, 3); // rounded down, never up
  assert.deepEqual(splitDateRange('2026-11-28', '2026-11-31', 14), []);
  assert.deepEqual(splitDateRange('2026-11-28', 'tomorrow', 14), []);
  // A step that would leave the calendar still ends at the bound.
  assert.deepEqual(splitDateRange('9999-12-01', '9999-12-31', 90), [{ from: '9999-12-01', toExclusive: '9999-12-31' }]);
});
check('parseInt64 and parseGoogleDuration: garbage is not a number, and a zero has no sign', () => {
  const garbage = [
    '12abc', 'abc12', '12 ', '12\n', '\t12', '+5', '5.', '.5', '-', '-.5', '1_000', '1,000', '1 000', '٣٤', '１２',
    '0b11', '0o7', '0x', 'Infinity', '-Infinity', '1e-3', '--5', '5-', '12.3.4', '1'.padEnd(400, '0'),
    new Date(0), () => 5, { valueOf: () => 5 }, new Number(5), new String('5'), Symbol('5'), false,
  ];
  for (const bad of garbage) assert.equal(parseInt64(bad), undefined, inspect(bad));
  assert.equal(parseInt64('007'), 7);
  assert.equal(parseInt64('12.50'), 12.5);
  assert.equal(parseInt64('-12.5'), -12.5);
  assert.equal(parseInt64(12.5), 12.5);
  assert.equal(parseInt64('9007199254740993'), 9007199254740992); // beyond 2^53: the nearest double
  for (const zero of ['-0', '-0.0', '-00', -0, 0, '0']) assert.ok(Object.is(parseInt64(zero), 0), inspect(zero));
  for (const zero of ['-0s', '-0.000s', '0s', '-.0s']) assert.ok(Object.is(parseGoogleDuration(zero), 0), zero);
  for (const bad of ['12s\n', ' 12s', '12S', '12ss', '+12s', '1_0s', '-s', '.s', 'NaNs', 'Infinitys', '1'.padEnd(400, '0') + 's']) {
    assert.equal(parseGoogleDuration(bad), undefined, inspect(bad));
  }
});

// ---------------------------------------------------------------------------
console.log('Resolution: daily metrics and body');
// ---------------------------------------------------------------------------

check('day totals: the largest single value wins, never a sum; Google on a tie', () => {
  const days = resolveDaily([
    { ...google, date: '2026-11-26', steps: 6200, activeKcal: 410 },
    { ...phone('device-a'), date: '2026-11-26', steps: 7400, activeKcal: 380 },
    { ...phone('device-b'), date: '2026-11-26', steps: 7100 },
    { ...phone('device-a'), date: '2026-11-25', steps: 8000 },
    { ...google, date: '2026-11-25', steps: 8000 },
  ]);
  assert.deepEqual(days, [
    { date: '2026-11-25', steps: { value: 8000, source: 'google-health' } },
    {
      date: '2026-11-26',
      steps: { value: 7400, source: 'health-connect' },
      activeKcal: { value: 410, source: 'google-health' },
    },
  ]);
});
check('a stored zero is a value; a field nobody has stays absent', () => {
  const [day] = resolveDaily([
    { ...google, date: '2026-11-27', steps: 0, activeMinutes: 0 },
    { ...phone(), date: '2026-11-27', distanceM: 0 },
  ]);
  assert.deepEqual(day, {
    date: '2026-11-27',
    steps: { value: 0, source: 'google-health' },
    distanceM: { value: 0, source: 'health-connect' },
    activeMinutes: { value: 0, source: 'google-health' },
  });
  assert.ok(!('totalKcal' in day) && !('restingHr' in day));
  // A zero does not beat a real count from the other source.
  const [mixed] = resolveDaily([
    { ...google, date: '2026-11-27', steps: 0 },
    { ...phone(), date: '2026-11-27', steps: 512 },
  ]);
  assert.deepEqual(mixed.steps, { value: 512, source: 'health-connect' });
  assert.deepEqual(resolveDaily([{ ...google, date: '2026-11-27' }]), []);
});
check('resting heart rate and HRV: Google first, else the newest upload', () => {
  const [day] = resolveDaily([
    { ...google, date: '2026-11-27', restingHr: 52, syncedAt: at('2026-11-27T06:00:00Z') },
    { ...phone('device-a'), date: '2026-11-27', restingHr: 61, hrvMs: 41, syncedAt: at('2026-11-27T07:00:00Z') },
    { ...phone('device-b'), date: '2026-11-27', restingHr: 48, hrvMs: 47, syncedAt: at('2026-11-27T09:00:00Z') },
  ]);
  assert.deepEqual(day.restingHr, { value: 52, source: 'google-health' }); // not the largest, not the newest
  assert.deepEqual(day.hrvMs, { value: 47, source: 'health-connect' });
});

const sample = (
  key: HealthRowKey,
  sourceId: string,
  kind: HealthBodySampleRow['kind'],
  iso: string,
  value: number
): HealthBodySampleRow => ({ ...key, sourceId, kind, at: at(iso), date: dateKeyInZone(iso), value });

check('body: latest reading of the day; Google before Health Connect; latest among phones', () => {
  const days = resolveBody([
    // Day one: two Google weigh-ins and a later one from a phone.
    sample(google, 'g-1', 'weight', '2026-11-26T06:00:00Z', 81.4),
    sample(google, 'g-2', 'weight', '2026-11-26T19:00:00Z', 82.0),
    sample(phone('device-a'), 'p-1', 'weight', '2026-11-26T20:00:00Z', 82.3),
    sample(phone('device-a'), 'p-2', 'body_fat', '2026-11-26T20:00:00Z', 18.2),
    // Day two: phones only.
    sample(phone('device-a'), 'p-3', 'weight', '2026-11-27T06:00:00Z', 81.0),
    sample(phone('device-b'), 'p-4', 'weight', '2026-11-27T07:00:00Z', 80.8),
  ]);
  assert.deepEqual(days, [
    {
      date: '2026-11-26',
      weight: { value: 82.0, source: 'google-health', at: '2026-11-26T19:00:00.000Z' },
      bodyFat: { value: 18.2, source: 'health-connect', at: '2026-11-26T20:00:00.000Z' },
    },
    { date: '2026-11-27', weight: { value: 80.8, source: 'health-connect', at: '2026-11-27T07:00:00.000Z' } },
  ]);
});

// ---------------------------------------------------------------------------
console.log('Resolution: sleep');
// ---------------------------------------------------------------------------

function sleep(
  key: HealthRowKey,
  sourceId: string,
  start: string,
  end: string,
  extra: Partial<HealthSleepRow> = {}
): HealthSleepRow {
  const startAt = at(start);
  const endAt = at(end);
  return {
    ...key,
    sourceId,
    startAt,
    endAt,
    date: dateKeyInZone(endAt),
    kind: 'classic',
    minutesAsleep: Math.round((endAt.getTime() - startAt.getTime()) / MINUTE_MS),
    ...extra,
  };
}

check('two copies of one night are one sleep; Google wins over a newer phone copy', () => {
  const result = resolveSleep([
    sleep(phone(), 'p-night', '2026-11-26T22:00:00Z', '2026-11-27T06:00:00Z', {
      kind: 'stages',
      sourceUpdatedAt: at('2026-11-27T09:00:00Z'),
    }),
    sleep(google, 'g-night', '2026-11-26T22:10:00Z', '2026-11-27T05:50:00Z', {
      isMainSleep: true,
      stageMinutes: { light: 250, deep: 90, rem: 80, awake: 40 },
      minutesInBed: 460,
      sourceUpdatedAt: at('2026-11-27T06:30:00Z'),
    }),
  ]);
  assert.deepEqual(result, [
    {
      id: 'google-health:g-night',
      date: '2026-11-27',
      startAt: '2026-11-26T22:10:00.000Z',
      endAt: '2026-11-27T05:50:00.000Z',
      isMainSleep: true,
      kind: 'classic',
      minutesAsleep: 460,
      minutesInBed: 460,
      stageMinutes: { awake: 40, light: 250, deep: 90, rem: 80 },
      source: 'google-health',
    },
  ]);
});
check('same sleep needs an overlap of at least 50% of the shorter session', () => {
  // 30 of 60 minutes: exactly half.
  assert.equal(
    resolveSleep([
      sleep(phone(), 'nap-x', '2026-11-27T13:00:00Z', '2026-11-27T14:00:00Z'),
      sleep(phone(), 'nap-y', '2026-11-27T13:30:00Z', '2026-11-27T15:30:00Z'),
    ]).length,
    1
  );
  // 29 of 60 minutes: two sleeps.
  assert.equal(
    resolveSleep([
      sleep(phone(), 'nap-x', '2026-11-27T13:00:00Z', '2026-11-27T14:00:00Z'),
      sleep(phone(), 'nap-y', '2026-11-27T13:31:00Z', '2026-11-27T15:00:00Z'),
    ]).length,
    2
  );
});
check('clusters are transitive', () => {
  const result = resolveSleep([
    sleep(phone(), 'a', '2026-11-26T21:00:00Z', '2026-11-27T01:00:00Z'),
    sleep(phone(), 'b', '2026-11-26T23:00:00Z', '2026-11-27T03:00:00Z'),
    sleep(phone(), 'c', '2026-11-27T01:00:00Z', '2026-11-27T05:00:00Z'), // overlaps b, not a
  ]);
  assert.equal(result.length, 1);
});
check('winner order: Google, phases, newer edit, longer, smaller id', () => {
  const night = ['2026-11-26T22:00:00Z', '2026-11-27T06:00:00Z'] as const;
  const winner = (...rows: HealthSleepRow[]) => {
    const forwards = resolveSleep(rows);
    const backwards = resolveSleep([...rows].reverse());
    assert.equal(forwards.length, 1);
    assert.deepEqual(forwards, backwards); // input order must not matter
    return forwards[0].id;
  };
  const older = at('2026-11-27T07:00:00Z');
  const newer = at('2026-11-27T12:00:00Z');
  assert.equal(
    winner(
      sleep(google, 'g', ...night, { kind: 'classic', sourceUpdatedAt: older }),
      sleep(phone(), 'p', ...night, { kind: 'stages', sourceUpdatedAt: newer })
    ),
    'google-health:g'
  );
  assert.equal(
    winner(
      sleep(phone('device-a'), 'staged', ...night, { kind: 'stages', sourceUpdatedAt: older }),
      sleep(phone('device-b'), 'plain', ...night, { kind: 'classic', sourceUpdatedAt: newer })
    ),
    'health-connect:staged'
  );
  assert.equal(
    winner(
      sleep(phone(), 'old-long', ...night, { minutesAsleep: 470, sourceUpdatedAt: older }),
      sleep(phone(), 'new-short', ...night, { minutesAsleep: 430, sourceUpdatedAt: newer })
    ),
    'health-connect:new-short'
  );
  assert.equal(
    winner(
      sleep(phone(), 'short', ...night, { minutesAsleep: 430, sourceUpdatedAt: older }),
      sleep(phone(), 'long', ...night, { minutesAsleep: 470, sourceUpdatedAt: older })
    ),
    'health-connect:long'
  );
  assert.equal(winner(sleep(phone(), 'b', ...night), sleep(phone(), 'a', ...night)), 'health-connect:a');
});
check('main sleep: the source flag when given, else the longest sleep of the date; ordered by wake-up', () => {
  const result = resolveSleep([
    sleep(phone(), 'nap', '2026-11-27T13:00:00Z', '2026-11-27T13:40:00Z'),
    sleep(phone(), 'night', '2026-11-26T22:00:00Z', '2026-11-27T05:00:00Z'),
    sleep(google, 'g-night', '2026-11-27T22:00:00Z', '2026-11-28T05:00:00Z', { isMainSleep: true }),
    sleep(phone(), 'next-nap', '2026-11-28T12:00:00Z', '2026-11-28T12:30:00Z'),
    sleep(google, 'g-nap', '2026-11-28T15:00:00Z', '2026-11-28T15:20:00Z', { isMainSleep: false }),
  ]);
  assert.deepEqual(
    result.map(s => [s.id, s.date, s.isMainSleep]),
    [
      ['health-connect:night', '2026-11-27', true],
      ['health-connect:nap', '2026-11-27', false],
      ['google-health:g-night', '2026-11-28', true],
      ['health-connect:next-nap', '2026-11-28', false], // Google already named the main sleep of that date
      ['google-health:g-nap', '2026-11-28', false],
    ]
  );
});

// ---------------------------------------------------------------------------
console.log('Resolution: workouts');
// ---------------------------------------------------------------------------

function workout(
  key: HealthRowKey,
  sourceId: string,
  start: string,
  end: string,
  extra: Partial<HealthWorkoutRow> = {}
): HealthWorkoutRow {
  const startAt = at(start);
  const endAt = at(end);
  return {
    ...key,
    sourceId,
    activityType: 'run',
    startAt,
    endAt,
    date: dateKeyInZone(startAt),
    durationS: Math.round((endAt.getTime() - startAt.getTime()) / 1000),
    ...extra,
  };
}

check('in-app run: `date` is the save moment, so the run started at date − duration', () => {
  const run = appRunInterval({ date: '2026-11-27T07:46:00Z', durationMin: 45, distanceKm: 8.02 });
  assert.equal(run.source, 'app');
  assert.equal(run.startAt.toISOString(), '2026-11-27T07:01:00.000Z');
  assert.equal(run.endAt.toISOString(), '2026-11-27T07:46:00.000Z');
  assert.equal(run.distanceM, 8020);
  const noDuration = appRunInterval({ date: at('2026-11-27T07:46:00Z') });
  assert.equal(noDuration.startAt.getTime(), noDuration.endAt.getTime());
  assert.ok(!('distanceM' in noDuration));
});
check('watch session 07:00–07:45 and the in-app run saved at 07:46 (45 min) are one workout', () => {
  const watch = workout(google, 'g-run', '2026-11-27T07:00:00Z', '2026-11-27T07:45:00Z', { distanceM: 8000 });
  const run = appRunInterval({ date: '2026-11-27T07:46:00Z', durationMin: 45, distanceKm: 8.02 });
  assert.equal(isSameWorkout(watch, run), true);
  assert.equal(isSameWorkout(run, watch), true);
  assert.deepEqual(resolveWorkouts([watch], [run]), []);
  // Read as a START time, the saved date would be 46 minutes late and would not match.
  assert.equal(isSameWorkout(watch, { startAt: at('2026-11-27T07:46:00Z'), endAt: at('2026-11-27T08:31:00Z') }), false);
});
check('a run across midnight still matches: intervals are compared, not days', () => {
  const watch = workout(google, 'g-late', '2026-11-27T22:40:00Z', '2026-11-27T23:25:00Z', { distanceM: 7600 });
  const run = appRunInterval({ date: '2026-11-27T23:26:00Z', durationMin: 45, distanceKm: 7.7 });
  assert.equal(watch.date, '2026-11-27'); // 23:40 in Warsaw
  assert.equal(dateKeyInZone(run.endAt), '2026-11-28'); // saved at 00:26
  assert.equal(isSameWorkout(watch, run), true);
  assert.deepEqual(resolveWorkouts([watch], [run]), []);
});
check('a Google and a Health Connect copy of one run collapse to the Google one', () => {
  const result = resolveWorkouts([
    workout(phone(), 'p-run', '2026-11-27T17:00:30Z', '2026-11-27T17:40:10Z', {
      distanceM: 5050,
      sourceUpdatedAt: at('2026-11-27T19:00:00Z'),
    }),
    workout(google, 'g-run', '2026-11-27T17:00:00Z', '2026-11-27T17:40:00Z', {
      distanceM: 5020,
      kcal: 402,
      avgHr: 151,
      title: 'Evening run',
    }),
  ]);
  assert.deepEqual(result, [
    {
      id: 'google-health:g-run',
      date: '2026-11-27',
      startAt: '2026-11-27T17:00:00.000Z',
      endAt: '2026-11-27T17:40:00.000Z',
      activityType: 'run',
      title: 'Evening run',
      durationS: 2400,
      distanceM: 5020,
      kcal: 402,
      avgHr: 151,
      source: 'google-health',
    },
  ]);
});
check('duplicates inside one source collapse: newer edit, then longer, then smaller id', () => {
  const span = ['2026-11-27T17:00:00Z', '2026-11-27T17:40:00Z'] as const;
  const ids = (...rows: HealthWorkoutRow[]) => resolveWorkouts(rows).map(w => w.id);
  assert.deepEqual(
    ids(
      workout(google, 'old', ...span, { sourceUpdatedAt: at('2026-11-27T18:00:00Z') }),
      workout(google, 'new', ...span, { sourceUpdatedAt: at('2026-11-27T20:00:00Z'), durationS: 2000 })
    ),
    ['google-health:new']
  );
  assert.deepEqual(ids(workout(google, 'short', ...span, { durationS: 2000 }), workout(google, 'long', ...span)), [
    'google-health:long',
  ]);
  assert.deepEqual(ids(workout(google, 'b', ...span), workout(google, 'a', ...span)), ['google-health:a']);
});
check('two different runs on one day stay two, newest first', () => {
  const result = resolveWorkouts([
    workout(google, 'morning', '2026-11-27T06:00:00Z', '2026-11-27T06:40:00Z', { distanceM: 5000 }),
    workout(google, 'evening', '2026-11-27T17:00:00Z', '2026-11-27T17:50:00Z', { distanceM: 8000 }),
  ]);
  assert.deepEqual(result.map(w => w.id), ['google-health:evening', 'google-health:morning']);
});
check('close starts with very different distances are different workouts', () => {
  const walk = workout(google, 'walk', '2026-11-27T06:00:00Z', '2026-11-27T06:10:00Z', { distanceM: 900, activityType: 'walk' });
  const run = workout(google, 'run', '2026-11-27T06:12:00Z', '2026-11-27T06:50:00Z', { distanceM: 7000 });
  assert.equal(isSameWorkout(walk, run), false);
  assert.equal(resolveWorkouts([walk, run]).length, 2);
  // Tolerance is max(500 m, 15 % of the larger distance).
  const span = { startAt: at('2026-11-27T06:00:00Z'), endAt: at('2026-11-27T07:00:00Z') };
  assert.equal(isSameWorkout({ ...span, distanceM: 2000 }, { ...span, distanceM: 2500 }), true);
  assert.equal(isSameWorkout({ ...span, distanceM: 2000 }, { ...span, distanceM: 2501 }), false);
  assert.equal(isSameWorkout({ ...span, distanceM: 20_000 }, { ...span, distanceM: 17_000 }), true);
  assert.equal(isSameWorkout({ ...span, distanceM: 20_000 }, { ...span, distanceM: 16_999 }), false);
});
check('a health run without distance is matched by overlap alone', () => {
  // Starts 30 minutes apart, but 30 of the shorter 40 minutes overlap.
  const watch = workout(phone(), 'p-run', '2026-11-27T06:30:00Z', '2026-11-27T07:10:00Z');
  const strava = stravaRunInterval({ date: '2026-11-27T06:00:00Z', elapsedTimeS: 3600, movingTimeS: 3400, distanceM: 10_000 });
  assert.equal(strava.source, 'strava');
  assert.equal(strava.endAt.toISOString(), '2026-11-27T07:00:00.000Z');
  assert.equal(isSameWorkout(watch, strava), true);
  assert.deepEqual(resolveWorkouts([watch], [strava]), []);
  // 19 of 40 minutes is not enough.
  const later = workout(phone(), 'p-later', '2026-11-27T06:41:00Z', '2026-11-27T07:21:00Z');
  assert.equal(isSameWorkout(later, strava), false);
  assert.equal(stravaRunInterval({ date: '2026-11-27T06:00:00Z', movingTimeS: 600 }).endAt.toISOString(), '2026-11-27T06:10:00.000Z');
});
check('an external run only hides its own copy, and hides the whole cluster', () => {
  const strength = workout(google, 'g-gym', '2026-11-27T16:00:00Z', '2026-11-27T17:00:00Z', { activityType: 'strength' });
  const copies = [
    workout(google, 'g-run', '2026-11-27T06:00:00Z', '2026-11-27T06:45:00Z', { distanceM: 8000 }),
    workout(phone(), 'p-run', '2026-11-27T06:00:20Z', '2026-11-27T06:45:10Z', { distanceM: 8040 }),
  ];
  const run = appRunInterval({ date: '2026-11-27T06:46:00Z', durationMin: 45, distanceKm: 8 });
  assert.deepEqual(resolveWorkouts([...copies, strength], [run]).map(w => w.id), ['google-health:g-gym']);
  assert.equal(resolveWorkouts([...copies, strength]).length, 2);
});
check('workout clusters are transitive, and one external copy hides the whole cluster', () => {
  // a–b and b–c start within 20 minutes of each other; a–c neither do nor overlap.
  const a = workout(google, 'a', '2026-11-27T10:00:00Z', '2026-11-27T10:25:00Z');
  const b = workout(phone('device-a'), 'b', '2026-11-27T10:15:00Z', '2026-11-27T10:40:00Z');
  const c = workout(phone('device-b'), 'c', '2026-11-27T10:30:00Z', '2026-11-27T10:55:00Z');
  assert.deepEqual([isSameWorkout(a, b), isSameWorkout(b, c), isSameWorkout(a, c)], [true, true, false]);
  for (const rows of [[a, b, c], [c, b, a], [b, c, a], [c, a, b]]) {
    assert.deepEqual(resolveWorkouts(rows).map(w => w.id), ['google-health:a']);
  }
  // A Strava run that is a copy of c, and not of a.
  const run = stravaRunInterval({ date: '2026-11-27T10:32:00Z', elapsedTimeS: 1500 });
  assert.deepEqual([isSameWorkout(run, c), isSameWorkout(run, a)], [true, false]);
  assert.deepEqual(resolveWorkouts([a, b, c], [run]), []);
  // An unrelated workout later that day is not pulled in.
  const evening = workout(google, 'evening', '2026-11-27T18:00:00Z', '2026-11-27T18:30:00Z');
  assert.deepEqual(resolveWorkouts([evening, a, b, c], [run]).map(w => w.id), ['google-health:evening']);
});
check('back-to-back sessions stay two workouts, and a run never hides a strength session', () => {
  // A ten-minute warm-up run, then strength right after: the starts are close, the two do not overlap.
  const warmUp = workout(google, 'warm-up', '2026-11-27T17:00:00Z', '2026-11-27T17:10:00Z', { distanceM: 1500 });
  const strength = workout(google, 'strength', '2026-11-27T17:10:00Z', '2026-11-27T17:55:00Z', { activityType: 'strength' });
  assert.equal(isSameWorkout(warmUp, strength), false);
  assert.deepEqual(resolveWorkouts([warmUp, strength]).map(w => w.id).sort(), ['google-health:strength', 'google-health:warm-up']);
  // The warm-up was also tracked in the app: only its copy disappears.
  const appWarmUp = appRunInterval({ date: '2026-11-27T17:10:30Z', durationMin: 10, distanceKm: 1.5 });
  assert.deepEqual(resolveWorkouts([warmUp, strength], [appWarmUp]).map(w => w.id), ['google-health:strength']);
  // A run that overlaps a swim recorded on the same watch does not stand in for the swim.
  const swim = workout(google, 'swim', '2026-11-27T06:00:00Z', '2026-11-27T06:40:00Z', { activityType: 'swim' });
  const longRun = stravaRunInterval({ date: '2026-11-27T06:05:00Z', elapsedTimeS: 2400 });
  assert.deepEqual(resolveWorkouts([swim], [longRun]).map(w => w.id), ['google-health:swim']);
});
check('distance only vetoes when both sides measured one', () => {
  const span = { startAt: at('2026-11-27T06:00:00Z'), endAt: at('2026-11-27T07:00:00Z') };
  assert.equal(isSameWorkout({ ...span, distanceM: 10_000 }, { ...span }), true);
  assert.equal(isSameWorkout({ ...span, distanceM: 10_000 }, { ...span, distanceM: 0 }), true); // 0 = not measured
  assert.equal(isSameWorkout({ ...span, distanceM: 0 }, { ...span, distanceM: 0 }), true);
  assert.equal(isSameWorkout({ ...span, distanceM: 10_000 }, { ...span, distanceM: Number.NaN }), true);
  assert.equal(isSameWorkout({ ...span, distanceM: 10_000 }, { ...span, distanceM: -3 }), true);
  assert.equal(isSameWorkout({ ...span, distanceM: 10_000 }, { ...span, distanceM: 5_000 }), false);
  // An in-app run saved without a distance still hides its watch copy.
  const watch = workout(google, 'g-run', '2026-11-27T07:00:00Z', '2026-11-27T07:45:00Z', { distanceM: 8000 });
  const run = appRunInterval({ date: '2026-11-27T07:46:00Z', durationMin: 45, distanceKm: 0 });
  assert.ok(!('distanceM' in run));
  assert.deepEqual(resolveWorkouts([watch], [run]), []);
});
check('a workout without a length is matched by its start, or by its own duration when the end is missing', () => {
  const run = stravaRunInterval({ date: '2026-11-27T10:00:00Z', elapsedTimeS: 7200, distanceM: 20_000 });
  const point = (id: string, start: string, extra: Partial<HealthWorkoutRow> = {}) => workout(google, id, start, start, extra);
  assert.equal(point('p', '2026-11-27T10:15:00Z').durationS, 0);
  // Starts within 20 minutes of the run.
  assert.deepEqual(resolveWorkouts([point('near', '2026-11-27T10:15:00Z')], [run]), []);
  // 45 minutes in and no length at all: nothing says it is the same workout.
  assert.deepEqual(resolveWorkouts([point('late', '2026-11-27T10:45:00Z')], [run]).map(w => w.id), ['google-health:late']);
  // The same row with a known duration lies inside the run.
  assert.deepEqual(resolveWorkouts([point('timed', '2026-11-27T10:45:00Z', { durationS: 1800 })], [run]), []);
  // Zeros survive as zeros and nothing turns into NaN.
  assert.deepEqual(resolveWorkouts([point('zero', '2026-11-27T15:00:00Z', { distanceM: 0, steps: 0, kcal: 0 })]), [
    {
      id: 'google-health:zero',
      date: '2026-11-27',
      startAt: '2026-11-27T15:00:00.000Z',
      endAt: '2026-11-27T15:00:00.000Z',
      activityType: 'run',
      durationS: 0,
      distanceM: 0,
      kcal: 0,
      steps: 0,
      source: 'google-health',
    },
  ]);
  // An end before the start is no length, not a negative one.
  const backwards = workout(google, 'backwards', '2026-11-27T10:15:00Z', '2026-11-27T09:00:00Z', { durationS: 0 });
  assert.deepEqual(resolveWorkouts([backwards], [run]), []);
  assert.equal(isSameWorkout(backwards, { startAt: at('2026-11-27T09:20:00Z'), endAt: at('2026-11-27T10:00:00Z') }), false);
  // Two zero-length rows at one instant are one workout; rows without a usable date are left out.
  assert.equal(resolveWorkouts([point('x', '2026-11-27T15:00:00Z'), point('y', '2026-11-27T15:00:00Z')]).length, 1);
  assert.deepEqual(resolveWorkouts([{ ...point('bad', '2026-11-27T15:00:00Z'), startAt: new Date(Number.NaN) }]), []);
});
check('sleep: a zero stage total is kept, an empty stage object is left out', () => {
  const night = ['2026-11-26T22:00:00Z', '2026-11-27T06:00:00Z'] as const;
  const [zero] = resolveSleep([sleep(google, 'z', ...night, { stageMinutes: { light: 400, awake: 0 }, minutesAwake: 0 })]);
  assert.deepEqual(zero.stageMinutes, { light: 400, awake: 0 });
  assert.equal(zero.minutesAwake, 0);
  const [none] = resolveSleep([sleep(google, 'n', ...night, { stageMinutes: {} })]);
  assert.ok(!('stageMinutes' in none) && !('minutesAwake' in none));
  const [holes] = resolveSleep([sleep(google, 'h', ...night, { stageMinutes: { deep: undefined } })]);
  assert.ok(!('stageMinutes' in holes));
});
check('resolution does not depend on the order the rows were read in', () => {
  const random = seededRandom(20261128);
  const keys = [google, phone('device-a'), phone('device-b')];
  const hour = (n: number) => new Date(at('2026-11-26T00:00:00Z').getTime() + n * 3_600_000);
  const maybe = <T>(value: T): T | undefined => (random() < 0.5 ? value : undefined);

  for (let round = 0; round < 80; round++) {
    const daily: HealthDailyRow[] = [];
    const body: HealthBodySampleRow[] = [];
    const sleeps: HealthSleepRow[] = [];
    const workouts: HealthWorkoutRow[] = [];
    for (const key of keys) {
      for (const date of ['2026-11-26', '2026-11-27']) {
        if (random() < 0.2) continue;
        const row: HealthDailyRow = { ...key, date, syncedAt: maybe(hour(Math.floor(random() * 3))) };
        // Few distinct values, zeros included, so that ties are common.
        for (const field of DAILY_FIELDS) if (random() < 0.6) row[field] = Math.floor(random() * 3) * 50;
        daily.push(row);
      }
      // The same ids on every source and device: ties down to the device key.
      for (const sourceId of ['r-1', 'r-2']) {
        const start = hour(Math.floor(random() * 4) * 6);
        if (random() < 0.7) {
          body.push({ ...key, sourceId, kind: pick(random, ['weight', 'body_fat'] as const), at: start, date: dateKeyInZone(start), value: 60 + Math.floor(random() * 3) });
        }
        if (random() < 0.7) {
          const end = new Date(start.getTime() + pick(random, [0, 1, 4, 8]) * 3_600_000);
          sleeps.push({
            ...key,
            sourceId,
            startAt: start,
            endAt: end,
            date: dateKeyInZone(end),
            kind: pick(random, ['stages', 'classic', 'unknown'] as const),
            minutesAsleep: pick(random, [0, 240, 480]),
            isMainSleep: pick(random, [undefined, true, false]),
            sourceUpdatedAt: maybe(hour(30 + Math.floor(random() * 2))),
          });
        }
        if (random() < 0.7) {
          const length = pick(random, [0, 600, 1800, 5400]);
          workouts.push({
            ...key,
            sourceId,
            activityType: 'run',
            startAt: start,
            endAt: new Date(start.getTime() + length * 1000),
            date: dateKeyInZone(start),
            durationS: pick(random, [0, length]),
            distanceM: pick(random, [undefined, 0, 5000, 9000]),
            sourceUpdatedAt: maybe(hour(30 + Math.floor(random() * 2))),
          });
        }
      }
    }
    const external = [
      appRunInterval({ date: hour(6 + Math.floor(random() * 3)), durationMin: 30, distanceKm: 5 }),
      stravaRunInterval({ date: hour(12), elapsedTimeS: 5400 }),
    ];
    for (let i = 0; i < 4; i++) {
      assert.deepEqual(resolveDaily(shuffled(random, daily)), resolveDaily(daily), `daily, round ${round}`);
      assert.deepEqual(resolveBody(shuffled(random, body)), resolveBody(body), `body, round ${round}`);
      assert.deepEqual(resolveSleep(shuffled(random, sleeps)), resolveSleep(sleeps), `sleep, round ${round}`);
      assert.deepEqual(
        resolveWorkouts(shuffled(random, workouts), shuffled(random, external)),
        resolveWorkouts(workouts, external),
        `workouts, round ${round}`
      );
    }
  }
});

// ---------------------------------------------------------------------------
console.log('Write planning: daily rows');
// ---------------------------------------------------------------------------

/** What `store.ts` would do with a plan, in memory. */
function applyDailyPlan(existing: HealthDailyRow[], plan: DailyWritePlan, key: HealthRowKey): HealthDailyRow[] {
  const rows = new Map(existing.map(row => [row.date, { ...row }]));
  for (const upsert of plan.upserts) {
    const row: HealthDailyRow = rows.get(upsert.date) ?? { ...key, date: upsert.date };
    Object.assign(row, upsert.set);
    for (const field of upsert.unset) delete row[field];
    rows.set(upsert.date, row);
  }
  for (const date of plan.deletes) rows.delete(date);
  return [...rows.values()];
}

const storedDays: HealthDailyRow[] = [
  { ...google, date: '2026-11-20', steps: 5000 }, // outside the fetched range
  { ...google, date: '2026-11-25', restingHr: 52 }, // no steps at all
  { ...google, date: '2026-11-26', steps: 4000, restingHr: 50 },
  { ...google, date: '2026-11-27', steps: 100 }, // steps only
  { ...google, date: '2026-11-28', steps: 3000 },
];
const stepsResult: DailyFieldResult = {
  field: 'steps',
  values: { '2026-11-28': 3000 },
  scope: { from: '2026-11-25', toExclusive: '2026-11-29' },
};

check('a steps result that names no date prunes only steps: nothing is deleted', () => {
  const stored = storedDays.filter(row => row.date === '2026-11-25' || row.date === '2026-11-26');
  const plan = planDailyWrite(stored, [{ ...stepsResult, values: {} }]);
  // 11-26 loses its steps and keeps its resting heart rate; 11-25 (resting heart rate only) is not even written.
  assert.deepEqual(plan, { upserts: [{ date: '2026-11-26', set: {}, unset: ['steps'] }], deletes: [], changed: 1 });
  assert.deepEqual(applyDailyPlan(stored, plan, google), [
    { ...google, date: '2026-11-25', restingHr: 52 },
    { ...google, date: '2026-11-26', restingHr: 50 },
  ]);
});
check('a row left without any value is deleted, not kept empty', () => {
  const plan = planDailyWrite(storedDays, [stepsResult]);
  assert.deepEqual(plan, {
    upserts: [{ date: '2026-11-26', set: {}, unset: ['steps'] }],
    deletes: ['2026-11-27'], // had nothing but steps
    changed: 2,
  });
  const after = applyDailyPlan(storedDays, plan, google);
  assert.deepEqual(
    after.map(row => [row.date, row.steps, row.restingHr]),
    [
      ['2026-11-20', 5000, undefined],
      ['2026-11-25', undefined, 52],
      ['2026-11-26', undefined, 50],
      ['2026-11-28', 3000, undefined],
    ]
  );
});
check('a date outside the scope is untouched, however stale it is', () => {
  const plan = planDailyWrite(storedDays, [{ ...stepsResult, scope: { from: '2026-11-28', toExclusive: '2026-11-29' } }]);
  assert.deepEqual(plan, { upserts: [], deletes: [], changed: 0 });
});
check('new, changed and zero values are written; equal ones are not', () => {
  const plan = planDailyWrite(storedDays, [
    {
      field: 'steps',
      values: { '2026-11-25': 0, '2026-11-26': 4000, '2026-11-27': 150, '2026-11-28': 3000, '2026-11-29': 12 },
      scope: { from: '2026-11-25', toExclusive: '2026-11-30' },
    },
  ]);
  assert.deepEqual(plan, {
    upserts: [
      { date: '2026-11-25', set: { steps: 0 }, unset: [] },
      { date: '2026-11-27', set: { steps: 150 }, unset: [] },
      { date: '2026-11-29', set: { steps: 12 }, unset: [] },
    ],
    deletes: [],
    changed: 3,
  });
  // A stored zero equals an incoming zero.
  assert.equal(planDailyWrite([{ ...google, date: '2026-11-25', steps: 0 }], [{ ...stepsResult, values: { '2026-11-25': 0 } }]).changed, 0);
});
check('open-ended scope (date >= D) and several fields in one plan', () => {
  const plan = planDailyWrite(storedDays, [
    stepsResult,
    { field: 'restingHr', values: { '2026-11-26': 51 }, scope: { from: '2026-11-25' } },
    { field: 'hrvMs', values: {}, scope: { from: '2026-11-25' } },
  ]);
  assert.deepEqual(plan, {
    upserts: [{ date: '2026-11-26', set: { restingHr: 51 }, unset: ['steps'] }],
    deletes: ['2026-11-25', '2026-11-27'],
    changed: 3,
  });
});
check('a result without a prune scope only adds; two chunks of one field do not prune each other', () => {
  const noPrune = planDailyWrite(storedDays, [{ field: 'steps', values: { '2026-11-27': 100, '2026-11-29': 40 }, scope: NO_PRUNE_SCOPE }]);
  assert.deepEqual(noPrune, { upserts: [{ date: '2026-11-29', set: { steps: 40 }, unset: [] }], deletes: [], changed: 1 });
  const chunked = planDailyWrite(storedDays, [
    { field: 'steps', values: { '2026-11-26': 4000 }, scope: { from: '2026-11-25', toExclusive: '2026-11-27' } },
    { field: 'steps', values: { '2026-11-27': 100, '2026-11-28': 3000 }, scope: { from: '2026-11-25', toExclusive: '2026-11-29' } },
  ]);
  assert.equal(chunked.changed, 0);
});
check('planning the same input twice changes nothing the second time', () => {
  const results: DailyFieldResult[] = [
    { field: 'steps', values: { '2026-11-26': 4100, '2026-11-28': 0, '2026-11-29': 900 }, scope: { from: '2026-11-25', toExclusive: '2026-11-30' } },
    { field: 'totalKcal', values: { '2026-11-28': 2210.5 }, scope: { from: '2026-11-25', toExclusive: '2026-11-30' } },
    { field: 'restingHr', values: { '2026-11-26': 50 }, scope: { from: '2026-11-25' } },
  ];
  const first = planDailyWrite(storedDays, results);
  assert.ok(first.changed > 0);
  const after = applyDailyPlan(storedDays, first, google);
  assert.deepEqual(planDailyWrite(after, results), { upserts: [], deletes: [], changed: 0 });
});
check('an empty result with a scope unsets that field inside the scope, and nothing else', () => {
  const stored: HealthDailyRow[] = [
    { ...google, date: '2026-11-19', steps: 1, restingHr: 50 }, // the day before the scope
    { ...google, date: '2026-11-20', steps: 2, restingHr: 51, distanceM: 0 }, // its first day
    { ...google, date: '2026-11-21', steps: 0 }, // a zero is a value too
    { ...google, date: '2026-11-22', restingHr: 52 }, // no steps to lose
    { ...google, date: '2026-11-23', steps: 3, totalKcal: 2000 }, // its last day
    { ...google, date: '2026-11-24', steps: 4 }, // the exclusive end itself
    { ...google, date: '2027-01-01', steps: 5 }, // far past it
  ];
  const closed = planDailyWrite(stored, [{ field: 'steps', values: {}, scope: { from: '2026-11-20', toExclusive: '2026-11-24' } }]);
  assert.deepEqual(closed, {
    upserts: [
      { date: '2026-11-20', set: {}, unset: ['steps'] },
      { date: '2026-11-23', set: {}, unset: ['steps'] },
    ],
    deletes: ['2026-11-21'],
    changed: 3,
  });
  assert.deepEqual(applyDailyPlan(stored, closed, google), [
    { ...google, date: '2026-11-19', steps: 1, restingHr: 50 },
    { ...google, date: '2026-11-20', restingHr: 51, distanceM: 0 },
    { ...google, date: '2026-11-22', restingHr: 52 },
    { ...google, date: '2026-11-23', totalKcal: 2000 },
    { ...google, date: '2026-11-24', steps: 4 },
    { ...google, date: '2027-01-01', steps: 5 },
  ]);
  // Open-ended (`date >= D`): everything from D on, however far, and nothing before.
  const openEnded = planDailyWrite(stored, [{ field: 'steps', values: {}, scope: { from: '2026-11-23' } }]);
  assert.deepEqual(openEnded, {
    upserts: [{ date: '2026-11-23', set: {}, unset: ['steps'] }],
    deletes: ['2026-11-24', '2027-01-01'],
    changed: 3,
  });
  // Another field's scope never reaches the steps.
  const other = planDailyWrite(stored, [{ field: 'hrvMs', values: {}, scope: { from: '2026-11-01' } }]);
  assert.deepEqual(other, { upserts: [], deletes: [], changed: 0 });
  // No results at all: nothing to do.
  assert.deepEqual(planDailyWrite(stored, []), { upserts: [], deletes: [], changed: 0 });
});
check('a scope that is not made of date keys, or runs backwards, prunes nothing', () => {
  const scopes = [
    { from: '' },
    { from: '2026-1-5' }, // sorts before every real date key
    { from: '2026-11-31' },
    { from: undefined },
    {},
    { from: '2026-11-20', toExclusive: '' },
    { from: '2026-11-20', toExclusive: 'tomorrow' },
    { from: '2026-11-29', toExclusive: '2026-11-20' },
    NO_PRUNE_SCOPE,
  ];
  for (const scope of scopes) {
    const plan = planDailyWrite(storedDays, [{ field: 'steps', values: { '2026-11-29': 7 }, scope: scope as DailyFieldResult['scope'] }]);
    // The value the source did return is still written.
    assert.deepEqual(plan, { upserts: [{ date: '2026-11-29', set: { steps: 7 }, unset: [] }], deletes: [], changed: 1 }, inspect(scope));
  }
});
check('a stored row without any value is swept inside a scope and left alone outside', () => {
  const stored: HealthDailyRow[] = [
    { ...google, date: '2026-11-20' },
    { ...google, date: '2026-11-26' },
    { ...google, date: '2026-11-27' },
  ];
  const results: DailyFieldResult[] = [{ field: 'steps', values: { '2026-11-27': 9 }, scope: { from: '2026-11-25', toExclusive: '2026-11-29' } }];
  const plan = planDailyWrite(stored, results);
  assert.deepEqual(plan, { upserts: [{ date: '2026-11-27', set: { steps: 9 }, unset: [] }], deletes: ['2026-11-26'], changed: 2 });
  assert.equal(planDailyWrite(applyDailyPlan(stored, plan, google), results).changed, 0);
  assert.equal(planDailyWrite(stored, [{ field: 'steps', values: {}, scope: NO_PRUNE_SCOPE }]).changed, 0);
});
check('values that are not numbers and dates that are not dates are skipped; a zero has no sign', () => {
  // `__proto__` as an own key, the way JSON.parse makes it.
  const values: Record<string, number> = JSON.parse('{"__proto__":5,"constructor":5,"2026-02-30":5,"2026-11-25":-0,"2026-11-29":-0}');
  values['2026-11-26'] = Number.NaN;
  values['2026-11-27'] = Infinity;
  values['2026-11-28'] = '5' as unknown as number;
  const plan = planDailyWrite([{ ...google, date: '2026-11-25', steps: 0 }], [{ field: 'steps', values, scope: NO_PRUNE_SCOPE }]);
  assert.deepEqual(plan.upserts.map(upsert => upsert.date), ['2026-11-29']); // −0 equals the stored 0
  assert.ok(Object.is(plan.upserts[0].set.steps, 0));
  assert.deepEqual([plan.deletes, plan.changed], [[], 1]);
  assert.equal(({} as Record<string, unknown>).steps, undefined);
});
check('daily planner, random inputs: a prune never leaves its own field and scope, and the plan settles', () => {
  const random = seededRandom(42);
  const dates = Array.from({ length: 12 }, (_, i) => addDays('2026-11-18', i));
  const inScope = (date: string, scope: DailyFieldResult['scope']) =>
    date >= scope.from && (scope.toExclusive === undefined || date < scope.toExclusive);
  const has = (row: HealthDailyRow | undefined, field: DailyField) => typeof row?.[field] === 'number';
  let pruned = 0;

  for (let round = 0; round < 400; round++) {
    const existing: HealthDailyRow[] = [];
    for (const date of dates) {
      if (random() < 0.3) continue;
      const row: HealthDailyRow = { ...google, date };
      for (const field of DAILY_FIELDS) if (random() < 0.4) row[field] = Math.floor(random() * 4);
      existing.push(row); // now and then without a single value
    }
    const results: DailyFieldResult[] = [];
    for (let i = Math.floor(random() * 4); i > 0; i--) {
      const from = pick(random, dates);
      const kind = random();
      const scope = kind < 0.2 ? NO_PRUNE_SCOPE : kind < 0.5 ? { from } : { from, toExclusive: addDays(from, Math.floor(random() * 6)) };
      const values: Record<string, number> = {};
      for (const date of dates) if (random() < 0.3) values[date] = Math.floor(random() * 4);
      results.push({ field: pick(random, DAILY_FIELDS), values, scope });
    }
    const returned = (date: string, field: DailyField) => results.some(r => r.field === field && date in r.values);
    const scoped = (date: string, field: DailyField) => results.some(r => r.field === field && inScope(date, r.scope));
    const anyScope = (date: string) => results.some(r => inScope(date, r.scope));
    const before = new Map(existing.map(row => [row.date, row]));
    const label = `round ${round}`;

    const plan = planDailyWrite(existing, results);
    assert.equal(plan.changed, plan.upserts.length + plan.deletes.length, label);
    for (const upsert of plan.upserts) {
      assert.ok(Object.keys(upsert.set).length + upsert.unset.length > 0, label);
      for (const field of upsert.unset) {
        // Unset only what was stored, inside a scope of that very field, and not returned.
        assert.ok(has(before.get(upsert.date), field) && scoped(upsert.date, field) && !returned(upsert.date, field), label);
        pruned += 1;
      }
      for (const field of Object.keys(upsert.set) as DailyField[]) assert.ok(returned(upsert.date, field), label);
    }
    for (const date of plan.deletes) {
      const row = before.get(date);
      assert.ok(row, label);
      // A row goes only when every value it had was pruned by its own field's scope…
      for (const field of DAILY_FIELDS) {
        if (has(row, field)) assert.ok(scoped(date, field) && !returned(date, field), label);
      }
      // …or when it had none and lies inside a fetched range.
      assert.ok(anyScope(date), label);
    }

    const after = applyDailyPlan(existing, plan, google);
    const stored = new Map(after.map(row => [row.date, row]));
    for (const date of dates) {
      for (const field of DAILY_FIELDS) {
        const last = [...results].reverse().find(r => r.field === field && date in r.values);
        const expected = last
          ? last.values[date] // a returned value is always stored
          : has(before.get(date), field) && !scoped(date, field)
            ? before.get(date)?.[field] // outside the field's scope: untouched
            : undefined; // inside it and not returned: gone
        assert.equal(stored.get(date)?.[field], expected, `${label} ${date} ${field}`);
      }
    }
    for (const row of after) assert.ok(DAILY_FIELDS.some(field => has(row, field)) || !anyScope(row.date), label);
    // The same fetch again changes nothing.
    assert.deepEqual(planDailyWrite(after, results), { upserts: [], deletes: [], changed: 0 }, label);
  }
  assert.ok(pruned > 100, 'the random inputs did not exercise pruning');
});

// ---------------------------------------------------------------------------
console.log('Write planning: keyed rows');
// ---------------------------------------------------------------------------

check('a 07:00 weigh-in on D-7 survives a window starting at 10:00 on D-7; a missing 12:00 one is deleted', () => {
  const windowStart = at('2026-11-21T10:00:00Z'); // D = 2026-11-28
  const early = sample(google, 's-early', 'weight', '2026-11-21T07:00:00Z', 81.2);
  const gone = sample(google, 's-gone', 'weight', '2026-11-21T12:00:00Z', 81.0);
  const kept = sample(google, 's-kept', 'weight', '2026-11-25T07:00:00Z', 80.9);
  const fresh = sample(google, 's-new', 'weight', '2026-11-27T07:00:00Z', 80.7);
  assert.equal(early.date, gone.date); // same civil day: a date-based scope would delete both

  const args = {
    existing: [early, gone, kept],
    // Re-read from the API: new objects, another connection id — the same readings.
    incoming: [{ ...kept, at: new Date(kept.at), connectionId: 'conn-other' }, fresh],
    inScope: bodySampleInScope(windowStart),
    equal: bodySampleEqual,
    keyOf: bodySampleKey,
  };
  const plan = planKeyedWrite(args);
  assert.deepEqual(plan.upserts, [fresh]);
  assert.deepEqual(plan.deleteKeys, ['weight:s-gone']);
  assert.deepEqual(plan.deleteRows, [gone]);
  assert.equal(plan.changed, 2);

  const again = planKeyedWrite({ ...args, existing: [early, kept, fresh] });
  assert.deepEqual([again.upserts, again.deleteKeys, again.changed], [[], [], 0]);
});
check('a day with nothing but a weigh-in survives a steps sync', () => {
  const weighIn = sample(google, 's-weight', 'weight', '2026-11-26T06:00:00Z', 81.2);
  // Steps were fetched completely for 2026-11-25 … 2026-11-28 and Google had none for the 26th: no daily row to touch.
  assert.deepEqual(planDailyWrite([], [{ ...stepsResult, values: {} }]), { upserts: [], deletes: [], changed: 0 });
  // Body samples are planned from body fetches only; a run that fetched none has no scope to prune with.
  const body = planKeyedWrite({ existing: [weighIn], incoming: [], inScope: () => false, equal: bodySampleEqual, keyOf: bodySampleKey });
  assert.deepEqual([body.upserts, body.deleteKeys, body.changed], [[], [], 0]);
  assert.deepEqual(resolveBody([weighIn]), [
    { date: '2026-11-26', weight: { value: 81.2, source: 'google-health', at: '2026-11-26T06:00:00.000Z' } },
  ]);
});
check('a changed row is rewritten; an incomplete fetch deletes nothing; kind is part of the body key', () => {
  const weight = sample(google, 'scale-1', 'weight', '2026-11-27T07:00:00Z', 80.7);
  const fat = sample(google, 'scale-1', 'body_fat', '2026-11-27T07:00:00Z', 18.1);
  const corrected = { ...weight, value: 80.9 };
  const plan = planKeyedWrite({
    existing: [weight, fat],
    incoming: [corrected],
    inScope: () => false,
    equal: bodySampleEqual,
    keyOf: bodySampleKey,
  });
  assert.deepEqual([plan.upserts, plan.deleteKeys, plan.changed], [[corrected], [], 1]);
  const pruned = planKeyedWrite({
    existing: [weight, fat],
    incoming: [weight],
    inScope: bodySampleInScope(at('2026-11-20T00:00:00Z')),
    equal: bodySampleEqual,
    keyOf: bodySampleKey,
  });
  assert.deepEqual([pruned.upserts, pruned.deleteKeys], [[], ['body_fat:scale-1']]);
});
check('scope predicates use the field of the fetch filter: sleep by end, workouts by start', () => {
  const start = at('2026-11-21T10:00:00Z');
  const night = sleep(google, 'night', '2026-11-21T00:00:00Z', '2026-11-21T10:00:00Z'); // ends exactly at the bound
  const earlier = sleep(google, 'earlier', '2026-11-20T23:00:00Z', '2026-11-21T09:59:00Z');
  assert.deepEqual([night, earlier].map(sleepInScope(start)), [true, false]);
  const before = workout(google, 'before', '2026-11-21T09:30:00Z', '2026-11-21T10:30:00Z'); // started before the bound
  const after = workout(google, 'after', '2026-11-21T10:00:00Z', '2026-11-21T10:30:00Z');
  assert.deepEqual([before, after].map(workoutInScope(start)), [false, true]);
  // A closed window (one Health Connect chunk) must not reach past its end.
  const end = at('2026-11-23T00:00:00Z');
  const later = workout(google, 'later', '2026-11-23T00:00:00Z', '2026-11-23T01:00:00Z');
  assert.deepEqual([after, later].map(workoutInScope(start, end)), [true, false]);

  const plan = planKeyedWrite({ existing: [before, after], incoming: [], inScope: workoutInScope(start), equal: workoutEqual });
  assert.deepEqual(plan.deleteKeys, ['after']);
});
check('equality looks at readings only: not owner, connection or object identity', () => {
  const night = sleep(google, 'night', '2026-11-26T22:00:00Z', '2026-11-27T06:00:00Z', {
    kind: 'stages',
    stageMinutes: { light: 250, deep: 90, rem: 80 },
    sourceUpdatedAt: at('2026-11-27T07:00:00Z'),
  });
  const reread: HealthSleepRow = {
    ...night,
    ownerId: 'someone-else',
    connectionId: 'conn-other',
    startAt: new Date(night.startAt),
    endAt: new Date(night.endAt),
    sourceUpdatedAt: at('2026-11-27T07:00:00Z'),
    stageMinutes: { rem: 80, deep: 90, light: 250 },
    minutesAwake: undefined,
  };
  assert.equal(sleepEqual(night, reread), true);
  assert.equal(sleepEqual(night, { ...reread, stageMinutes: { light: 250, deep: 91, rem: 80 } }), false);
  assert.equal(sleepEqual(night, { ...reread, stageMinutes: { light: 250, deep: 90, rem: 80, awake: 0 } }), false);
  assert.equal(sleepEqual(night, { ...reread, endAt: at('2026-11-27T06:01:00Z') }), false);
  assert.equal(sleepEqual(night, { ...reread, isMainSleep: true }), false);

  const run = workout(google, 'run', '2026-11-27T06:00:00Z', '2026-11-27T06:45:00Z', { distanceM: 8000 });
  assert.equal(workoutEqual(run, { ...run, startAt: new Date(run.startAt), connectionId: 'conn-other' }), true);
  assert.equal(workoutEqual(run, { ...run, distanceM: 8001 }), false);
  assert.equal(workoutEqual(run, { ...run, distanceM: undefined }), false);
  assert.equal(workoutEqual(run, { ...run, title: 'Morning run' }), false);

  const weight = sample(google, 's', 'weight', '2026-11-27T07:00:00Z', 80.7);
  assert.equal(bodySampleEqual(weight, { ...weight, at: new Date(weight.at) }), true);
  assert.equal(bodySampleEqual(weight, { ...weight, offsetMin: 60 }), false);
});
check('keyed prune bounds: before the start, at the exclusive end, unusable bounds', () => {
  const start = at('2026-11-21T10:00:00Z');
  const end = at('2026-11-23T00:00:00Z');
  const rows = [
    sample(google, 'before', 'weight', '2026-11-21T09:59:59Z', 80),
    sample(google, 'first', 'weight', '2026-11-21T10:00:00Z', 80),
    sample(google, 'last', 'weight', '2026-11-22T23:59:59Z', 80),
    sample(google, 'at-end', 'weight', '2026-11-23T00:00:00Z', 80),
    sample(google, 'later', 'weight', '2026-11-27T00:00:00Z', 80),
  ];
  const deleted = (inScope: (row: HealthBodySampleRow) => boolean, incoming: HealthBodySampleRow[] = []) =>
    planKeyedWrite({ existing: rows, incoming, inScope, equal: bodySampleEqual, keyOf: bodySampleKey }).deleteKeys;
  assert.deepEqual(deleted(bodySampleInScope(start, end)), ['weight:first', 'weight:last']);
  assert.deepEqual(deleted(bodySampleInScope(start)), ['weight:first', 'weight:last', 'weight:at-end', 'weight:later']);
  assert.deepEqual(deleted(bodySampleInScope(end, start)), []); // a window that ends before it starts
  assert.deepEqual(deleted(bodySampleInScope(new Date(Number.NaN))), []); // an invalid bound covers nothing
  assert.deepEqual(deleted(bodySampleInScope(start, new Date(Number.NaN))), []);
  assert.deepEqual(deleted(() => false), []);
  // A row the source returned is never deleted, and one outside the scope is still written.
  const moved = { ...rows[0], value: 81 };
  const plan = planKeyedWrite({
    existing: rows,
    incoming: [rows[1], moved],
    inScope: bodySampleInScope(start, end),
    equal: bodySampleEqual,
    keyOf: bodySampleKey,
  });
  assert.deepEqual([plan.upserts, plan.deleteKeys, plan.changed], [[moved], ['weight:last'], 2]);
  // A stored row whose date is unusable is never in scope.
  const broken = { ...rows[1], sourceId: 'broken', at: new Date(Number.NaN) };
  assert.deepEqual(
    planKeyedWrite({ existing: [broken], incoming: [], inScope: bodySampleInScope(start), equal: bodySampleEqual, keyOf: bodySampleKey }).deleteKeys,
    []
  );
});
check('keyed planner, random inputs: only in-scope rows the source dropped are deleted, and the plan settles', () => {
  const random = seededRandom(7);
  const hour = (n: number) => new Date(at('2026-11-20T00:00:00Z').getTime() + n * 3_600_000);
  let deletions = 0;
  let survivors = 0;

  for (let round = 0; round < 400; round++) {
    const make = (id: number): HealthWorkoutRow => {
      const start = hour(Math.floor(random() * 200));
      return workout(google, `w-${id}`, start.toISOString(), new Date(start.getTime() + 1_800_000).toISOString(), {
        distanceM: Math.floor(random() * 3) * 1000,
      });
    };
    const existing = Array.from({ length: 12 }, (_, id) => id).filter(() => random() < 0.7).map(make);
    const incoming = Array.from({ length: 16 }, (_, id) => id)
      .filter(() => random() < 0.5)
      .map(id => {
        const stored = existing.find(row => row.sourceId === `w-${id}`);
        // Mostly the same reading re-read (a new object, another connection), sometimes an edited one.
        return stored && random() < 0.6 ? { ...stored, startAt: new Date(stored.startAt), connectionId: 'conn-other' } : make(id);
      });
    const start = hour(Math.floor(random() * 200));
    const end = random() < 0.5 ? undefined : hour(Math.floor(random() * 260));
    const complete = random() >= 0.15;
    const inScope = complete ? workoutInScope(start, end) : () => false;
    const within = (row: HealthWorkoutRow) =>
      complete && row.startAt.getTime() >= start.getTime() && (end === undefined || row.startAt.getTime() < end.getTime());
    const returned = new Set(incoming.map(row => row.sourceId));
    const label = `round ${round}`;

    const args = { existing, incoming, inScope, equal: workoutEqual };
    const plan = planKeyedWrite(args);
    assert.deepEqual(plan.deleteKeys, plan.deleteRows.map(row => row.sourceId), label);
    assert.equal(plan.changed, plan.upserts.length + plan.deleteKeys.length, label);
    for (const row of existing) {
      const gone = plan.deleteRows.includes(row);
      assert.equal(gone, within(row) && !returned.has(row.sourceId), `${label} ${row.sourceId}`);
      if (gone) deletions += 1;
      else if (!returned.has(row.sourceId)) survivors += 1;
    }
    for (const row of plan.upserts) {
      const stored = existing.find(candidate => candidate.sourceId === row.sourceId);
      assert.ok(incoming.includes(row) && (!stored || !workoutEqual(stored, row)), label);
    }
    for (const row of incoming) {
      const stored = existing.find(candidate => candidate.sourceId === row.sourceId);
      assert.equal(plan.upserts.includes(row), !stored || !workoutEqual(stored, row), label);
    }

    const after = new Map(existing.map(row => [row.sourceId, row]));
    for (const row of plan.upserts) after.set(row.sourceId, row);
    for (const key of plan.deleteKeys) after.delete(key);
    const again = planKeyedWrite({ ...args, existing: [...after.values()] });
    assert.deepEqual([again.upserts, again.deleteKeys, again.changed], [[], [], 0], label);
  }
  assert.ok(deletions > 100 && survivors > 100, 'the random inputs did not exercise both sides of the scope');
});

// ---------------------------------------------------------------------------
console.log('Upload schemas');
// ---------------------------------------------------------------------------

const NOW = at('2026-11-28T12:00:00Z');
const envelope = (extra: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  timeZone: 'Europe/Warsaw',
  installId: 'install-0001',
  model: 'Pixel 9',
  sdkInt: 35,
  grantedPermissions: [HEALTH_CONNECT_PERMISSIONS.steps, HEALTH_CONNECT_PERMISSIONS.sleep],
  readAt: '2026-11-28T11:59:30Z',
  window: { from: '2026-11-21', to: '2026-11-28' },
  ...extra,
});
function parsedOk(body: unknown) {
  const result = parseIngest(body, NOW);
  assert.ok(result.ok, result.ok ? '' : result.issues.join('; '));
  return result;
}
function rejected(body: unknown, pattern: RegExp) {
  const result = parseIngest(body, NOW);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.issues.join('; '), pattern);
}
const hcKey = { ownerId: 'user-1', deviceKey: 'device-a', connectionId: 'conn-hc' };

check('a minimal envelope passes; sections that were not sent stay absent', () => {
  const result = parsedOk(envelope());
  assert.deepEqual(result.sections, {});
  assert.equal(result.envelope.readAt.toISOString(), '2026-11-28T11:59:30.000Z');
  assert.deepEqual(normalizeIngest(result, hcKey, NOW), {});
  const empty = parsedOk(envelope({ daily: { complete: true, rows: [] } }));
  assert.deepEqual(empty.sections, { daily: { complete: true, rows: [], rejected: 0 } });
  assert.deepEqual(normalizeIngest(empty, hcKey, NOW), { daily: [] });
});
check('the envelope is strict: an extra ownerId (or any unknown key, at any level) is rejected', () => {
  rejected(envelope({ ownerId: 'user-2' }), /ownerId/);
  rejected(envelope({ window: { from: '2026-11-21', to: '2026-11-28', ownerId: 'user-2' } }), /window.*ownerId/);
  rejected(envelope({ daily: { complete: true, rows: [], ownerId: 'user-2' } }), /daily.*ownerId/);
  rejected(envelope({ deviceKey: 'device-b' }), /deviceKey/);
  rejected(null, /expected object/);
});
check('envelope fields are validated', () => {
  rejected(envelope({ schemaVersion: 2 }), /schemaVersion/);
  rejected(envelope({ timeZone: 'Mars/Olympus' }), /timeZone/);
  rejected(envelope({ installId: 'short' }), /installId/);
  rejected(envelope({ model: 'x'.repeat(81) }), /model/);
  rejected(envelope({ sdkInt: 35.5 }), /sdkInt/);
  rejected(envelope({ grantedPermissions: Array.from({ length: 41 }, (_, i) => `p${i}`) }), /grantedPermissions/);
  rejected(envelope({ readAt: 'yesterday' }), /readAt/);
  rejected(envelope({ readAt: '2026-11-30T12:00:01Z' }), /readAt/);
  rejected(envelope({ daily: { rows: [] } }), /daily\.complete/);
  rejected(envelope({ daily: { complete: true, rows: Array.from({ length: INGEST_LIMITS.maxDailyRows + 1 }, () => ({})) } }), /daily\.rows/);
});
check('window: at most 31 days, not reversed, not too old, not past tomorrow', () => {
  assert.equal(INGEST_LIMITS.maxWindowDays, 31);
  parsedOk(envelope({ window: { from: '2026-10-29', to: '2026-11-28' } })); // 31 days, both ends counted
  rejected(envelope({ window: { from: '2026-10-28', to: '2026-11-28' } }), /window: longer than 31 days/);
  rejected(envelope({ window: { from: '2026-11-28', to: '2026-11-27' } }), /window/);
  rejected(envelope({ window: { from: '2026-11-28', to: '2026-02-30' } }), /window\.to/);
  parsedOk(envelope({ window: { from: '2026-11-28', to: '2026-11-29' } })); // tomorrow is allowed
  rejected(envelope({ window: { from: '2026-11-28', to: '2026-11-30' } }), /window\.to/);
  // A phone reads at most maxLookbackDays back; one more day is allowed for an upload sent around midnight.
  assert.equal(INGEST_LIMITS.maxLookbackDays, 30);
  const oldest = addDays('2026-11-28', -(INGEST_LIMITS.maxLookbackDays + 1));
  parsedOk(envelope({ window: { from: oldest, to: addDays(oldest, 5) } }));
  rejected(envelope({ window: { from: addDays(oldest, -1), to: addDays(oldest, 5) } }), /window\.from: too old/);
  rejected(envelope({ window: { from: addDays('2026-11-28', -VALUE_BOUNDS.maxAgeDays), to: addDays('2026-11-28', -VALUE_BOUNDS.maxAgeDays + 5) } }), /window\.from/);
  // "Today" is the phone's: at 12:00 UTC it is already the 29th in Kiritimati (+14:00), so the 30th is its tomorrow.
  parsedOk(envelope({ timeZone: 'Pacific/Kiritimati', window: { from: '2026-11-28', to: '2026-11-30' } }));
  rejected(envelope({ timeZone: 'Pacific/Kiritimati', window: { from: '2026-11-28', to: '2026-12-01' } }), /window\.to/);
});
check('daily rows: out-of-range and malformed rows are counted, valid ones pass', () => {
  const result = parsedOk(
    envelope({
      daily: {
        complete: true,
        rows: [
          { date: '2026-11-27', steps: 8421, distanceM: 6120.5, restingHr: 51 },
          { date: '2026-11-26', steps: 0 }, // a measured zero is a value
          { date: '2026-11-25', steps: 200_001 }, // above the bound
          { date: '2026-11-24', restingHr: 12 }, // below the bound
          { date: '2026-11-23', steps: 12.5 }, // not a count
          { date: '2026-11-22' }, // no value
          { date: '2026-11-21', steps: 5, ownerId: 'user-2' }, // unknown key
          { date: '2026-11-21', activeMinutes: 30 }, // Health Connect has no such type
          { date: '2026-11-20', steps: 5 }, // before the window
          { date: '2026-11-27', steps: 9000 }, // the date again
          { date: '2026-11-28', totalKcal: Number.NaN },
          'steps',
          null,
        ],
      },
    })
  );
  assert.deepEqual(result.sections.daily, {
    complete: true,
    rows: [
      { date: '2026-11-27', steps: 8421, distanceM: 6120.5, restingHr: 51 },
      { date: '2026-11-26', steps: 0 },
    ],
    rejected: 11,
  });
  assert.deepEqual(normalizeIngest(result, hcKey, NOW).daily, [
    { ownerId: 'user-1', source: 'health-connect', deviceKey: 'device-a', connectionId: 'conn-hc', date: '2026-11-27', steps: 8421, distanceM: 6120.5, restingHr: 51, syncedAt: NOW },
    { ownerId: 'user-1', source: 'health-connect', deviceKey: 'device-a', connectionId: 'conn-hc', date: '2026-11-26', steps: 0, syncedAt: NOW },
  ]);
});
check('body samples: bounds depend on the kind; timestamps must be plausible', () => {
  const result = parsedOk(
    envelope({
      body: {
        complete: false,
        samples: [
          { id: 'w-1', kind: 'weight', at: '2026-11-27T06:10:00Z', value: 81.4, origin: 'com.example.scale' },
          { id: 'w-1', kind: 'body_fat', at: '2026-11-27T06:10:00Z', value: 18.2 }, // same id, other kind
          { id: 'w-2', kind: 'weight', at: '2026-11-26T23:30:00Z', offsetMin: -300, value: 81.9, lastModifiedAt: '2026-11-27T08:00:00Z' },
          { id: 'w-3', kind: 'weight', at: '2026-11-27T06:10:00Z', value: 700 },
          { id: 'w-4', kind: 'weight', at: '2026-11-27T06:10:00Z', value: 18.2 }, // a body-fat value as weight
          { id: 'w-5', kind: 'body_fat', at: '2026-11-27T06:10:00Z', value: 95 },
          { id: 'w-6', kind: 'bmi', at: '2026-11-27T06:10:00Z', value: 24 },
          { id: 'w-7', kind: 'weight', at: '2026-11-29T12:00:01Z', value: 81 }, // more than a day ahead
          { id: 'w-8', kind: 'weight', at: '2024-01-01T06:00:00Z', value: 81 }, // older than maxAgeDays
          { id: 'w-9', kind: 'weight', at: '2026-11-27 06:10', value: 81 }, // not ISO
          { id: '', kind: 'weight', at: '2026-11-27T06:10:00Z', value: 81 },
          { id: 'w-1', kind: 'weight', at: '2026-11-27T07:00:00Z', value: 81.5 }, // repeated key
        ],
      },
    })
  );
  assert.equal(result.sections.body?.complete, false);
  assert.equal(result.sections.body?.rejected, 9);
  assert.deepEqual(normalizeIngest(result, hcKey, NOW).body, [
    { ownerId: 'user-1', source: 'health-connect', deviceKey: 'device-a', connectionId: 'conn-hc', kind: 'weight', sourceId: 'w-1', at: at('2026-11-27T06:10:00Z'), date: '2026-11-27', value: 81.4 },
    { ownerId: 'user-1', source: 'health-connect', deviceKey: 'device-a', connectionId: 'conn-hc', kind: 'body_fat', sourceId: 'w-1', at: at('2026-11-27T06:10:00Z'), date: '2026-11-27', value: 18.2 },
    // 23:30 UTC is already the 27th in Warsaw, but the reading's own offset (UTC−5) says the 26th.
    { ownerId: 'user-1', source: 'health-connect', deviceKey: 'device-a', connectionId: 'conn-hc', kind: 'weight', sourceId: 'w-2', at: at('2026-11-26T23:30:00Z'), offsetMin: -300, date: '2026-11-26', value: 81.9 },
  ]);
});

const stagedNight = {
  id: 'sleep-1',
  startAt: '2026-11-26T22:00:00Z',
  endAt: '2026-11-27T06:00:00Z',
  lastModifiedAt: '2026-11-27T06:05:00Z',
  stages: [
    { type: 'light', startAt: '2026-11-26T22:00:00Z', endAt: '2026-11-27T00:00:00Z' }, // 120
    { type: 'deep', startAt: '2026-11-27T00:00:00Z', endAt: '2026-11-27T01:30:00Z' }, // 90
    { type: 'rem', startAt: '2026-11-27T01:30:00Z', endAt: '2026-11-27T02:30:00Z' }, // 60
    { type: 'awake', startAt: '2026-11-27T02:30:00Z', endAt: '2026-11-27T02:45:00Z' }, // 15
    { type: 'light', startAt: '2026-11-27T02:45:00Z', endAt: '2026-11-27T05:00:00Z' }, // 135
    { type: 'asleep', startAt: '2026-11-27T05:00:00Z', endAt: '2026-11-27T05:30:00Z' }, // 30, counted as light
    { type: 'out_of_bed', startAt: '2026-11-27T05:30:00Z', endAt: '2026-11-27T05:40:00Z' }, // ignored
    { type: 'unknown', startAt: '2026-11-27T05:40:00Z', endAt: '2026-11-27T06:00:00Z' }, // ignored
  ],
};

check('sleep: stage minutes are summed per phase and the timeline is not kept', () => {
  const result = parsedOk(envelope({ sleep: { complete: true, sessions: [stagedNight] } }));
  assert.equal(result.sections.sleep?.rejected, 0);
  const rows = normalizeIngest(result, hcKey, NOW).sleep ?? [];
  assert.deepEqual(rows, [
    {
      ownerId: 'user-1',
      source: 'health-connect',
      deviceKey: 'device-a',
      connectionId: 'conn-hc',
      sourceId: 'sleep-1',
      startAt: at('2026-11-26T22:00:00Z'),
      endAt: at('2026-11-27T06:00:00Z'),
      date: '2026-11-27',
      kind: 'stages',
      minutesAsleep: 435, // light 285 + deep 90 + rem 60
      minutesInBed: 480,
      minutesAwake: 15,
      stageMinutes: { light: 285, deep: 90, rem: 60, awake: 15 },
      sourceUpdatedAt: at('2026-11-27T06:05:00Z'),
    },
  ]);
  assert.ok(!('stages' in rows[0]) && !('isMainSleep' in rows[0]));
  assert.ok(!JSON.stringify(rows).includes('2026-11-27T01:30'));
});
check('sleep: classic and unknown sessions, wake-up day from the offset, bad sessions counted', () => {
  const result = parsedOk(
    envelope({
      sleep: {
        complete: true,
        sessions: [
          { id: 'classic', startAt: '2026-11-25T22:00:00Z', endAt: '2026-11-26T05:00:00Z', stages: [
            { type: 'asleep', startAt: '2026-11-25T22:00:00Z', endAt: '2026-11-26T04:30:00Z' },
            { type: 'awake', startAt: '2026-11-26T04:30:00Z', endAt: '2026-11-26T05:00:00Z' },
          ] },
          { id: 'plain', startAt: '2026-11-24T22:00:00Z', endAt: '2026-11-25T05:00:00Z' },
          // Woke up at 23:30 UTC: the 28th in Warsaw, the 27th at UTC−5 where the watch was.
          { id: 'abroad', startAt: '2026-11-27T16:00:00Z', endAt: '2026-11-27T23:30:00Z', endOffsetMin: -300 },
          { id: 'home', startAt: '2026-11-22T16:00:00Z', endAt: '2026-11-22T23:30:00Z' },
          // A stage reaching outside its session only counts for the part inside.
          { id: 'clipped', startAt: '2026-11-23T22:00:00Z', endAt: '2026-11-24T00:00:00Z', stages: [
            { type: 'deep', startAt: '2026-11-23T21:00:00Z', endAt: '2026-11-24T03:00:00Z' },
          ] },
          { id: 'backwards', startAt: '2026-11-26T05:00:00Z', endAt: '2026-11-25T22:00:00Z' },
          { id: 'empty', startAt: '2026-11-26T05:00:00Z', endAt: '2026-11-26T05:00:00Z' },
          { id: 'two-days', startAt: '2026-11-24T00:00:00Z', endAt: '2026-11-25T12:00:01Z' },
          { id: 'odd-stage', startAt: '2026-11-25T22:00:00Z', endAt: '2026-11-26T05:00:00Z', stages: [{ type: 'dreaming', startAt: '2026-11-25T22:00:00Z', endAt: '2026-11-26T05:00:00Z' }] },
          { id: 'x'.repeat(201), startAt: '2026-11-25T22:00:00Z', endAt: '2026-11-26T05:00:00Z' },
        ],
      },
    })
  );
  assert.equal(result.sections.sleep?.rejected, 5);
  const rows = normalizeIngest(result, hcKey, NOW).sleep ?? [];
  assert.deepEqual(
    rows.map(row => [row.sourceId, row.date, row.kind, row.minutesAsleep, row.minutesInBed, row.stageMinutes]),
    [
      ['classic', '2026-11-26', 'classic', 390, 420, { light: 390, awake: 30 }],
      ['plain', '2026-11-25', 'unknown', 420, 420, undefined],
      ['abroad', '2026-11-27', 'unknown', 450, 450, undefined],
      ['home', '2026-11-23', 'unknown', 450, 450, undefined],
      ['clipped', '2026-11-24', 'stages', 120, 120, { deep: 120 }],
    ]
  );
  assert.ok(rows.every(row => !('sourceUpdatedAt' in row) || row.sourceUpdatedAt instanceof Date));
});
check('workouts: type list, length bounds, default duration, start day', () => {
  const result = parsedOk(
    envelope({
      workouts: {
        complete: true,
        sessions: [
          { id: 'run-1', type: 'run', rawType: 'EXERCISE_TYPE_RUNNING', title: '  Morning run ', startAt: '2026-11-27T06:00:00Z', endAt: '2026-11-27T06:45:00Z', distanceM: 8020, kcal: 640, steps: 7900, lastModifiedAt: '2026-11-27T06:50:00Z' },
          { id: 'gym-1', type: 'strength', startAt: '2026-11-26T23:30:00Z', endAt: '2026-11-27T00:30:00Z', startOffsetMin: 0, durationS: 3000 },
          { id: 'yoga', type: 'yoga', startAt: '2026-11-27T06:00:00Z', endAt: '2026-11-27T06:45:00Z' },
          { id: 'long', type: 'hike', startAt: '2026-11-25T00:00:00Z', endAt: '2026-11-27T00:00:01Z' },
          { id: 'zero', type: 'run', startAt: '2026-11-27T06:00:00Z', endAt: '2026-11-27T06:00:00Z' },
          { id: 'far', type: 'run', startAt: '2026-11-27T06:00:00Z', endAt: '2026-11-27T06:45:00Z', distanceM: 500_001 },
          { id: 'hr', type: 'run', startAt: '2026-11-27T06:00:00Z', endAt: '2026-11-27T06:45:00Z', avgHr: 150 }, // not part of the upload
        ],
      },
    })
  );
  assert.equal(result.sections.workouts?.rejected, 5);
  assert.deepEqual(normalizeIngest(result, hcKey, NOW).workouts, [
    {
      ownerId: 'user-1',
      source: 'health-connect',
      deviceKey: 'device-a',
      connectionId: 'conn-hc',
      sourceId: 'run-1',
      activityType: 'run',
      rawType: 'EXERCISE_TYPE_RUNNING',
      title: 'Morning run',
      startAt: at('2026-11-27T06:00:00Z'),
      endAt: at('2026-11-27T06:45:00Z'),
      date: '2026-11-27',
      durationS: 2700,
      distanceM: 8020,
      kcal: 640,
      steps: 7900,
      sourceUpdatedAt: at('2026-11-27T06:50:00Z'),
    },
    {
      ownerId: 'user-1',
      source: 'health-connect',
      deviceKey: 'device-a',
      connectionId: 'conn-hc',
      sourceId: 'gym-1',
      activityType: 'strength',
      startAt: at('2026-11-26T23:30:00Z'),
      endAt: at('2026-11-27T00:30:00Z'),
      date: '2026-11-26', // its own offset (UTC), not Warsaw's 00:30 on the 27th
      durationS: 3000,
    },
  ]);
});
check('an uploaded row round-trips through the planner without a change', () => {
  const body = envelope({ sleep: { complete: true, sessions: [stagedNight] } });
  const first = normalizeIngest(parsedOk(body), hcKey, NOW).sleep ?? [];
  const second = normalizeIngest(parsedOk(body), hcKey, at('2026-11-28T13:00:00Z')).sleep ?? [];
  const plan = planKeyedWrite({ existing: first, incoming: second, inScope: sleepInScope(at('2026-11-21T00:00:00Z')), equal: sleepEqual });
  assert.equal(plan.changed, 0);
});
check('prototype-pollution keys neither count as data nor reach a row', () => {
  const hostile = '{"ownerId":"user-2","source":"google-health","deviceKey":"","connectionId":"conn-x","polluted":true}';
  // `__proto__` as an own key, the way JSON.parse makes it — in the envelope, the window, a section and the items.
  const text = JSON.stringify(
    envelope({
      daily: { complete: true, rows: [{ date: '2026-11-27', steps: 5 }] },
      body: { complete: true, samples: [{ id: '__proto__', kind: 'weight', at: '2026-11-27T06:10:00Z', value: 81 }] },
    })
  )
    .replace('{', `{"__proto__":${hostile},`)
    .replace('"window":{', `"window":{"__proto__":${hostile},`)
    .replace('"daily":{', `"daily":{"__proto__":${hostile},`)
    .replace('{"date":', `{"__proto__":${hostile},"date":`)
    .replace('{"id":', `{"__proto__":${hostile},"id":`);
  assert.equal(text.split('"__proto__":{').length - 1, 5);
  const result = parseIngest(JSON.parse(text), NOW);
  // zod drops the key; whichever way it goes, nothing of it may survive.
  if (result.ok) {
    const rows = normalizeIngest(result, hcKey, NOW);
    assert.deepEqual(rows, {
      daily: [{ ownerId: 'user-1', source: 'health-connect', deviceKey: 'device-a', connectionId: 'conn-hc', date: '2026-11-27', steps: 5, syncedAt: NOW }],
      body: [{ ownerId: 'user-1', source: 'health-connect', deviceKey: 'device-a', connectionId: 'conn-hc', kind: 'weight', sourceId: '__proto__', at: at('2026-11-27T06:10:00Z'), date: '2026-11-27', value: 81 }],
    });
    for (const row of [...(rows.daily ?? []), ...(rows.body ?? [])]) {
      assert.equal(Object.getPrototypeOf(row), Object.prototype);
      assert.ok(!('polluted' in row));
    }
    assert.ok(!('polluted' in result.envelope) && !('polluted' in result.envelope.window));
  }
  assert.equal(({} as Record<string, unknown>).polluted, undefined);
  assert.equal(({} as Record<string, unknown>).ownerId, undefined);

  // Every other name fails the request in the envelope and costs the item in a list.
  for (const key of ['constructor', 'prototype', 'toString', 'hasOwnProperty', 'ownerId', 'userId', 'source', 'deviceKey', 'connectionId', 'syncedAt', '$where']) {
    rejected(envelope({ [key]: 'x' }), /Unrecognized key/);
    rejected(envelope({ window: { from: '2026-11-21', to: '2026-11-28', [key]: 'x' } }), /window: Unrecognized key/);
    const inRow = parsedOk(envelope({ daily: { complete: true, rows: [{ date: '2026-11-27', steps: 5, [key]: 'x' }] } }));
    assert.deepEqual(inRow.sections.daily, { complete: true, rows: [], rejected: 1 }, key);
    const inSample = parsedOk(envelope({ body: { complete: true, samples: [{ id: 'w', kind: 'weight', at: '2026-11-27T06:10:00Z', value: 81, [key]: 'x' }] } }));
    assert.deepEqual(inSample.sections.body, { complete: true, samples: [], rejected: 1 }, key);
  }
});
check('normalizeIngest stamps every row with the given key and takes nothing else from the upload', () => {
  const parsed = parsedOk(
    envelope({
      daily: { complete: true, rows: [{ date: '2026-11-27', steps: 5 }, { date: '2026-11-26', restingHr: 51 }] },
      sleep: { complete: true, sessions: [stagedNight] },
      workouts: { complete: true, sessions: [{ id: 'run-1', type: 'run', startAt: '2026-11-27T06:00:00Z', endAt: '2026-11-27T06:45:00Z' }] },
      body: { complete: true, samples: [{ id: 'w-1', kind: 'weight', at: '2026-11-27T06:10:00Z', value: 81.4 }] },
    })
  );
  const other = { ownerId: 'user-9', deviceKey: 'device-z', connectionId: 'conn-9' };
  const stamped = (rows: ReturnType<typeof normalizeIngest>) => {
    const all: HealthRowKey[] = [...(rows.daily ?? []), ...(rows.sleep ?? []), ...(rows.workouts ?? []), ...(rows.body ?? [])];
    assert.equal(all.length, 5);
    for (const row of all) {
      assert.deepEqual([row.ownerId, row.source, row.deviceKey, row.connectionId], ['user-9', 'health-connect', 'device-z', 'conn-9']);
    }
    for (const row of rows.daily ?? []) assert.equal(row.syncedAt, NOW);
  };
  stamped(normalizeIngest(parsed, other, NOW));

  // Even a hand-made "parsed" upload whose items carry key columns cannot move a row.
  const stowaway = { ownerId: 'user-2', source: 'google-health', deviceKey: '', connectionId: 'conn-x', syncedAt: new Date(0), kcalBonus: 1 };
  const forged = {
    ...parsed,
    envelope: { ...parsed.envelope, ...stowaway },
    sections: {
      daily: { ...parsed.sections.daily, rows: parsed.sections.daily?.rows.map(row => ({ ...row, ...stowaway })) },
      sleep: { ...parsed.sections.sleep, sessions: parsed.sections.sleep?.sessions.map(row => ({ ...row, ...stowaway })) },
      workouts: { ...parsed.sections.workouts, sessions: parsed.sections.workouts?.sessions.map(row => ({ ...row, ...stowaway })) },
      body: { ...parsed.sections.body, samples: parsed.sections.body?.samples.map(row => ({ ...row, ...stowaway })) },
    },
  } as unknown as typeof parsed;
  const forgedRows = normalizeIngest(forged, other, NOW);
  stamped(forgedRows);
  assert.deepEqual(forgedRows, normalizeIngest(parsed, other, NOW));

  // An incomplete key would write rows nobody owns (or Google's): refused outright.
  const badKeys = [
    { ...other, ownerId: '' },
    { ...other, ownerId: undefined },
    { ...other, ownerId: { $ne: null } },
    { ...other, deviceKey: GOOGLE_DEVICE_KEY },
    { ...other, deviceKey: undefined },
    { ...other, connectionId: '' },
    { ownerId: 'user-9' },
  ];
  for (const bad of badKeys) assert.throws(() => normalizeIngest(parsed, bad as unknown as typeof other, NOW), TypeError, inspect(bad));
});
check('numbers must be finite numbers: NaN, infinities, strings, null and booleans are rejected', () => {
  const bad = [Number.NaN, Infinity, -Infinity, 1e400, '8421', '', null, true, [], {}, -1, -0.5];
  const day = (index: number) => addDays('2026-11-21', index % 8);
  const result = parsedOk(
    envelope({
      daily: { complete: true, rows: bad.flatMap((value, i) => [{ date: day(i), steps: value }, { date: day(i), totalKcal: value }, { date: day(i), restingHr: value }]) },
      body: { complete: true, samples: bad.map((value, i) => ({ id: `w-${i}`, kind: 'weight', at: '2026-11-27T06:10:00Z', value })) },
      workouts: {
        complete: true,
        sessions: bad.flatMap((value, i) => [
          { id: `d-${i}`, type: 'run', startAt: '2026-11-27T06:00:00Z', endAt: '2026-11-27T06:45:00Z', distanceM: value },
          { id: `s-${i}`, type: 'run', startAt: '2026-11-27T06:00:00Z', endAt: '2026-11-27T06:45:00Z', durationS: value },
          { id: `o-${i}`, type: 'run', startAt: '2026-11-27T06:00:00Z', endAt: '2026-11-27T06:45:00Z', startOffsetMin: value === -1 ? 60.5 : value },
        ]),
      },
      sleep: { complete: true, sessions: bad.map((value, i) => ({ id: `n-${i}`, startAt: '2026-11-26T22:00:00Z', endAt: '2026-11-27T06:00:00Z', endOffsetMin: value === -1 ? 1e9 : value })) },
    })
  );
  assert.deepEqual(result.sections.daily, { complete: true, rows: [], rejected: bad.length * 3 });
  assert.deepEqual(result.sections.body, { complete: true, samples: [], rejected: bad.length });
  assert.deepEqual(result.sections.workouts, { complete: true, sessions: [], rejected: bad.length * 3 });
  assert.deepEqual(result.sections.sleep, { complete: true, sessions: [], rejected: bad.length });
  // Timestamps are ISO strings with a zone, nothing else.
  const stamps = [1764223800000, '1764223800000', '2026-11-27', '2026-11-27T06:10:00', '2026-11-27 06:10:00Z', '2026-02-30T06:10:00Z', '2026-11-27T24:10:00Z', '2026-11-27T06:10:00+0100', '', null, {}];
  const timed = parsedOk(envelope({ body: { complete: true, samples: stamps.map((stamp, i) => ({ id: `t-${i}`, kind: 'weight', at: stamp, value: 81 })) } }));
  assert.deepEqual(timed.sections.body, { complete: true, samples: [], rejected: stamps.length });

  // A negative zero is a zero.
  const zero = parsedOk(
    envelope({
      daily: { complete: true, rows: [{ date: '2026-11-27', steps: -0, distanceM: -0 }] },
      workouts: { complete: true, sessions: [{ id: 'z', type: 'run', startAt: '2026-11-27T06:00:00Z', endAt: '2026-11-27T06:45:00Z', distanceM: -0, kcal: -0, steps: -0 }] },
    })
  );
  const rows = normalizeIngest(zero, hcKey, NOW);
  const numbers = [rows.daily?.[0].steps, rows.daily?.[0].distanceM, rows.workouts?.[0].distanceM, rows.workouts?.[0].kcal, rows.workouts?.[0].steps];
  assert.ok(numbers.every(value => Object.is(value, 0)), inspect(numbers));
});
check('oversized lists fail the envelope; an oversized stage list fails its session', () => {
  const many = (count: number) => Array.from({ length: count }, () => ({}));
  rejected(envelope({ sleep: { complete: true, sessions: many(INGEST_LIMITS.maxSleepSessions + 1) } }), /sleep\.sessions/);
  rejected(envelope({ workouts: { complete: true, sessions: many(INGEST_LIMITS.maxWorkouts + 1) } }), /workouts\.sessions/);
  rejected(envelope({ body: { complete: true, samples: many(INGEST_LIMITS.maxBodySamples + 1) } }), /body\.samples/);
  rejected(envelope({ grantedPermissions: ['x'.repeat(121)] }), /grantedPermissions/);
  rejected(envelope({ installId: 'x'.repeat(129) }), /installId/);
  rejected(envelope({ timeZone: 'x'.repeat(65) }), /timeZone/);
  for (const sdkInt of [0, -35, 10_001, Number.MAX_SAFE_INTEGER, '35']) rejected(envelope({ sdkInt }), /sdkInt/);
  rejected(envelope({ daily: { complete: 'yes', rows: [] } }), /daily\.complete/);
  rejected(envelope({ daily: { complete: true, rows: { length: 1 } } }), /daily\.rows/);
  rejected(envelope({ daily: [] }), /daily/);
  rejected([envelope()], /expected object/);
  rejected('{"schemaVersion":1}', /expected object/);
  // Exactly at the limit is a valid envelope; what is in the list is judged item by item.
  const full = parsedOk(envelope({ daily: { complete: true, rows: many(INGEST_LIMITS.maxDailyRows) } }));
  assert.deepEqual(full.sections.daily, { complete: true, rows: [], rejected: INGEST_LIMITS.maxDailyRows });

  const stage = { type: 'light', startAt: '2026-11-26T22:00:00Z', endAt: '2026-11-26T22:01:00Z' };
  const night = { id: 's', startAt: '2026-11-26T22:00:00Z', endAt: '2026-11-27T06:00:00Z' };
  const stages = (count: number) => Array.from({ length: count }, () => stage);
  const over = parsedOk(envelope({ sleep: { complete: true, sessions: [{ ...night, stages: stages(INGEST_LIMITS.maxSleepStages + 1) }] } }));
  assert.deepEqual(over.sections.sleep, { complete: true, sessions: [], rejected: 1 });
  const atLimit = parsedOk(envelope({ sleep: { complete: true, sessions: [{ ...night, stages: stages(INGEST_LIMITS.maxSleepStages) }] } }));
  assert.equal(atLimit.sections.sleep?.rejected, 0);
});
check('dates far in the past or the future are refused at every level', () => {
  rejected(envelope({ window: { from: '9999-12-01', to: '9999-12-31' } }), /window\.to: in the future/);
  rejected(envelope({ window: { from: '0001-01-01', to: '0001-01-02' } }), /window\.from: too old/);
  rejected(envelope({ window: { from: '2025-11-21', to: '2025-11-28' } }), /window\.from: too old/);
  rejected(envelope({ window: { from: '2026-11-21', to: '2027-11-28' } }), /window/);
  rejected(envelope({ readAt: '9999-12-31T23:59:59Z' }), /readAt/);
  rejected(envelope({ readAt: '2020-01-01T00:00:00Z' }), /readAt/);
  rejected(envelope({ readAt: '+275760-09-13T00:00:00Z' }), /readAt/);
  const session = (id: string, startAt: string, endAt: string, extra: Record<string, unknown> = {}) => ({ id, type: 'run', startAt, endAt, ...extra });
  const result = parsedOk(
    envelope({
      window: { from: '2026-11-21', to: '2026-11-29' },
      daily: { complete: true, rows: [{ date: '2026-11-29', steps: 1 }, { date: '2026-11-30', steps: 1 }, { date: '9999-12-31', steps: 1 }, { date: '2026-11-20', steps: 1 }] },
      workouts: {
        complete: true,
        sessions: [
          session('today', '2026-11-28T10:00:00Z', '2026-11-28T11:00:00Z'),
          session('drift', '2026-11-28T12:30:00Z', '2026-11-28T13:00:00Z'), // a phone clock half an hour ahead
          session('tomorrow', '2026-11-29T11:00:00Z', '2026-11-29T12:00:01Z'), // ends more than a day ahead
          session('y9999', '9999-12-31T22:00:00Z', '9999-12-31T23:00:00Z'),
          session('y1970', '1970-01-01T00:00:00Z', '1970-01-01T01:00:00Z'),
          session('edited-later', '2026-11-28T10:00:00Z', '2026-11-28T11:00:00Z', { lastModifiedAt: '2027-06-01T00:00:00Z' }),
        ],
      },
    })
  );
  assert.deepEqual(result.sections.daily?.rows.map(row => row.date), ['2026-11-29']);
  assert.equal(result.sections.daily?.rejected, 3);
  assert.deepEqual(result.sections.workouts?.sessions.map(row => row.id), ['today', 'drift']);
  assert.equal(result.sections.workouts?.rejected, 4);
});
check('timed items must lie in the window, give or take a day', () => {
  // The window is 2026-11-21 … 2026-11-28 in Europe/Warsaw.
  const result = parsedOk(
    envelope({
      body: {
        complete: true,
        samples: [
          { id: 'first-day', kind: 'weight', at: '2026-11-21T06:00:00Z', value: 80 },
          { id: 'day-before', kind: 'weight', at: '2026-11-20T06:00:00Z', value: 80 }, // the day of slack
          { id: 'two-before', kind: 'weight', at: '2026-11-19T06:00:00Z', value: 80 },
          { id: 'last-month', kind: 'weight', at: '2026-10-20T06:00:00Z', value: 80 },
          // 22:30 UTC on the 19th is still the 19th in Warsaw, but 00:30 on the 20th where it was read (UTC+2).
          { id: 'abroad', kind: 'weight', at: '2026-11-19T22:30:00Z', offsetMin: 120, value: 80 },
          { id: 'at-home', kind: 'weight', at: '2026-11-19T22:30:00Z', value: 80 },
        ],
      },
      sleep: {
        complete: true,
        sessions: [
          { id: 'first-night', startAt: '2026-11-20T22:00:00Z', endAt: '2026-11-21T06:00:00Z' },
          { id: 'night-before', startAt: '2026-11-19T22:00:00Z', endAt: '2026-11-20T06:00:00Z' },
          { id: 'too-early', startAt: '2026-11-18T22:00:00Z', endAt: '2026-11-19T06:00:00Z' },
          { id: 'last-month', startAt: '2026-10-19T22:00:00Z', endAt: '2026-10-20T06:00:00Z' },
        ],
      },
      workouts: {
        complete: true,
        sessions: [
          { id: 'last-day', type: 'run', startAt: '2026-11-28T06:00:00Z', endAt: '2026-11-28T07:00:00Z' },
          { id: 'summer', type: 'run', startAt: '2026-08-01T06:00:00Z', endAt: '2026-08-01T07:00:00Z' },
          // Started two days before the window, even though it ended inside it.
          { id: 'long-hike', type: 'hike', startAt: '2026-11-19T20:00:00Z', endAt: '2026-11-21T08:00:00Z' },
        ],
      },
    })
  );
  assert.deepEqual(result.sections.body?.samples.map(row => row.id), ['first-day', 'day-before', 'abroad']);
  assert.equal(result.sections.body?.rejected, 3);
  assert.deepEqual(result.sections.sleep?.sessions.map(row => row.id), ['first-night', 'night-before']);
  assert.equal(result.sections.sleep?.rejected, 2);
  assert.deepEqual(result.sections.workouts?.sessions.map(row => row.id), ['last-day']);
  assert.equal(result.sections.workouts?.rejected, 2);
  // Every row that passed is filed within a day of the window.
  const rows = normalizeIngest(result, hcKey, NOW);
  for (const row of [...(rows.body ?? []), ...(rows.sleep ?? []), ...(rows.workouts ?? [])]) {
    assert.ok(row.date >= '2026-11-20' && row.date <= '2026-11-29', row.date);
  }
});
check('sleep stages cannot add up to more than the session', () => {
  const night = { id: 's', startAt: '2026-11-26T22:00:00Z', endAt: '2026-11-27T06:00:00Z' };
  const rowOf = (stages: Array<{ type: string; startAt: string; endAt: string }>) => {
    const parsed = parsedOk(envelope({ sleep: { complete: true, sessions: [{ ...night, stages }] } }));
    assert.equal(parsed.sections.sleep?.rejected, 0);
    const [row] = normalizeIngest(parsed, hcKey, NOW).sleep ?? [];
    return [row.kind, row.minutesAsleep, row.minutesInBed, row.minutesAwake, row.stageMinutes];
  };
  // 400 copies of "deep, all night" are one night of deep sleep, not 400.
  assert.deepEqual(
    rowOf(Array.from({ length: 400 }, () => ({ type: 'deep', startAt: night.startAt, endAt: night.endAt }))),
    ['stages', 480, 480, undefined, { deep: 480 }]
  );
  // Overlapping stages sent out of order: every minute is counted once, for the stage that began first.
  assert.deepEqual(
    rowOf([
      { type: 'rem', startAt: '2026-11-27T01:00:00Z', endAt: '2026-11-27T03:00:00Z' },
      { type: 'light', startAt: '2026-11-26T22:00:00Z', endAt: '2026-11-27T02:00:00Z' },
      { type: 'awake', startAt: '2026-11-27T02:30:00Z', endAt: '2026-11-27T07:00:00Z' }, // runs past the end
    ]),
    ['stages', 300, 480, 180, { light: 240, rem: 60, awake: 180 }]
  );
  // A stage type that is not counted still uses up its time.
  assert.deepEqual(
    rowOf([
      { type: 'out_of_bed', startAt: '2026-11-26T22:00:00Z', endAt: '2026-11-27T05:00:00Z' },
      { type: 'deep', startAt: '2026-11-26T22:00:00Z', endAt: '2026-11-27T06:00:00Z' },
    ]),
    ['stages', 60, 480, undefined, { deep: 60 }]
  );
  // A phase of ten seconds is no phase: the session is not "staged" with zero minutes asleep.
  assert.deepEqual(rowOf([{ type: 'deep', startAt: night.startAt, endAt: '2026-11-26T22:00:10Z' }]), ['unknown', 480, 480, undefined, undefined]);
  // Only awake time marked: the rest of the session is the sleep.
  assert.deepEqual(rowOf([{ type: 'awake', startAt: night.startAt, endAt: '2026-11-26T23:00:00Z' }]), ['unknown', 420, 480, 60, { awake: 60 }]);
  assert.deepEqual(rowOf([{ type: 'awake', startAt: night.startAt, endAt: night.endAt }]), ['unknown', 0, 480, 480, { awake: 480 }]);
  assert.deepEqual(rowOf([{ type: 'asleep', startAt: night.startAt, endAt: '2026-11-27T05:00:00Z' }]), ['classic', 420, 480, undefined, { light: 420 }]);

  // Random stage soup: the totals never exceed the time in bed.
  const random = seededRandom(99);
  const types = ['awake', 'light', 'deep', 'rem', 'asleep', 'out_of_bed', 'unknown'];
  const minute = (n: number) => new Date(at('2026-11-26T21:00:00Z').getTime() + n * MINUTE_MS).toISOString();
  for (let round = 0; round < 200; round++) {
    const soup = Array.from({ length: 1 + Math.floor(random() * 12) }, () => {
      const start = Math.floor(random() * 600);
      return { type: pick(random, types), startAt: minute(start), endAt: minute(start + Math.floor(random() * 240)) };
    });
    const [, asleep, inBed, , stageMinutes] = rowOf(soup) as [string, number, number, number | undefined, Record<string, number> | undefined];
    const total = Object.values(stageMinutes ?? {}).reduce((sum, minutes) => sum + minutes, 0);
    assert.ok(total <= inBed && asleep >= 0 && asleep <= inBed, `round ${round}: ${total} of ${inBed}`);
    assert.ok(Object.values(stageMinutes ?? {}).every(minutes => Number.isInteger(minutes) && minutes > 0));
  }
});
check('workout active time is capped by the session; issue lines never echo client text', () => {
  const parsed = parsedOk(
    envelope({
      workouts: {
        complete: true,
        sessions: [
          { id: 'inflated', type: 'run', startAt: '2026-11-27T06:00:00Z', endAt: '2026-11-27T06:10:00Z', durationS: 172_800 },
          { id: 'paused', type: 'run', startAt: '2026-11-27T08:00:00Z', endAt: '2026-11-27T09:00:00Z', durationS: 3000.5 },
        ],
      },
    })
  );
  assert.deepEqual(normalizeIngest(parsed, hcKey, NOW).workouts?.map(row => row.durationS), [600, 3000.5]);

  const result = parseIngest(
    { ...envelope(), ['x'.repeat(300)]: 1, 'line\nbreak': 2, ok_key: 3, schemaVersion: 'secret-version', timeZone: 'secret-zone', installId: 'tiny', readAt: 'secret-date' },
    NOW
  );
  assert.equal(result.ok, false);
  if (!result.ok) {
    const text = result.issues.join('|');
    assert.ok(!/secret|xxxx|break|tiny/.test(text), text);
    assert.match(text, /Unrecognized key: \?, \?, ok_key/);
    assert.ok(result.issues.every(line => line.length < 200 && !/[\r\n]/.test(line)));
  }
});
check('parseRange: both ends are date keys, ordered, and not too far apart', () => {
  const range = (query: string, opts?: { maxDays?: number }) => parseRange(new URLSearchParams(query), opts);
  assert.deepEqual(range('from=2026-11-01&to=2026-11-28'), { from: '2026-11-01', to: '2026-11-28' });
  assert.deepEqual(range('from=2026-11-28&to=2026-11-28'), { from: '2026-11-28', to: '2026-11-28' });
  assert.equal(range('from=2026-11-01'), null);
  assert.equal(range('to=2026-11-28'), null);
  assert.equal(range('from=2026-11-28&to=2026-11-01'), null);
  assert.equal(range('from=2026-11-31&to=2026-12-01'), null);
  assert.equal(range('from=2026-11-01T00:00:00Z&to=2026-11-28'), null);
  assert.deepEqual(range('from=2025-10-25&to=2026-11-28'), { from: '2025-10-25', to: '2026-11-28' }); // 400 days
  assert.equal(range('from=2025-10-24&to=2026-11-28'), null);
  assert.deepEqual(range('from=2026-10-29&to=2026-11-28', { maxDays: 31 }), { from: '2026-10-29', to: '2026-11-28' });
  assert.equal(range('from=2026-10-28&to=2026-11-28', { maxDays: 31 }), null);
  // A limit that is not a number of days falls back to the default instead of lifting the limit.
  for (const maxDays of [Number.NaN, 0, -1, undefined]) {
    assert.equal(range('from=0001-01-01&to=9999-12-31', { maxDays }), null, String(maxDays));
    assert.deepEqual(range('from=2025-10-25&to=2026-11-28', { maxDays }), { from: '2025-10-25', to: '2026-11-28' }, String(maxDays));
  }
  assert.equal(range('from=2026-11-01&to=2026-11-28%0A'), null);
  assert.equal(range('from=__proto__&to=constructor'), null);
});

// ---------------------------------------------------------------------------
console.log('Static guards');
// ---------------------------------------------------------------------------

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative: string) => fs.readFileSync(path.join(ROOT, relative), 'utf8');

/** Source files under a repo-relative directory, as repo-relative posix paths. */
function sourceFiles(relative: string): string[] {
  const files: string[] = [];
  for (const entry of fs.readdirSync(path.join(ROOT, relative), { withFileTypes: true })) {
    const child = `${relative}/${entry.name}`;
    if (entry.isDirectory()) files.push(...sourceFiles(child));
    else if (/\.(?:[cm]?[jt]s|[jt]sx)$/.test(entry.name)) files.push(child);
  }
  return files;
}

const HEALTH_MODEL_RE = /\bHealth(?:Profile|Connection|DailyMetric|BodySample|SleepSession|Workout|ConsentEvent|GrantLedger)\b/;
const IMPORT_RES = [
  // import … from '…' / export … from '…' (the clause may span lines, but never a quote or a semicolon)
  /(?:^|[\s;}])(?:import|export)\b[^'";]*?\bfrom\s*['"]([^'"\n]+)['"]/g,
  // import '…'
  /(?:^|[\s;}])import\s*['"]([^'"\n]+)['"]/g,
  // import('…') and require('…')
  /\b(?:import|require)\s*\(\s*['"]([^'"\n]+)['"]/g,
];

/** Module specifiers of a file, resolved to repo-relative paths where they are local. */
function importsOf(file: string, source: string): string[] {
  return IMPORT_RES.flatMap(pattern => [...source.matchAll(pattern)]).map(match => {
    const specifier = match[1];
    if (specifier.startsWith('@/')) return `src/${specifier.slice(2)}`;
    if (specifier.startsWith('.')) return path.posix.normalize(path.posix.join(path.posix.dirname(file), specifier));
    return specifier;
  });
}

const isHealthModule = (resolved: string) =>
  /(?:^|\/)lib\/health(?:\/|$)/.test(resolved) || /(?:^|\/)models\/health/i.test(resolved);

/** Why a file reaches health data, or `null`. */
function healthReach(file: string, source: string): string | null {
  const imported = importsOf(file, source).find(isHealthModule);
  if (imported) return `${file} imports ${imported}`;
  const model = HEALTH_MODEL_RE.exec(source);
  return model ? `${file} mentions ${model[0]}` : null;
}

check('the guard itself catches every way of reaching health code', () => {
  const reaches = (file: string, source: string) => healthReach(file, source) !== null;
  assert.ok(reaches('src/lib/gamification/stats.ts', "import { resolveDaily } from '@/lib/health/resolve';"));
  assert.ok(reaches('src/lib/gamification/stats.ts', "import { resolveDaily } from '../health/resolve';"));
  assert.ok(reaches('src/app/api/social/feed/route.ts', "import HealthWorkout from '@/models/HealthWorkout';"));
  assert.ok(reaches('src/app/api/social/feed/route.ts', "import { User, HealthWorkout } from '@/models';"));
  assert.ok(reaches('src/app/api/public/profile/route.ts', "const { x } = await import('../../../../lib/health/store');"));
  assert.ok(reaches('src/lib/openrouter-food.ts', "const m = require('./health/resolve');"));
  assert.ok(reaches('src/lib/openrouter-run-coach.ts', "import '@/models/health-sharing-hook';"));
  assert.ok(!reaches('src/lib/gamification/stats.ts', "import { dayKey } from './streaks';\nimport { User } from '@/models';"));
  assert.ok(!reaches('src/lib/openrouter-food.ts', "import { healthyMeals } from '@/lib/meal-catalog';"));
});
check('the generic /api/db routes do not know any Health model', () => {
  for (const file of ['src/app/api/db/[collection]/route.ts', 'src/app/api/db/[collection]/[id]/route.ts']) {
    const source = read(file);
    assert.ok(source.includes('modelMap'), `${file}: modelMap not found — the guard needs updating`);
    assert.equal(HEALTH_MODEL_RE.exec(source)?.[0], undefined, file);
    // Collection names are camelCase keys of `modelMap` (`healthDailyMetrics`).
    assert.equal(/\bhealth[A-Z]\w*/.exec(source)?.[0], undefined, file);
  }
});
check('social, public, db, ads and admin code, gamification and AI code do not import health code', () => {
  const directories = [
    'src/app/api/social',
    'src/app/api/public',
    'src/app/api/db',
    'src/app/api/ads',
    // The admin panel registers no health collection in v1, and the admin role opens no health data.
    'src/app/api/admin',
    'src/lib/admin',
    'src/lib/gamification',
  ];
  const files = [
    ...directories.flatMap(directory => {
      const found = sourceFiles(directory);
      assert.ok(found.length > 0, `${directory}: no source files — the guard needs updating`);
      return found;
    }),
    ...fs
      .readdirSync(path.join(ROOT, 'src/lib'))
      .filter(name => /^(?:openrouter-|ads).*\.ts$/.test(name))
      .map(name => `src/lib/${name}`),
  ];
  assert.ok(files.some(file => file.startsWith('src/lib/openrouter-')), 'no src/lib/openrouter-*.ts files');
  assert.ok(files.some(file => file.startsWith('src/lib/ads')), 'no src/lib/ads*.ts files');
  const offenders = files.map(file => healthReach(file, read(file))).filter(Boolean);
  assert.deepEqual(offenders, []);
});
check('the pure modules stay pure: no database, env, models, next or server-only', () => {
  const allowed: Record<string, string[]> = {
    'src/lib/secret-box.ts': ['node:crypto'],
    'src/lib/health/types.ts': [],
    'src/lib/health/civil.ts': [],
    'src/lib/health/resolve.ts': ['src/lib/health/types'],
    'src/lib/health/write-plan.ts': ['src/lib/health/types', 'src/lib/health/civil'],
    'src/lib/health/schemas.ts': ['zod', 'src/lib/health/types', 'src/lib/health/civil'],
  };
  for (const [file, modules] of Object.entries(allowed)) {
    assert.deepEqual(importsOf(file, read(file)).filter(imported => !modules.includes(imported)), [], file);
  }
});

// ---------------------------------------------------------------------------
console.log('Google Health API parsers and client');
// ---------------------------------------------------------------------------

const civil = (year: number, month: number, day: number) => ({ year, month, day });
const nov = (day: number) => ({ date: civil(2026, 11, day) });

check('rollup: int64 strings, a zero day, a day without data, bad points', () => {
  const response = {
    rollupDataPoints: [
      { civilStartTime: nov(27), civilEndTime: { ...nov(27), time: { hours: 23, minutes: 59, seconds: 59 } }, steps: { countSum: '8430' } },
      // Worn, nothing counted: proto3 does not print the zero.
      { civilStartTime: nov(26), steps: {} },
      // Not worn: no value object at all. The day must stay without a value.
      { civilStartTime: nov(25), civilEndTime: nov(25) },
      { civilStartTime: nov(24), steps: { countSum: '200001' } },
      { civilStartTime: { date: { year: 2026, month: 11 } }, steps: { countSum: '5' } },
      { civilStartTime: nov(23), steps: { countSum: 'many' } },
      'junk',
    ],
  };
  assert.deepEqual(parseRollupPoints('steps', response), { values: { '2026-11-27': 8430, '2026-11-26': 0 }, skipped: 4 });
  // A response for another type holds no steps: nothing, and nothing malformed either.
  assert.deepEqual(parseRollupPoints('distance', response), { values: {}, skipped: 1 });
});
check('rollup: units and fields per type', () => {
  const one = (value: object) => ({ rollupDataPoints: [{ civilStartTime: nov(27), ...value }] });
  const day = (type: Parameters<typeof parseRollupPoints>[0], value: object) =>
    parseRollupPoints(type, one(value)).values['2026-11-27'];
  assert.equal(day('distance', { distance: { millimetersSum: '5432100' } }), 5432.1);
  assert.equal(day('distance', { distance: {} }), 0);
  assert.equal(day('total-calories', { totalCalories: { kcalSum: 2345.6 } }), 2345.6);
  assert.equal(day('active-energy-burned', { activeEnergyBurned: { kcalSum: 512.4 } }), 512.4);
  assert.equal(day('active-energy-burned', { activeEnergyBurned: {} }), 0);
  // Light minutes are not "active minutes"; a level without a sum is a zero.
  const levels = (...entries: object[]) => ({ activeMinutes: { activeMinutesRollupByActivityLevel: entries } });
  assert.equal(
    day(
      'active-minutes',
      levels(
        { activityLevel: 'LIGHT', activeMinutesSum: '200' },
        { activityLevel: 'MODERATE', activeMinutesSum: '20' },
        { activityLevel: 'VIGOROUS', activeMinutesSum: '7' }
      )
    ),
    27
  );
  assert.equal(day('active-minutes', levels({ activityLevel: 'MODERATE' }, { activityLevel: 'VIGOROUS', activeMinutesSum: '4' })), 4);
  assert.equal(day('active-minutes', { activeMinutes: {} }), 0);
  assert.equal(day('active-minutes', levels({ activityLevel: 'VIGOROUS', activeMinutesSum: '1441' })), undefined);
  assert.equal(day('total-calories', { totalCalories: { kcalSum: -1 } }), undefined);
});
check('rollup and list parsers survive an empty or broken response', () => {
  for (const response of [{}, { rollupDataPoints: 'x', dataPoints: 7 }, null, undefined, 'text', []]) {
    assert.deepEqual(parseRollupPoints('steps', response), { values: {}, skipped: 0 });
    assert.deepEqual(parseDailyPoints('daily-resting-heart-rate', response), { values: {}, skipped: 0 });
    assert.deepEqual(parseBodySamples('weight', response), { rows: [], skipped: 0 });
    assert.deepEqual(parseSleep(response), { rows: [], skipped: 0 });
    assert.deepEqual(parseExercise(response), { rows: [], skipped: 0 });
  }
});
check('daily points: resting heart rate and HRV', () => {
  const rhr = (day: number, payload: object) => ({
    dataPointName: `users/1/dataTypes/daily-resting-heart-rate/dataPoints/rhr-${day}`,
    dailyRestingHeartRate: { date: civil(2026, 11, day), ...payload },
  });
  assert.deepEqual(
    parseDailyPoints('daily-resting-heart-rate', {
      dataPoints: [
        rhr(27, { beatsPerMinute: '54', dailyRestingHeartRateMetadata: { calculationMethod: 'WITH_SLEEP' } }),
        rhr(26, { beatsPerMinute: '300' }),
        rhr(25, {}),
        { dataPointName: 'x', dailyRestingHeartRate: { beatsPerMinute: '50' } },
        { dataPointName: 'y' },
      ],
    }),
    { values: { '2026-11-27': 54 }, skipped: 4 }
  );
  assert.deepEqual(
    parseDailyPoints('daily-heart-rate-variability', {
      dataPoints: [
        // The list form wraps the same payload with `name` and `dataSource`.
        {
          name: 'users/1/dataTypes/daily-heart-rate-variability/dataPoints/hrv-27',
          dataSource: { platform: 'FITBIT' },
          dailyHeartRateVariability: {
            date: civil(2026, 11, 27),
            averageHeartRateVariabilityMilliseconds: 46.3,
            nonRemHeartRateBeatsPerMinute: '57',
          },
        },
        // Other metrics only: fine, but no value for us.
        { dataPointName: 'hrv-26', dailyHeartRateVariability: { date: civil(2026, 11, 26), entropy: 2.8 } },
        { dataPointName: 'hrv-25', dailyHeartRateVariability: { date: civil(2026, 11, 25), averageHeartRateVariabilityMilliseconds: 501 } },
      ],
    }),
    { values: { '2026-11-27': 46.3 }, skipped: 1 }
  );
});
check('body samples: grams to kilograms, offsets, a sample without a name', () => {
  const sampleTime = { physicalTime: '2026-11-27T06:41:00Z', utcOffset: '3600s', civilTime: { ...nov(27), time: { hours: 7, minutes: 41 } } };
  assert.deepEqual(
    parseBodySamples('weight', {
      dataPoints: [
        { name: 'users/1/dataTypes/weight/dataPoints/w1', dataSource: { platform: 'FITBIT' }, weight: { sampleTime, weightGrams: 80456.7 } },
        // No civil time: the day comes from the offset, here the next civil day.
        { name: 'w2', weight: { sampleTime: { physicalTime: '2026-11-27T23:30:00Z', utcOffset: '3600s' }, weightGrams: 80500 } },
        { name: 'w3', weight: { sampleTime, weightGrams: 5000 } },
        { name: 'w4', weight: { weightGrams: 80000 } },
        { name: 'w5', weight: { sampleTime: { physicalTime: 'yesterday' }, weightGrams: 80000 } },
        { name: 'w6', bodyFat: { sampleTime, percentage: 20 } },
      ],
    }),
    {
      rows: [
        { kind: 'weight', sourceId: 'users/1/dataTypes/weight/dataPoints/w1', at: at('2026-11-27T06:41:00Z'), offsetMin: 60, date: '2026-11-27', value: 80.46 },
        { kind: 'weight', sourceId: 'w2', at: at('2026-11-27T23:30:00Z'), offsetMin: 60, date: '2026-11-28', value: 80.5 },
      ],
      skipped: 4,
    }
  );
  assert.deepEqual(
    parseBodySamples('body_fat', {
      dataPoints: [
        // The docs' own example, minus the `name` that only some points carry.
        {
          dataSource: { recordingMethod: 'UNKNOWN', platform: 'GOOGLE_WEB_API' },
          bodyFat: {
            sampleTime: {
              physicalTime: '2026-03-10T10:00:00Z',
              utcOffset: '0s',
              civilTime: { date: civil(2026, 3, 10), time: { hours: 10 } },
            },
            percentage: 19.44,
          },
        },
        { name: 'f2', bodyFat: { sampleTime, percentage: 81 } },
      ],
    }),
    {
      rows: [{ kind: 'body_fat', sourceId: 't:2026-03-10T10:00:00Z', at: at('2026-03-10T10:00:00Z'), offsetMin: 0, date: '2026-03-10', value: 19.4 }],
      skipped: 1,
    }
  );
});
check('sleep: summary minutes, phase totals, the wake-up day, no timeline', () => {
  const night = {
    dataPointName: 'users/1/dataTypes/sleep/dataPoints/sleep-20261127',
    sleep: {
      interval: {
        startTime: '2026-11-26T22:10:00Z',
        startUtcOffset: '3600s',
        endTime: '2026-11-27T05:40:00Z',
        endUtcOffset: '3600s',
        civilStartTime: { ...nov(26), time: { hours: 23, minutes: 10 } },
        civilEndTime: { ...nov(27), time: { hours: 6, minutes: 40 } },
      },
      type: 'STAGES',
      stages: [{ startTime: '2026-11-26T22:10:00Z', endTime: '2026-11-26T22:22:00Z', type: 'AWAKE' }],
      summary: {
        minutesInSleepPeriod: '450',
        minutesAsleep: '415',
        minutesAwake: '35',
        minutesToFallAsleep: '12',
        stagesSummary: [
          { type: 'AWAKE', minutes: '35', count: '6' },
          { type: 'LIGHT', minutes: '230', count: '11' },
          { type: 'DEEP', minutes: '85', count: '5' },
          { type: 'REM', minutes: '100', count: '5' },
        ],
      },
      metadata: { mainSleep: true, processed: true, stagesStatus: 'SUCCEEDED' },
      createTime: '2026-11-27T05:49:00Z',
      updateTime: '2026-11-27T05:52:31.412Z',
    },
  };
  const nap = {
    dataPointName: 'nap-1',
    sleep: {
      // No civil end time: 23:30 UTC at +01:00 is already the next day.
      interval: { startTime: '2026-11-27T22:50:00Z', startUtcOffset: '3600s', endTime: '2026-11-27T23:30:00Z', endUtcOffset: '3600s' },
      type: 'CLASSIC',
      summary: {
        minutesInSleepPeriod: '40',
        minutesAsleep: '36',
        stagesSummary: [{ type: 'ASLEEP', minutes: '36', count: '2' }, { type: 'RESTLESS', minutes: '4', count: '1' }],
      },
      metadata: { nap: true, processed: true },
    },
  };
  const unprocessed = {
    dataPointName: 'raw-1',
    sleep: { interval: { startTime: '2026-11-25T22:00:00Z', endTime: '2026-11-26T05:00:00Z', civilEndTime: nov(26) } },
  };
  const parsed = parseSleep({
    dataPoints: [
      night,
      nap,
      unprocessed,
      { sleep: night.sleep },
      { dataPointName: 'backwards', sleep: { interval: { startTime: '2026-11-27T05:40:00Z', endTime: '2026-11-26T22:10:00Z' } } },
      { dataPointName: 'no-interval', sleep: { type: 'STAGES' } },
    ],
  });
  assert.deepEqual(parsed, {
    rows: [
      {
        sourceId: 'users/1/dataTypes/sleep/dataPoints/sleep-20261127',
        startAt: at('2026-11-26T22:10:00Z'),
        endAt: at('2026-11-27T05:40:00Z'),
        date: '2026-11-27',
        isMainSleep: true,
        kind: 'stages',
        minutesAsleep: 415,
        minutesInBed: 450,
        minutesAwake: 35,
        stageMinutes: { awake: 35, light: 230, deep: 85, rem: 100 },
        sourceUpdatedAt: at('2026-11-27T05:52:31.412Z'),
      },
      {
        sourceId: 'nap-1',
        startAt: at('2026-11-27T22:50:00Z'),
        endAt: at('2026-11-27T23:30:00Z'),
        date: '2026-11-28',
        isMainSleep: false,
        kind: 'classic',
        minutesAsleep: 36,
        minutesInBed: 40,
        minutesAwake: 0,
      },
      {
        sourceId: 'raw-1',
        startAt: at('2026-11-25T22:00:00Z'),
        endAt: at('2026-11-26T05:00:00Z'),
        date: '2026-11-26',
        kind: 'unknown',
        minutesAsleep: 420,
        minutesInBed: 420,
      },
    ],
    skipped: 3,
  });
});
check('exercise: type mapping, metrics, the start day', () => {
  const exercise = (id: string, exerciseType: string | undefined, extra: object = {}) => ({
    dataPointName: `users/1/dataTypes/exercise/dataPoints/${id}`,
    exercise: {
      interval: {
        startTime: '2026-11-24T17:05:00Z',
        startUtcOffset: '3600s',
        endTime: '2026-11-24T17:36:30Z',
        endUtcOffset: '3600s',
        civilStartTime: { ...nov(24), time: { hours: 18, minutes: 5 } },
        civilEndTime: { ...nov(24), time: { hours: 18, minutes: 36, seconds: 30 } },
      },
      exerciseType,
      ...extra,
    },
  });
  const run = exercise('run-1', 'RUNNING', {
    displayName: 'Run',
    activeDuration: '1800s',
    metricsSummary: {
      distanceMillimeters: 5000000,
      caloriesKcal: 380,
      averageHeartRateBeatsPerMinute: '148',
      steps: '6200',
      averagePaceSecondsPerMeter: 0.36,
      elevationGainMillimeters: 42000,
    },
    exerciseMetadata: { hasGps: true },
    createTime: '2026-11-24T17:45:30Z',
    updateTime: '2026-11-24T17:46:02Z',
  });
  const parsed = parseExercise({
    dataPoints: [
      run,
      // Only the session length is known, and a pulse nobody has.
      exercise('sup-1', 'PADDLEBOARDING', { displayName: ` ${'x'.repeat(200)} `, metricsSummary: { averageHeartRateBeatsPerMinute: '400', caloriesKcal: 210 } }),
      { dataPointName: 'no-interval', exercise: { exerciseType: 'RUNNING' } },
      { exercise: run.exercise },
    ],
  });
  assert.equal(parsed.skipped, 2);
  assert.deepEqual(parsed.rows, [
    {
      sourceId: 'users/1/dataTypes/exercise/dataPoints/run-1',
      activityType: 'run',
      rawType: 'RUNNING',
      title: 'Run',
      startAt: at('2026-11-24T17:05:00Z'),
      endAt: at('2026-11-24T17:36:30Z'),
      date: '2026-11-24',
      durationS: 1800,
      distanceM: 5000,
      kcal: 380,
      avgHr: 148,
      steps: 6200,
      elevationGainM: 42,
      sourceUpdatedAt: at('2026-11-24T17:46:02Z'),
    },
    {
      sourceId: 'users/1/dataTypes/exercise/dataPoints/sup-1',
      activityType: 'other',
      rawType: 'PADDLEBOARDING',
      title: 'x'.repeat(120),
      startAt: at('2026-11-24T17:05:00Z'),
      endAt: at('2026-11-24T17:36:30Z'),
      date: '2026-11-24',
      durationS: 1890,
      kcal: 210,
    },
  ]);

  const typeOf = (exerciseType: string | undefined) =>
    parseExercise({ dataPoints: [exercise('t', exerciseType)] }).rows[0]?.activityType;
  const expected: Array<[string | undefined, string]> = [
    ['RUNNING', 'run'],
    ['TREADMILL', 'run'],
    ['TRAIL_RUN', 'run'],
    ['WALKING', 'walk'],
    ['TREADMILL_WALK', 'walk'],
    // A walk, although the name holds "WEIGHT".
    ['WALK_WITH_WEIGHTS', 'walk'],
    ['HIKING', 'hike'],
    ['BIKING', 'ride'],
    ['SPINNING', 'ride'],
    ['HAND_CYCLING', 'ride'],
    ['SWIMMING', 'swim'],
    ['OPEN_WATER_SWIM', 'swim'],
    ['WEIGHTLIFTING', 'strength'],
    ['STRENGTH_TRAINING', 'strength'],
    ['CROSSFIT', 'strength'],
    ['WORKOUT', 'strength'],
    ['YOGA', 'other'],
    ['SOMETHING_GOOGLE_ADDS_NEXT_YEAR', 'other'],
    [undefined, 'other'],
  ];
  for (const [exerciseType, activityType] of expected) assert.equal(typeOf(exerciseType), activityType, String(exerciseType));
});

/** Runs an async scenario, then reports it through `check` like every other case. */
async function checkAsync(name: string, fn: () => Promise<void>) {
  let failure: { error: unknown } | undefined;
  try {
    await fn();
  } catch (error) {
    failure = { error };
  }
  check(name, () => {
    if (failure) throw failure.error;
  });
}

type FakeReply = { status?: number; body?: unknown; headers?: Record<string, string> } | 'network-error';
interface FakeCall {
  method: string;
  /** Exactly what the client asked for. */
  raw: string;
  url: URL;
  headers: Record<string, string>;
  body: any;
}

/** A scripted Google: answers from a list (or a function), records every request, sleep and token request. */
function fakeGoogle(replies: FakeReply[] | ((call: FakeCall, index: number) => FakeReply)) {
  const calls: FakeCall[] = [];
  const sleeps: number[] = [];
  const tokenRequests: Array<boolean | undefined> = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const call: FakeCall = {
      method: init?.method ?? 'GET',
      raw: String(input),
      url: new URL(String(input)),
      headers: { ...(init?.headers as Record<string, string>) },
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    const reply = typeof replies === 'function' ? replies(call, calls.length - 1) : replies[calls.length - 1];
    if (reply === undefined || reply === 'network-error') throw new TypeError('fetch failed');
    return new Response(reply.body === undefined ? '' : JSON.stringify(reply.body), {
      status: reply.status ?? 200,
      headers: reply.headers,
    });
  }) as typeof fetch;
  const client = (opts: { maxRequests?: number; minIntervalMs?: number } = {}) =>
    createGoogleHealthClient({
      getAccessToken: async force => {
        tokenRequests.push(force);
        return force ? 'TOKEN-TWO' : 'TOKEN-ONE';
      },
      fetchImpl,
      apiBaseUrl: 'https://health.test/v4',
      minIntervalMs: 0,
      sleep: async ms => {
        sleeps.push(ms);
      },
      ...opts,
    });
  return { calls, sleeps, tokenRequests, client };
}

/** A Google error envelope. Its message must never reach our errors or logs. */
const googleError = (code: number, status: string, reason?: string): FakeReply => ({
  status: code,
  body: {
    error: {
      code,
      message: 'UPSTREAM-MESSAGE quoting the request',
      status,
      details: reason ? [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason, domain: 'health.googleapis.com' }] : [],
    },
  },
});

async function apiError(promise: Promise<unknown>): Promise<GoogleHealthApiError> {
  let error: unknown;
  try {
    await promise;
  } catch (thrown) {
    error = thrown;
  }
  assert.ok(error instanceof GoogleHealthApiError, `expected a GoogleHealthApiError, got ${inspect(error)}`);
  assert.ok(!error.message.includes('UPSTREAM'), 'the upstream message leaked into the error');
  return error;
}
const errorShape = (error: GoogleHealthApiError) => ({ code: error.code, status: error.status, reason: error.reason });
const queryOf = (call: FakeCall) => Object.fromEntries(call.url.searchParams);

// The client reports its retries with `healthLog`; kept off the output and inspected at the end.
const clientLog: string[] = [];
const consoleInfo = console.info;
console.info = (...args: unknown[]) => {
  clientLog.push(args.map(String).join(' '));
};

await checkAsync('client: URL, encoded query, bearer token, empty answer', async () => {
  const google = fakeGoogle([{ body: { dataPoints: [{ a: 1 }] } }, {}]);
  const client = google.client();
  const filter = 'sleep.interval.end_time >= "2026-11-01T00:00:00Z"';
  assert.deepEqual(
    await client.get('/users/me/dataTypes/sleep/dataPoints:reconcile', { pageSize: 25, filter, pageToken: undefined }),
    { dataPoints: [{ a: 1 }] }
  );
  assert.equal(
    google.calls[0].raw,
    'https://health.test/v4/users/me/dataTypes/sleep/dataPoints:reconcile' +
      '?pageSize=25&filter=sleep.interval.end_time%20%3E%3D%20%222026-11-01T00%3A00%3A00Z%22'
  );
  assert.equal(google.calls[0].method, 'GET');
  assert.equal(google.calls[0].headers.Authorization, 'Bearer TOKEN-ONE');
  // proto3 JSON: an empty list is no field at all, and an empty body is an empty object.
  assert.deepEqual(await client.get('/users/me/identity'), {});
  assert.equal(google.calls[1].raw, 'https://health.test/v4/users/me/identity');
  assert.equal(client.requestCount, 2);
  assert.deepEqual(google.sleeps, []);
});
await checkAsync('client: POST sends a JSON body', async () => {
  const google = fakeGoogle([{ body: { rollupDataPoints: [] } }]);
  const body = { range: { start: { date: civil(2026, 11, 1) } }, windowSizeDays: 1 };
  assert.deepEqual(await google.client().post('/users/me/dataTypes/steps/dataPoints:dailyRollUp', body), { rollupDataPoints: [] });
  const [call] = google.calls;
  assert.equal(call.method, 'POST');
  assert.equal(call.raw, 'https://health.test/v4/users/me/dataTypes/steps/dataPoints:dailyRollUp');
  assert.equal(call.headers['Content-Type'], 'application/json');
  assert.deepEqual(call.body, body);
});
await checkAsync('collectPages: follows nextPageToken in the query (GET) and in the body (POST)', async () => {
  const viaGet = fakeGoogle([
    { body: { dataPoints: [1, 2], nextPageToken: 'p2' } },
    { body: { dataPoints: [3], nextPageToken: 'p3' } },
    { body: {} },
  ]);
  const params = { pageSize: 2, filter: 'weight.sample_time.physical_time >= "2026-11-01T00:00:00Z"' };
  assert.deepEqual(await collectPages(viaGet.client(), 'get', '/list', params, 'dataPoints'), { items: [1, 2, 3], complete: true });
  const sent = { pageSize: '2', filter: params.filter };
  assert.deepEqual(viaGet.calls.map(queryOf), [sent, { ...sent, pageToken: 'p2' }, { ...sent, pageToken: 'p3' }]);

  const viaPost = fakeGoogle([
    { body: { rollupDataPoints: ['a'], nextPageToken: 'p2' } },
    { body: { rollupDataPoints: ['b'], nextPageToken: '' } },
  ]);
  const body = { range: { start: 1, end: 2 }, windowSizeDays: 1 };
  assert.deepEqual(await collectPages(viaPost.client(), 'post', '/rollup', body, 'rollupDataPoints'), { items: ['a', 'b'], complete: true });
  // Every other field is repeated unchanged: the token belongs to that exact request.
  assert.deepEqual(viaPost.calls.map(call => call.body), [body, { ...body, pageToken: 'p2' }]);
  assert.deepEqual(body, { range: { start: 1, end: 2 }, windowSizeDays: 1 });
});
await checkAsync('collectPages: a page cap or a repeated token means "not complete"', async () => {
  const endless = fakeGoogle((_call, index) => ({ body: { items: [index], nextPageToken: `p${index + 1}` } }));
  assert.deepEqual(await collectPages(endless.client(), 'get', '/list', {}, 'items', { maxPages: 3 }), { items: [0, 1, 2], complete: false });
  assert.equal(endless.calls.length, 3);

  const stuck = fakeGoogle(() => ({ body: { items: ['x'], nextPageToken: 'same' } }));
  assert.deepEqual(await collectPages(stuck.client(), 'get', '/list', {}, 'items'), { items: ['x', 'x'], complete: false });
  assert.equal(stuck.calls.length, 2);
});
await checkAsync('client: a 429 is retried after a backoff, Retry-After is honoured', async () => {
  const google = fakeGoogle([googleError(429, 'RESOURCE_EXHAUSTED', 'RATE_LIMIT_EXCEEDED'), { body: { ok: true } }]);
  const client = google.client();
  assert.deepEqual(await client.get('/x'), { ok: true });
  assert.equal(client.requestCount, 2);
  assert.equal(google.sleeps.length, 1);
  assert.ok(google.sleeps[0] >= 500 && google.sleeps[0] <= 1500, `backoff ${google.sleeps[0]}`);

  const asked = fakeGoogle([{ status: 503, headers: { 'Retry-After': '7' } }, { body: { ok: true } }]);
  assert.deepEqual(await asked.client().get('/x'), { ok: true });
  assert.deepEqual(asked.sleeps, [7000]);

  // An hour is not waited out inside a run.
  const later = fakeGoogle([{ status: 429, headers: { 'Retry-After': '3600' } }]);
  assert.deepEqual(errorShape(await apiError(later.client().get('/x'))), { code: 'rate_limited', status: 429, reason: undefined });
  assert.deepEqual(later.sleeps, []);
});
await checkAsync('client: three retries, then rate_limited or upstream_unavailable', async () => {
  const limited = fakeGoogle(() => googleError(429, 'RESOURCE_EXHAUSTED', 'RATE_LIMIT_EXCEEDED'));
  assert.deepEqual(errorShape(await apiError(limited.client().get('/x'))), {
    code: 'rate_limited',
    status: 429,
    reason: 'RATE_LIMIT_EXCEEDED',
  });
  assert.equal(limited.calls.length, 4);
  assert.equal(limited.sleeps.length, 3);
  limited.sleeps.forEach((ms, retry) => {
    assert.ok(ms >= 500 * 2 ** retry && ms <= 1500 * 2 ** retry, `backoff ${retry}: ${ms}`);
  });

  for (const status of [503, 504]) {
    const down = fakeGoogle(() => googleError(status, 'UNAVAILABLE'));
    assert.deepEqual(errorShape(await apiError(down.client().get('/x'))), { code: 'upstream_unavailable', status, reason: 'UNAVAILABLE' });
    assert.equal(down.calls.length, 4);
  }

  const offline = fakeGoogle(() => 'network-error');
  assert.deepEqual(errorShape(await apiError(offline.client().get('/x'))), { code: 'upstream_unavailable', status: 0, reason: undefined });
  assert.equal(offline.calls.length, 4);

  const flaky = fakeGoogle(['network-error', { body: { ok: true } }]);
  assert.deepEqual(await flaky.client().get('/x'), { ok: true });

  // Other errors are not retried.
  const broken = fakeGoogle([googleError(500, 'INTERNAL')]);
  assert.equal((await apiError(broken.client().get('/x'))).code, 'upstream_unavailable');
  assert.equal(broken.calls.length, 1);
});
await checkAsync('client: a 401 forces one new token; a second 401 is final', async () => {
  const expired = googleError(401, 'UNAUTHENTICATED', 'INVALID_AUTHENTICATOR');
  const once = fakeGoogle([expired, { body: { ok: true } }]);
  assert.deepEqual(await once.client().get('/x'), { ok: true });
  assert.deepEqual(once.tokenRequests, [undefined, true]);
  assert.deepEqual(once.calls.map(call => call.headers.Authorization), ['Bearer TOKEN-ONE', 'Bearer TOKEN-TWO']);
  assert.deepEqual(once.sleeps, []);

  const twice = fakeGoogle(() => expired);
  assert.deepEqual(errorShape(await apiError(twice.client().get('/x'))), {
    code: 'unauthenticated',
    status: 401,
    reason: 'INVALID_AUTHENTICATOR',
  });
  assert.deepEqual(twice.tokenRequests, [undefined, true]);
  assert.equal(twice.calls.length, 2);

  // What the token source throws (the grant is gone) reaches the caller as it is.
  const gone = new Error('grant gone');
  const client = createGoogleHealthClient({
    getAccessToken: async () => {
      throw gone;
    },
    fetchImpl: (async () => assert.fail('nothing may be sent without a token')) as typeof fetch,
    apiBaseUrl: 'https://health.test/v4',
  });
  await assert.rejects(client.get('/x'), error => error === gone);
  assert.equal(client.requestCount, 0);
});
await checkAsync('client: error codes from the Google envelope', async () => {
  const codeFor = async (reply: FakeReply) => errorShape(await apiError(fakeGoogle([reply]).client().get('/x')));
  assert.deepEqual(await codeFor(googleError(403, 'PERMISSION_DENIED', 'MISSING_OAUTH_SCOPE')), {
    code: 'scope_missing',
    status: 403,
    reason: 'MISSING_OAUTH_SCOPE',
  });
  assert.equal((await codeFor(googleError(403, 'PERMISSION_DENIED', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT'))).code, 'scope_missing');
  assert.equal(
    (await codeFor({ status: 403, headers: { 'WWW-Authenticate': 'Bearer error="insufficient_scope"' } })).code,
    'scope_missing'
  );
  // A legacy Fitbit login: "The caller does not have permission", without a reason of its own.
  assert.deepEqual(await codeFor(googleError(403, 'PERMISSION_DENIED')), { code: 'forbidden', status: 403, reason: 'PERMISSION_DENIED' });
  assert.deepEqual(await codeFor(googleError(400, 'FAILED_PRECONDITION', 'ACCOUNT_NOT_LINKED')), {
    code: 'no_health_profile',
    status: 400,
    reason: 'ACCOUNT_NOT_LINKED',
  });
  assert.deepEqual(await codeFor(googleError(400, 'INVALID_ARGUMENT', 'INVALID_ROLLUP_QUERY_DURATION')), {
    code: 'invalid_request',
    status: 400,
    reason: 'INVALID_ROLLUP_QUERY_DURATION',
  });
  assert.deepEqual(await codeFor(googleError(404, 'NOT_FOUND')), { code: 'unknown', status: 404, reason: 'NOT_FOUND' });
  // Free text in a reason field is not a reason; neither is an HTML error page.
  assert.equal((await codeFor({ status: 400, body: { error: { details: [{ reason: 'see the UPSTREAM docs' }] } } })).reason, undefined);
  assert.deepEqual(await codeFor({ status: 400, body: '<html>UPSTREAM</html>' }), { code: 'invalid_request', status: 400, reason: undefined });
});
await checkAsync('client: the request budget, retries included', async () => {
  const google = fakeGoogle(() => ({ body: {} }));
  const client = google.client({ maxRequests: 2 });
  await client.get('/a');
  await client.get('/b');
  assert.deepEqual(errorShape(await apiError(client.get('/c'))), { code: 'budget_exhausted', status: 0, reason: undefined });
  // Refused before anything is sent.
  assert.equal(google.calls.length, 2);
  assert.equal(client.requestCount, 2);

  const limited = fakeGoogle(() => googleError(429, 'RESOURCE_EXHAUSTED'));
  assert.equal((await apiError(limited.client({ maxRequests: 2 }).get('/x'))).code, 'budget_exhausted');
  assert.equal(limited.calls.length, 2);
});
await checkAsync('client: requests are spaced out', async () => {
  const google = fakeGoogle(() => ({ body: {} }));
  const client = google.client({ minIntervalMs: 60_000 });
  await client.get('/a');
  assert.deepEqual(google.sleeps, []);
  await client.get('/b');
  assert.equal(google.sleeps.length, 1);
  assert.ok(google.sleeps[0] > 59_000 && google.sleeps[0] <= 60_000, `waited ${google.sleeps[0]}`);
});

const rollupPoint = (date: { year: number; month: number; day: number }, value: object) => ({
  civilStartTime: { date },
  civilEndTime: { date, time: { hours: 23, minutes: 59, seconds: 59 } },
  ...value,
});
const midnight = { hours: 0, minutes: 0, seconds: 0, nanos: 0 };

await checkAsync('fetchDailyRollup: 30 days of total-calories take three requests, steps one', async () => {
  const range = { from: '2026-10-29', toExclusive: '2026-11-28' };
  const calories = fakeGoogle(call => ({
    body: { rollupDataPoints: [rollupPoint(call.body.range.start.date, { totalCalories: { kcalSum: 2000 + call.body.range.start.date.day } })] },
  }));
  const fetched = await fetchDailyRollup(calories.client(), 'total-calories', range);
  assert.deepEqual(fetched, {
    result: {
      field: 'totalKcal',
      values: { '2026-10-29': 2029, '2026-11-12': 2012, '2026-11-26': 2026 },
      scope: range,
    },
    complete: true,
    skipped: 0,
  });
  assert.deepEqual(
    calories.calls.map(call => [call.body.range.start.date, call.body.range.end.date]),
    [
      [civil(2026, 10, 29), civil(2026, 11, 12)],
      [civil(2026, 11, 12), civil(2026, 11, 26)],
      [civil(2026, 11, 26), civil(2026, 11, 28)],
    ]
  );
  const [first] = calories.calls;
  assert.equal(first.method, 'POST');
  assert.equal(first.url.pathname, '/v4/users/me/dataTypes/total-calories/dataPoints:dailyRollUp');
  assert.deepEqual(first.body, {
    range: {
      start: { date: civil(2026, 10, 29), time: midnight },
      end: { date: civil(2026, 11, 12), time: midnight },
    },
    windowSizeDays: 1,
    dataSourceFamily: 'users/me/dataSourceFamilies/all-sources',
  });

  const steps = fakeGoogle([
    {
      body: {
        rollupDataPoints: [
          rollupPoint(civil(2026, 11, 27), { steps: { countSum: '8430' } }),
          rollupPoint(civil(2026, 11, 26), { steps: {} }),
          rollupPoint(civil(2026, 12, 24), { steps: { countSum: '1' } }),
        ],
      },
    },
  ]);
  assert.deepEqual(await fetchDailyRollup(steps.client(), 'steps', range), {
    // The day outside the range is not written: nothing could ever prune it.
    result: { field: 'steps', values: { '2026-11-27': 8430, '2026-11-26': 0 }, scope: range },
    complete: true,
    skipped: 1,
  });
  assert.equal(steps.calls.length, 1);
  assert.equal(steps.calls[0].url.pathname, '/v4/users/me/dataTypes/steps/dataPoints:dailyRollUp');
});
await checkAsync('fetchDailyRollup: a page cap keeps the values and forbids pruning', async () => {
  const endless = fakeGoogle((_call, index) => ({
    body: {
      rollupDataPoints: index === 0 ? [rollupPoint(civil(2026, 11, 27), { steps: { countSum: '8430' } })] : undefined,
      nextPageToken: `p${index + 1}`,
    },
  }));
  const fetched = await fetchDailyRollup(endless.client(), 'steps', { from: '2026-11-20', toExclusive: '2026-11-28' });
  assert.deepEqual(fetched, {
    result: { field: 'steps', values: { '2026-11-27': 8430 }, scope: NO_PRUNE_SCOPE },
    complete: false,
    skipped: 0,
  });
  assert.equal(endless.calls.length, 40);
  assert.equal(endless.calls[1].body.pageToken, 'p1');
  assert.deepEqual(endless.calls[1].body.range, endless.calls[0].body.range);

  // Written, and the stored day the answer did not mention stays.
  const plan = planDailyWrite([{ ...google, date: '2026-11-22', steps: 5000 }], [fetched.result]);
  assert.deepEqual(plan.deletes, []);
  assert.deepEqual(plan.upserts, [{ date: '2026-11-27', set: { steps: 8430 }, unset: [] }]);
});
await checkAsync('fetchDailyRollup: a refused future end is clipped to tomorrow (UTC), once', async () => {
  const refused = googleError(400, 'INVALID_ARGUMENT', 'INVALID_ARGUMENT');
  const google = fakeGoogle([refused, { body: { rollupDataPoints: [rollupPoint(civil(2026, 11, 28), { steps: { countSum: '120' } })] } }]);
  const fetched = await fetchDailyRollup(
    google.client(),
    'steps',
    { from: '2026-11-25', toExclusive: '2026-11-30' },
    { todayUtc: '2026-11-28' }
  );
  assert.deepEqual(google.calls.map(call => call.body.range.end.date), [civil(2026, 11, 30), civil(2026, 11, 29)]);
  // The scope is what was really read, not what was asked for.
  assert.deepEqual(fetched, {
    result: { field: 'steps', values: { '2026-11-28': 120 }, scope: { from: '2026-11-25', toExclusive: '2026-11-29' } },
    complete: true,
    skipped: 0,
  });

  // An end that is not in the future has no second try.
  const plain = fakeGoogle([refused]);
  const error = await apiError(
    fetchDailyRollup(plain.client(), 'steps', { from: '2026-11-25', toExclusive: '2026-11-29' }, { todayUtc: '2026-11-28' })
  );
  assert.equal(error.code, 'invalid_request');
  assert.equal(plain.calls.length, 1);

  await assert.rejects(fetchDailyRollup(plain.client(), 'steps', { from: '2026-11-25', toExclusive: 'tomorrow' }), RangeError);
});
await checkAsync('fetchDailyPoints: reconcile with a date filter, the scope mirrors the range', async () => {
  const google = fakeGoogle([
    {
      body: {
        dataPoints: [
          { dataPointName: 'rhr-26', dailyRestingHeartRate: { date: civil(2026, 11, 26), beatsPerMinute: '54' } },
          { dataPointName: 'rhr-24', dailyRestingHeartRate: { date: civil(2026, 11, 24), beatsPerMinute: '55' } },
        ],
      },
    },
    {},
  ]);
  const client = google.client();
  assert.deepEqual(await fetchDailyPoints(client, 'daily-resting-heart-rate', { from: '2026-11-25' }), {
    result: { field: 'restingHr', values: { '2026-11-26': 54 }, scope: { from: '2026-11-25' } },
    complete: true,
    skipped: 1,
  });
  assert.equal(google.calls[0].method, 'GET');
  assert.equal(google.calls[0].url.pathname, '/v4/users/me/dataTypes/daily-resting-heart-rate/dataPoints:reconcile');
  assert.deepEqual(queryOf(google.calls[0]), { pageSize: '1000', filter: 'daily_resting_heart_rate.date >= "2026-11-25"' });

  const range = { from: '2026-10-01', toExclusive: '2026-11-01' };
  assert.deepEqual(await fetchDailyPoints(client, 'daily-heart-rate-variability', range), {
    result: { field: 'hrvMs', values: {}, scope: range },
    complete: true,
    skipped: 0,
  });
  assert.equal(google.calls[1].url.pathname, '/v4/users/me/dataTypes/daily-heart-rate-variability/dataPoints:reconcile');
  assert.equal(
    queryOf(google.calls[1]).filter,
    'daily_heart_rate_variability.date >= "2026-10-01" AND daily_heart_rate_variability.date < "2026-11-01"'
  );
});
await checkAsync('fetchBodySamples and fetchSleep: physical-time filters, rows cut to the window', async () => {
  const start = at('2026-11-21T00:00:00Z');
  const end = at('2026-11-28T00:00:00Z');
  const sample = (name: string, physicalTime: string) => ({ name, bodyFat: { sampleTime: { physicalTime, utcOffset: '3600s' }, percentage: 20 } });
  const body = fakeGoogle([{ body: { dataPoints: [sample('in', '2026-11-22T06:40:00Z'), sample('before', '2026-11-20T06:40:00Z')] } }, {}]);
  const fat = await fetchBodySamples(body.client(), 'body_fat', start);
  assert.deepEqual(fat.rows.map(row => row.sourceId), ['in']);
  assert.deepEqual([fat.complete, fat.skipped], [true, 1]);
  assert.equal(body.calls[0].url.pathname, '/v4/users/me/dataTypes/body-fat/dataPoints');
  assert.deepEqual(queryOf(body.calls[0]), {
    pageSize: '10000',
    filter: 'body_fat.sample_time.physical_time >= "2026-11-21T00:00:00.000Z"',
  });
  await fetchBodySamples(body.client(), 'weight', start, end);
  assert.equal(body.calls[1].url.pathname, '/v4/users/me/dataTypes/weight/dataPoints');
  assert.equal(
    queryOf(body.calls[1]).filter,
    'weight.sample_time.physical_time >= "2026-11-21T00:00:00.000Z" AND weight.sample_time.physical_time < "2026-11-28T00:00:00.000Z"'
  );

  const session = (dataPointName: string, startTime: string, endTime: string) => ({ dataPointName, sleep: { interval: { startTime, endTime, endUtcOffset: '3600s' } } });
  const sleep = fakeGoogle([
    { body: { dataPoints: [session('late', '2026-11-27T22:00:00Z', '2026-11-28T05:00:00Z')], nextPageToken: 'p2' } },
    { body: { dataPoints: [session('in', '2026-11-21T22:00:00Z', '2026-11-22T05:00:00Z')] } },
  ]);
  const nights = await fetchSleep(sleep.client(), start, end);
  assert.deepEqual(nights.rows.map(row => row.sourceId), ['in']);
  assert.deepEqual([nights.complete, nights.skipped], [true, 1]);
  assert.equal(sleep.calls[0].url.pathname, '/v4/users/me/dataTypes/sleep/dataPoints:reconcile');
  assert.deepEqual(queryOf(sleep.calls[0]), {
    pageSize: '25',
    filter: 'sleep.interval.end_time >= "2026-11-21T00:00:00.000Z" AND sleep.interval.end_time < "2026-11-28T00:00:00.000Z"',
  });
  assert.equal(queryOf(sleep.calls[1]).pageToken, 'p2');
});
await checkAsync('fetchExercise: the civil filter starts one day before the window', async () => {
  const workout = (dataPointName: string, startTime: string, endTime: string) => ({
    dataPointName,
    exercise: { interval: { startTime, startUtcOffset: '3600s', endTime, endUtcOffset: '3600s' }, exerciseType: 'RUNNING' },
  });
  const google = fakeGoogle(() => ({
    body: {
      dataPoints: [
        workout('in', '2026-11-21T17:05:00Z', '2026-11-21T17:40:00Z'),
        // Matches the civil filter (it is its margin) but started before the window.
        workout('margin', '2026-11-20T22:30:00Z', '2026-11-20T23:10:00Z'),
      ],
    },
  }));
  const client = google.client();
  const start = at('2026-11-21T00:00:00Z');
  const fetched = await fetchExercise(client, start);
  assert.deepEqual(fetched.rows.map(row => row.sourceId), ['in']);
  assert.deepEqual([fetched.complete, fetched.skipped], [true, 0]);
  assert.equal(google.calls[0].url.pathname, '/v4/users/me/dataTypes/exercise/dataPoints:reconcile');
  assert.deepEqual(queryOf(google.calls[0]), { pageSize: '25', filter: 'exercise.interval.civil_start_time >= "2026-11-20"' });

  const filterFor = async (endExclusive: string) => {
    await fetchExercise(client, start, at(endExclusive));
    return queryOf(google.calls[google.calls.length - 1]).filter;
  };
  const lower = 'exercise.interval.civil_start_time >= "2026-11-20"';
  assert.equal(await filterFor('2026-11-28T00:00:00Z'), `${lower} AND exercise.interval.civil_start_time < "2026-11-29"`);
  // 22:00 UTC is already the next civil day east of UTC+2: one more day of margin.
  assert.equal(await filterFor('2026-11-28T22:00:00Z'), `${lower} AND exercise.interval.civil_start_time < "2026-11-30"`);
});

console.info = consoleInfo;
check('the client logs its retries, and neither tokens nor upstream text', () => {
  assert.ok(clientLog.length > 0 && clientLog.every(line => line.startsWith('[health] google.retry ')), inspect(clientLog));
  assert.equal(clientLog.find(line => /TOKEN|UPSTREAM|Bearer/.test(line)), undefined);
});
check('the Google client and fetchers import no database, model or Next code', () => {
  const allowed: Record<string, string[]> = {
    'src/lib/health/google/client.ts': ['src/lib/health/config', 'src/lib/health/log'],
    'src/lib/health/google/fetchers.ts': [
      'src/lib/health/civil',
      'src/lib/health/types',
      'src/lib/health/write-plan',
      'src/lib/health/google/client',
    ],
    // What they pull in must stay light as well.
    'src/lib/health/config.ts': ['src/lib/secret-box'],
    'src/lib/health/log.ts': [],
  };
  for (const [file, modules] of Object.entries(allowed)) {
    assert.deepEqual(importsOf(file, read(file)).filter(imported => !modules.includes(imported)), [], file);
  }
});

console.log(failed === 0 ? `\nAll checks passed (${passed}).` : `\n${failed} of ${passed + failed} checks FAILED.`);
if (failed > 0) process.exit(1);
