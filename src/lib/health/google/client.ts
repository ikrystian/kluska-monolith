/**
 * HTTP client of the Google Health API v4.
 *
 * One client serves one sync run of one user. It carries that run's request
 * budget, spaces the requests so the user stays under Google's quota of 300
 * requests a minute, retries what Google asks to be retried and turns every
 * failure into a `GoogleHealthApiError` with a machine code.
 *
 * Free of database and Next imports, so `scripts/health-check.ts` can drive it
 * with an injected `fetch`. Nothing here logs a token, a response body or an
 * upstream message.
 */
import { getHealthConfig } from '../config';
import { healthLog } from '../log';

export type GoogleHealthApiErrorCode =
  | 'unauthenticated'
  | 'scope_missing'
  | 'no_health_profile'
  | 'forbidden'
  | 'rate_limited'
  | 'upstream_unavailable'
  | 'invalid_request'
  | 'budget_exhausted'
  | 'unknown';

export class GoogleHealthApiError extends Error {
  /** HTTP status of the answer; 0 when there was none (network error, time-out, spent budget). */
  readonly status: number;
  readonly code: GoogleHealthApiErrorCode;
  /** Machine reason from the Google error envelope (`MISSING_OAUTH_SCOPE`…) — never its message text. */
  readonly reason?: string;

  constructor(code: GoogleHealthApiErrorCode, status: number, reason?: string) {
    // The message is built from our own code and Google's reason enum only.
    super(reason ? `${code} (${reason})` : code);
    this.name = 'GoogleHealthApiError';
    this.code = code;
    this.status = status;
    this.reason = reason;
  }
}

export interface GoogleHealthClient {
  /** `path` is relative to the API base, e.g. `/users/me/dataTypes/sleep/dataPoints:reconcile`. */
  get(path: string, query?: Record<string, string | number | undefined>): Promise<unknown>;
  post(path: string, body: unknown): Promise<unknown>;
  /** HTTP requests sent so far, retries included. */
  readonly requestCount: number;
}

export interface GoogleHealthClientOptions {
  /** `force` asks for a token that is new, not a cached one (after a 401). */
  getAccessToken: (force?: boolean) => Promise<string>;
  /** Requests this client may send, retries included. Default 120. */
  maxRequests?: number;
  /** Least time between two requests. Default 250 ms: at most 240 a minute, under the quota of 300. */
  minIntervalMs?: number;
  fetchImpl?: typeof fetch;
  /** Default: `getHealthConfig().google.apiBaseUrl`. */
  apiBaseUrl?: string;
  /** Injectable for tests. */
  sleep?: (ms: number) => Promise<void>;
}

const DEFAULT_MAX_REQUESTS = 120;
const DEFAULT_MIN_INTERVAL_MS = 250;
const REQUEST_TIMEOUT_MS = 15_000;
/** Retries on top of the first attempt. */
const MAX_RETRIES = 3;
const BACKOFF_BASE_MS = 1_000;
const BACKOFF_MAX_MS = 30_000;
/** A longer `Retry-After` is not waited out inside a run: the run fails and comes back later. */
const RETRY_AFTER_MAX_MS = 60_000;
/** 429 RESOURCE_EXHAUSTED, 503 UNAVAILABLE, 504 DEADLINE_EXCEEDED: the three Google says to back off on. */
const RETRYABLE_STATUSES: ReadonlySet<number> = new Set([429, 503, 504]);
/**
 * `MISSING_OAUTH_SCOPE` is what the Health API documents;
 * `ACCESS_TOKEN_SCOPE_INSUFFICIENT` is the reason Google's shared front end
 * gives for the same situation.
 */
const SCOPE_REASONS: ReadonlySet<string> = new Set(['MISSING_OAUTH_SCOPE', 'ACCESS_TOKEN_SCOPE_INSUFFICIENT']);
const NO_PROFILE_REASON = 'ACCOUNT_NOT_LINKED';
/** An enum name. Anything else in a `reason` field is not a reason and is dropped. */
const REASON_RE = /^[A-Z][A-Z0-9_]{0,63}$/;

type Json = Record<string, unknown>;

function asRecord(value: unknown): Json | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : undefined;
}

const defaultSleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

