import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { User } from '@/models/User';
import { clearPendingEmail, EMAIL_RE, isInCooldown, issueEmailChange } from '@/lib/account';

/**
 * Starts an e-mail change: the new address gets a confirmation link and the
 * account keeps the old one until the link is opened (api/auth/confirm-email-change).
 */
export async function POST(request: NextRequest) {
  try {
    const requestUser = await getRequestUser(request);
    if (!requestUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.toLowerCase().trim() : '';
    if (!EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'Nieprawidłowy adres email.' }, { status: 400 });
    }

    await connectToDatabase();

    const user = await User.findById(requestUser.id);
    if (!user) {
      return NextResponse.json({ error: 'Nie znaleziono konta.' }, { status: 404 });
    }
    if (user.googleId) {
      return NextResponse.json(
        { error: 'Konto jest połączone z Google — adres email nie może zostać zmieniony.', code: 'GOOGLE_ACCOUNT' },
        { status: 403 }
      );
    }
    if (user.isGuest) {
      return NextResponse.json({ error: 'Konto gościa nie ma adresu email. Załóż konto.' }, { status: 403 });
    }
    if (email === user.email) {
      return NextResponse.json({ error: 'To jest już Twój adres email.' }, { status: 400 });
    }
    if (user.pendingEmail === email && isInCooldown(user.pendingEmailSentAt)) {
      return NextResponse.json({ error: 'Link został dopiero co wysłany. Spróbuj ponownie za minutę.' }, { status: 429 });
    }
    if (await User.exists({ email, _id: { $ne: user._id } })) {
      return NextResponse.json({ error: 'Ten adres email jest już używany przez inne konto.' }, { status: 409 });
    }

    const sent = await issueEmailChange(user, email);
    if (!sent) {
      clearPendingEmail(user);
      await user.save();
      return NextResponse.json({ error: 'Nie udało się wysłać wiadomości. Spróbuj ponownie później.' }, { status: 502 });
    }

    return NextResponse.json({ pendingEmail: email });
  } catch (error) {
    console.error('Email change request error:', error);
    return NextResponse.json({ error: 'Wystąpił błąd wewnętrzny serwera.' }, { status: 500 });
  }
}

/** Drops a requested change; the link that was mailed stops working. */
export async function DELETE(request: NextRequest) {
  try {
    const requestUser = await getRequestUser(request);
    if (!requestUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    await connectToDatabase();

    await User.updateOne(
      { _id: requestUser.id },
      { $unset: { pendingEmail: '', pendingEmailTokenHash: '', pendingEmailExpires: '', pendingEmailSentAt: '' } }
    );

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Email change cancel error:', error);
    return NextResponse.json({ error: 'Wystąpił błąd wewnętrzny serwera.' }, { status: 500 });
  }
}
