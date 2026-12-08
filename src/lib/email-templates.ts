import type { EmailMessage } from '@/lib/email';

const BRAND = 'Leniwa Kluska';

/*
 * The e-mails mirror the athlete app's auth screens (athlete-spa AuthShell) in
 * the dark theme of the "Sztanga" design system: ember "#leniwakluska" eyebrow,
 * two-line condensed poster headline, logo tile, one card, full-width CTA.
 * Ember is the action colour, lime marks a result — same roles as in the app.
 *
 * E-mail clients know no CSS variables, so the tokens are repeated here as hex.
 * Keep them in sync with the `.dark` block in athlete-spa/src/globals.css.
 */
const COLOR = {
  background: '#0e0f11', // --background
  card: '#17191c', // --card
  secondary: '#25282d', // --secondary
  border: '#2c2f35', // --border
  foreground: '#f5f2eb', // --foreground
  body: '#e3e1db', // --foreground at 92%, the app's long-form reading colour
  muted: '#9fa5ad', // --muted-foreground
  primary: '#ff5b24', // --primary
  primaryForeground: '#150a05', // --primary-foreground
  lime: '#c3f037', // --lime
  limeForeground: '#141a05', // --lime-foreground
  logoTile: '#191814', // launcher-icon tile behind the logo mark
  logoTileRing: '#3c3b38', // white at 15% on the tile
} as const;

const FONT_BODY = "'Figtree',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
// Web fonts load only in some clients (Apple Mail, Thunderbird). The others get
// a condensed system face where the platform has one, plain Arial otherwise.
const FONT_DISPLAY =
  "'Barlow Condensed','HelveticaNeue-CondensedBold','Roboto Condensed','Arial Narrow','sans-serif-condensed',Arial,sans-serif";

const TABLE = 'role="presentation" cellpadding="0" cellspacing="0" border="0"';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Origin of the Next.js app, taken from the link the e-mail carries. The logo
 * (public/email/) and the legal pages are served from the same place.
 */
function originOf(url: string): string | null {
  try {
    const { origin } = new URL(url);
    return origin.startsWith('http') ? origin : null;
  } catch {
    return null;
  }
}

/* ---------------------------------------------------------------- blocks */
/* Each block is one row of the card. Text arguments are trusted HTML unless
   the block escapes them itself (button label, URLs). */

function intro(name: string, html: string): string {
  return `<p style="margin:0 0 8px;font-size:18px;line-height:26px;font-weight:600;color:${COLOR.foreground};">Cześć ${escapeHtml(name)}!</p>
          <p style="margin:0;font-size:16px;line-height:25px;color:${COLOR.body};">${html}</p>`;
}

function paragraph(html: string): string {
  return `<p style="margin:0;font-size:16px;line-height:25px;color:${COLOR.body};">${html}</p>`;
}

/** The app's button: ember for the action the e-mail is about, graphite for an optional one. */
function button(label: string, url: string, variant: 'primary' | 'secondary' = 'primary'): string {
  const background = variant === 'primary' ? COLOR.primary : COLOR.secondary;
  const color = variant === 'primary' ? COLOR.primaryForeground : COLOR.foreground;
  return `<table ${TABLE} width="100%">
            <tr><td align="center" bgcolor="${background}" style="border-radius:12px;mso-padding-alt:18px 20px;">
              <a href="${escapeHtml(url)}" target="_blank" style="display:block;padding:18px 20px;font-family:${FONT_BODY};font-size:16px;line-height:20px;font-weight:600;color:${color};text-decoration:none;border-radius:12px;">${escapeHtml(label)}&nbsp;&nbsp;&rarr;</a>
            </td></tr>
          </table>`;
}

interface StatusOptions {
  /** Short text inside the tile, e.g. the number of hours. Ignored when `done`. */
  badge?: string;
  /** Lime check circle, the app's mark for something completed. */
  done?: boolean;
  title: string;
  text: string;
}

