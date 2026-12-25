// Grejs Dart service worker – gør appen brugbar uden internet efter første besøg.
//
// - Alle appfiler caches ved installation. CSS/JS er versionsstyrede (?v=hash), så
//   cache-first er sikkert; siden selv hentes network-first.
// - Spillere, kampe og statistik ligger i localStorage og røres aldrig af service workeren.
// - En ny version venter, til brugeren vælger "Opdatér nu" i appen.

// <precache> (genereret af scripts/stamp-service-worker.js - rediger ikke i hånden)
const VERSION = '3bae8be2c8';
const SHELL = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "css/style.css?v=0f5f4c8a0d",
  "css/responsive.css?v=2d5b446015",
  "js/util.js?v=850aaf394d",
  "js/darts.js?v=a75edda679",
  "js/checkout.js?v=83bec2d453",
  "js/games/registry.js?v=58de028d8b",
  "js/games/x01.js?v=7bc570aee9",
  "js/games/cricket.js?v=9431796a9e",
  "js/games/around-clock.js?v=e83e201925",
  "js/match.js?v=9d82317a0e",
  "js/statistics.js?v=4fd3fc3a7e",
  "js/storage.js?v=ac3cfb2cb8",
  "js/ui.js?v=dc7b1929c8",
  "js/keypad.js?v=281a642345",
  "js/turn-editor.js?v=d21f4b962f",
  "js/views/home.js?v=c95f01142a",
  "js/views/setup.js?v=04b7d2b323",
  "js/views/play.js?v=5644ef76d5",
  "js/views/players.js?v=48e88678e3",
  "js/views/stats.js?v=6ca679edd6",
  "js/views/history.js?v=d5ed166527",
  "js/views/settings.js?v=7d695621ad",
  "js/app.js?v=2ee50cd061",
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
