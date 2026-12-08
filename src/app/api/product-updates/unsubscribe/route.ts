import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { connectToDatabase } from '@/lib/mongodb';
import { verifyUnsubscribe } from '@/lib/product-updates-server';
import { User } from '@/models/User';

/**
 * Wypis z e-maili o nowościach, z linku w stopce każdej wiadomości. Link jest
 * podpisany (`s`), więc działa bez logowania.
 *
 * GET pokazuje tylko stronę z przyciskiem: programy pocztowe otwierają linki
 * przed czytelnikiem i nie mogą wypisywać nikogo przy okazji. Wypisuje POST —
 * z tej strony oraz z „jednego kliknięcia” klienta poczty (List-Unsubscribe-Post).
 */

type Language = 'pl' | 'en' | 'de';

const COPY: Record<Language, { title: string; ask: string; button: string; done: string; doneText: string; invalid: string }> = {
  pl: {
    title: 'E-maile o nowościach',
    ask: 'Czy na pewno nie chcesz dostawać e-maili o nowych funkcjach aplikacji?',
    button: 'Wypisz mnie',
    done: 'Gotowe',
    doneText: 'Nie wyślemy Ci już e-maili o nowościach. Możesz je włączyć z powrotem w ustawieniach aplikacji.',
    invalid: 'Ten link jest nieprawidłowy.',
  },
  en: {
    title: 'Feature e-mails',
    ask: 'Do you really want to stop getting e-mails about new app features?',
    button: 'Unsubscribe me',
    done: 'Done',
    doneText: 'We will not send you e-mails about new features any more. You can turn them back on in the app settings.',
    invalid: 'This link is not valid.',
  },
  de: {
    title: 'E-Mails über Neuigkeiten',
    ask: 'Möchtest du wirklich keine E-Mails über neue App-Funktionen mehr erhalten?',
    button: 'Abmelden',
    done: 'Erledigt',
    doneText: 'Wir senden dir keine E-Mails über Neuigkeiten mehr. In den App-Einstellungen kannst du sie wieder aktivieren.',
    invalid: 'Dieser Link ist ungültig.',
  },
};

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function page(language: Language, heading: string, text: string, form?: string, status = 200) {
  const html = `<!doctype html>
<html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(heading)} — Leniwa Kluska</title>
<style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0e0f11;color:#f5f2eb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif}
main{max-width:420px;margin:24px;padding:28px;background:#17191c;border-radius:16px}
h1{margin:0 0 12px;font-size:22px}p{margin:0 0 20px;line-height:1.5;color:#e3e1db}
button{width:100%;padding:16px;border:0;border-radius:12px;background:#ff5b24;color:#150a05;font-size:16px;font-weight:600;cursor:pointer}
</style></head><body><main><h1>${escapeHtml(heading)}</h1><p>${escapeHtml(text)}</p>${form ?? ''}</main></body></html>`;
  return new NextResponse(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

function parse(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const requested = params.get('l');
  const language: Language = requested === 'en' || requested === 'de' ? requested : 'pl';
  const userId = params.get('u') ?? '';
  const signature = params.get('s') ?? '';
  const valid = mongoose.isValidObjectId(userId) && signature.length > 0 && verifyUnsubscribe(userId, signature);
  return { language, userId, valid };
}

export async function GET(request: NextRequest) {
  const { language, valid } = parse(request);
  const copy = COPY[language];
  if (!valid) return page(language, copy.title, copy.invalid, undefined, 400);
  return page(language, copy.title, copy.ask, `<form method="POST" action=""><button type="submit">${escapeHtml(copy.button)}</button></form>`);
}

export async function POST(request: NextRequest) {
  const { language, userId, valid } = parse(request);
  const copy = COPY[language];
  if (!valid) return page(language, copy.title, copy.invalid, undefined, 400);

  try {
    await connectToDatabase();
    await User.updateOne({ _id: userId }, { $set: { emailProductUpdates: false } });
    return page(language, copy.done, copy.doneText);
  } catch (error) {
    console.error('POST /api/product-updates/unsubscribe error:', error);
    return NextResponse.json({ error: 'Nie udało się zapisać zmiany.' }, { status: 500 });
  }
}
