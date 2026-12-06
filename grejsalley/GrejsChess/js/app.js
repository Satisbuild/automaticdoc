// GrejsChess – app-skal: menu, router, tema, motorstatus og profilboks.
//
// Ruter (hash): #/ · #/play · #/bots · #/friend · #/game · #/learn · #/puzzles ·
// #/practice · #/analysis · #/history · #/stats · #/settings · #/licenses
// Hver side er et modul med `title` og `render(root, params)` → evt. oprydningsfunktion.

import { h, mount, $ } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { toast } from './ui/ui.js';
import { settings, profile, onSettingsChange, isMemoryOnly, db } from './storage.js';
import { engine } from './engine/stockfish-manager.js';
import { avatarFor } from './ui/avatars.js';

const NAV = [
  { id: '', label: 'Hjem', icon: 'home' },
  { id: 'play', label: 'Spil', icon: 'play' },
  { id: 'bots', label: 'Spil mod computer', icon: 'bot' },
  { id: 'friend', label: 'Spil mod en ven', icon: 'users' },
  { sep: true },
  { id: 'learn', label: 'Lær skak', icon: 'grad' },
  { id: 'puzzles', label: 'Opgaver', icon: 'puzzle' },
  { id: 'practice', label: 'Træning', icon: 'target' },
  { id: 'analysis', label: 'Analyse', icon: 'analysis' },
  { sep: true },
  { id: 'history', label: 'Partier', icon: 'list' },
  { id: 'stats', label: 'Statistik', icon: 'chart' },
  { id: 'settings', label: 'Indstillinger', icon: 'settings' },
];
const BOTTOM = ['', 'play', 'puzzles', 'learn', 'analysis'];

const PAGES = {
  '': () => import('./pages/home.js'),
  play: () => import('./pages/play.js'),
  bots: () => import('./pages/bots.js'),
  friend: () => import('./pages/friend.js'),
  game: () => import('./pages/game.js'),
  learn: () => import('./pages/learn.js'),
  puzzles: () => import('./pages/puzzles.js'),
  practice: () => import('./pages/practice.js'),
  analysis: () => import('./pages/analysis.js'),
  history: () => import('./pages/history.js'),
  stats: () => import('./pages/stats.js'),
  settings: () => import('./pages/settings.js'),
  licenses: () => import('./pages/licenses.js'),
};
// Hvilket menupunkt en rute hører til
const NAV_OF = { game: 'play', licenses: 'settings' };

let cleanup = null;
let navToken = 0;

/** Læser "#/side/under?x=1" → { page, sub, params } */
export function parseHash(hash = location.hash) {
  const raw = hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const [page = '', ...rest] = path.split('/');
  return { page, sub: rest.join('/'), params: Object.fromEntries(new URLSearchParams(query)) };
}

export function go(path) {
  const target = path.startsWith('#') ? path : `#/${path.replace(/^\//, '')}`;
  if (location.hash === target) route();
  else location.hash = target;
}

async function route() {
  const token = ++navToken;
  const { page, sub, params } = parseHash();
  const loader = PAGES[page] ? PAGES[page] : null;
  if (cleanup) {
    try {
      cleanup();
    } catch (err) {
      console.error(err);
    }
    cleanup = null;
  }
  closeMenu();
  const main = $('#main');
  if (!loader) {
    setTitle('Siden findes ikke');
    mount(main, h('section', { class: 'page' }, h('div', { class: 'card' },
      h('h2', {}, 'Siden findes ikke'), h('p', { class: 'muted' }, 'Linket er forkert eller forældet.'),
      h('p', {}, h('a', { class: 'btn btn-primary', href: '#/' }, 'Til forsiden')))));
    markNav('');
    return;
  }
  markNav(NAV_OF[page] ?? page);
  let mod;
  try {
    mod = (await loader()).default;
  } catch (err) {
    console.error(err);
    mount(main, h('section', { class: 'page' }, h('div', { class: 'notice warn' }, icon('info'), h('div', {},
      h('b', {}, 'Siden kunne ikke indlæses. '), 'Tjek din forbindelse, eller genindlæs siden.'))));
    return;
  }
  if (token !== navToken) return;
  setTitle(mod.title || 'GrejsChess');
  const root = h('section', { class: `page ${mod.wide ? 'page-wide' : ''}`, dataset: { page: page || 'home' } });
  mount(main, root);
  main.scrollTop = 0;
  window.scrollTo(0, 0);
  try {
    const c = await mod.render(root, { ...params, sub }, { go });
    if (token === navToken) cleanup = typeof c === 'function' ? c : null;
    else if (typeof c === 'function') c();
  } catch (err) {
    console.error(err);
    root.append(h('div', { class: 'notice warn' }, icon('info'), h('div', {}, h('b', {}, 'Der skete en fejl: '), err.message)));
  }
}

function setTitle(t) {
  $('#page-title').textContent = t;
  document.title = t === 'GrejsChess' ? 'GrejsChess – skak i GrejsAlley' : `${t} · GrejsChess`;
}

