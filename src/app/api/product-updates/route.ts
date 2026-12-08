import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { jsonWithEtag } from '@/lib/http-cache';
import { getUpdatesFor } from '@/lib/product-updates-server';

/**
 * GET /api/product-updates
 *
 * Nowości opublikowane przez administratora, przeznaczone dla roli
 * zalogowanego użytkownika, od najnowszej. Każda ma `isNew` — czy powstała po
 * ostatnim obejrzeniu „Co nowego” i po założeniu konta.
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    await connectToDatabase();
    return jsonWithEtag(request, { updates: await getUpdatesFor(user) });
  } catch (error) {
    console.error('GET /api/product-updates error:', error);
    return NextResponse.json({ error: 'Nie udało się pobrać nowości.' }, { status: 500 });
  }
}
