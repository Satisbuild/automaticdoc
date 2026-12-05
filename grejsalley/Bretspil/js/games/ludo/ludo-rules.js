// GrejsLudo – regelmotor.
//
// Brikkernes position gemmes RELATIVT til spillerens egen startfelt:
//   -1        hjemme i gården
//    0 .. 50  på den fælles bane (0 = eget startfelt, 51 felter i alt)
//   51 .. 55  i spillerens egen målsøjle (5 felter)
//   56        i mål
// Den absolutte banefelt-placering er (START_OFFSET[farve] + pos) % 52.
//
// Valgte standardregler (kan slås til/fra i lobbyen):
//  - Man kommer ud med en 6'er og får et ekstra slag efter en 6'er.
//  - Tre forsøg på at slå 6, når man ingen brikker har på banen.
//  - Lander man på en enkelt modstanderbrik, slås den hjem. Startfelterne er
//    "fredede": her kan ingen slås hjem.
//  - Blokader: to (eller flere) brikker af samme farve på samme banefelt kan
//    hverken passeres eller landes på af modstandere (startfelter undtaget).
//  - Man skal ramme mål præcist (eller: tælle tilbage fra mål, hvis valgt).
//  - Første spiller med alle fire brikker i mål vinder.

import { ok, fail, isInt } from '../../shared/validators.js';
import { cloneState } from '../../shared/game-base.js';
import { nextInOrder, pickFirst } from '../../shared/turn-manager.js';

export const COLORS = ['red', 'green', 'yellow', 'blue'];
export const COLOR_NAMES = { red: 'Rød', green: 'Grøn', yellow: 'Gul', blue: 'Blå' };
export const START_OFFSET = { red: 0, green: 13, yellow: 26, blue: 39 };
export const TRACK_LEN = 52;
export const LAST_TRACK = 50;
export const GOAL = 56;
export const SAFE_SQUARES = new Set(Object.values(START_OFFSET));

/** Farver efter antal spillere – to spillere sidder over for hinanden. */
const SEATING = { 2: ['red', 'yellow'], 3: ['red', 'green', 'yellow'], 4: ['red', 'green', 'yellow', 'blue'] };

export const absSquare = (color, rel) => (START_OFFSET[color] + rel) % TRACK_LEN;

export const settings = [
  { key: 'randomStart', label: 'Tilfældig startspiller', type: 'toggle', default: true },
  { key: 'threeTries', label: 'Tre forsøg når ingen brikker er ude', type: 'toggle', default: true },
  { key: 'blockades', label: 'Blokader (to brikker spærrer)', type: 'toggle', default: true },
  {
    key: 'goalRule',
    label: 'Indkørsel i mål',
    type: 'select',
    default: 'exact',
    options: [
      { value: 'exact', label: 'Præcist slag' },
      { value: 'bounce', label: 'Tæl tilbage fra mål' },
    ],
  },
];

export function setup(players, opts, rng) {
  if (players.length < 2 || players.length > 4) throw new Error('Ludo kræver 2-4 spillere');
  const colors = SEATING[players.length];
  const seats = players.map((p, i) => ({ id: p.id, color: colors[i] }));
  const order = seats.map((s) => s.id);
  const pieces = {};
  for (const s of seats) pieces[s.id] = [-1, -1, -1, -1];
  const first = pickFirst(order, opts.randomStart, rng);
  const state = {
    settings: { ...opts },
    seats,
    order,
    pieces,
    turn: first,
    phase: 'roll', // 'roll' | 'move' | 'over'
    dice: null,
    rollsLeft: 0,
    legal: [],
    winner: null,
    lastMove: null,
    log: [],
  };
  state.rollsLeft = rollsAtTurnStart(state, first);
  return state;
}

const colorOf = (state, pid) => state.seats.find((s) => s.id === pid)?.color;

function rollsAtTurnStart(state, pid) {
  const noneOnBoard = state.pieces[pid].every((p) => p === -1 || p === GOAL);
  return state.settings.threeTries && noneOnBoard ? 3 : 1;
}

/** Hvor mange brikker af hver farve står på hvert absolut banefelt. */
function occupancy(state) {
  const occ = new Map(); // abs -> { [pid]: [pieceIdx...] }
  for (const s of state.seats) {
    state.pieces[s.id].forEach((rel, i) => {
      if (rel < 0 || rel > LAST_TRACK) return;
      const a = absSquare(s.color, rel);
      if (!occ.has(a)) occ.set(a, {});
      (occ.get(a)[s.id] ||= []).push(i);
    });
  }
  return occ;
}

function isBlockedFor(occ, abs, pid, state) {
  if (!state.settings.blockades || SAFE_SQUARES.has(abs)) return false;
  const here = occ.get(abs);
  if (!here) return false;
  return Object.entries(here).some(([owner, list]) => owner !== pid && list.length >= 2);
}

