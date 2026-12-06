// Lokal lagring.
//   localStorage: små ting – indstillinger og profil (versionerede nøgler).
//   IndexedDB:    partier, opgaveresultater, lektioner, positioner og aktivitet.
// Intet sendes til en server. Kan IndexedDB ikke åbnes (fx privat tilstand i ældre
// browsere), gemmes data kun i hukommelsen, og brugeren får besked.

const KEYS = {
  settings: 'grejsChess_settings_v1',
  profile: 'grejsChess_profile_v1',
  session: 'grejsChess_session_v1', // igangværende lokalt parti / botparti
};

export const DEFAULT_SETTINGS = {
  v: 1,
  theme: 'dark', // dark | light | system
  boardTheme: 'green',
  pieceSet: 'grejs',
  coords: true,
  showLegal: true,
  showLast: true,
  showCaptures: true,
  autoFlip: true,
  sound: true,
  volume: 0.7,
  animations: true,
  botComments: true,
  notation: 'figurine', // figurine | english | danish
  defaultTime: '10+0',
  preferredColor: 'random',
  autosave: true,
  autoQueen: false,
  confirmResign: true,
  sidebarCollapsed: false,
  botAssist: { evalBar: false, hints: false, threats: false, feedback: true, comments: true, takebacks: true },
};

export const DEFAULT_PROFILE = {
  v: 1,
  name: 'Spiller',
  avatar: 'knight',
  avatarImage: null,
  bio: '',
  rating: 800,
  ratingGames: 0,
  puzzleRating: 1000,
  puzzleGames: 0,
  createdAt: null,
};

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return structuredClone(fallback);
    const v = JSON.parse(raw);
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('ugyldig');
    return { ...structuredClone(fallback), ...v };
  } catch {
    return structuredClone(fallback);
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    console.warn('Kunne ikke gemme', key, err);
    return false;
  }
}

const listeners = new Set();
export function onSettingsChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const settings = {
  get: () => {
    const s = readJSON(KEYS.settings, DEFAULT_SETTINGS);
    s.botAssist = { ...DEFAULT_SETTINGS.botAssist, ...(s.botAssist || {}) };
    return s;
  },
  set(patch) {
    const next = { ...this.get(), ...patch };
    writeJSON(KEYS.settings, next);
    listeners.forEach((fn) => fn(next, patch));
    return next;
  },
};

export const profile = {
  get: () => {
    const p = readJSON(KEYS.profile, DEFAULT_PROFILE);
    if (!p.createdAt) {
      p.createdAt = Date.now();
      writeJSON(KEYS.profile, p);
    }
    return p;
  },
  set(patch) {
    const next = { ...this.get(), ...patch };
    writeJSON(KEYS.profile, next);
    listeners.forEach((fn) => fn(settings.get(), { profile: next }));
    return next;
  },
};

export const session = {
  get: () => {
    try {
      const v = JSON.parse(localStorage.getItem(KEYS.session) || 'null');
      return v && typeof v === 'object' ? v : null;
    } catch {
      return null;
    }
  },
  set: (v) => writeJSON(KEYS.session, v),
  clear: () => {
    try {
      localStorage.removeItem(KEYS.session);
    } catch {
      /* ignorér */
    }
  },
};

// ------------------------------------------------------------------ IndexedDB

const DB_NAME = 'grejschess';
const DB_VERSION = 1;
const STORES = {
  games: { keyPath: 'id', indexes: ['date'] },
  puzzles: { keyPath: 'id' }, // resultater pr. opgave
  lessons: { keyPath: 'id' }, // fremskridt pr. lektion
  positions: { keyPath: 'id', indexes: ['date'] },
  meta: { keyPath: 'key' },
};

let dbPromise = null;
let memoryOnly = false;
const mem = Object.fromEntries(Object.keys(STORES).map((k) => [k, new Map()]));

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      memoryOnly = true;
      resolve(null);
      return;
    }
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch {
      memoryOnly = true;
      resolve(null);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const [name, def] of Object.entries(STORES)) {
        if (db.objectStoreNames.contains(name)) continue;
        const st = db.createObjectStore(name, { keyPath: def.keyPath });
        for (const ix of def.indexes || []) st.createIndex(ix, ix);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      console.warn('IndexedDB kunne ikke åbnes – data gemmes kun i denne fane.', req.error);
      memoryOnly = true;
      resolve(null);
    };
    req.onblocked = () => console.warn('IndexedDB er blokeret af en anden fane.');
  });
  return dbPromise;
}

export const isMemoryOnly = () => memoryOnly;

