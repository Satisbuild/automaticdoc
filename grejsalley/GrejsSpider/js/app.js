// GrejsSpider – app-skal: router, fælles session og lokal gemning.
//
// Ruter (hash):  #/  ·  #/spil  ·  #/statistik  ·  #/regler  ·  #/indstillinger
// Hver visning er et modul med render(root, app) → evt. oprydningsfunktion.

import { h } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { toast } from './ui/ui.js';
import { GameSession, createGame } from './game.js';
import { seededRandom } from './deck.js';
import { randomSeed } from './dealer.js';
import { requestWinnableDeal, cancelSolverWork } from './solver-client.js';
import { KEYS, read, write, remove, takeStorageProblems } from './storage.js';
import { getSettings, updateSettings, applySettings, onSettingsChange } from './settings.js';
import { unlockAudio } from './sound.js';
import * as home from './views/home.js';
import * as gameView from './views/game-view.js';
import * as statsView from './views/stats-view.js';
import * as rulesView from './views/rules-view.js';
import * as settingsView from './views/settings-view.js';

const ROUTES = {
  '': { view: home, title: 'Forside' },
  spil: { view: gameView, title: 'Spil' },
  statistik: { view: statsView, title: 'Statistik' },
  regler: { view: rulesView, title: 'Regler' },
  indstillinger: { view: settingsView, title: 'Indstillinger' },
};

const main = document.getElementById('main');
let cleanup = null;
let current = null;

export const app = {
  session: null,
  saveError: null, // tekst, hvis et gemt spil ikke kunne læses
  freshDeal: false, // nyt spil → kortene deles ud med animation
  previousRoute: '',

  go(route) {
    const target = `#/${route}`;
    if (location.hash === target) renderRoute();
    else location.hash = target;
  },

  /** Er der et igangværende, ikke-afsluttet spil? */
  hasActiveGame() {
    const s = this.session;
    return !!s && !s.state.won;
  },

  /** Har spilleren lavet noget i det aktuelle spil? (så det er værd at bekræfte) */
  hasProgress() {
    const s = this.session;
    return this.hasActiveGame() && (s.state.moves > 0 || s.state.deals > 0);
  },

  dealing: false,

  /**
   * Starter et nyt spil. Med "Kun vindbare spil" finder løseren først et spil,
   * der kan vindes (i en baggrundstråd); imens vises en diskret ventebesked.
   */
  async newGame(suits) {
    if (this.dealing) return;
    this.dealing = true;
    try {
      await this.startDeal(suits);
    } finally {
      this.dealing = false;
    }
  },

  async startDeal(suits) {
    if (this.session) this.session.stopClock();
    let seed = null;
    let verified = false;
    if (getSettings().winnableDeals) {
      const overlay = dealingOverlay();
      try {
        const r = await Promise.race([requestWinnableDeal(suits, DEAL_TIME_MS[suits]), overlay.skipped]);
        if (r && r.skipped) cancelSolverWork();
        else if (r && Number.isInteger(r.seed)) {
          seed = r.seed;
          verified = !!r.solved;
          if (!r.solved) toast('Kunne ikke nå at bekræfte et vindbart spil – du får et tilfældigt spil.', { ms: 5000 });
        }
      } catch {
        /* falder tilbage til et tilfældigt spil */
      } finally {
        overlay.close();
      }
    }
    if (seed == null) seed = randomSeed();
    this.session = new GameSession(createGame(suits, seededRandom(seed)), { seed, verified });
    this.freshDeal = true;
    updateSettings({ lastSuits: suits });
    this.save();
    this.go('spil');
  },

  /** Gemmer det aktuelle spil, hvis automatisk gemning er slået til. */
  save() {
    if (!this.session || !getSettings().autosave) return;
    if (this.session.state.won) {
      remove(KEYS.save);
      return;
    }
    write(KEYS.save, this.session.serialize());
    const p = takeStorageProblems();
    if (p.length) toast(p[0], { kind: 'warn', ms: 6000 });
  },

  clearSave() {
    remove(KEYS.save);
    this.saveError = null;
  },

  /** Indlæser et gemt spil (én gang ved start). */
  loadSaved() {
    const r = read(KEYS.save);
    if (!r.ok) {
      this.saveError = 'Det gemte spil kunne ikke læses (data er beskadiget eller fra en ældre version).';
      return null;
    }
    if (!r.data) return null;
    try {
      const s = GameSession.deserialize(r.data);
      if (s.state.won) {
        remove(KEYS.save);
        return null;
      }
      this.saveError = null;
      return s;
    } catch {
      this.saveError = 'Det gemte spil kunne ikke læses (data er beskadiget eller fra en ældre version).';
      return null;
    }
  },

  discardSession() {
    if (this.session) this.session.stopClock();
    this.session = null;
    this.clearSave();
  },
};