/** A list row from the app: tile on the left, title and a muted line beside it. */
function status({ badge = '', done = false, title, text }: StatusOptions): string {
  const tile = done
    ? `bgcolor="${COLOR.lime}" style="width:44px;height:44px;border-radius:22px;font-family:${FONT_BODY};font-size:20px;line-height:44px;font-weight:700;color:${COLOR.limeForeground};">&#10003;`
    : `bgcolor="${COLOR.secondary}" style="width:44px;height:44px;border-radius:12px;font-family:${FONT_DISPLAY};font-size:24px;line-height:44px;font-weight:700;color:${COLOR.foreground};">${escapeHtml(badge)}`;

  return `<table ${TABLE} width="100%">
            <tr>
              <td width="44" valign="top">
                <table ${TABLE}><tr><td width="44" height="44" align="center" valign="middle" ${tile}</td></tr></table>
              </td>
              <td valign="top" style="padding:1px 0 0 12px;">
                <p style="margin:0 0 2px;font-size:15px;line-height:21px;font-weight:600;color:${COLOR.foreground};">${title}</p>
                <p style="margin:0;font-size:13px;line-height:19px;color:${COLOR.muted};">${text}</p>
              </td>
            </tr>
          </table>`;
}

/** Plain link under a divider, for clients that do not render the button. */
function linkFallback(url: string): string {
  const safeUrl = escapeHtml(url);
  return `<p style="margin:0;padding-top:18px;border-top:1px solid ${COLOR.border};font-size:13px;line-height:19px;color:${COLOR.muted};">Przycisk nie działa? Skopiuj ten link do przeglądarki:<br>
            <a href="${safeUrl}" target="_blank" style="color:${COLOR.primary};text-decoration:none;word-break:break-all;">${safeUrl}</a>
          </p>`;
}

/* ---------------------------------------------------------------- layout */

interface LayoutOptions {
  preheader: string;
  /** Two-line poster headline, like the app's auth screens ("Nowe" / "hasło"). */
  title: [string, string];
  /** Any link of the e-mail; its origin locates the logo and the legal pages. */
  appLink: string;
  blocks: string[];
}

