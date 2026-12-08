// GrejsSpider – spilmotor.
//
// Tilstanden er et almindeligt objekt:
//   { suitCount, columns: Card[][], stock: Card[], completed: Card[][],
//     score, moves, deals, won }
// hvor Card = { id, rank, suit, up }.
//
// `applyAction` er den ENESTE funktion, der ændrer kortdata. Brugerfladen kalder
// den med { type: 'move', from, index, to } eller { type: 'deal' } og får en ny
// tilstand tilbage (den gamle røres ikke). `GameSession` lægger fortryd-historik,
// tidtagning og hint-tællere ovenpå.

import { createDeck, shuffle, secureRandom, TOTAL_CARDS, SETS_TO_WIN, SUITS_FOR } from './deck.js';
import { COLUMNS, checkMove, checkDeal, hasCompleteSet, isWon, topCard } from './rules.js';
import { SCORING } from './scoring.js';

export const STATE_VERSION = 1;
const RANKS = 'A23456789TJQK';

/** Nyt, blandet spil. */
export function createGame(suitCount, rng = secureRandom) {
  const deck = shuffle(createDeck(suitCount), rng);
  const columns = Array.from({ length: COLUMNS }, () => []);
  // 54 kort deles rundt: kolonne 1–4 får 6 kort, kolonne 5–10 får 5.
  for (let i = 0; i < 54; i++) columns[i % COLUMNS].push(deck[i]);
  for (const col of columns) topCard(col).up = true;
  return {
    suitCount,
    columns,
    stock: deck.slice(54),
    completed: [],
    score: SCORING.start,
    moves: 0,
    deals: 0,
    won: false,
  };
}

/** Dyb kopi af spillets kortdata. */
export function cloneState(s) {
  const cc = (c) => ({ id: c.id, rank: c.rank, suit: c.suit, up: c.up });
  return {
    suitCount: s.suitCount,
    columns: s.columns.map((col) => col.map(cc)),
    stock: s.stock.map(cc),
    completed: s.completed.map((set) => set.map(cc)),
    score: s.score,
    moves: s.moves,
    deals: s.deals,
    won: s.won,
  };
}

/** Vender øverste kort i kolonnen, hvis det ligger nedad. Returnerer det vendte kort. */
function flipTop(col) {
  const top = topCard(col);
  if (top && !top.up) {
    top.up = true;
    return top;
  }
  return null;
}

/** Fjerner alle komplette K–A-sekvenser. Ændrer `s` direkte og returnerer events. */
function collectCompletedSets(s) {
  const events = [];
  let found = true;
  while (found) {
    found = false;
    for (let c = 0; c < COLUMNS; c++) {
      const col = s.columns[c];
      if (hasCompleteSet(col)) {
        const set = col.splice(col.length - 13, 13);
        s.completed.push(set);
        s.score += SCORING.completedSet;
        events.push({ type: 'complete', column: c, suit: set[0].suit, ids: set.map((x) => x.id) });
        const flipped = flipTop(col);
        if (flipped) events.push({ type: 'flip', id: flipped.id, column: c });
        found = true;
      }
    }
  }
  return events;
}

/**
 * Validerer og udfører en handling.
 * Returnerer { ok: false, reason } eller
 * { ok: true, state, staged, events } – `staged` er tilstanden lige før færdige
 * sekvenser fjernes (bruges kun til animation) eller null.
 */
export function applyAction(state, action) {
  if (state.won) return { ok: false, reason: 'Spillet er allerede vundet.' };
  const s = cloneState(state);
  const events = [];

  if (action && action.type === 'move') {
    const { from, index, to } = action;
    const check = checkMove(s, from, index, to);
    if (!check.ok) return check;
    const moving = s.columns[from].splice(index);
    s.columns[to].push(...moving);
    s.moves += 1;
    s.score += SCORING.move;
    events.push({ type: 'move', from, to, ids: moving.map((c) => c.id) });
    const flipped = flipTop(s.columns[from]);
    if (flipped) events.push({ type: 'flip', id: flipped.id, column: from });
  } else if (action && action.type === 'deal') {
    const check = checkDeal(s);
    if (!check.ok) return check;
    const ids = [];
    for (let c = 0; c < COLUMNS && s.stock.length; c++) {
      const card = s.stock.pop();
      card.up = true;
      s.columns[c].push(card);
      ids.push(card.id);
    }
    s.deals += 1;
    s.score += SCORING.deal;
    events.push({ type: 'deal', ids });
  } else {
    return { ok: false, reason: 'Ukendt handling.' };
  }

  const before = cloneState(s);
  const completeEvents = collectCompletedSets(s);
  events.push(...completeEvents);
  if (isWon(s)) {
    s.won = true;
    events.push({ type: 'win' });
  }
  return { ok: true, state: s, staged: completeEvents.length ? before : null, events };
}

