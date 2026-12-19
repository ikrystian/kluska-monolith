import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/mongodb';
import { User } from '@/models/User';
import { signAthleteToken } from '@/lib/jwt';
import { readGoogleExchangeCode } from '@/lib/google-oauth';
import { attachClientToRegistration } from '@/lib/consent';

/**
 * Exchanges the short-lived code delivered via the deep link / web redirect
 * for a regular athlete Bearer JWT. Keeping the long-lived token out of URLs
 * prevents it from leaking into intent logs or browser history.
 */
export async function POST(request: NextRequest) {
  try {
    const { code, client } = await request.json();

    if (typeof code !== 'string' || !code) {
      return NextResponse.json({ error: 'Brak kodu autoryzacji Google.' }, { status: 400 });
    }

    const grant = readGoogleExchangeCode(code);
    if (!grant) {
      return NextResponse.json(
        { error: 'Sesja logowania przez Google wygasła. Spróbuj ponownie.' },
        { status: 401 }
      );
    }

    await connectToDatabase();

    const user = await User.findById(grant.sub).select('email name role isGuest');
    if (!user) {
      return NextResponse.json({ error: 'Nie znaleziono konta.' }, { status: 404 });
    }

    if (user.role === 'admin') {
      return NextResponse.json(
        { error: 'Ten panel jest przeznaczony dla kont sportowców i trenerów.' },
        { status: 403 }
      );
    }

    const account = {
      id: user._id.toString(),
      email: user.email,
      name: user.name,
      role: user.role,
      ...(user.isGuest ? { isGuest: true } : {}),
    };

    const token = signAthleteToken(account, true);

    // The app's own request and device complete the consent record the callback wrote.
    if (grant.isNewAccount || grant.upgradedGuest) {
      await attachClientToRegistration({ userId: account.id, request, client });
    }

    return NextResponse.json({
      token,
      user: account,
      isNewAccount: grant.isNewAccount,
      upgradedGuest: grant.upgradedGuest,
    });
  } catch (error) {
    console.error('Google exchange error:', error);
    return NextResponse.json({ error: 'Wystąpił błąd wewnętrzny serwera.' }, { status: 500 });
  }
}
