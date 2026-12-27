/* =====================================================================
   GREJSRALLY - main.js
   Opstart, skærm-router og hovedløkke.
   ===================================================================== */
import { initRenderer, getRenderer, applyQuality } from './render/renderer.js';
import { store } from './store.js';
import { account } from './account.js';
import { setBindings, clearInput } from './input.js';
import { unlockAudio, setVolumes, startMusic, stopMusic, sfx } from './audio.js';
import { MenuScene, GarageScene } from './scenes.js';
import { RaceSession } from './game.js';
import { clearWorlds } from './world.js';
import { TRACKS, TRACK_BY_ID } from './core/tracks.js';
import { h, ui, clear, modal, toast } from './ui/dom.js';
import { showPause, showResults } from './ui/raceUi.js';
import * as screens from './ui/screens.js';
import { wantsTouch, enterMobileFullscreen, rotateHint } from './ui/touch.js';

// Ingen browser-zoom/scroll under spillet (iOS ignorerer user-scalable=no).
for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });

const bootEl = document.getElementById('boot');
const bootBar = bootEl.querySelector('.boot-bar i');
const bootMsg = bootEl.querySelector('.boot-msg');
const step = (pct, msg) => { bootBar.style.width = pct + '%'; bootMsg.textContent = msg; return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); };

function fatal(msg) {
  bootMsg.textContent = '';
  bootEl.querySelector('.boot-bar').style.display = 'none';
  bootEl.appendChild(h('p.boot-error', msg));
}

const SCREENS = {
  menu: screens.mainMenu,
  play: (app) => screens.trackBrowser(app, { mode: 'play' }),
  tracks: (app) => screens.trackBrowser(app, { mode: 'tracks' }),
  track: screens.trackDetail,
  garage: screens.garage,
  leaderboards: screens.leaderboards,
  profile: screens.profile,
  settings: screens.settings,
};

const app = {
  settings: store.settings(),
  currentName: null,
  screen: null,
  view: null, // aktiv 3D-visning: { frame(dt), scene, camera }
  menuScene: null,
  garageScene: null,
  session: null,

  saveSettings() { store.saveSettings(this.settings); },
  lastTrack() { const t = store.lastTrack(); return TRACK_BY_ID[t] ? t : null; },

  ensureMenuScene() {
    if (this.garageScene) { this.garageScene.destroy(); this.garageScene = null; }
    if (!this.menuScene) {
      this.menuScene = new MenuScene(this.lastTrack() || TRACKS[0].id, account.selectedCar, account.cosmeticsFor(account.selectedCar));
    }
    this.view = this.menuScene;
  },

  refreshMenuCar() {
    if (this.menuScene) this.menuScene.setCar(account.selectedCar, account.cosmeticsFor(account.selectedCar));
  },

  endSession() {
    if (this.session) { this.session.destroy(); this.session = null; }
    stopMusic();
    if (this.settings.music) startMusic();
  },

  go(name, params = {}) {
    if (this.screen) { this.screen.destroy && this.screen.destroy(); this.screen.el.remove(); this.screen = null; }
    clear(ui);
    if (this.session) this.endSession();
    if (name === 'garage') {
      if (this.menuScene) { this.menuScene.destroy(); this.menuScene = null; }
      if (!this.garageScene) this.garageScene = new GarageScene();
      this.view = this.garageScene;
    } else {
      this.ensureMenuScene();
    }
    this.currentName = name;
    this.screen = (SCREENS[name] || SCREENS.menu)(this, params);
    ui.appendChild(this.screen.el);
  },

  async startRace(trackId, opts = {}) {
    unlockAudio();
    const touch = wantsTouch(this.settings.touchControls);
    if (touch) enterMobileFullscreen(); // skal ske direkte i trykket
    if (this.screen) { this.screen.destroy && this.screen.destroy(); this.screen = null; }
    clear(ui);
    if (this.session) { this.session.destroy(); this.session = null; }
    if (this.menuScene) { this.menuScene.destroy(); this.menuScene = null; }
    if (this.garageScene) { this.garageScene.destroy(); this.garageScene = null; }
    this.view = null;
    this.currentName = 'race';
    store.saveLastTrack(trackId);
    if (touch) await rotateHint();
    const loading = h('div.boot', h('div.boot-logo', { html: 'GREJS<span>RALLY</span>' }), h('div.boot-msg', `Indlæser ${TRACK_BY_ID[trackId].name}…`));
    ui.appendChild(loading);
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));

    // Ghost: valgt i leaderboardet, ellers fra indstillingerne.
    const s = this.settings;
    let ghostData = null, ghostLabel = opts.ghostLabel || null;
    const wantGhost = opts.ghost || (s.ghost ? s.ghostSource : null);
    if (wantGhost) {
      ghostData = await account.ghostFor(trackId, wantGhost);
      if (ghostData && !ghostLabel) ghostLabel = wantGhost === 'record' ? `Banerekord (${ghostData.username})` : 'Personlig rekord';
    }
    const local = store.localBest(account.owner, trackId);
    const carId = account.selectedCar;
    stopMusic();
    try {
      this.session = new RaceSession({
        trackId,
        carId,
        cosmetics: account.cosmeticsFor(carId),
        settings: { ...s, ghost: !!(ghostData && (opts.ghost || s.ghost)) },
        ghostData,
        ghostLabel,
        compareSplits: local ? local.splits : null,
        onPause: (session) => this.showPause(session),
        onResults: (run, session) => this.showResults(run, session),
        onCameraChange: (m) => { s.cameraMode = m; this.saveSettings(); },
      });
    } catch (e) {
      console.error(e);
      loading.remove();
      toast('Banen kunne ikke indlæses: ' + e.message, 'bad');
      this.go('menu');
      return;
    }
    loading.remove();
    this.view = this.session;
  },

  showPause(session) {
    const el = showPause(session, {
      bindings: this.settings.bindings,
      onResume: () => session.togglePause(false),
      onRestart: () => { session.togglePause(false); session.restart(); },
      onSettings: () => {
        const panel = screens.settingsPanel(this, { inRace: true });
        modal([h('h2', 'Indstillinger'), panel], {
          onClose: () => {
            session.settings.steerSens = this.settings.steerSens;
            session.rig.distance = this.settings.cameraDistance;
            session.rig.setMode(this.settings.cameraMode);
          },
        });
        const box = document.querySelector('.modal');
        if (box) { box.style.width = 'min(860px, 94vw)'; box.style.maxHeight = '86vh'; box.style.overflow = 'auto'; }
      },
      onQuit: () => this.go('menu'),
    });
    return el;
  },

  showResults(run, session) {
    const idx = TRACKS.findIndex((t) => t.id === run.trackId);
    const next = TRACKS[(idx + 1) % TRACKS.length];
    const res = showResults(run, {
      trackId: run.trackId,
      nextTrack: next,
      onRetry: () => { sfx.click(); res.el.remove(); session.resultsEl = null; session.restart(); },
      onNext: () => this.startRace(next.id),
      onMenu: () => this.go('menu'),
    });
    session.resultsEl = res.el;
    account.submitRun(run).then((r) => {
      if (res.el.isConnected) res.fill(r);
      // Ny rekord: brug den som sammenligning (og ghost) i næste forsøg.
      if (r.isPB && session === this.session) {
        session.compare = session.ghost && !(this.settings.ghostSource === 'pb') ? session.compare : run.splits;
      }
    });
  },

  applyGraphics(qualityChanged) {
    applyQuality(this.settings);
    if (qualityChanged) {
      const keep = this.session ? this.session.opts.trackId : this.menuScene ? this.menuScene.w.id : null;
      clearWorlds(keep);
      const v = this.view;
      if (v && v.scene) v.scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); });
      toast('Grafikkvaliteten træder helt i kraft, når en bane indlæses igen.');
    }
  },

  applyMusic() {
    if (this.settings.music && (!this.session || this.settings.musicInRace)) startMusic();
    else stopMusic();
  },

  toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => toast('Fuld skærm er ikke tilladt her.'));
  },
};