// ---------------------------------------------------------------------------
// Kompakt tekstformat (til fortryd-historik og lokal gemning)
// Et kort = id (2 tegn base36) + rang + kulør + u/d, fx "1fKSu".

function encCard(c) {
  return c.id.toString(36).padStart(2, '0') + RANKS[c.rank - 1] + c.suit + (c.up ? 'u' : 'd');
}
function encPile(p) {
  return p.map(encCard).join('');
}
function decPile(str) {
  if (typeof str !== 'string' || str.length % 5) throw new Error('Ugyldig bunke');
  const out = [];
  for (let i = 0; i < str.length; i += 5) {
    const id = parseInt(str.slice(i, i + 2), 36);
    const rank = RANKS.indexOf(str[i + 2]) + 1;
    const suit = str[i + 3];
    const flag = str[i + 4];
    if (!Number.isInteger(id) || rank < 1 || !'SHDC'.includes(suit) || (flag !== 'u' && flag !== 'd')) {
      throw new Error('Ugyldigt kort');
    }
    out.push({ id, rank, suit, up: flag === 'u' });
  }
  return out;
}

export function encodeState(s) {
  return {
    v: STATE_VERSION,
    n: s.suitCount,
    c: s.columns.map(encPile),
    k: encPile(s.stock),
    f: s.completed.map(encPile),
    sc: s.score,
    mv: s.moves,
    dl: s.deals,
    w: s.won ? 1 : 0,
  };
}

/** Læser et kodet spil. Kaster en fejl, hvis data er ugyldige. */
export function decodeState(e) {
  if (!e || typeof e !== 'object' || e.v !== STATE_VERSION) throw new Error('Ukendt version');
  const s = {
    suitCount: e.n,
    columns: (e.c || []).map(decPile),
    stock: decPile(e.k ?? ''),
    completed: (e.f || []).map(decPile),
    score: e.sc,
    moves: e.mv,
    deals: e.dl,
    won: !!e.w,
  };
  validateState(s);
  return s;
}

/** Tjekker at en tilstand er gyldig (104 unikke kort, rigtige kulører osv.). */
export function validateState(s) {
  const fail = (msg) => {
    throw new Error(msg);
  };
  if (!SUITS_FOR[s.suitCount]) fail('Ugyldigt antal kulører');
  if (!Array.isArray(s.columns) || s.columns.length !== COLUMNS) fail('Forkert antal kolonner');
  if (s.stock.length % COLUMNS) fail('Forkert antal kort i bunken');
  for (const k of ['score', 'moves', 'deals']) if (!Number.isFinite(s[k])) fail(`Ugyldig værdi: ${k}`);
  const all = [...s.columns.flat(), ...s.stock, ...s.completed.flat()];
  if (all.length !== TOTAL_CARDS) fail('Forkert antal kort');
  const ids = new Set(all.map((c) => c.id));
  if (ids.size !== TOTAL_CARDS || [...ids].some((id) => id < 0 || id >= TOTAL_CARDS)) fail('Dublerede kort');
  const allowed = SUITS_FOR[s.suitCount];
  const perSuitRank = new Map();
  for (const c of all) {
    if (!allowed.includes(c.suit)) fail('Forkert kulør');
    const key = c.suit + c.rank;
    perSuitRank.set(key, (perSuitRank.get(key) || 0) + 1);
  }
  const expected = SETS_TO_WIN / allowed.length;
  for (const v of perSuitRank.values()) if (v !== expected) fail('Kortsammensætningen er forkert');
  if (s.completed.length > SETS_TO_WIN) fail('For mange færdige sekvenser');
  for (const set of s.completed) {
    if (set.length !== 13 || set.some((c, i) => c.rank !== 13 - i || c.suit !== set[0].suit)) fail('Ugyldig færdig sekvens');
  }
  return true;
}

