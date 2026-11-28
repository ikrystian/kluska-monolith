/**
 * Authentication and authorisation of every `/api/health/*` and
 * `/api/google-health/*` JSON route.
 *
 * Stricter than `lib/api-auth.ts` on purpose. Health data is reachable only
 * with the SPA's own bearer token:
 *  - not through `?token=` (a URL ends up in logs, history and referrers),
 *  - not through the NextAuth cookie session (legacy web panels, and the way
 *    an admin impersonates a user),
 *  - not by guests, and not by admins: the admin role alone opens nothing here.
 */
import { NextResponse } from 'next/server';
import { verifyAthleteToken } from '@/lib/jwt';
import { connectToDatabase } from '@/lib/mongodb';
import { HealthProfile } from '@/models/HealthProfile';
import { User } from '@/models/User';
import { getHealthConfig } from './config';
import { healthLogError } from './log';
import type { HealthErrorCode } from './types';

/** Thrown anywhere below a health route; `toHealthErrorResponse` turns it into the answer. */
export class HealthAccessError extends Error {
  readonly status: number;
  readonly code: HealthErrorCode;

  constructor(code: HealthErrorCode, status: number) {
    super(code);
    this.name = 'HealthAccessError';
    this.code = code;
    this.status = status;
  }
}

/** Health answers are personal: no cache, shared or private, may keep them. */
const NO_STORE = { 'Cache-Control': 'no-store' };

/** `{ error: code, ...extra }`. Callers put only codes and counters into `extra`, never details. */
export function healthError(code: HealthErrorCode, status: number, extra?: Record<string, unknown>): NextResponse {
  return NextResponse.json({ ...extra, error: code }, { status, headers: NO_STORE });
}

/** `{ data }`, the envelope of every successful health answer. */
export function healthJson<T>(data: T, init?: { status?: number }): NextResponse {
  return NextResponse.json({ data }, { status: init?.status ?? 200, headers: NO_STORE });
}

/** The answer for anything a health route caught. An unexpected error is logged and reported as `internal`. */
export function toHealthErrorResponse(error: unknown): NextResponse {
  if (error instanceof HealthAccessError) return healthError(error.code, error.status);
  healthLogError('request_failed', error);
  return healthError('internal', 500);
}

export interface HealthUser {
  id: string;
  email: string;
  name?: string;
  role: 'athlete' | 'trainer';
}

const BEARER_RE = /^Bearer +(\S+)$/i;
const OBJECT_ID_RE = /^[0-9a-f]{24}$/i;

/**
 * The caller of a health route, or a thrown `HealthAccessError`. Only the
 * `Authorization` header is read; a token in the query string or a session
 * cookie is ignored, so such a request is simply unauthenticated.
 */
export async function getHealthUser(request: Request): Promise<HealthUser> {
  if (!getHealthConfig().enabled) throw new HealthAccessError('not_available', 404);

  const token = BEARER_RE.exec(request.headers.get('authorization')?.trim() ?? '')?.[1];
  const payload = token ? verifyAthleteToken(token) : null;
  // The id keys every health row and goes into queries, so it has to look like one.
  if (!payload || typeof payload.sub !== 'string' || !OBJECT_ID_RE.test(payload.sub)) {
    throw new HealthAccessError('unauthorized', 401);
  }

  // A guest account lives on one device and has no way to prove who it is later.
  if (payload.isGuest) throw new HealthAccessError('full_account_required', 403);
  if (payload.role !== 'athlete' && payload.role !== 'trainer') throw new HealthAccessError('forbidden', 403);

  return { id: payload.sub, email: payload.email, name: payload.name, role: payload.role };
}

/**
 * Whose data a read route serves: the caller's own, or (with `?athleteId=`)
 * an athlete's who shares with this trainer.
 *
 * The token only says who is calling. The assignment and the consent are
 * read from the database on every call, so releasing the trainer or switching
 * sharing off works at once. Every refusal is the same `not_shared`, whether
 * the athlete exists or not.
 */
export async function resolveHealthSubject(
  request: Request,
  user: HealthUser
): Promise<{ ownerId: string; viewer: 'self' | 'trainer' }> {
  const requested = new URL(request.url).searchParams.getAll('athleteId');
  if (requested.length === 0) return { ownerId: user.id, viewer: 'self' };
  // A repeated parameter could mean one athlete here and another to a later reader of the URL.
  if (requested.length > 1) throw new HealthAccessError('invalid_request', 400);

  if (requested[0] === user.id) return { ownerId: user.id, viewer: 'self' };
  if (!OBJECT_ID_RE.test(requested[0])) throw new HealthAccessError('invalid_request', 400);
  // Ids are stored as lower-case hex strings (`String(_id)`) in every health collection.
  const athleteId = requested[0].toLowerCase();
  if (athleteId === user.id) return { ownerId: user.id, viewer: 'self' };
  if (user.role !== 'trainer') throw new HealthAccessError('not_shared', 403);

  await connectToDatabase();
  const [athlete, profile] = await Promise.all([
    User.findById(athleteId).select('trainerId').lean(),
    HealthProfile.findOne({ userId: athleteId }).select('sharing').lean(),
  ]);

  // Consent names one trainer. All three must agree: the athlete is assigned to
  // the caller, sharing is on, and it was switched on for this very trainer.
  const assigned = Boolean(athlete?.trainerId) && String(athlete?.trainerId) === user.id;
  const shared = profile?.sharing?.enabled === true && profile.sharing.trainerId === user.id;
  if (!athlete || !assigned || !shared) throw new HealthAccessError('not_shared', 403);

  return { ownerId: String(athlete._id), viewer: 'trainer' };
}
