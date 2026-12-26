import { NextRequest, NextResponse } from 'next/server';
import { connectToDatabase } from '@/lib/mongodb';
import { User } from '@/models/User';
import { WELCOME_MESSAGE_DELAY_MS } from '@/lib/welcome-message';
import { EMAIL_RE, MIN_PASSWORD_LENGTH, TERMS_VERSION, isDeviceId, issueEmailVerification } from '@/lib/account';
import { recordRegistrationConsent } from '@/lib/consent';
import { getAppSettings } from '@/lib/app-settings';
import { clientIp } from '@/lib/request-meta';
import { createRateLimiter, tooManyRequests } from '@/lib/rate-limit';

// Per address and hour; a shared gym network still fits.
const registrations = createRateLimiter({ limit: 20, windowMs: 60 * 60_000 });

export async function POST(request: NextRequest) {
  try {
    const ip = clientIp(request.headers);
    const wait = ip ? registrations.take(ip) : 0;
    if (wait > 0) return tooManyRequests(wait);

    const { name, email, password, role, guestDeviceId, acceptTerms, client } = await request.json();

    if (!name || !email || !password || !role) {
      return NextResponse.json(
        { error: 'Wszystkie pola są wymagane.' },
        { status: 400 }
      );
    }

    // Administrators are appointed in the admin panel, never self-registered.
    if (role !== 'athlete' && role !== 'trainer') {
      return NextResponse.json(
        { error: 'Nieprawidłowy typ konta.' },
        { status: 400 }
      );
    }

    // Same admin switch as /api/account/become-trainer: a trainer account can reach
    // athletes' data, so it must not be open to anyone while the switch is off.
    if (role === 'trainer' && !(await getAppSettings()).trainerSignupEnabled) {
      return NextResponse.json(
        { error: 'Rejestracja kont trenera jest chwilowo niedostępna.' },
        { status: 403 }
      );
    }

    // The device id takes over that device's guest account below, so it has to be
    // the id itself: a query object such as `{"$ne": null}` would match anybody's.
    if (guestDeviceId !== undefined && guestDeviceId !== null && !isDeviceId(guestDeviceId)) {
      return NextResponse.json(
        { error: 'Nieprawidłowy identyfikator urządzenia.' },
        { status: 400 }
      );
    }

    if (acceptTerms !== true) {
      return NextResponse.json(
        { error: 'Musisz zaakceptować regulamin, aby założyć konto.' },
        { status: 400 }
      );
    }

    if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      return NextResponse.json({ error: 'Nieprawidłowe dane.' }, { status: 400 });
    }

    const normalizedEmail = email.toLowerCase().trim();
    if (!EMAIL_RE.test(normalizedEmail)) {
      return NextResponse.json(
        { error: 'Podaj poprawny adres e-mail.' },
        { status: 400 }
      );
    }

    if (password.length < MIN_PASSWORD_LENGTH) {
      return NextResponse.json(
        { error: `Hasło musi mieć co najmniej ${MIN_PASSWORD_LENGTH} znaków.` },
        { status: 400 }
      );
    }

    await connectToDatabase();

    // A guest (per-device) account registering keeps its user document — and
    // with it all data created on that device — instead of starting over.
    const guestUser = guestDeviceId && role === 'athlete'
      ? await User.findOne({ guestDeviceId, isGuest: true })
      : null;

    const existingUser = await User.findOne({ email: normalizedEmail });
    // The guest re-submitting its own pending e-mail (e.g. after a typo in the
    // password) is not a conflict.
    if (existingUser && existingUser._id.toString() !== guestUser?._id.toString()) {
      return NextResponse.json(
        { error: 'Użytkownik z tym adresem e-mail już istnieje.' },
        { status: 400 }
      );
    }

    const user = guestUser ?? new User({ role });
    user.name = name.trim();
    user.email = normalizedEmail;
    user.password = password; // Will be hashed by pre-save middleware
    const acceptedAt = new Date();
    user.termsAcceptedAt = acceptedAt;
    user.termsVersion = TERMS_VERSION;
    // The admin's welcome chat message goes out an hour from now. A guest
    // re-submitting the form keeps the time of the first attempt.
    if (!user.welcomeMessageSentAt && !user.welcomeMessageDueAt) {
      user.welcomeMessageDueAt = new Date(Date.now() + WELCOME_MESSAGE_DELAY_MS);
    }

    const emailSent = await issueEmailVerification(user);

    // GDPR: evidence of the consent — when, which versions, from which IP and device.
    await recordRegistrationConsent({
      userId: user._id.toString(),
      email: normalizedEmail,
      method: guestUser ? 'guest_email' : 'email',
      request,
      client,
      acceptedAt,
    });

    return NextResponse.json(
      {
        message: emailSent
          ? 'Konto zostało utworzone. Sprawdź skrzynkę e-mail i kliknij link aktywacyjny.'
          : 'Konto zostało utworzone, ale nie udało się wysłać e-maila aktywacyjnego. Spróbuj wysłać go ponownie.',
        requiresVerification: true,
        emailSent,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Registration error:', error);
    return NextResponse.json(
      { error: 'Wystąpił błąd wewnętrzny serwera.' },
      { status: 500 }
    );
  }
}
