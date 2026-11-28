/**
 * Civil-date helpers of the health sync.
 *
 * Health data is keyed by the day the source assigned (`YYYY-MM-DD`), not by
 * an instant, so every date calculation here is done on calendar days in UTC
 * arithmetic and is immune to DST. Time zones matter in exactly one place:
 * turning an instant into the civil day it fell on.
 *
 * Pure module: no database, no env.
 */

/** Used when a client sends no usable time zone — the app is Polish. */
export const DEFAULT_TIME_ZONE = 'Europe/Warsaw';

const DAY_MS = 86_400_000;
const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (value: number, length: number) => String(value).padStart(length, '0');

/** UTC midnight of a date key in epoch ms, `NaN` for anything that is not a real calendar date. */
function keyToMs(dateKey: unknown): number {
  const match = typeof dateKey === 'string' ? DATE_KEY_RE.exec(dateKey) : null;
  if (!match) return NaN;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  // `setUTCFullYear` rather than `Date.UTC`, which maps the years 0–99 to 1900–1999.
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  // A rolled-over date (02-30 → 03-02) is not a date key.
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return NaN;
  return date.getTime();
}

function requireMs(dateKey: string): number {
  const ms = keyToMs(dateKey);
  if (Number.isNaN(ms)) throw new RangeError('Invalid date key');
  return ms;
}

function msToKey(ms: number): string {
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) throw new RangeError('Invalid date');
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1, 2)}-${pad(date.getUTCDate(), 2)}`;
}

/** Strict `YYYY-MM-DD` that is also a real calendar date (`2026-02-30` is not). */
export function isDateKey(s: unknown): s is string {
  return !Number.isNaN(keyToMs(s));
}

// Formatters are costly to build and time zones arrive from clients, so they
// are cached — with a cap, because the set of accepted names is large.
const MAX_FORMATTERS = 512;
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat | undefined {
  const known = formatters.get(timeZone);
  if (known) return known;
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      calendar: 'gregory',
      numberingSystem: 'latn',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    return undefined;
  }
  if (formatters.size >= MAX_FORMATTERS) formatters.clear();
  formatters.set(timeZone, formatter);
  return formatter;
}

/** `true` for a time zone name the runtime knows (IANA names, `UTC`, fixed offsets). */
export function isValidTimeZone(tz: unknown): tz is string {
  return typeof tz === 'string' && tz.length > 0 && tz.length <= 64 && formatterFor(tz) !== undefined;
}

/**
 * Civil day of an instant in a time zone, DST included. An unknown zone falls
 * back to `DEFAULT_TIME_ZONE` rather than failing: a slightly wrong day is
 * better than a lost reading. Throws `RangeError` for an invalid instant.
 */
export function dateKeyInZone(date: Date | string | number, timeZone: string = DEFAULT_TIME_ZONE): string {
  const instant = new Date(date);
  if (Number.isNaN(instant.getTime())) throw new RangeError('Invalid date');
  const formatter = (isValidTimeZone(timeZone) ? formatterFor(timeZone) : undefined) ?? formatterFor(DEFAULT_TIME_ZONE);
  if (!formatter) return msToKey(instant.getTime());
  let year = 0;
  let month = 0;
  let day = 0;
  for (const part of formatter.formatToParts(instant)) {
    if (part.type === 'year') year = Number(part.value);
    else if (part.type === 'month') month = Number(part.value);
    else if (part.type === 'day') day = Number(part.value);
  }
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/**
 * Civil day of an instant at a fixed UTC offset in minutes. Sources that
 * report the offset of a reading are trusted over the account's time zone:
 * the user may have been travelling.
 */
export function dateKeyFromOffset(date: Date, offsetMin: number): string {
  return msToKey(date.getTime() + offsetMin * 60_000);
}

/** The date key `n` days later (earlier for a negative `n`). */
export function addDays(dateKey: string, n: number): string {
  return msToKey(requireMs(dateKey) + Math.trunc(n) * DAY_MS);
}

/** Whole days from `b` to `a` (`a` minus `b`). */
export function diffDays(a: string, b: string): number {
  return Math.round((requireMs(a) - requireMs(b)) / DAY_MS);
}

/** Sort comparator: date keys order as plain strings. */
export function compareDateKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

const isPositiveInt = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

/**
 * Date key of a Google `Date` message. The API omits subfields that are zero
 * or unknown, and a year-only or year-month value is not a day, so anything
 * incomplete (or impossible) gives `undefined`.
 */
export function civilToDateKey(
  civil: { year?: number; month?: number; day?: number } | null | undefined
): string | undefined {
  if (!civil) return undefined;
  const { year, month, day } = civil;
  if (!isPositiveInt(year) || !isPositiveInt(month) || !isPositiveInt(day)) return undefined;
  const key = `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
  return isDateKey(key) ? key : undefined;
}

