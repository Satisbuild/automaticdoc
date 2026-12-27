/* =====================================================================
   GREJSRALLY - store.js
   Lokal lagring: indstillinger, login-session, gæsteprogression, lokale
   rekorder med replays (til ghosts) og løb, der venter på at blive sendt.
   Adgangskoder gemmes aldrig.
   ===================================================================== */
import { newProgress } from './core/progression.js';
import { DEFAULT_CAR, DEFAULT_COSMETICS } from './core/cars.js';

const P = 'grejsrally.';

function read(key, dflt) {
  try {
    const v = localStorage.getItem(P + key);
    return v === null ? dflt : JSON.parse(v);
  } catch (e) {
    return dflt;
  }
}
function write(key, val) {
  try {
    if (val === null || val === undefined) localStorage.removeItem(P + key);
    else localStorage.setItem(P + key, JSON.stringify(val));
  } catch (e) { /* fuld eller spærret lagring */ }
}

export const DEFAULT_BINDINGS = Object.freeze({
  throttle: ['KeyW', 'ArrowUp'],
  brake: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  handbrake: ['Space'],
  respawn: ['Enter', 'Backspace'],
  restart: ['KeyR'],
  camera: ['KeyC'],
  pause: ['Escape', 'KeyP'],
});

export const DEFAULT_SETTINGS = Object.freeze({
  quality: 'auto', // auto | low | medium | high (auto: lav på mobil, ellers efter maskinen)
  renderScale: 1,
  masterVolume: 0.8,
  sfxVolume: 0.9,
  musicVolume: 0.45,
  music: true,
  musicInRace: false,
  cameraMode: 0,
  cameraDistance: 1,
  steerSens: 1,
  ghost: true,
  ghostSource: 'pb', // pb | record
  minimap: true,
  showFps: false,
  touchControls: 'auto', // auto | on | off
  touchOpacity: 0.55,
  dynamicRes: true, // sænk opløsningen midlertidigt, hvis FPS falder
  bindings: DEFAULT_BINDINGS,
});

export const store = {
  settings() {
    const s = { ...DEFAULT_SETTINGS, ...read('settings', {}) };
    s.bindings = { ...DEFAULT_BINDINGS, ...(s.bindings || {}) };
    return s;
  },
  saveSettings(s) { write('settings', s); },

  session() { return read('session', null); },
  saveSession(s) { write('session', s); },

  /* Gæstedata (lokalt, kommer ikke på de globale leaderboards). */
  guest() {
    const g = read('guest', null);
    return {
      progress: { ...newProgress(), ...(g && g.progress) },
      selectedCar: (g && g.selectedCar) || DEFAULT_CAR,
      cosmetics: (g && g.cosmetics) || {},
      avatar: (g && g.avatar) || 'helmet',
      playTimeSec: (g && g.playTimeSec) || 0,
    };
  },
  saveGuest(g) { write('guest', g); },
  cosmeticsFor(g, carId) { return (g.cosmetics && g.cosmetics[carId]) || { ...DEFAULT_COSMETICS }; },

  /* Lokal rekord pr. bane og bruger ('guest' eller brugernavn): { timeMs, splits, replay, carId, cosmetics, date } */
  localBest(owner, trackId) { return read(`best.${owner}.${trackId}`, null); },
  saveLocalBest(owner, trackId, rec) { write(`best.${owner}.${trackId}`, rec); },

  pending() { return read('pending', []); },
  savePending(list) { write('pending', list.slice(-20)); },

  lastTrack() { return read('lastTrack', null); },
  saveLastTrack(id) { write('lastTrack', id); },
};
