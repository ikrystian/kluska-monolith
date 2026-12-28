import 'server-only';
import { isIP } from 'net';
import type { IRequestMeta } from '@/models/ConsentRecord';

/**
 * Who sent a request: client IP, user agent and what can be read from it
 * (system, browser, device). Used where the request has to be documented —
 * the consent given at registration (lib/consent.ts).
 *
 * The app runs behind a reverse proxy, so the socket address is the proxy's.
 * The client IP is taken from the proxy's headers, in order of trust:
 * `CF-Connecting-IP` (Cloudflare), `X-Real-IP` (set by nginx from the socket)
 * and the first address of `X-Forwarded-For`. The raw `X-Forwarded-For`
 * chain is kept alongside, so the record shows exactly what arrived.
 */

const clip = (value: string | null | undefined, max: number) => (value ? value.trim().slice(0, max) : undefined);

function normalizeIp(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  let ip = raw.trim();
  // "[2001:db8::1]:443" or "203.0.113.7:51234"
  if (ip.startsWith('[')) ip = ip.slice(1, ip.indexOf(']'));
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(ip)) ip = ip.slice(0, ip.lastIndexOf(':'));
  if (ip.startsWith('::ffff:') && isIP(ip.slice(7)) === 4) ip = ip.slice(7);
  return isIP(ip) ? ip : undefined;
}

export function clientIp(headers: Headers): string | undefined {
  return (
    normalizeIp(headers.get('cf-connecting-ip')) ??
    normalizeIp(headers.get('x-real-ip')) ??
    normalizeIp(headers.get('x-forwarded-for')?.split(',')[0]) ??
    normalizeIp(headers.get('x-client-ip'))
  );
}

/* ------------------------------------------------------------------ */
/* User agent                                                          */
/* ------------------------------------------------------------------ */

export interface ParsedUserAgent {
  os?: { name?: string; version?: string };
  browser?: { name?: string; version?: string };
  deviceType?: 'mobile' | 'tablet' | 'desktop' | 'bot';
  deviceModel?: string;
}

const WINDOWS_VERSIONS: Record<string, string> = {
  '10.0': '10/11',
  '6.3': '8.1',
  '6.2': '8',
  '6.1': '7',
  '6.0': 'Vista',
  '5.1': 'XP',
};

const dots = (version: string | undefined) => version?.replace(/_/g, '.');

/**
 * A small, dependency-free reading of the common user agents (Android and iOS
 * apps' WebViews, mobile and desktop browsers). The raw string is stored
 * next to it, so nothing is lost when a guess here is incomplete.
 */
export function parseUserAgent(ua: string | null | undefined): ParsedUserAgent {
  if (!ua) return {};
  const result: ParsedUserAgent = {};
  let m: RegExpMatchArray | null;

  if (/bot|crawler|spider|curl|wget|python-requests|httpclient/i.test(ua)) result.deviceType = 'bot';

  // Operating system
  if ((m = ua.match(/Android\s([\d.]+)?/))) {
    result.os = { name: 'Android', version: m[1] };
    const model = ua.match(/Android[\d.\s]*;\s*(?:[a-z]{2}[-_][a-z]{2};\s*)?([^;)]+?)(?:\sBuild\/[^;)]*)?[;)]/i);
    if (model && !/^(?:K|wv|Linux)$/i.test(model[1].trim())) result.deviceModel = model[1].trim();
    result.deviceType ??= /Mobile/.test(ua) ? 'mobile' : 'tablet';
  } else if ((m = ua.match(/(iPhone|iPad|iPod)(?:.*?OS\s([\d_]+))?/))) {
    result.os = { name: m[1] === 'iPad' ? 'iPadOS' : 'iOS', version: dots(m[2]) };
    result.deviceModel = m[1];
    result.deviceType ??= m[1] === 'iPad' ? 'tablet' : 'mobile';
  } else if ((m = ua.match(/Windows NT\s([\d.]+)/))) {
    result.os = { name: 'Windows', version: WINDOWS_VERSIONS[m[1]] ?? m[1] };
  } else if ((m = ua.match(/Mac OS X\s([\d_.]+)/))) {
    result.os = { name: 'macOS', version: dots(m[1]) };
  } else if ((m = ua.match(/CrOS\s\S+\s([\d.]+)/))) {
    result.os = { name: 'ChromeOS', version: m[1] };
  } else if (/Linux/.test(ua)) {
    result.os = { name: 'Linux' };
  }
  result.deviceType ??= /Mobi/.test(ua) ? 'mobile' : 'desktop';

  // Browser (order matters: most Chromium browsers also say "Chrome" and "Safari")
  const browsers: [string, RegExp][] = [
    ['Edge', /Edg(?:e|A|iOS)?\/([\d.]+)/],
    ['Opera', /(?:OPR|OPiOS)\/([\d.]+)/],
    ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/],
    ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
    ['Safari', /Version\/([\d.]+).*Safari/],
  ];
  for (const [name, re] of browsers) {
    if ((m = ua.match(re))) {
      result.browser = { name, version: m[1] };
      break;
    }
  }
  // An Android app's WebView marks itself with "; wv)".
  if (result.os?.name === 'Android' && /;\s*wv\)/.test(ua)) {
    result.browser = { name: 'Android WebView', version: result.browser?.version };
  } else if (!result.browser && /AppleWebKit/.test(ua) && /iPhone|iPad|iPod/.test(ua)) {
    result.browser = { name: 'iOS WebView' };
  }

  return result;
}

/** Everything worth documenting about the sender of `request`. */
export function requestMeta(request: Request): IRequestMeta {
  const { headers } = request;
  const userAgent = clip(headers.get('user-agent'), 1000);
  const parsed = parseUserAgent(userAgent);
  return {
    ip: clientIp(headers),
    forwardedFor: clip(headers.get('x-forwarded-for'), 500),
    userAgent,
    acceptLanguage: clip(headers.get('accept-language'), 200),
    origin: clip(headers.get('origin'), 300),
    referer: clip(headers.get('referer'), 500),
    ...(parsed.os ? { os: parsed.os } : {}),
    ...(parsed.browser ? { browser: parsed.browser } : {}),
    ...(parsed.deviceType ? { deviceType: parsed.deviceType } : {}),
    ...(parsed.deviceModel ? { deviceModel: parsed.deviceModel.slice(0, 100) } : {}),
  };
}