function nonNegative(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function buildUrl(base: string, path: string, query: Record<string, string | number | undefined> | undefined): string {
  const url = `${base}${path.startsWith('/') ? '' : '/'}${path}`;
  const pairs: string[] = [];
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === undefined) continue;
    // `encodeURIComponent` writes a space as %20; a filter such as `a >= "b"` survives any server-side decoder.
    pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
  }
  return pairs.length > 0 ? `${url}?${pairs.join('&')}` : url;
}

/**
 * The machine reason of a Google error body: the first `ErrorInfo.reason` in
 * `error.details`, else the canonical `error.status` (`INVALID_ARGUMENT`…).
 * The human-readable `error.message` is never looked at.
 */
function reasonOf(text: string): string | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  const error = asRecord(asRecord(parsed)?.error);
  if (!error) return undefined;
  for (const detail of Array.isArray(error.details) ? error.details : []) {
    const reason = asRecord(detail)?.reason;
    if (typeof reason === 'string' && REASON_RE.test(reason)) return reason;
  }
  return typeof error.status === 'string' && REASON_RE.test(error.status) ? error.status : undefined;
}

/** Milliseconds of a `Retry-After` header (seconds or an HTTP date); `undefined` when absent or unreadable. */
function retryAfterMs(header: string | null, now: number): number | undefined {
  const value = header?.trim();
  if (!value) return undefined;
  if (/^\d+(\.\d+)?$/.test(value)) return Number(value) * 1000;
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - now);
}

/** `min(30 s, 1 s × 2^n)` with ±50% jitter, so the runs of many users do not come back in step. */
function backoffMs(retry: number): number {
  return Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** retry) * (0.5 + Math.random());
}

/** Code of an answer that is neither a success, a 401 nor one of the retried statuses. */
function codeOf(status: number, reason: string | undefined, insufficientScope: boolean): GoogleHealthApiErrorCode {
  // 400 FAILED_PRECONDITION: the Google account has no Google Health profile.
  if (reason === NO_PROFILE_REASON) return 'no_health_profile';
  if (status === 403) return insufficientScope || (reason && SCOPE_REASONS.has(reason)) ? 'scope_missing' : 'forbidden';
  if (status === 400) return 'invalid_request';
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'upstream_unavailable';
  return 'unknown';
}

interface Answer {
  status: number;
  text: string;
  retryAfter: string | null;
  wwwAuthenticate: string | null;
}