const DEAL_TIME_MS = { 1: 4000, 2: 8000, 4: 15000 };

/** Ventebesked mens løseren leder; vises først efter et kort øjeblik (intet blink). */
function dealingOverlay() {
  let skip;
  const skipped = new Promise((r) => (skip = r));
  const el = h(
    'div.dealing',
    { role: 'status', 'aria-live': 'polite' },
    h(
      'div.dealing-card',
      h('div.dealing-cards', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
      h('p', h('b', 'Blander kortene …'), h('br'), h('span', 'Computeren tjekker, at spillet kan vindes.')),
      h('button.btn.ghost.small', { type: 'button', onclick: () => skip({ skipped: true }) }, 'Spring over – giv mig et tilfældigt spil')
    )
  );
  const timer = setTimeout(() => document.body.append(el), 180);
  return {
    skipped,
    close() {
      clearTimeout(timer);
      el.remove();
    },
  };
}

function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '').split('?')[0];
  return ROUTES[raw] ? raw : '';
}

function renderRoute() {
  const route = parseRoute();
  if (typeof cleanup === 'function') {
    try {
      cleanup();
    } catch (e) {
      console.error(e);
    }
  }
  cleanup = null;
  if (current !== null && current !== route) app.previousRoute = current;
  current = route;
  const { view, title } = ROUTES[route];
  document.title = route ? `${title} – GrejsSpider` : 'GrejsSpider – Spider Solitaire i GrejsAlley';
  document.body.dataset.route = route || 'home';
  main.textContent = '';
  updateNav(route);
  cleanup = view.render(main, app) || null;
  if (route !== 'spil') main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- topbjælke
function updateNav(route) {
  document.querySelectorAll('#nav a').forEach((a) => {
    const active = a.dataset.route === route;
    a.classList.toggle('active', active);
    if (active) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  const playLink = document.querySelector('#nav a[data-route="spil"]');
  if (playLink) playLink.hidden = !app.hasActiveGame();
}

function buildNav() {
  const nav = document.getElementById('nav');
  const items = [
    ['spil', 'Spil', 'cards'],
    ['statistik', 'Statistik', 'chart'],
    ['regler', 'Regler', 'book'],
    ['indstillinger', 'Indstillinger', 'settings'],
  ];
  for (const [r, label, ic] of items) {
    nav.append(h('a.nav-link', { href: `#/${r}`, dataset: { route: r }, title: label, html: `${icon(ic)}<span>${label}</span>` }));
  }
  const soundBtn = document.getElementById('sound-btn');
  const themeBtn = document.getElementById('theme-btn');
  const paint = () => {
    const s = getSettings();
    soundBtn.innerHTML = icon(s.sound ? 'sound' : 'mute');
    soundBtn.setAttribute('aria-label', s.sound ? 'Slå lyd fra' : 'Slå lyd til');
    soundBtn.title = soundBtn.getAttribute('aria-label');
    soundBtn.setAttribute('aria-pressed', String(s.sound));
    themeBtn.innerHTML = icon(s.theme === 'dark' ? 'sun' : 'moon');
    themeBtn.setAttribute('aria-label', s.theme === 'dark' ? 'Skift til lyst tema' : 'Skift til mørkt tema');
    themeBtn.title = themeBtn.getAttribute('aria-label');
  };
  soundBtn.addEventListener('click', () => updateSettings({ sound: !getSettings().sound }));
  themeBtn.addEventListener('click', () => updateSettings({ theme: getSettings().theme === 'dark' ? 'light' : 'dark' }));
  onSettingsChange(paint);
  paint();
}

// ---------------------------------------------------------------- start
function start() {
  applySettings();
  buildNav();
  app.session = app.loadSaved();
  const problems = takeStorageProblems();
  if (problems.length) setTimeout(() => toast(problems[0], { kind: 'warn', ms: 6000 }), 400);

  // Lyd må først starte efter en brugerhandling.
  const unlock = () => {
    unlockAudio();
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('keydown', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);

  // Følg systemets "reducér bevægelse", hvis indstillingen siger det.
  try {
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', applySettings);
  } catch {
    /* ældre browsere */
  }

  // Gem tiden, når siden lukkes eller skjules.
  window.addEventListener('pagehide', () => app.save());

  window.addEventListener('hashchange', renderRoute);
  renderRoute();
}

start();
