// The service worker of the browser version (the Android app needs neither part):
//  1. keeps the app's own files, so it opens without a network;
//  2. shows the notifications the backend sends and opens the app when one is tapped.
// Data is not its business: reads are kept by lib/swr-cache, unsent writes by lib/offline-queue.

// ---------- 1. Opening without a network

// Filled in at build time by the `offlineAppFiles` plugin (vite.config.ts).
// Empty on the dev server, where nothing may be served from a cache.
const BUILD = 'dev';
const APP_FILES = [];

const CACHE = `app-${BUILD}`;
/** The page itself; the server answers with it under every address of the app. */
const PAGE = '/';
/** Longer than this for the page alone means a network in name only. */
const PAGE_TIMEOUT_MS = 4000;

// A server that has no such file (e.g. in the middle of a deployment) answers with the page instead.
const isUsable = (url, response) =>
  response.status === 200 && (url === PAGE || !(response.headers.get('content-type') || '').includes('text/html'));

async function saveApp() {
  const cache = await caches.open(CACHE);
  const waiting = [PAGE, ...APP_FILES];

  const saveNext = async () => {
    for (let url = waiting.shift(); url; url = waiting.shift()) {
      // Left by an attempt that was cut off.
      if (await cache.match(url)) continue;
      // File names carry a hash of the content, so whatever an earlier version has is the same file.
      const known = url === PAGE ? undefined : await caches.match(url, { ignoreVary: true });
      const response = known || (await fetch(url, { cache: url === PAGE ? 'reload' : 'default' }));
      if (!known && !isUsable(url, response)) throw new Error(`${url}: ${response.status}`);
      // A response that went through a redirect can't be used to open a page.
      await cache.put(url, response.redirected ? new Response(response.body, { headers: response.headers }) : response);
    }
  };
  // A few at a time: the app is already on the screen and needs the connection more.
  await Promise.all([saveNext(), saveNext(), saveNext(), saveNext()]);
}

self.addEventListener('install', (event) => {
  // Without all the files the installation fails and the previous version stays in charge.
  event.waitUntil((APP_FILES.length > 0 ? saveApp() : Promise.resolve()).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // The previous version stays: a tab still running it loads its screens on demand.
      const older = (await caches.keys()).filter((name) => name.startsWith('app-') && name !== CACHE);
      await Promise.all(older.slice(0, -1).map((name) => caches.delete(name)));
      await self.clients.claim();
    })()
  );
});

/** The newest version from the server, or the saved one when the server can't be reached. */
async function openPage(request) {
  const network = fetch(request);
  try {
    const response = await Promise.race([
      network,
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), PAGE_TIMEOUT_MS)),
    ]);
    return response.status < 500 ? response : (await caches.match(PAGE)) || response;
  } catch {
    network.catch(() => undefined);
    return (await caches.match(PAGE)) || network;
  }
}

async function readFile(event) {
  const { request } = event;
  const saved = await caches.match(request, { ignoreVary: true });
  if (saved) return saved;
  const response = await fetch(request);
  // Photos and the parts left out of APP_FILES are kept from the first time they are needed.
  if (isUsable(request.url, response)) {
    const copy = response.clone();
    event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (APP_FILES.length === 0 || request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    if (!/^\/(api|upload-data)\//.test(url.pathname)) event.respondWith(openPage(request));
  } else if (url.pathname.startsWith('/assets/') && !request.headers.has('range')) {
    event.respondWith(readFile(event));
  }
});

// ---------- 2. Push notifications

self.addEventListener('push', (event) => {
  let payload = { title: 'Leniwa Kluska', body: '' };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {
    // Not JSON — fall back to the defaults above.
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: payload.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = event.notification.data?.url || '/';
  // The SPA uses hash routing; backend payloads send plain paths like /athlete/chat.
  const targetUrl = rawUrl.startsWith('/') && !rawUrl.startsWith('/#') && rawUrl !== '/' ? `/#${rawUrl}` : rawUrl;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
