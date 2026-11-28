import { NextRequest } from 'next/server';
import { getHealthUser, healthError, healthJson, toHealthErrorResponse } from '@/lib/health/access';
import { applyIngest, IngestError } from '@/lib/health/ingest';
import { INGEST_LIMITS } from '@/lib/health/types';

/**
 * Upload of what the phone read from Health Connect (see lib/health/ingest).
 * The owner is always the caller; the body cannot name one.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getHealthUser(request);

    const declared = Number(request.headers.get('content-length') ?? 0);
    if (declared > INGEST_LIMITS.maxBodyBytes) return healthError('invalid_request', 413);
    const text = await request.text();
    if (Buffer.byteLength(text) > INGEST_LIMITS.maxBodyBytes) return healthError('invalid_request', 413);

    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return healthError('invalid_request', 400);
    }

    return healthJson(await applyIngest(user.id, body));
  } catch (error) {
    if (error instanceof IngestError) return healthError(error.code, error.status, error.extra);
    return toHealthErrorResponse(error);
  }
}
