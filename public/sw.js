/* Novix Academy service worker — registered only inside the Android app.
   - Notes saved with "Save Offline" live in the FILES cache and are always served from there.
   - The offline notes page (/offline-notes), the reader (/read) and the site's static files are
     kept in the SHELL cache so the app still opens (on /offline-notes) without internet.
   - Everything else goes to the network as normal. */
const FILES = 'novix-offline-files-v1';
const SHELL = 'novix-shell-v1';
const OFFLINE_PAGE = '/offline-notes';
const SHELL_PAGES = [OFFLINE_PAGE, '/read'];
const MAX_STATIC = 400;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(warm().catch(() => undefined));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keep = [FILES, SHELL];
    for (const k of await caches.keys()) if (k.startsWith('novix-') && !keep.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'warm') e.waitUntil(warm().catch(() => undefined));
});

/** Store the offline page + reader and every static file their HTML needs. */
async function warm() {
  const cache = await caches.open(SHELL);
  const assets = new Set(['/pdfjs/pdf.worker.min.mjs', '/favicon.svg']);
  for (const p of SHELL_PAGES) {
    const res = await fetch(p, { headers: { Accept: 'text/html' }, cache: 'no-store' });
    if (!res.ok) continue;
    const html = await res.clone().text();
    await cache.put(p, res);
    for (const m of html.matchAll(/["'(](\/_next\/static\/[^"')\s\\]+)/g)) assets.add(m[1]);
  }
  for (const a of assets) {
    if (await cache.match(a)) continue;
    try { const r = await fetch(a); if (r.ok) await cache.put(a, r); } catch { /* skip */ }
  }
  await trim(cache);
}

async function trim(cache) {
  const keys = (await cache.keys()).filter((r) => new URL(r.url).pathname.startsWith('/_next/static/'));
  for (let i = 0; i < keys.length - MAX_STATIC; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Saved notes: always from the phone (works offline, uses no data).
  if (url.pathname.endsWith('.pdf')) {
    e.respondWith((async () => {
      const hit = await caches.match(url.origin + url.pathname, { cacheName: FILES });
      return hit || fetch(req);
    })());
    return;
  }

  // Hashed static files never change: cache first, keep a copy.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/pdfjs/')) {
    e.respondWith((async () => {
      const cache = await caches.open(SHELL);
      const hit = await cache.match(url.pathname);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) cache.put(url.pathname, res.clone()).catch(() => undefined);
      return res;
    })());
    return;
  }

  // Page loads: network first; without internet use the stored page or the offline notes page.
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (res.ok && SHELL_PAGES.includes(url.pathname)) {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put(url.pathname, copy)).catch(() => undefined);
        }
        return res;
      } catch (err) {
        const cache = await caches.open(SHELL);
        const page = SHELL_PAGES.includes(url.pathname) ? await cache.match(url.pathname) : null;
        if (page) return page;
        if (await cache.match(OFFLINE_PAGE)) return Response.redirect(OFFLINE_PAGE, 302);
        throw err;
      }
    })());
  }
});
