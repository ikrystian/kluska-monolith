import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { getAppSettings } from '@/lib/app-settings';
import { reissueAthleteToken } from '@/lib/jwt';
import { connectToDatabase } from '@/lib/mongodb';
import { TrainerRequest } from '@/models/TrainerRequest';
import { User } from '@/models/User';

/**
 * Turns the caller's athlete account into a trainer account (athlete SPA →
 * Ustawienia → Typ konta). One way: there is no route back to an athlete.
 *
 * The role travels inside the Bearer token, so the answer carries a re-issued
 * token for the same session; the old one keeps working as an athlete until it
 * expires. Safe to repeat — a caller who is already a trainer (the first
 * answer got lost on the way) just gets their token.
 */
export async function POST(request: NextRequest) {
  try {
    const requestUser = await getRequestUser(request);
    if (!requestUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectToDatabase();

    // The account's current state comes from the database, not from the token.
    const user = await User.findById(requestUser.id).select('name email role isGuest');
    if (!user) {
      return NextResponse.json({ error: 'Nie znaleziono konta.' }, { status: 404 });
    }

    // A trainer is listed in the directory under their own name and reachable
    // by e-mail; a per-device guest account has neither.
    if (user.isGuest) {
      return NextResponse.json({ error: 'Konto trenera wymaga rejestracji.' }, { status: 403 });
    }

    if (user.role === 'admin') {
      return NextResponse.json({ error: 'Tego konta nie można zmienić na konto trenera.' }, { status: 400 });
    }

    if (user.role === 'athlete') {
      // Admin switch in /admin/settings. Checked here too, so older app
      // versions that still show the option can't get around it.
      const { trainerSignupEnabled } = await getAppSettings();
      if (!trainerSignupEnabled) {
        return NextResponse.json(
          { error: 'Zmiana konta na konto trenera jest chwilowo niedostępna.' },
          { status: 403 }
        );
      }

      // The rest of the backend treats "someone's athlete" and "trainer" as
      // exclusive (athlete lists, assignment and check-ins all key on the
      // role), so the cooperation with the current trainer ends here.
      await User.updateOne(
        { _id: user._id, role: 'athlete' },
        { $set: { role: 'trainer' }, $unset: { trainerId: '' } }
      );
      // Inquiries still waiting for an answer could no longer be accepted.
      await TrainerRequest.deleteMany({ athleteId: requestUser.id, status: 'pending' });
    }

    const account = { id: requestUser.id, email: user.email, name: user.name, role: 'trainer' as const };
    const authHeader = request.headers.get('authorization');
    const currentToken = authHeader?.startsWith('Bearer ') ? authHeader.slice('Bearer '.length) : null;

    return NextResponse.json({
      // Cookie sessions (the Next.js web app) have no token to replace.
      token: currentToken ? reissueAthleteToken(currentToken, account) : null,
      user: account,
    });
  } catch (error) {
    console.error('Become trainer error:', error);
    return NextResponse.json({ error: 'Wystąpił błąd wewnętrzny serwera.' }, { status: 500 });
  }
}
