import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { sanitizeClientInfo } from '@/lib/consent';
import { connectToDatabase } from '@/lib/mongodb';
import { clientIp } from '@/lib/request-meta';
import { refuseFeedback } from '@/lib/usage-limits';
import {
  FEEDBACK_MESSAGE_MAX,
  FEEDBACK_MESSAGE_MIN,
  FEEDBACK_TYPES,
  FeedbackReport,
  type FeedbackType,
} from '@/models/FeedbackReport';

/**
 * POST /api/feedback  { type: 'bug' | 'suggestion', message, client? }
 *
 * Zgłoszenie błędu albo sugestia z menu aplikacji. Trafia do panelu admina
 * (sekcja „Zgłoszenia”). Mogą je wysyłać także konta gości.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => null);
    const type = body?.type as FeedbackType;
    if (!FEEDBACK_TYPES.includes(type)) {
      return NextResponse.json({ error: 'Wybierz rodzaj zgłoszenia.' }, { status: 400 });
    }
    const message = typeof body?.message === 'string' ? body.message.trim() : '';
    if (message.length < FEEDBACK_MESSAGE_MIN) {
      return NextResponse.json({ error: 'Opisz zgłoszenie w kilku słowach.' }, { status: 400 });
    }
    if (message.length > FEEDBACK_MESSAGE_MAX) {
      return NextResponse.json(
        { error: `Zgłoszenie może mieć najwyżej ${FEEDBACK_MESSAGE_MAX} znaków.` },
        { status: 400 }
      );
    }

    const refused = refuseFeedback(user, clientIp(request.headers));
    if (refused) return refused;

    await connectToDatabase();
    const report = await FeedbackReport.create({
      userId: user.id,
      type,
      message,
      client: sanitizeClientInfo(body?.client),
    });
    return NextResponse.json({ id: String(report._id) }, { status: 201 });
  } catch (error) {
    console.error('POST /api/feedback error:', error);
    return NextResponse.json({ error: 'Nie udało się wysłać zgłoszenia.' }, { status: 500 });
  }
}
