/**
 * Origins the athlete SPA may be served from. Shared by the CORS proxy and by
 * the OAuth callbacks, which only send the browser back to one of these.
 *
 * Hosts are compared after parsing, never by prefix: `startsWith('https://localhost')`
 * also accepts `https://localhost.attacker.example`.
 */
const allowedOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

/**
 * A serialised http(s) origin and nothing more, the way a browser sends it in
 * the `Origin` header. A value with a path, userinfo or another scheme is not
 * an origin and is refused, whatever host it names.
 */
function parseHttpOrigin(origin: string): URL | null {
  try {
    const url = new URL(origin);
    const http = url.protocol === 'http:' || url.protocol === 'https:';
    return http && url.origin === origin ? url : null;
  } catch {
    return null;
  }
}

/** The first two octets of a dotted IPv4 host (the URL parser has already normalised it). */
function ipv4Prefix(hostname: string): [number, number] | null {
  const match = hostname.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  return match ? [parseInt(match[1], 10), parseInt(match[2], 10)] : null;
}

/**
 * The device the browser runs on, on any port: `localhost` (the Vite dev
 * server, the Android WebView's `https://localhost`) and 127.x.x.x.
 */
function isLoopback(url: URL): boolean {
  return url.hostname === 'localhost' || ipv4Prefix(url.hostname)?.[0] === 127;
}

/** The private IPv4 ranges: the SPA opened from another device on the LAN. */
function isLan(url: URL): boolean {
  const prefix = ipv4Prefix(url.hostname);
  if (!prefix) return false;
  const [o1, o2] = prefix;
  return o1 === 10 || (o1 === 172 && o2 >= 16 && o2 <= 31) || (o1 === 192 && o2 === 168);
}

/** CORS: may a page on this origin call the API? */
export function isAllowedOrigin(origin: string): boolean {
  if (allowedOrigins.includes(origin)) return true;
  // The iOS WebView. Android serves the app from `https://localhost`.
  if (origin === 'capacitor://localhost') return true;

  const url = parseHttpOrigin(origin);
  return url !== null && (isLoopback(url) || isLan(url));
}

/**
 * Redirects: may the browser be sent back to this origin with a one-time code
 * in the URL? Stricter than CORS. A LAN address is fine for a page that calls
 * the API with its own token, but in production it is no place to deliver a
 * sign-in code to: anyone on the same network can serve a page there. So the
 * LAN ranges count only outside production; loopback never leaves the device.
 */
export function isAllowedReturnOrigin(origin: string): boolean {
  if (allowedOrigins.includes(origin)) return true;

  const url = parseHttpOrigin(origin);
  if (!url) return false;
  return isLoopback(url) || (process.env.NODE_ENV !== 'production' && isLan(url));
}
