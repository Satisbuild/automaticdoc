// GrejsSpider – brugerindstillinger (gemmes lokalt).

import { KEYS, read, write } from './storage.js';

export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'dark', // 'dark' | 'light'
  sound: true,
  animations: true,
  reducedMotion: 'system', // 'system' | 'on' | 'off'
  winAnimation: true,
  cardDesign: 'classic', // 'classic' | 'large'
  cardBack: 'grejs', // 'grejs' | 'ruby' | 'forest' | 'night'
  table: 'green', // 'green' | 'moss' | 'blue' | 'wine' | 'graphite'
  autosave: true,
  showHelp: true, // hjælpetekster og "gået i stå"-beskeder
  winnableDeals: true, // del kun spil ud, som løseren har vundet
  tapToMove: false, // ét tryk flytter kortet til bedste plads
  allowNegativeScore: false,
  lastSuits: 1,
});

export const CHOICES = {
  theme: [
    ['dark', 'Mørkt'],
    ['light', 'Lyst'],
  ],
  reducedMotion: [
    ['system', 'Følg systemet'],
    ['on', 'Altid færre animationer'],
    ['off', 'Fra'],
  ],
  cardDesign: [
    ['classic', 'Klassisk'],
    ['large', 'Store tal (god til mobil)'],
  ],
  cardBack: [
    ['grejs', 'Grejs blå'],
    ['ruby', 'Rubin'],
    ['forest', 'Skov'],
    ['night', 'Nat'],
  ],
  table: [
    ['green', 'Klassisk grøn'],
    ['moss', 'Mørkegrøn'],
    ['blue', 'Blå filt'],
    ['wine', 'Bordeaux'],
    ['graphite', 'Grafit'],
  ],
};

let current = load();
const listeners = new Set();

function sanitize(raw) {
  const out = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
    const v = raw[k];
    if (typeof v !== typeof def) continue;
    if (CHOICES[k] && !CHOICES[k].some(([val]) => val === v)) continue;
    out[k] = v;
  }
  if (![1, 2, 4].includes(out.lastSuits)) out.lastSuits = 1;
  return out;
}

function load() {
  const r = read(KEYS.settings);
  return sanitize(r.ok ? r.data : null);
}

export function getSettings() {
  return current;
}

export function updateSettings(patch) {
  current = sanitize({ ...current, ...patch });
  write(KEYS.settings, current);
  applySettings();
  listeners.forEach((fn) => fn(current));
  return current;
}

export function resetSettings() {
  current = { ...DEFAULT_SETTINGS };
  write(KEYS.settings, current);
  applySettings();
  listeners.forEach((fn) => fn(current));
}

export function onSettingsChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Skal animationer vises? (respekterer både indstilling og prefers-reduced-motion) */
export function motionEnabled() {
  if (!current.animations) return false;
  if (current.reducedMotion === 'on') return false;
  if (current.reducedMotion === 'system') {
    try {
      if (globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    } catch {
      /* ignorer */
    }
  }
  return true;
}

/** Overfører indstillingerne til <html>-elementet som data-attributter/klasser. */
export function applySettings() {
  const root = globalThis.document && document.documentElement;
  if (!root) return;
  root.dataset.theme = current.theme;
  root.dataset.table = current.table;
  root.dataset.back = current.cardBack;
  root.dataset.cards = current.cardDesign;
  root.classList.toggle('no-motion', !motionEnabled());
}