/** The Google `Date` message of a date key (request bodies of `dailyRollUp`). */
export function dateKeyToCivil(dateKey: string): { year: number; month: number; day: number } {
  const date = new Date(requireMs(dateKey));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

const DURATION_RE = /^-?(?:\d+(?:\.\d*)?|\.\d+)s$/;

/** `-0` would be stored as a negative zero and print as `-0` in places; a zero is a zero. */
const finiteOrUndefined = (value: number): number | undefined =>
  Number.isFinite(value) ? (value === 0 ? 0 : value) : undefined;

/** Seconds of a protobuf JSON duration (`"1800s"`, `"-14400s"`, `"0.5s"`); `undefined` for anything else. */
export function parseGoogleDuration(value: unknown): number | undefined {
  if (typeof value !== 'string' || !DURATION_RE.test(value)) return undefined;
  return finiteOrUndefined(Number(value.slice(0, -1)));
}

const NUMERIC_RE = /^-?\d+(?:\.\d+)?$/;

/**
 * Number of a protobuf JSON int64, which the API sends as a string (`"8421"`).
 * Finite numbers and plain decimal strings are accepted as they are (`-0`
 * becomes `0`); `null`, booleans, `""`, `"12abc"`, exponents, `NaN` and
 * infinities are not a value. Beyond 2^53 the result is the nearest double.
 */
export function parseInt64(value: unknown): number | undefined {
  if (typeof value === 'number') return finiteOrUndefined(value);
  if (typeof value !== 'string' || !NUMERIC_RE.test(value)) return undefined;
  return finiteOrUndefined(Number(value));
}

/**
 * Cuts `[from, toExclusive)` into consecutive chunks of at most `maxDays`
 * days, oldest first — `dailyRollUp` rejects longer ranges. The chunks leave
 * no gap and do not overlap, and the last one ends at `toExclusive`. Empty
 * when the range is empty or a bound is not a date key. `Infinity` means "no
 * limit" (one chunk); any other unusable `maxDays` falls back to one day,
 * the size no API refuses. Note that "90 days of history until tomorrow" is
 * 91 days, i.e. two chunks for a 90-day type.
 */
export function splitDateRange(
  from: string,
  toExclusive: string,
  maxDays: number
): Array<{ from: string; toExclusive: string }> {
  const chunks: Array<{ from: string; toExclusive: string }> = [];
  if (!isDateKey(from) || !isDateKey(toExclusive) || from >= toExclusive) return chunks;
  if (maxDays === Infinity) return [{ from, toExclusive }];
  const step = Number.isFinite(maxDays) ? Math.max(1, Math.floor(maxDays)) : 1;
  let cursor = from;
  while (cursor < toExclusive) {
    // Compared in days, not as strings: a step past the year 9999 has no date key.
    const end = diffDays(toExclusive, cursor) > step ? addDays(cursor, step) : toExclusive;
    chunks.push({ from: cursor, toExclusive: end });
    cursor = end;
  }
  return chunks;
}

/** UTC midnight of a date key — a stable `Date` for range queries on civil days. */
export function utcMidnight(dateKey: string): Date {
  return new Date(requireMs(dateKey));
}

/** Offset of `timeZone` from UTC at `instant`, in milliseconds (east of Greenwich is positive). */
function zoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(instant);
  const part = (type: string) => Number(parts.find(p => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second'));
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * The instant a civil day starts in a time zone. A phone reads Health Connect
 * records of `[start of from, start of to + 1)` in its own zone, and the
 * server has to prune exactly that span — also on a day the clocks change,
 * which is why the offset is looked up at the result and not assumed.
 * An invalid zone falls back to `DEFAULT_TIME_ZONE`.
 */
export function zonedMidnight(dateKey: string, timeZone?: string): Date {
  const zone = isValidTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE;
  const wallClock = requireMs(dateKey);
  let instant = wallClock - zoneOffsetMs(new Date(wallClock), zone);
  // The first guess used the offset at UTC midnight; near a change of clocks the offset at the real instant differs.
  instant = wallClock - zoneOffsetMs(new Date(instant), zone);
  return new Date(instant);
}
