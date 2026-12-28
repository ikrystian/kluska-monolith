import { NextRequest, NextResponse } from 'next/server';
import { getRequestUser } from '@/lib/api-auth';
import { connectToDatabase } from '@/lib/mongodb';
import { User } from '@/models/User';
import { MIN_PASSWORD_LENGTH, sendPasswordChangedEmail } from '@/lib/account';

/**
 * Changes the password of the signed-in account; the current one is required.
 * A wrong password answers 400, not 401: the app signs out on every 401.
 */
export async function POST(request: NextRequest) {
  try {
    const requestUser = await getRequestUser(request);
    if (!requestUser) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json(
        { error: `Hasło musi mieć co najmniej ${MIN_PASSWORD_LENGTH} znaków.`, code: 'PASSWORD_TOO_SHORT' },
        { status: 400 }
      );
    }

    await connectToDatabase();

    const user = await User.findById(requestUser.id).select('+password');
    if (!user) {
      return NextResponse.json({ error: 'Nie znaleziono konta.' }, { status: 404 });
    }
    if (user.isGuest) {
      return NextResponse.json({ error: 'Konto gościa nie ma hasła. Załóż konto.' }, { status: 403 });
    }
    if (!(await user.comparePassword(currentPassword))) {
      return NextResponse.json({ error: 'Obecne hasło jest nieprawidłowe.', code: 'WRONG_PASSWORD' }, { status: 400 });
    }
    if (newPassword === currentPassword) {
      return NextResponse.json({ error: 'Nowe hasło musi być inne niż obecne.', code: 'SAME_PASSWORD' }, { status: 400 });
    }

    user.password = newPassword; // Hashed by the pre-save middleware
    // A reset link mailed earlier must not undo the change.
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpires = undefined;
    await user.save();
    await sendPasswordChangedEmail(user);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Password change error:', error);
    return NextResponse.json({ error: 'Wystąpił błąd wewnętrzny serwera.' }, { status: 500 });
  }
}
