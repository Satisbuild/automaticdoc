// Grejs Dart service worker – gør appen brugbar uden internet efter første besøg.
//
// - Alle appfiler caches ved installation. CSS/JS er versionsstyrede (?v=hash), så
//   cache-first er sikkert; siden selv hentes network-first.
// - Spillere, kampe og statistik ligger i localStorage og røres aldrig af service workeren.
// - En ny version venter, til brugeren vælger "Opdatér nu" i appen.

// <precache> (genereret af scripts/stamp-service-worker.js - rediger ikke i hånden)
const VERSION = 'c6242213d7';
const SHELL = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/style.css?v=1c10d3a2c0",
  "css/responsive.css?v=92180a98bd",
  "js/util.js?v=465c6b232d",
  "js/darts.js?v=7a7576e91b",
  "js/checkout.js?v=042d1fed07",
  "js/games/registry.js?v=7f4365ccfc",
  "js/games/x01.js?v=4e7ca08d8c",
  "js/games/cricket.js?v=93f7e26268",
  "js/games/around-clock.js?v=c6d93eb974",
  "js/match.js?v=8e994cd1d1",
  "js/statistics.js?v=cc79daec40",
  "js/storage.js?v=3d2f41107d",
  "js/ui.js?v=459ce88840",
  "js/keypad.js?v=3257f6f284",
  "js/turn-editor.js?v=e098e49f22",
  "js/views/home.js?v=bc9a04ff59",
  "js/views/setup.js?v=b0bdb7f4f7",
  "js/views/play.js?v=5644ef76d5",
  "js/views/players.js?v=fff18258d3",
  "js/views/stats.js?v=fb5bd8fa01",
  "js/views/history.js?v=abe6f6d789",
  "js/views/settings.js?v=90b1694675",
  "js/app.js?v=a120376ca6",
  "assets/icons/apple-touch-icon.png",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/icons/icon-maskable-512.png",
  "assets/icons/icon.svg"
];
// </precache>

const SHELL_CACHE = 'grejsdart-shell-' + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await Promise.allSettled(SHELL.map((u) => cache.add(new Request(u, { cache: 'reload' }))));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('grejsdart-shell-') && k !== SHELL_CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (req.mode === 'navigate') { event.respondWith(navigation(req)); return; }
  event.respondWith(cacheFirst(req));
});

async function navigation(req) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await withTimeout(fetch(req), 3500);
    if (res.ok) cache.put('index.html', res.clone());
    return res;
  } catch (e) {
    return (await cache.match('index.html')) || (await cache.match('./')) || Response.error();
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (e) {
    return (await cache.match(req, { ignoreSearch: true })) || Response.error();
  }
}

function withTimeout(p, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}