function markNav(id) {
  for (const a of document.querySelectorAll('[data-nav]')) {
    const on = a.dataset.nav === id;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

// ------------------------------------------------------------------ skal

function buildNav() {
  mount($('#nav'), NAV.map((n) => (n.sep
    ? h('div', { class: 'nav-sep', role: 'separator' })
    : h('a', { href: `#/${n.id}`, dataset: { nav: n.id }, title: n.label }, icon(n.icon), h('span', {}, n.label)))));
  mount($('#bottom-nav'), BOTTOM.map((id) => {
    const n = NAV.find((x) => x.id === id);
    return h('a', { href: `#/${id}`, dataset: { nav: id } }, icon(n.icon), h('span', {}, n.label.replace('Spil mod computer', 'Bots')));
  }), h('button', { type: 'button', onclick: openMenu, 'aria-label': 'Mere' }, icon('menu'), h('span', {}, 'Mere')));
}

export function renderProfileBox() {
  const p = profile.get();
  mount($('#profile-box'), avatarFor(p, 'sm'), h('span', { class: 'pb-text' },
    h('strong', {}, p.name), h('small', {}, `Lokal rating ${p.rating}`)));
  $('#profile-box').title = 'Din lokale profil og statistik';
}

function applyTheme(st = settings.get()) {
  let t = st.theme;
  if (t === 'system') t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  document.documentElement.classList.toggle('sidebar-collapsed', !!st.sidebarCollapsed);
  mount($('#theme-btn'), icon(t === 'light' ? 'eye' : 'bulb'));
  $('#theme-btn').title = t === 'light' ? 'Skift til mørkt tema' : 'Skift til lyst tema';
  mount($('#sound-btn'), icon(st.sound ? 'sound' : 'mute'));
  $('#sound-btn').title = st.sound ? 'Slå lyd fra' : 'Slå lyd til';
  mount($('#collapse-btn'), icon(st.sidebarCollapsed ? 'right' : 'left'));
  $('#collapse-btn').title = st.sidebarCollapsed ? 'Fold menuen ud' : 'Fold menuen sammen';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = t === 'light' ? '#f2f1ee' : '#2b2a27';
}

function openMenu() {
  document.body.classList.add('menu-open');
  $('#scrim').hidden = false;
  $('#menu-btn').setAttribute('aria-expanded', 'true');
}
function closeMenu() {
  document.body.classList.remove('menu-open');
  $('#scrim').hidden = true;
  $('#menu-btn').setAttribute('aria-expanded', 'false');
}

function watchEngines() {
  const pill = $('#engine-pill');
  const setPill = (cls, text, title) => {
    pill.className = `engine-pill ${cls}`;
    pill.lastElementChild.textContent = text;
    pill.title = title;
  };
  setPill('', 'Motor klar ved brug', 'Skakmotoren startes, første gang en bot eller analysen skal bruge den.');
  for (const name of ['play', 'analysis']) {
    const e = engine(name);
    e.addEventListener('ready', (ev) => {
      if (ev.detail.kind === 'stockfish') setPill('ok', 'Stockfish', `Stockfish kører lokalt i din browser (${ev.detail.name || 'Stockfish'}).`);
      else setPill('fallback', 'GrejsEngine', 'Stockfish kunne ikke startes i denne browser, så GrejsChess bruger sin egen, svagere reservemotor.');
    });
    e.addEventListener('fallback', () => {
      if (!sessionStorage.getItem('gc-fallback-told')) {
        sessionStorage.setItem('gc-fallback-told', '1');
        toast('Stockfish kunne ikke startes – GrejsChess bruger sin egen reservemotor.', 'info', 5000);
      }
    });
  }
}

function init() {
  buildNav();
  mount($('#menu-btn'), icon('menu'));
  $('#menu-btn').addEventListener('click', () => (document.body.classList.contains('menu-open') ? closeMenu() : openMenu()));
  $('#scrim').addEventListener('click', closeMenu);
  $('#theme-btn').addEventListener('click', () => {
    const cur = document.documentElement.dataset.theme;
    settings.set({ theme: cur === 'light' ? 'dark' : 'light' });
  });
  $('#sound-btn').addEventListener('click', () => settings.set({ sound: !settings.get().sound }));
  $('#collapse-btn').addEventListener('click', () => settings.set({ sidebarCollapsed: !settings.get().sidebarCollapsed }));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.body.classList.contains('menu-open')) closeMenu();
  });
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => applyTheme());
  onSettingsChange((st, patch) => {
    applyTheme(st);
    if (patch?.profile) renderProfileBox();
  });
  applyTheme();
  renderProfileBox();
  watchEngines();

  // Invitationslink: index.html?room=KODE → #/friend?join=KODE
  const q = new URLSearchParams(location.search);
  if (q.get('room')) {
    const code = q.get('room');
    history.replaceState(null, '', `${location.pathname}#/friend?join=${encodeURIComponent(code)}`);
  }
  window.addEventListener('hashchange', route);
  route();

  db.getAll('meta').then(() => {
    if (isMemoryOnly()) toast('Din browser tillader ikke lokal database – data gemmes kun, indtil siden lukkes.', 'error', 7000);
  });

  // Offline: hjemmesidens fælles service worker (/sw.js) gemmer alle filer, også GrejsChess.
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      fetch('/sw.js', { method: 'HEAD' })
        .then((r) => (r.ok ? navigator.serviceWorker.register('/sw.js') : null))
        .catch(() => { /* offline-cache er valgfri */ });
    });
  }
}

init();