// ---------------------------------------------------------------------------
// Spilsession: historik, fortryd og tid.

const MAX_HISTORY = 400;

export class GameSession {
  constructor(state, opts = {}) {
    this.state = state;
    this.history = opts.history || []; // kodede tilstande, ældste først
    this.elapsedMs = opts.elapsedMs || 0;
    this.startedAt = opts.startedAt || Date.now();
    this.hintsUsed = opts.hintsUsed || 0;
    this.undosUsed = opts.undosUsed || 0;
    this.recorded = !!opts.recorded; // resultatet er skrevet i statistikken
    this.seed = Number.isInteger(opts.seed) ? opts.seed : null; // spillets nummer (frø)
    this.verified = !!opts.verified; // løseren har bevist, at spillet kan vindes
    this.id = opts.id || `${this.startedAt.toString(36)}-${Math.floor(secureRandom() * 1e6).toString(36)}`;
    this.paused = false;
    this.runningSince = null;
  }

  static newGame(suitCount, rng) {
    return new GameSession(createGame(suitCount, rng));
  }

  /** Udfører en handling via spilmotoren og gemmer den forrige tilstand til fortryd. */
  perform(action) {
    const res = applyAction(this.state, action);
    if (!res.ok) return res;
    this.history.push(encodeState(this.state));
    if (this.history.length > MAX_HISTORY) this.history.shift();
    this.state = res.state;
    if (res.state.won) this.stopClock();
    return res;
  }

  canUndo() {
    return this.history.length > 0 && !this.state.won;
  }

  /** Gendanner hele den forrige tilstand (kort, score, træk, uddelinger, sekvenser). */
  undo() {
    if (!this.canUndo()) return false;
    this.state = decodeState(this.history.pop());
    this.undosUsed += 1;
    return true;
  }

  // --- tid ---
  get elapsed() {
    return this.elapsedMs + (this.runningSince != null ? Date.now() - this.runningSince : 0);
  }
  get running() {
    return this.runningSince != null;
  }
  startClock() {
    if (this.runningSince == null && !this.paused && !this.state.won) this.runningSince = Date.now();
  }
  stopClock() {
    if (this.runningSince != null) {
      this.elapsedMs += Date.now() - this.runningSince;
      this.runningSince = null;
    }
  }
  setPaused(p) {
    this.paused = p;
    if (p) this.stopClock();
    else this.startClock();
  }

  /** Data til lokal gemning. */
  serialize() {
    return {
      id: this.id,
      state: encodeState(this.state),
      history: this.history,
      elapsedMs: this.elapsed,
      startedAt: this.startedAt,
      hintsUsed: this.hintsUsed,
      undosUsed: this.undosUsed,
      recorded: this.recorded,
      seed: this.seed,
      verified: this.verified,
    };
  }

  /** Læser en gemt session. Kaster en fejl ved ugyldige data. */
  static deserialize(data) {
    if (!data || typeof data !== 'object') throw new Error('Intet gemt spil');
    const state = decodeState(data.state);
    const history = Array.isArray(data.history) ? data.history.slice(-MAX_HISTORY) : [];
    // Historikken skal også være gyldig; ellers droppes den hellere end at crashe senere.
    let safeHistory = history;
    try {
      history.forEach((h) => decodeState(h));
    } catch {
      safeHistory = [];
    }
    return new GameSession(state, {
      id: typeof data.id === 'string' ? data.id : undefined,
      history: safeHistory,
      elapsedMs: Number.isFinite(data.elapsedMs) ? Math.max(0, data.elapsedMs) : 0,
      startedAt: Number.isFinite(data.startedAt) ? data.startedAt : Date.now(),
      hintsUsed: Number.isFinite(data.hintsUsed) ? data.hintsUsed : 0,
      undosUsed: Number.isFinite(data.undosUsed) ? data.undosUsed : 0,
      recorded: !!data.recorded,
      seed: Number.isInteger(data.seed) ? data.seed : null,
      verified: !!data.verified,
    });
  }
}