// Kun lokalt: giver adgang til spillets tilstand fra konsollen ved udvikling/test.
if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') window.__grejsrally = app;

/* ---------------- Hovedløkke ---------------- */
let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const v = app.view;
  if (v) {
    try {
      v.frame(dt);
      getRenderer().render(v.scene, v.camera);
    } catch (e) {
      console.error(e);
    }
  }
  requestAnimationFrame(loop);
}

/* ---------------- Opstart ---------------- */
async function boot() {
  const test = document.createElement('canvas');
  if (!(test.getContext('webgl2') || test.getContext('webgl'))) {
    fatal('Din browser eller computer understøtter ikke WebGL, som GrejsRally kræver. Prøv en opdateret Chrome, Edge eller Firefox.');
    return;
  }
  await step(10, 'Starter grafikmotor…');
  setBindings(app.settings.bindings);
  setVolumes({ master: app.settings.masterVolume, sfx: app.settings.sfxVolume, music: app.settings.musicVolume, musicOn: app.settings.music });
  try {
    initRenderer(document.getElementById('stage'), app.settings);
  } catch (e) {
    fatal('Grafikmotoren kunne ikke starte: ' + e.message);
    return;
  }
  getRenderer().domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); toast('Grafikkortet nulstillede - genindlæs siden, hvis billedet fryser.', 'bad'); });

  await step(30, 'Forbinder til serveren…');
  await account.init();

  await step(55, 'Bygger banen…');
  app.ensureMenuScene();
  await step(90, 'Klar!');
  app.go('menu');
  requestAnimationFrame(loop);
  bootEl.classList.add('hide');
  setTimeout(() => bootEl.remove(), 700);

  // Lyd kræver en brugerhandling.
  const firstInput = () => {
    unlockAudio();
    if (app.settings.music && app.currentName !== 'race') startMusic();
    window.removeEventListener('pointerdown', firstInput);
    window.removeEventListener('keydown', firstInput);
  };
  window.addEventListener('pointerdown', firstInput);
  window.addEventListener('keydown', firstInput);
  window.addEventListener('blur', () => clearInput());
  account.on(() => {
    if (app.currentName === 'menu' && app.screen && !document.querySelector('.modal-back')) app.go('menu');
  });
}

boot().catch((e) => { console.error(e); fatal('Noget gik galt under opstarten: ' + e.message); });