export function createGoogleHealthClient(opts: GoogleHealthClientOptions): GoogleHealthClient {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? defaultSleep;
  const maxRequests = Math.floor(nonNegative(opts.maxRequests, DEFAULT_MAX_REQUESTS));
  const minIntervalMs = nonNegative(opts.minIntervalMs, DEFAULT_MIN_INTERVAL_MS);
  const base = (opts.apiBaseUrl ?? getHealthConfig().google.apiBaseUrl).replace(/\/+$/, '');

  let requestCount = 0;
  let nextSlotAt = 0;

  /**
   * Counts the request against the budget and waits for its turn. The slot is
   * reserved before the wait, so calls made in parallel queue up instead of
   * all leaving at the same moment.
   */
  async function takeSlot(): Promise<void> {
    if (requestCount >= maxRequests) throw new GoogleHealthApiError('budget_exhausted', 0);
    requestCount += 1;
    const now = Date.now();
    const wait = nextSlotAt - now;
    nextSlotAt = Math.max(now, nextSlotAt) + minIntervalMs;
    if (wait > 0) await sleep(wait);
  }

  /** One HTTP exchange, body included, under one time-out. Throws on a network error or a time-out. */
  async function send(method: 'GET' | 'POST', url: string, token: string, body: unknown): Promise<Answer> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetchImpl(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}),
        },
        body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
        // The bearer token must not follow a redirect to another host.
        redirect: 'error',
        signal: controller.signal,
      });
      return {
        status: response.status,
        text: await response.text(),
        retryAfter: response.headers.get('retry-after'),
        wwwAuthenticate: response.headers.get('www-authenticate'),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function request(
    method: 'GET' | 'POST',
    path: string,
    query: Record<string, string | number | undefined> | undefined,
    body: unknown
  ): Promise<unknown> {
    const url = buildUrl(base, path, query);
    // Errors of the token source (the grant is gone, say) pass through untouched.
    let token = await opts.getAccessToken();
    let tokenRenewed = false;
    let retries = 0;

    for (;;) {
      await takeSlot();

      let answer: Answer;
      try {
        answer = await send(method, url, token, body);
      } catch {
        // No answer at all: connection refused or reset, DNS, or our own time-out.
        if (retries >= MAX_RETRIES) throw new GoogleHealthApiError('upstream_unavailable', 0);
        const waitMs = backoffMs(retries);
        retries += 1;
        healthLog('google.retry', { status: 0, attempt: retries, waitMs: Math.round(waitMs) });
        await sleep(waitMs);
        continue;
      }
      const { status } = answer;

      if (status >= 200 && status < 300) {
        // proto3 JSON leaves out empty lists: "nothing found" is `{}`, and callers default to `[]`.
        if (answer.text.trim() === '') return {};
        try {
          return (JSON.parse(answer.text) as unknown) ?? {};
        } catch {
          throw new GoogleHealthApiError('upstream_unavailable', status);
        }
      }

      const reason = reasonOf(answer.text);

      if (status === 401) {
        // An access token can die before its time (revoked, clock skew): one new token, one more try.
        if (tokenRenewed) throw new GoogleHealthApiError('unauthenticated', status, reason);
        tokenRenewed = true;
        token = await opts.getAccessToken(true);
        continue;
      }

      if (RETRYABLE_STATUSES.has(status)) {
        const code = status === 429 ? 'rate_limited' : 'upstream_unavailable';
        const exhausted = new GoogleHealthApiError(code, status, reason);
        if (retries >= MAX_RETRIES) throw exhausted;
        const asked = retryAfterMs(answer.retryAfter, Date.now());
        // Coming back sooner than asked would only fail again and cost quota.
        if (asked !== undefined && asked > RETRY_AFTER_MAX_MS) throw exhausted;
        const waitMs = Math.max(backoffMs(retries), asked ?? 0);
        retries += 1;
        healthLog('google.retry', { status, attempt: retries, waitMs: Math.round(waitMs) });
        await sleep(waitMs);
        continue;
      }

      const insufficientScope = /\binsufficient_scope\b/.test(answer.wwwAuthenticate ?? '');
      throw new GoogleHealthApiError(codeOf(status, reason, insufficientScope), status, reason);
    }
  }

  return {
    get: (path, query) => request('GET', path, query, undefined),
    post: (path, body) => request('POST', path, undefined, body),
    get requestCount() {
      return requestCount;
    },
  };
}

const DEFAULT_MAX_PAGES = 40;

/**
 * Reads a paginated list to its end: follows `nextPageToken` until it is empty
 * or missing. The token travels as the query parameter `pageToken` for GET and
 * as the body field `pageToken` for POST, with everything else repeated
 * unchanged — the API ties a token to the request that produced it.
 *
 * `complete` is `false` when the page cap was hit (or a token came back
 * unchanged): the items are real, but the list may go on, so the caller must
 * not treat it as everything there is.
 */
export async function collectPages(
  client: GoogleHealthClient,
  method: 'get' | 'post',
  path: string,
  params: Record<string, unknown>,
  itemsKey: string,
  opts: { maxPages?: number } = {}
): Promise<{ items: unknown[]; complete: boolean }> {
  const maxPages = Math.max(1, Math.floor(nonNegative(opts.maxPages, DEFAULT_MAX_PAGES)));
  const items: unknown[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < maxPages; page += 1) {
    let response: unknown;
    if (method === 'get') {
      const query: Record<string, string | number | undefined> = {};
      for (const [key, value] of Object.entries(params)) {
        if (typeof value === 'string' || typeof value === 'number') query[key] = value;
      }
      if (pageToken !== undefined) query.pageToken = pageToken;
      response = await client.get(path, query);
    } else {
      response = await client.post(path, pageToken === undefined ? params : { ...params, pageToken });
    }

    const record = asRecord(response);
    const pageItems = record?.[itemsKey];
    // Not `push(...pageItems)`: a page can hold 10,000 points, too many for an argument list.
    if (Array.isArray(pageItems)) for (const item of pageItems) items.push(item);

    const next = record?.nextPageToken;
    if (typeof next !== 'string' || next === '') return { items, complete: true };
    // The same token twice would loop until the cap without reading anything new.
    if (next === pageToken) break;
    pageToken = next;
  }
  return { items, complete: false };
}
