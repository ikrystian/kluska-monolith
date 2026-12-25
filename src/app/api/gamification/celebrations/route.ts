import { NextRequest, NextResponse } from 'next/server';
import { isValidObjectId } from 'mongoose';
import { getRequestUser } from '@/lib/api-auth';
import { getCelebrations, markCelebrationsSeen } from '@/lib/gamification';

const MAX_IDS = 500;

const idList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string').slice(0, MAX_IDS) : [];

/** Osiągnięcia i cele czekające na popup z celebracją. */
export async function GET(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    return NextResponse.json(await getCelebrations(user.id));
  } catch (error) {
    console.error('GET /api/gamification/celebrations error:', error);
    return NextResponse.json({ error: 'Nie udało się pobrać osiągnięć' }, { status: 500 });
  }
}

/** Popup pokazany: `{ achievements: string[], goals: string[] }` nie wrócą przy kolejnym odczycie. */
export async function POST(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => null);
    await markCelebrationsSeen(user.id, {
      achievements: idList(body?.achievements),
      goals: idList(body?.goals).filter(id => isValidObjectId(id)),
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('POST /api/gamification/celebrations error:', error);
    return NextResponse.json({ error: 'Nie udało się zapisać' }, { status: 500 });
  }
}
