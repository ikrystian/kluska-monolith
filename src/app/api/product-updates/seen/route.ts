import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { markUpdatesSeen } from '@/lib/product-updates-server';

/**
 * POST /api/product-updates/seen  { upTo?: ISO date }
 *
 * Zaznacza nowości do daty `upTo` (publikacja najnowszej, którą użytkownik
 * zobaczył) jako przeczytane. Znacznik jest na koncie, więc obowiązuje na
 * każdym urządzeniu, i nigdy się nie cofa.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => null);
    const upTo = typeof body?.upTo === 'string' ? new Date(body.upTo) : null;
    if (upTo && Number.isNaN(upTo.getTime())) {
      return NextResponse.json({ error: 'Nieprawidłowa data.' }, { status: 400 });
    }

    await connectToDatabase();
    await markUpdatesSeen(user.id, upTo);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('POST /api/product-updates/seen error:', error);
    return NextResponse.json({ error: 'Nie udało się zapisać zmiany.' }, { status: 500 });
  }
}
