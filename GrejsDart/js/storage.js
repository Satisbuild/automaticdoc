// Alle data gemmes i localStorage under én nøgle, så backup/gendannelse er én JSON-fil.
//
//   players  – spillerprofiler
//   matches  – afsluttede kampe (statistik beregnes ud fra dem)
//   current  – en igangværende kamp (overlever, at Safari lukkes)
//   settings – appens indstillinger
(function (root) {
  'use strict';
  const GD = root.GD = root.GD || {};
  const U = GD.util;

  const KEY = 'grejsdart.v1';
  const SCHEMA = 1;

  const DEFAULT_SETTINGS = {
    checkout: true,      // vis checkout-forslag
    quickScores: true,   // række med hurtige scorer
    autoEnter: false,    // registrér automatisk efter 3 pile
    keepAwake: true,     // hold skærmen tændt under en kamp
    sound: true,         // lydeffekter
    caller: false,       // læs scoren højt
    haptics: true,       // vibration (hvor enheden understøtter det)
    lastConfig: null,    // seneste kampopsætning
  };

  const AVATAR_COLORS = ['#22c55e', '#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899', '#f43f5e', '#f97316', '#eab308', '#64748b', '#06b6d4'];

  function blank() {
    return { schema: SCHEMA, players: [], matches: [], current: null, settings: Object.assign({}, DEFAULT_SETTINGS) };
  }

  let data = blank();
  const listeners = new Set();
  let lastError = null;

  function emit(type, detail) {
    listeners.forEach((fn) => { try { fn(type, detail); } catch (e) { console.error(e); } });
  }

  function sanitizePlayer(p) {
    if (!p || typeof p !== 'object' || !p.id || typeof p.name !== 'string') return null;
    return {
      id: String(p.id),
      name: p.name.trim().slice(0, 24) || 'Spiller',
      emoji: typeof p.emoji === 'string' ? p.emoji.slice(0, 8) : '',
      color: typeof p.color === 'string' && /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : AVATAR_COLORS[0],
      photo: typeof p.photo === 'string' && p.photo.startsWith('data:image/') ? p.photo : '',
      created: Number(p.created) || Date.now(),
    };
  }

  /** Gør data fra localStorage eller en backup sikre at bruge. Kaster ved ugyldigt indhold. */
  function sanitize(raw) {
    if (!raw || typeof raw !== 'object') throw new Error('Filen indeholder ikke Grejs Dart-data');
    if (!Array.isArray(raw.players) || !Array.isArray(raw.matches)) throw new Error('Filen mangler spillere eller kampe');
    const out = blank();
    out.players = raw.players.map(sanitizePlayer).filter(Boolean);
    out.matches = raw.matches.filter(GD.Match.validMatch);
    out.current = raw.current && GD.Match.validMatch(raw.current) ? raw.current : null;
    out.settings = Object.assign({}, DEFAULT_SETTINGS, raw.settings && typeof raw.settings === 'object' ? raw.settings : {});
    return out;
  }

  const Store = GD.Store = {
    DEFAULT_SETTINGS,
    AVATAR_COLORS,
    KEY,

    get data() { return data; },
    get lastError() { return lastError; },

    load() {
      try {
        const txt = root.localStorage.getItem(KEY);
        data = txt ? sanitize(JSON.parse(txt)) : blank();
      } catch (e) {
        console.error('Kunne ikke læse gemte data', e);
        // Gem en kopi af det ulæselige, så intet går tabt.
        try { root.localStorage.setItem(KEY + '.corrupt.' + Date.now(), root.localStorage.getItem(KEY)); } catch (_) { /* ignore */ }
        data = blank();
      }
      // Bed browseren om ikke at rydde data automatisk (understøttes af nyere Safari/Chrome).
      try { if (root.navigator && navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (_) { /* ignore */ }
      return data;
    },

    save() {
      try {
        root.localStorage.setItem(KEY, JSON.stringify(data));
        lastError = null;
        emit('saved');
        return true;
      } catch (e) {
        lastError = e;
        console.error('Kunne ikke gemme', e);
        emit('error', { message: 'Kunne ikke gemme data. Lagerpladsen kan være fuld – eksportér en backup.' });
        return false;
      }
    },

    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    // ---- Spillere ----
    players() {
      return data.players.slice().sort((a, b) => a.name.localeCompare(b.name, 'da'));
    },
    player(id) {
      return data.players.find((p) => p.id === id) || null;
    },
    nameTaken(name, exceptId) {
      const n = name.trim().toLocaleLowerCase('da');
      return data.players.some((p) => p.id !== exceptId && p.name.toLocaleLowerCase('da') === n);
    },
    addPlayer(fields) {
      const color = fields.color || AVATAR_COLORS[data.players.length % AVATAR_COLORS.length];
      const p = sanitizePlayer(Object.assign({ id: U.uid(), created: Date.now(), color }, fields));
      data.players.push(p);
      Store.save();
      return p;
    },
    updatePlayer(id, fields) {
      const i = data.players.findIndex((p) => p.id === id);
      if (i < 0) return null;
      data.players[i] = sanitizePlayer(Object.assign({}, data.players[i], fields, { id }));
      // Navnet i gemte kampe følger med, så historikken viser det nye navn.
      const rename = (m) => m && m.players.forEach((pl) => { if (pl.id === id) pl.name = data.players[i].name; });
      data.matches.forEach(rename);
      rename(data.current);
      Store.save();
      return data.players[i];
    },
    removePlayer(id) {
      data.players = data.players.filter((p) => p.id !== id);
      Store.save();
    },

    // ---- Kampe ----
    matches() {
      return data.matches.slice().sort((a, b) => (b.finished || b.created) - (a.finished || a.created));
    },
    match(id) {
      return data.matches.find((m) => m.id === id) || null;
    },
    matchesFor(playerId) {
      return Store.matches().filter((m) => m.players.some((p) => p.id === playerId));
    },
    removeMatch(id) {
      data.matches = data.matches.filter((m) => m.id !== id);
      GD.Statistics.forget(id);
      Store.save();
    },
    replaceMatch(match) {
      const i = data.matches.findIndex((m) => m.id === match.id);
      if (i >= 0) data.matches[i] = match;
      GD.Statistics.forget(match.id);
      Store.save();
    },

    get current() { return data.current; },
    setCurrent(match) {
      data.current = match;
      Store.save();
    },
    /** Flytter den igangværende kamp til historikken. */
    finishCurrent(st) {
      const m = data.current;
      if (!m) return null;
      m.finished = Date.now();
      m.winner = m.players[st.winner].id;
      data.matches.push(m);
      data.current = null;
      GD.Statistics.forget(m.id);
      Store.save();
      return m;
    },
    /** Tager en afsluttet kamp tilbage som igangværende (fx for at fortryde det sidste kast). */
    reopen(id) {
      const m = Store.match(id);
      if (!m || data.current) return null;
      data.matches = data.matches.filter((x) => x.id !== id);
      delete m.finished;
      delete m.winner;
      data.current = m;
      GD.Statistics.forget(id);
      Store.save();
      return m;
    },

    // ---- Indstillinger ----
    get settings() { return data.settings; },
    setSetting(key, value) {
      data.settings[key] = value;
      Store.save();
    },

    // ---- Backup ----
    exportJSON() {
      return JSON.stringify({
        app: 'Grejs Dart',
        schema: SCHEMA,
        exported: new Date().toISOString(),
        players: data.players,
        matches: data.matches,
        current: data.current,
        settings: data.settings,
      }, null, 2);
    },
    /** Læser en backup og returnerer en opsummering uden at gemme. */
    parseBackup(text) {
      let raw;
      try { raw = JSON.parse(text); } catch (e) { throw new Error('Filen er ikke gyldig JSON'); }
      const clean = sanitize(raw);
      return { data: clean, players: clean.players.length, matches: clean.matches.length, skipped: (raw.matches || []).length - clean.matches.length };
    },
    importBackup(clean) {
      data = clean;
      GD.Statistics.forget();
      Store.save();
      emit('reset');
    },
    reset() {
      data = blank();
      GD.Statistics.forget();
      Store.save();
      emit('reset');
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