async function tx(store, mode, fn) {
  const db = await openDB();
  if (!db) return fn(null);
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const st = t.objectStore(store);
    let result;
    Promise.resolve(fn(st)).then((r) => {
      result = r;
    });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error || new Error('Databasefejl'));
    t.onabort = () => reject(t.error || new Error('Lageret er fuldt eller utilgængeligt.'));
  });
}

const reqP = (req) => new Promise((resolve, reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

export const db = {
  async put(store, value) {
    if (!(await openDB())) {
      mem[store].set(value[STORES[store].keyPath], structuredClone(value));
      return value;
    }
    await tx(store, 'readwrite', (st) => st.put(value));
    return value;
  },
  async get(store, key) {
    if (!(await openDB())) return structuredClone(mem[store].get(key) ?? null);
    const db2 = await openDB();
    return reqP(db2.transaction(store).objectStore(store).get(key)).then((v) => v ?? null);
  },
  async getAll(store) {
    if (!(await openDB())) return [...mem[store].values()].map((v) => structuredClone(v));
    const db2 = await openDB();
    return reqP(db2.transaction(store).objectStore(store).getAll());
  },
  async delete(store, key) {
    if (!(await openDB())) {
      mem[store].delete(key);
      return;
    }
    await tx(store, 'readwrite', (st) => st.delete(key));
  },
  async clear(store) {
    if (!(await openDB())) {
      mem[store].clear();
      return;
    }
    await tx(store, 'readwrite', (st) => st.clear());
  },
  async meta(key, fallback = null) {
    const row = await this.get('meta', key);
    return row ? row.value : fallback;
  },
  async setMeta(key, value) {
    await this.put('meta', { key, value });
    return value;
  },
};

// ------------------------------------------------------------------ eksport / import / sletning

export async function exportAll() {
  const out = { app: 'GrejsChess', version: 1, exportedAt: new Date().toISOString(), settings: settings.get(), profile: profile.get(), stores: {} };
  for (const name of Object.keys(STORES)) out.stores[name] = await db.getAll(name);
  return out;
}

export async function importAll(data) {
  if (!data || data.app !== 'GrejsChess' || typeof data.stores !== 'object') throw new Error('Filen er ikke en GrejsChess-sikkerhedskopi.');
  for (const name of Object.keys(STORES)) {
    const rows = data.stores[name];
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      if (row && typeof row === 'object' && row[STORES[name].keyPath] != null) await db.put(name, row);
    }
  }
  if (data.settings && typeof data.settings === 'object') settings.set({ ...DEFAULT_SETTINGS, ...data.settings });
  if (data.profile && typeof data.profile === 'object') profile.set({ ...DEFAULT_PROFILE, ...data.profile });
}

export async function deleteAll() {
  for (const name of Object.keys(STORES)) await db.clear(name);
  for (const key of Object.values(KEYS)) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignorér */
    }
  }
}

// ------------------------------------------------------------------ aktivitet og streak

/** Registrér aktivitet i dag (til træningsstreak og "seneste aktivitet"). */
export async function logActivity(kind, item = null) {
  const today = localDay();
  const days = await db.meta('activityDays', {});
  days[today] = days[today] || { games: 0, puzzles: 0, lessons: 0 };
  days[today][kind] = (days[today][kind] || 0) + 1;
  await db.setMeta('activityDays', days);
  if (item) {
    const feed = await db.meta('activityFeed', []);
    feed.unshift({ kind, at: Date.now(), ...item });
    await db.setMeta('activityFeed', feed.slice(0, 40));
  }
}

export function localDay(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Antal dage i træk med aktivitet (i dag eller i går tæller som "i gang"). */
export function streakFrom(days) {
  let streak = 0;
  const d = new Date();
  if (!days[localDay(d)]) d.setDate(d.getDate() - 1);
  while (days[localDay(d)]) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

// ------------------------------------------------------------------ rating (lokal Elo)

export function expectedScore(a, b) {
  return 1 / (1 + 10 ** ((b - a) / 400));
}

/** Ny rating efter et resultat (1 = sejr, 0.5 = remis, 0 = tab). */
export function newRating(rating, opponent, score, games) {
  const k = games < 20 ? 40 : games < 60 ? 28 : 20;
  return Math.round(Math.max(100, Math.min(3200, rating + k * (score - expectedScore(rating, opponent)))));
}

export async function pushRatingHistory(kind, value) {
  const key = kind === 'puzzle' ? 'puzzleRatingHistory' : 'ratingHistory';
  const list = await db.meta(key, []);
  list.push({ t: Date.now(), r: value });
  await db.setMeta(key, list.slice(-400));
}
