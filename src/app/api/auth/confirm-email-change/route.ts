import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/mongodb';
import { User } from '@/models/User';
import { clearPendingEmail, hashToken } from '@/lib/account';

const INVALID = 'Link jest nieprawidłowy, wygasł lub został już użyty.';

// POST (not GET) so mail scanners prefetching the link can't consume it.
export async function POST(request: NextRequest) {
  try {
    const { token } = await request.json();

    if (typeof token !== 'string' || !token) {
      return NextResponse.json({ error: 'Brak tokenu w linku.' }, { status: 400 });
    }

    await connectToDatabase();

    const user = await User.findOne({
      pendingEmailTokenHash: hashToken(token),
      pendingEmailExpires: { $gt: new Date() },
    });

    // Google accounts can't change e-mail; checked again in case the account was linked after the request.
    if (!user || !user.pendingEmail || user.googleId) {
      return NextResponse.json({ error: INVALID, code: 'INVALID_TOKEN' }, { status: 400 });
    }

    const newEmail = user.pendingEmail;
    if (await User.exists({ email: newEmail, _id: { $ne: user._id } })) {
      clearPendingEmail(user);
      await user.save();
      return NextResponse.json({ error: 'Ten adres email został w międzyczasie zajęty przez inne konto.' }, { status: 409 });
    }

    user.email = newEmail;
    user.emailVerified = true;
    user.emailVerifiedAt = new Date();
    clearPendingEmail(user);
    await user.save();

    return NextResponse.json({ message: 'Adres email został zmieniony.', email: user.email });
  } catch (error) {
    console.error('Email change confirmation error:', error);
    return NextResponse.json({ error: 'Wystąpił błąd wewnętrzny serwera.' }, { status: 500 });
  }
}
