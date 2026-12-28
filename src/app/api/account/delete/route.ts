import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { createRateLimiter, tooManyRequests } from '@/lib/rate-limit';
import { cascadeDeleteUserData } from '@/lib/user-cascade-delete';
import { User } from '@/models/User';

const wrongPasswords = createRateLimiter({ limit: 10, windowMs: 15 * 60_000 });

/**
 * POST /api/account/delete — permanently deletes the caller's own account.
 *
 * Body: `{ confirm: 'DELETE', password }`. Google and guest accounts have no
 * password anyone knows, so for them the typed confirmation is enough.
 * A wrong password answers 400, not 401: the app signs out on every 401.
 */
export async function POST(request: NextRequest) {
  try {
    const requestUser = await getRequestUser(request);
    if (!requestUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    if (body?.confirm !== 'DELETE') {
      return NextResponse.json({ error: 'Potwierdź usunięcie konta.', code: 'NOT_CONFIRMED' }, { status: 400 });
    }

    await connectToDatabase();

    const user = await User.findById(requestUser.id).select('+password');
    if (!user) {
      return NextResponse.json({ error: 'Nie znaleziono konta.' }, { status: 404 });
    }
    // The last administrator must not be able to lock everyone out by accident.
    if (user.role === 'admin') {
      return NextResponse.json({ error: 'Konta administratora nie można usunąć w ten sposób.' }, { status: 403 });
    }

    if (!user.isGuest && !user.googleId) {
      const wait = wrongPasswords.retryAfter(requestUser.id);
      if (wait > 0) return tooManyRequests(wait);
      const password = typeof body.password === 'string' ? body.password : '';
      if (!(await user.comparePassword(password))) {
        wrongPasswords.hit(requestUser.id);
        return NextResponse.json({ error: 'Hasło jest nieprawidłowe.', code: 'WRONG_PASSWORD' }, { status: 400 });
      }
    }

    // The user document goes last: if anything fails on the way, the person can still sign in and retry.
    await cascadeDeleteUserData(requestUser.id);
    await User.deleteOne({ _id: user._id });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Account deletion error:', error);
    return NextResponse.json({ error: 'Wystąpił błąd wewnętrzny serwera.' }, { status: 500 });
  }
}
