import { createRateLimiter, tooManyRequests, type RateLimiter } from '@/lib/rate-limit';

/**
 * Hourly allowances for what costs money (AI answers), disk space (uploads)
 * or somebody's time to read (feedback).
 *
 * An account is counted by its id. Guest accounts are free to create, so all
 * guests behind one address also share a common allowance — a generous one, as
 * a mobile network puts many phones behind one address. Admins are not limited.
 */
const HOUR_MS = 60 * 60_000;
const UPLOAD_UNIT_BYTES = 10 * 1024 * 1024;

export const MAX_FILES_PER_UPLOAD = 30;

interface Caller {
  id: string;
  role?: string;
  isGuest?: boolean;
}

interface Allowance {
  account: RateLimiter;
  guest: RateLimiter;
  guestAddress: RateLimiter;
}

const perHour = (account: number, guest: number, guestAddress: number): Allowance => ({
  account: createRateLimiter({ limit: account, windowMs: HOUR_MS }),
  guest: createRateLimiter({ limit: guest, windowMs: HOUR_MS }),
  guestAddress: createRateLimiter({ limit: guestAddress, windowMs: HOUR_MS }),
});

const aiCalls = perHour(60, 30, 150);
const uploads = perHour(150, 40, 200);
const feedback = perHour(10, 5, 30);

/** Takes `units` from the caller's allowance; the seconds to wait when it is used up. */
function take(allowance: Allowance, caller: Caller, ip: string | undefined, units: number): number {
  if (caller.role === 'admin') return 0;
  const counters: [RateLimiter, string][] = caller.isGuest
    ? [[allowance.guest, caller.id], ...(ip ? [[allowance.guestAddress, ip] as [RateLimiter, string]] : [])]
    : [[allowance.account, caller.id]];

  const wait = Math.max(...counters.map(([limiter, key]) => limiter.retryAfter(key)));
  if (wait > 0) return wait;
  for (const [limiter, key] of counters) {
    for (let i = 0; i < units; i += 1) limiter.hit(key);
  }
  return 0;
}

/** Counts one paid AI answer. Call it right before asking the model, so that cached answers stay free. */
export function refuseAiCall(caller: Caller, ip: string | undefined): Response | null {
  const wait = take(aiCalls, caller, ip, 1);
  return wait > 0 ? tooManyRequests(wait, 'Osiągnięto godzinny limit zapytań do AI. Spróbuj ponownie później.') : null;
}

/** Counts an upload: every file is one unit, a large one as many as the 10 MB parts it has. */
export function refuseUpload(caller: Caller, ip: string | undefined, sizes: number[]): Response | null {
  const units = sizes.reduce((sum, size) => sum + Math.max(1, Math.ceil(size / UPLOAD_UNIT_BYTES)), 0);
  const wait = take(uploads, caller, ip, units);
  return wait > 0 ? tooManyRequests(wait, 'Osiągnięto godzinny limit wysyłania plików. Spróbuj ponownie później.') : null;
}

/** Counts one bug report or suggestion. */
export function refuseFeedback(caller: Caller, ip: string | undefined): Response | null {
  const wait = take(feedback, caller, ip, 1);
  return wait > 0 ? tooManyRequests(wait, 'Wysłano już dużo zgłoszeń. Spróbuj ponownie później.') : null;
}