/** Alle lovlige træk for spilleren med det givne terningslag. */
export function legalMoves(state, pid, dice) {
  const color = colorOf(state, pid);
  const occ = occupancy(state);
  const moves = [];
  state.pieces[pid].forEach((rel, i) => {
    if (rel === GOAL) return;
    let to;
    if (rel === -1) {
      if (dice !== 6) return;
      to = 0;
    } else {
      to = rel + dice;
      if (to > GOAL) {
        if (state.settings.goalRule !== 'bounce') return;
        to = GOAL - (to - GOAL);
      }
    }
    // Tjek blokader på alle passerede/ramte banefelter (ikke i målsøjlen).
    const firstR = rel === -1 ? 0 : rel + 1;
    const lastR = Math.min(rel === -1 ? 0 : rel + dice, LAST_TRACK);
    for (let r = firstR; r <= lastR; r++) {
      if (isBlockedFor(occ, absSquare(color, r), pid, state)) return;
    }
    moves.push({ piece: i, from: rel, to });
  });
  return moves;
}

function nextTurn(state) {
  state.turn = nextInOrder(state.order, state.turn, (id) => state.pieces[id].some((p) => p !== GOAL));
  state.phase = 'roll';
  state.dice = null;
  state.legal = [];
  state.rollsLeft = rollsAtTurnStart(state, state.turn);
}

function log(state, text) {
  state.log.push(text);
  if (state.log.length > 12) state.log.shift();
}

export function applyAction(prev, pid, action, rng) {
  if (prev.phase === 'over') return fail('Spillet er slut.');
  if (prev.turn !== pid) return fail('Det er ikke din tur.');
  const state = cloneState(prev);
  const color = colorOf(state, pid);
  const events = [];

  if (action.type === 'roll') {
    if (state.phase !== 'roll') return fail('Du skal flytte en brik først.');
    const dice = rng(6) + 1;
    state.dice = dice;
    state.rollsLeft -= 1;
    events.push({ kind: 'roll', by: pid, value: dice });
    const moves = legalMoves(state, pid, dice);
    if (moves.length) {
      state.phase = 'move';
      state.legal = moves;
      return ok(state, events);
    }
    // Intet lovligt træk.
    if (state.rollsLeft > 0) {
      log(state, `${COLOR_NAMES[color]} slog ${dice} – prøv igen.`);
      state.legal = [];
      return ok(state, events);
    }
    if (dice === 6) {
      // En 6'er giver stadig et nyt slag, selv om den ikke kunne bruges.
      log(state, `${COLOR_NAMES[color]} slog 6 men kunne ikke flytte – slå igen.`);
      state.rollsLeft = rollsAtTurnStart(state, pid);
      state.legal = [];
      return ok(state, events);
    }
    log(state, `${COLOR_NAMES[color]} slog ${dice} – intet lovligt træk.`);
    nextTurn(state);
    events.push({ kind: 'pass' });
    return ok(state, events);
  }

  if (action.type === 'move') {
    if (state.phase !== 'move') return fail('Slå med terningen først.');
    if (!isInt(action.piece, 0, 3)) return fail('Ugyldig brik.');
    const move = state.legal.find((m) => m.piece === action.piece);
    if (!move) return fail('Den brik kan ikke flyttes med det slag.');

    state.pieces[pid][move.piece] = move.to;
    state.lastMove = { by: pid, piece: move.piece, from: move.from, to: move.to };
    events.push({ kind: 'move', by: pid, piece: move.piece, from: move.from, to: move.to });

    // Slå modstandere hjem.
    if (move.to <= LAST_TRACK) {
      const abs = absSquare(color, move.to);
      if (!SAFE_SQUARES.has(abs)) {
        for (const s of state.seats) {
          if (s.id === pid) continue;
          state.pieces[s.id].forEach((rel, i) => {
            if (rel >= 0 && rel <= LAST_TRACK && absSquare(s.color, rel) === abs) {
              state.pieces[s.id][i] = -1;
              events.push({ kind: 'capture', by: pid, victim: s.id, piece: i });
              log(state, `${COLOR_NAMES[color]} slog ${COLOR_NAMES[s.color].toLowerCase()} hjem!`);
            }
          });
        }
      }
    }
    if (move.to === GOAL) events.push({ kind: 'goal', by: pid });

    if (state.pieces[pid].every((p) => p === GOAL)) {
      state.phase = 'over';
      state.winner = pid;
      state.legal = [];
      events.push({ kind: 'win', by: pid });
      log(state, `${COLOR_NAMES[color]} har alle brikker i mål!`);
      return ok(state, events);
    }

    if (state.dice === 6) {
      state.phase = 'roll';
      state.legal = [];
      state.rollsLeft = 1;
      events.push({ kind: 'extra' });
    } else {
      nextTurn(state);
    }
    return ok(state, events);
  }

  return fail('Ukendt handling.');
}

export const getPublicState = (state) => state; // Ludo har ingen hemmeligheder
export const getPrivateState = () => null;

export function getResult(state) {
  if (state.phase !== 'over') return null;
  const c = colorOf(state, state.winner);
  return { winners: [state.winner], text: `${COLOR_NAMES[c]} vinder GrejsLudo!` };
}

export const rules = {
  minPlayers: 2,
  maxPlayers: 4,
  settings,
  setup,
  applyAction,
  getPublicState,
  getPrivateState,
  getResult,
};
