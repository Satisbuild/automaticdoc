// Versionsopdelt lokal lagring (localStorage + sessionStorage).
// Alt her bliver i brugerens egen browser – intet sendes til en server.

import { STORAGE_KEYS } from './config.js';
import { randomId } from './shared/rng.js';

const DEFAULTS = {
  settings: { v: 1, sound: true, volume: 0.6, lastGame: null, chatOpen: true },
  profile: { v: 1, name: '', avatar: '🦊', color: '#2fbf9b' },
  stats: { v: 1, played: 0, won: 0, perGame: {} },
};

const MAX_SAVE_BYTES = 200 * 1024;

function safeParse(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function readObject(key, fallback) {
  let raw = null;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return structuredClone(fallback);
  }
  if (raw == null) return structuredClone(fallback);
  const parsed = safeParse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    console.warn(`Ugyldige data i ${key} – bruger standardværdier.`);
    return structuredClone(fallback);
  }
  return migrate(key, { ...structuredClone(fallback), ...parsed });
}

// Hvis datastrukturen ændres i en senere version, migreres gamle data her.
function migrate(_key, data) {
  if (!data.v) data.v = 1;
  return data;
}

function writeObject(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn('Kunne ikke gemme', key, err);
    return false;
  }
}

export const storage = {
  getSettings: () => readObject(STORAGE_KEYS.settings, DEFAULTS.settings),
  setSettings(patch) {
    const next = { ...this.getSettings(), ...patch };
    writeObject(STORAGE_KEYS.settings, next);
    return next;
  },

  getProfile: () => readObject(STORAGE_KEYS.profile, DEFAULTS.profile),
  setProfile(profile) {
    const next = { ...this.getProfile(), ...profile };
    writeObject(STORAGE_KEYS.profile, next);
    return next;
  },

  getStats: () => readObject(STORAGE_KEYS.stats, DEFAULTS.stats),
  recordGame(gameId, won) {
    const st = this.getStats();
    st.played += 1;
    if (won) st.won += 1;
    const g = (st.perGame[gameId] ||= { played: 0, won: 0 });
    g.played += 1;
    if (won) g.won += 1;
    writeObject(STORAGE_KEYS.stats, st);
    return st;
  },

  /** Værtens seneste spil, så det kan forsøges gendannet efter genindlæsning. */
  getSavedHostGame() {
    const data = readObject(STORAGE_KEYS.savedGames, { v: 1, host: null });
    const g = data.host;
    if (!g || typeof g !== 'object' || typeof g.roomId !== 'string' || !g.state) return null;
    // Gamle gemte spil (over 12 timer) giver ikke mening at gendanne.
    if (Date.now() - (g.savedAt || 0) > 12 * 3600 * 1000) return null;
    return g;
  },
  saveHostGame(game) {
    const json = JSON.stringify({ v: 1, host: game });
    if (json.length > MAX_SAVE_BYTES) return false;
    try {
      localStorage.setItem(STORAGE_KEYS.savedGames, json);
      return true;
    } catch {
      return false;
    }
  },
  clearHostGame() {
    try {
      localStorage.removeItem(STORAGE_KEYS.savedGames);
    } catch {
      /* ignorer */
    }
  },

  /** Et id pr. browserfane. Overlever genindlæsning, så spilleren kan komme ind igen. */
  getClientId() {
    try {
      let id = sessionStorage.getItem(STORAGE_KEYS.client);
      if (!id || !/^[A-Z0-9]{12}$/.test(id)) {
        id = randomId(12);
        sessionStorage.setItem(STORAGE_KEYS.client, id);
      }
      return id;
    } catch {
      return randomId(12);
    }
  },

  /** Hvilken lobby denne fane senest var gæst i (til automatisk genforbindelse). */
  getGuestSession() {
    try {
      const v = safeParse(sessionStorage.getItem(STORAGE_KEYS.session));
      return v && typeof v.roomId === 'string' ? v : null;
    } catch {
      return null;
    }
  },
  setGuestSession(roomId, gameId) {
    try {
      sessionStorage.setItem(STORAGE_KEYS.session, JSON.stringify({ roomId, gameId, at: Date.now() }));
    } catch {
      /* ignorer */
    }
  },
  clearGuestSession() {
    try {
      sessionStorage.removeItem(STORAGE_KEYS.session);
    } catch {
      /* ignorer */
    }
  },

  /** Nulstil alt lokalt for Brætspil. */
  resetAll() {
    for (const key of [STORAGE_KEYS.settings, STORAGE_KEYS.profile, STORAGE_KEYS.stats, STORAGE_KEYS.savedGames]) {
      try {
        localStorage.removeItem(key);
      } catch {
        /* ignorer */
      }
    }
  },
};
