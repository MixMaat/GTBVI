// Service worker v2. Caching van de app, met relatieve paden zodat het onder /GTBVI/ werkt.
// Bij elke build verandert CACHE_VERSION (scripts/stamp-sw.mjs), zodat oude caches worden opgeruimd.
// Een nieuwe versie wordt NIET direct actief: die wordt pas gebruikt bij de volgende start van de app,
// zodat een update nooit midden in een rit ingrijpt.
const CACHE_VERSION = 'gtb-v2-__BUILD__';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './assets/audio/busted.mp3'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_VERSION).then((c) => c.addAll(SHELL)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('gtb-v2-') && k !== CACHE_VERSION).map((k) => caches.delete(k))))
  );
});

// Netwerk eerst, cache als terugval (offline werken). Alleen eigen bestanden (zelfde origin).
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  // Stream radio directly; partial MP3 responses must not enter the app cache.
  if (req.headers.has('range') || req.url.startsWith(new URL('./radio/', self.registration.scope).href)) return;
  if (new URL(req.url).origin !== self.location.origin) return;
  if (!req.url.startsWith(self.registration.scope)) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) caches.open(CACHE_VERSION).then((c) => c.put(req, res.clone())).catch(() => {});
        return res;
      })
      .catch(async () => (await caches.match(req)) || (req.mode === 'navigate' ? await caches.match('./index.html') : undefined) || Response.error())
  );
});
