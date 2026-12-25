/**
 * Counts events per key in a sliding window, in this process's memory.
 *
 * The app runs as one Node process, so no shared store is needed; a restart
 * clears the counters. Keys that went quiet are dropped once the map grows.
 */
const MAX_KEYS = 10_000;

export interface RateLimiter {
  /** Seconds until the next attempt is allowed; 0 when it is allowed now. Counts nothing. */
  retryAfter(key: string, now?: number): number;
  /** Counts one event. */
  hit(key: string, now?: number): void;
  /** Counts the event if it is allowed and answers like `retryAfter`. */
  take(key: string, now?: number): number;
  reset(key: string): void;
}

export function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }): RateLimiter {
  const events = new Map<string, number[]>();

  const recent = (key: string, now: number) => (events.get(key) ?? []).filter(at => now - at < windowMs);

  const limiter: RateLimiter = {
    retryAfter(key, now = Date.now()) {
      const hits = recent(key, now);
      if (hits.length < limit) return 0;
      return Math.max(1, Math.ceil((hits[hits.length - limit] + windowMs - now) / 1000));
    },
    hit(key, now = Date.now()) {
      // Re-inserted at the end, so the map stays ordered by last use.
      const hits = [...recent(key, now), now].slice(-limit);
      events.delete(key);
      events.set(key, hits);
      if (events.size > MAX_KEYS) {
        for (const [other, times] of events) {
          if (events.size <= MAX_KEYS && now - times[times.length - 1] < windowMs) break;
          events.delete(other);
        }
      }
    },
    take(key, now = Date.now()) {
      const wait = limiter.retryAfter(key, now);
      if (wait === 0) limiter.hit(key, now);
      return wait;
    },
    reset(key) {
      events.delete(key);
    },
  };
  return limiter;
}

export const TOO_MANY_ATTEMPTS = 'Zbyt wiele prób. Odczekaj kilka minut i spróbuj ponownie.';

export function tooManyRequests(retryAfterSeconds: number, error: string = TOO_MANY_ATTEMPTS): Response {
  return Response.json(
    { error, code: 'RATE_LIMITED' },
    { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } }
  );
}