function renderLayout({ preheader, title, appLink, blocks }: LayoutOptions): string {
  const origin = originOf(appLink);
  const [titleTop, titleBottom] = title.map(escapeHtml);

  const logo = origin
    ? `<td width="100" align="right" valign="bottom" style="padding-left:12px;">
                <table ${TABLE}><tr><td width="88" height="88" align="center" valign="middle" bgcolor="${COLOR.logoTile}" style="width:88px;height:88px;border:1px solid ${COLOR.logoTileRing};border-radius:16px;">
                  <img src="${escapeHtml(origin)}/email/logo-mark.png" width="76" height="57" alt="" style="display:block;border:0;outline:none;">
                </td></tr></table>
              </td>`
    : '';

  const rows = blocks
    .map((block, index) => `<tr><td style="padding:${index === 0 ? 0 : 20}px 0 0;">${block}</td></tr>`)
    .join('\n          ');

  const legal = origin
    ? ` &middot; <a href="${escapeHtml(origin)}/regulamin" target="_blank" style="color:${COLOR.muted};text-decoration:underline;">Regulamin</a> &middot; <a href="${escapeHtml(origin)}/polityka-prywatnosci" target="_blank" style="color:${COLOR.muted};text-decoration:underline;">Polityka prywatności</a>`
    : '';

  return `<!doctype html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${titleTop} ${titleBottom}</title>
<!--[if !mso]><!-->
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@700&amp;family=Figtree:wght@400;600;700&amp;display=swap" rel="stylesheet">
<!--<![endif]-->
<style>
  :root { color-scheme: dark; supported-color-schemes: dark; }
  body { margin: 0; padding: 0; }
  @media (max-width: 420px) {
    .lk-outer { padding: 20px 12px 32px !important; }
    .lk-card { padding: 20px !important; }
    .lk-title { font-size: 38px !important; line-height: 36px !important; }
  }
</style>
<!--[if mso]><style>* { font-family: Arial, sans-serif !important; }</style><![endif]-->
</head>
<body style="margin:0;padding:0;background:${COLOR.background};font-family:${FONT_BODY};-webkit-font-smoothing:antialiased;">
  <div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;color:${COLOR.background};mso-hide:all;">${escapeHtml(preheader)}</div>
  <table ${TABLE} width="100%" bgcolor="${COLOR.background}" style="background:${COLOR.background};">
    <tr><td class="lk-outer" align="center" style="padding:32px 16px 40px;">
      <table ${TABLE} width="100%" style="max-width:480px;font-family:${FONT_BODY};">
        <tr><td style="padding:0 4px 20px;">
          <table ${TABLE} width="100%">
            <tr>
              <td valign="bottom">
                <p style="margin:0;font-size:18px;line-height:24px;font-weight:600;color:${COLOR.primary};">#leniwakluska</p>
                <h1 class="lk-title" style="margin:2px 0 0;font-family:${FONT_DISPLAY};font-size:44px;line-height:42px;mso-line-height-rule:exactly;font-weight:700;text-transform:uppercase;color:#ffffff;">${titleTop}<br>${titleBottom}</h1>
              </td>
              ${logo}
            </tr>
          </table>
        </td></tr>
        <tr><td class="lk-card" bgcolor="${COLOR.card}" style="background:${COLOR.card};border-radius:16px;padding:24px;">
          <table ${TABLE} width="100%">
          ${rows}
          </table>
        </td></tr>
        <tr><td align="center" style="padding:24px 8px 0;font-size:12px;line-height:19px;color:${COLOR.muted};">
          <p style="margin:0 0 10px;">Lightweight, baby!</p>
          <p style="margin:0;">&copy; ${new Date().getFullYear()} ${BRAND}${legal}</p>
          <p style="margin:0;">Ta wiadomość została wysłana automatycznie — nie odpowiadaj na nią.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function renderText(lines: string[]): string {
  return [...lines, '', `— Zespół ${BRAND}`].join('\n');
}

/* -------------------------------------------------------------- messages */

export function verificationEmail(params: { to: string; name: string; url: string; expiresInHours: number }): EmailMessage {
  return {
    to: params.to,
    subject: 'Potwierdź swój adres e-mail — Leniwa Kluska',
    html: renderLayout({
      preheader: 'Kliknij link, aby aktywować konto.',
      title: ['Aktywuj', 'konto'],
      appLink: params.url,
      blocks: [
        intro(
          params.name,
          'Dziękujemy za rejestrację w #leniwakluska. Aby dokończyć zakładanie konta i móc się zalogować, potwierdź swój adres e-mail.'
        ),
        button('Aktywuj konto', params.url),
        status({
          badge: String(params.expiresInHours),
          title: `Link jest ważny przez ${params.expiresInHours} godz.`,
          text: 'Jeśli to nie Ty zakładałeś konto, zignoruj tę wiadomość — bez potwierdzenia konto nie zostanie aktywowane.',
        }),
        linkFallback(params.url),
      ],
    }),
    text: renderText([
      `Cześć ${params.name}!`,
      '',
      'Dziękujemy za rejestrację w #leniwakluska. Aby aktywować konto, otwórz poniższy link:',
      params.url,
      '',
      `Link jest ważny przez ${params.expiresInHours} godz. Jeśli to nie Ty zakładałeś konto, zignoruj tę wiadomość.`,
    ]),
  };
}

export function emailChangeEmail(params: { to: string; name: string; url: string; expiresInHours: number }): EmailMessage {
  return {
    to: params.to,
    subject: 'Potwierdź nowy adres e-mail — Leniwa Kluska',
    html: renderLayout({
      preheader: 'Kliknij link, aby zmienić adres e-mail konta.',
      title: ['Nowy', 'adres e-mail'],
      appLink: params.url,
      blocks: [
        intro(
          params.name,
          'Poprosiłeś o zmianę adresu e-mail swojego konta. Potwierdź, że ten adres należy do Ciebie — od tej chwili będziesz się nim logować.'
        ),
        button('Potwierdź adres', params.url),
        status({
          badge: String(params.expiresInHours),
          title: `Link jest ważny przez ${params.expiresInHours} godz.`,
          text: 'Jeśli to nie Ty prosiłeś o zmianę, zignoruj tę wiadomość — adres konta pozostanie bez zmian.',
        }),
        linkFallback(params.url),
      ],
    }),
    text: renderText([
      `Cześć ${params.name}!`,
      '',
      'Poprosiłeś o zmianę adresu e-mail swojego konta. Aby ją potwierdzić, otwórz link:',
      params.url,
      '',
      `Link jest ważny przez ${params.expiresInHours} godz. Jeśli to nie Ty, zignoruj tę wiadomość.`,
    ]),
  };
}

export function welcomeEmail(params: { to: string; name: string; loginUrl: string }): EmailMessage {
  return {
    to: params.to,
    subject: 'Konto aktywne — witaj w Leniwej Klusce!',
    html: renderLayout({
      preheader: 'Twoje konto zostało aktywowane.',
      title: ['Konto', 'aktywne'],
      appLink: params.loginUrl,
      blocks: [
        intro(params.name, 'Twój adres e-mail został potwierdzony.'),
        status({
          done: true,
          title: 'Konto jest gotowe',
          text: 'Możesz się już zalogować i zaplanować pierwszy trening.',
        }),
        button('Zaloguj się', params.loginUrl),
        linkFallback(params.loginUrl),
      ],
    }),
    text: renderText([
      `Cześć ${params.name}!`,
      '',
      'Twój adres e-mail został potwierdzony, a konto jest gotowe. Zaloguj się:',
      params.loginUrl,
    ]),
  };
}

export function passwordResetEmail(params: { to: string; name: string; url: string; expiresInMinutes: number }): EmailMessage {
  return {
    to: params.to,
    subject: 'Reset hasła — Leniwa Kluska',
    html: renderLayout({
      preheader: 'Ustaw nowe hasło do swojego konta.',
      title: ['Nowe', 'hasło'],
      appLink: params.url,
      blocks: [
        intro(
          params.name,
          'Otrzymaliśmy prośbę o zresetowanie hasła do Twojego konta. Kliknij poniższy przycisk, aby ustawić nowe hasło.'
        ),
        button('Ustaw nowe hasło', params.url),
        status({
          badge: String(params.expiresInMinutes),
          title: `Link jest ważny przez ${params.expiresInMinutes} minut`,
          text: 'Można go użyć tylko raz. Jeśli to nie Ty prosiłeś o reset, zignoruj tę wiadomość — Twoje hasło pozostanie bez zmian.',
        }),
        linkFallback(params.url),
      ],
    }),
    text: renderText([
      `Cześć ${params.name}!`,
      '',
      'Otrzymaliśmy prośbę o zresetowanie hasła. Aby ustawić nowe hasło, otwórz link:',
      params.url,
      '',
      `Link jest ważny przez ${params.expiresInMinutes} minut. Jeśli to nie Ty prosiłeś o reset, zignoruj tę wiadomość.`,
    ]),
  };
}

export function passwordChangedEmail(params: { to: string; name: string; resetUrl: string }): EmailMessage {
  return {
    to: params.to,
    subject: 'Hasło zostało zmienione — Leniwa Kluska',
    html: renderLayout({
      preheader: 'Hasło do Twojego konta zostało zmienione.',
      title: ['Hasło', 'zmienione'],
      appLink: params.resetUrl,
      blocks: [
        intro(params.name, 'Informujemy, że hasło do Twojego konta zostało właśnie zmienione.'),
        status({
          done: true,
          title: 'Zmiana zapisana',
          text: 'Jeśli to Ty — nie musisz nic robić.',
        }),
        paragraph('Jeśli nie zmieniałeś hasła, natychmiast je zresetuj.'),
        button('Zresetuj hasło', params.resetUrl, 'secondary'),
        linkFallback(params.resetUrl),
      ],
    }),
    text: renderText([
      `Cześć ${params.name}!`,
      '',
      'Hasło do Twojego konta zostało zmienione. Jeśli to nie Ty, natychmiast zresetuj hasło:',
      params.resetUrl,
    ]),
  };
}
