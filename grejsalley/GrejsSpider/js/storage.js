// GrejsSpider – sikker adgang til localStorage med versionerede nøgler.
// Alt gemmes kun lokalt i browseren. Fejl (fuld lagring, privat tilstand,
// beskadigede data) må aldrig få spillet til at crashe.

export const KEYS = Object.freeze({
  save: 'grejsSpider_save_v1',
  stats: 'grejsSpider_stats_v1',
  settings: 'grejsSpider_settings_v1',
});

export const DATA_VERSION = 1;

const memory = new Map(); // reserve, hvis localStorage ikke virker
let available = null;
const problems = [];

function ls() {
  if (available === false) return null;
  try {
    const s = globalThis.localStorage;
    if (!s) throw new Error('mangler');
    if (available === null) {
      const k = '__grejsSpider_test__';
      s.setItem(k, '1');
      s.removeItem(k);
      available = true;
    }
    return s;
  } catch {
    available = false;
    problems.push('Browseren tillader ikke lokal gemning. Spillet virker, men gemmes kun, mens siden er åben.');
    return null;
  }
}

/** Beskeder om lagringsproblemer, som brugerfladen kan vise én gang. */
export function takeStorageProblems() {
  return problems.splice(0);
}

/**
 * Læser { v, data } fra nøglen. Returnerer { ok, data } eller
 * { ok: false, corrupt: true } hvis indholdet ikke kan læses.
 */
export function read(key) {
  let raw = null;
  const s = ls();
  try {
    raw = s ? s.getItem(key) : memory.get(key) ?? null;
  } catch {
    raw = memory.get(key) ?? null;
  }
  if (raw == null) return { ok: true, data: null };
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.v !== DATA_VERSION) return { ok: false, corrupt: true };
    return { ok: true, data: parsed.data };
  } catch {
    return { ok: false, corrupt: true };
  }
}

export function write(key, data) {
  const raw = JSON.stringify({ v: DATA_VERSION, savedAt: Date.now(), data });
  const s = ls();
  if (!s) {
    memory.set(key, raw);
    return true;
  }
  try {
    s.setItem(key, raw);
    return true;
  } catch {
    memory.set(key, raw);
    if (!problems.length) problems.push('Kunne ikke gemme i browseren (lagringen er måske fuld).');
    return false;
  }
}

export function remove(key) {
  memory.delete(key);
  const s = ls();
  try {
    if (s) s.removeItem(key);
  } catch {
    /* ignorer */
  }
}
