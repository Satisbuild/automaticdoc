// GrejsBackgammon – regelmotor.
//
// Brættet: points[1..24]. Positivt tal = hvide brikker, negativt = sorte.
//  - Hvid (farve 0) flytter fra 24 mod 1 og har hjemmebræt 1–6.
//  - Sort (farve 1) flytter fra 1 mod 24 og har hjemmebræt 19–24.
// bar[c] = brikker på baren, off[c] = brikker taget af brættet.
//
// Regler der håndhæves:
//  - Brikker på baren skal ind først.
//  - Man må ikke lande på et point med 2+ modstanderbrikker; en enkelt (blot) slås ud på baren.
//  - Man SKAL bruge så mange terninger som muligt. Kan kun én af to forskellige
//    terninger bruges, skal den største bruges, hvis det er muligt.
//  - Dobbeltslag giver fire træk.
//  - Bear off kun når alle 15 brikker er i hjemmebrættet. Et højere slag må bruges
//    fra det højeste besatte point, hvis der ikke står brikker længere væk.
//  - Gammon (2 point) og backgammon (3 point). Kamp til 1, 3, 5 eller 7 point.
//  - Doubling cube er ikke med i denne version.

import { ok, fail, isInt } from '../../shared/validators.js';
import { cloneState } from '../../shared/game-base.js';

export const WHITE = 0;
export const BLACK = 1;
export const COLOR_NAMES = ['Hvid', 'Sort'];

export const settings = [
  {
    key: 'matchLength',
    label: 'Kamp til',
    type: 'select',
    default: '3',
    options: [
      { value: '1', label: '1 point' },
      { value: '3', label: '3 point' },
      { value: '5', label: '5 point' },
      { value: '7', label: '7 point' },
    ],
  },
  { key: 'randomColors', label: 'Tilfældige farver', type: 'toggle', default: true },
];

export function initialPoints() {
  const p = new Array(25).fill(0);
  p[24] = 2;
  p[13] = 5;
  p[8] = 3;
  p[6] = 5;
  p[1] = -2;
  p[12] = -5;
  p[17] = -3;
  p[19] = -5;
  return p;
}

/* ---------- ren brætlogik (bruges også af tests) ---------- */

const own = (b, c, p) => (c === WHITE ? b.points[p] > 0 : b.points[p] < 0);
const count = (b, p) => Math.abs(b.points[p]);
const oppCount = (b, c, p) => (c === WHITE ? Math.max(0, -b.points[p]) : Math.max(0, b.points[p]));

export function allHome(b, c) {
  if (b.bar[c] > 0) return false;
  for (let p = 1; p <= 24; p++) {
    if (!own(b, c, p)) continue;
    if (c === WHITE && p > 6) return false;
    if (c === BLACK && p < 19) return false;
  }
  return true;
}

/** Alle enkelttræk med én terning. Træk: { from: 1..24|'bar', to: 1..24|'off', die } */
export function singleMoves(b, c, die) {
  const moves = [];
  const dir = c === WHITE ? -1 : 1;
  if (b.bar[c] > 0) {
    const to = c === WHITE ? 25 - die : die;
    if (oppCount(b, c, to) <= 1) moves.push({ from: 'bar', to, die });
    return moves;
  }
  const home = allHome(b, c);
  for (let p = 1; p <= 24; p++) {
    if (!own(b, c, p)) continue;
    const t = p + dir * die;
    if (t >= 1 && t <= 24) {
      if (oppCount(b, c, t) <= 1) moves.push({ from: p, to: t, die });
    } else if (home) {
      const exact = c === WHITE ? t === 0 : t === 25;
      if (exact) {
        moves.push({ from: p, to: 'off', die });
      } else {
        // Overskydende slag: kun hvis ingen egne brikker står længere fra mål.
        let farther = false;
        if (c === WHITE) {
          for (let q = p + 1; q <= 6; q++) if (own(b, c, q)) farther = true;
        } else {
          for (let q = p - 1; q >= 19; q--) if (own(b, c, q)) farther = true;
        }
        if (!farther) moves.push({ from: p, to: 'off', die });
      }
    }
  }
  return moves;
}

export function applyMove(b, c, m) {
  const n = { points: b.points.slice(), bar: b.bar.slice(), off: b.off.slice() };
  const sign = c === WHITE ? 1 : -1;
  if (m.from === 'bar') n.bar[c] -= 1;
  else n.points[m.from] -= sign;
  if (m.to === 'off') {
    n.off[c] += 1;
  } else {
    if (oppCount(n, c, m.to) === 1) {
      n.points[m.to] = 0;
      n.bar[1 - c] += 1;
    }
    n.points[m.to] += sign;
  }
  return n;
}

const removeOne = (arr, v) => {
  const i = arr.indexOf(v);
  return [...arr.slice(0, i), ...arr.slice(i + 1)];
};
const uniq = (arr) => [...new Set(arr)];

/** Hvor mange terninger kan der maksimalt bruges fra denne stilling (med memo, da dobbeltslag forgrener meget). */
function maxDepth(b, c, dice, memo) {
  if (!dice.length) return 0;
  const key = `${b.points.join(',')}|${b.bar.join(',')}|${dice.join('')}`;
  const cached = memo.get(key);
  if (cached !== undefined) return cached;
  let best = 0;
  outer: for (const d of uniq(dice)) {
    for (const m of singleMoves(b, c, d)) {
      const r = 1 + maxDepth(applyMove(b, c, m), c, removeOne(dice, d), memo);
      if (r > best) best = r;
      if (best === dice.length) break outer;
    }
  }
  memo.set(key, best);
  return best;
}

/**
 * De lovlige NÆSTE enkelttræk, når reglerne om flest mulige terninger og
 * største terning tages i betragtning.
 */
export function legalNextMoves(b, c, dice) {
  if (!dice.length) return [];
  const memo = new Map();
  const total = maxDepth(b, c, dice, memo);
  if (total === 0) return [];
  let candidates = [];
  for (const d of uniq(dice)) {
    for (const m of singleMoves(b, c, d)) {
      const depth = 1 + maxDepth(applyMove(b, c, m), c, removeOne(dice, d), memo);
      if (depth === total) candidates.push(m);
    }
  }
  if (total === 1 && dice.length === 2 && dice[0] !== dice[1]) {
    const hi = Math.max(...dice);
    if (candidates.some((m) => m.die === hi)) candidates = candidates.filter((m) => m.die === hi);
  }
  return candidates;
}

/* ---------- spiltilstand ---------- */

function rollDice(rng) {
  const a = rng(6) + 1;
  const b = rng(6) + 1;
  return a === b ? [a, a, a, a] : [a, b];
}

function newGame(state, rng) {
  state.points = initialPoints();
  state.bar = [0, 0];
  state.off = [0, 0];
  state.gameResult = null;
  state.history = [];
  // Åbningsslag: hver spiller slår én terning; den højeste starter med begge tal.
  let w;
  let bl;
  do {
    w = rng(6) + 1;
    bl = rng(6) + 1;
  } while (w === bl);
  state.opening = [w, bl];
  state.turn = w > bl ? WHITE : BLACK;
  state.rolled = [w, bl];
  state.dice = [w, bl];
  state.phase = 'move';
  state.turnStart = snapshot(state);
  state.legal = legalNextMoves(state, state.turn, state.dice);
  state.message = `${COLOR_NAMES[WHITE]} slog ${w}, ${COLOR_NAMES[BLACK].toLowerCase()} slog ${bl} – ${COLOR_NAMES[state.turn].toLowerCase()} starter.`;
  if (!state.legal.length) passTurn(state);
}

const snapshot = (st) => ({ points: st.points.slice(), bar: st.bar.slice(), off: st.off.slice(), dice: st.dice.slice() });

function passTurn(state) {
  state.turn = 1 - state.turn;
  state.phase = 'roll';
  state.dice = [];
  state.rolled = [];
  state.legal = [];
  state.history = [];
}

export function setup(players, opts, rng) {
  if (players.length !== 2) throw new Error('Backgammon kræver 2 spillere');
  let ids = players.map((p) => p.id);
  if (opts.randomColors && rng(2) === 1) ids = [ids[1], ids[0]];
  const state = {
    settings: { ...opts },
    players: ids, // [hvid, sort]
    matchLength: Number(opts.matchLength) || 3,
    score: [0, 0],
    gameNo: 1,
    matchWinner: null,
  };
  newGame(state, rng);
  return state;
}

export const colorOfPlayer = (state, pid) => state.players.indexOf(pid);

function scoreGame(state, winner) {
  const loser = 1 - winner;
  let points = 1;
  let kind = 'enkelt';
  if (state.off[loser] === 0) {
    points = 2;
    kind = 'gammon';
    // Backgammon: taberen har stadig brikker på baren eller i vinderens hjemmebræt.
    let inWinnerHome = state.bar[loser] > 0;
    for (let p = 1; p <= 24; p++) {
      const isLoser = loser === WHITE ? state.points[p] > 0 : state.points[p] < 0;
      if (!isLoser) continue;
      if (winner === WHITE && p <= 6) inWinnerHome = true;
      if (winner === BLACK && p >= 19) inWinnerHome = true;
    }
    if (inWinnerHome) {
      points = 3;
      kind = 'backgammon';
    }
  }
  state.score[winner] += points;
  state.gameResult = { winner, points, kind };
  state.phase = 'gameOver';
  state.legal = [];
  state.dice = [];
  if (state.score[winner] >= state.matchLength) state.matchWinner = winner;
}

export function applyAction(prev, pid, action, rng) {
  const c = colorOfPlayer(prev, pid);
  if (c < 0) return fail('Du er ikke med i spillet.');
  if (prev.matchWinner !== null) return fail('Kampen er slut.');
  const state = cloneState(prev);

  if (action.type === 'nextGame') {
    if (state.phase !== 'gameOver') return fail('Spillet er ikke slut endnu.');
    state.gameNo += 1;
    newGame(state, rng);
    return ok(state, [{ kind: 'newgame' }]);
  }

  if (state.turn !== c) return fail('Det er ikke din tur.');

  switch (action.type) {
    case 'roll': {
      if (state.phase !== 'roll') return fail('Du har allerede slået.');
      state.dice = rollDice(rng);
      state.rolled = state.dice.slice(0, 2);
      state.history = [];
      state.turnStart = snapshot(state);
      state.legal = legalNextMoves(state, c, state.dice);
      const events = [{ kind: 'roll', by: pid, dice: state.rolled }];
      if (!state.legal.length) {
        state.message = `${COLOR_NAMES[c]} slog ${state.rolled.join('-')} og kan ikke flytte.`;
        passTurn(state);
        events.push({ kind: 'pass' });
        return ok(state, events);
      }
      state.phase = 'move';
      state.message = `${COLOR_NAMES[c]} slog ${state.rolled.join('-')}.`;
      return ok(state, events);
    }

    case 'move': {
      if (state.phase !== 'move') return fail('Slå med terningerne først.');
      const from = action.from === 'bar' ? 'bar' : action.from;
      const to = action.to === 'off' ? 'off' : action.to;
      if (from !== 'bar' && !isInt(from, 1, 24)) return fail('Ugyldigt felt.');
      if (to !== 'off' && !isInt(to, 1, 24)) return fail('Ugyldigt felt.');
      const options = state.legal.filter((m) => m.from === from && m.to === to);
      if (!options.length) return fail('Det træk er ikke lovligt.');
      const m = options.reduce((a, b) => (b.die < a.die ? b : a)); // brug den mindste terning der passer
      const hit = to !== 'off' && oppCount(state, c, to) === 1;
      const next = applyMove(state, c, m);
      state.points = next.points;
      state.bar = next.bar;
      state.off = next.off;
      state.dice = removeOne(state.dice, m.die);
      state.history.push(m);
      const events = [{ kind: 'move', by: pid, from, to, hit }];
      if (state.off[c] === 15) {
        scoreGame(state, c);
        events.push({ kind: 'gameover', winner: c });
        return ok(state, events);
      }
      state.legal = legalNextMoves(state, c, state.dice);
      return ok(state, events);
    }

    case 'undo': {
      if (state.phase !== 'move' || !state.history.length) return fail('Der er intet at fortryde.');
      const t = state.turnStart;
      state.points = t.points.slice();
      state.bar = t.bar.slice();
      state.off = t.off.slice();
      state.dice = t.dice.slice();
      state.history = [];
      state.legal = legalNextMoves(state, c, state.dice);
      return ok(state, [{ kind: 'undo' }]);
    }

    case 'endTurn': {
      if (state.phase !== 'move') return fail('Du kan ikke afslutte turen nu.');
      if (state.legal.length) return fail('Du skal bruge alle de terninger, du kan.');
      state.message = `${COLOR_NAMES[c]} har flyttet.`;
      passTurn(state);
      return ok(state, [{ kind: 'endturn' }]);
    }

    default:
      return fail('Ukendt handling.');
  }
}

export const getPublicState = (state) => {
  // turnStart bruges kun af værten til "fortryd" og behøver ikke sendes.
  const { turnStart, ...pub } = state;
  return pub;
};
export const getPrivateState = () => null;

export function getResult(state) {
  if (state.matchWinner === null) return null;
  const w = state.matchWinner;
  return { winners: [state.players[w]], text: `${COLOR_NAMES[w]} vinder kampen ${state.score[w]}–${state.score[1 - w]}.` };
}

export const rules = {
  minPlayers: 2,
  maxPlayers: 2,
  settings,
  setup,
  applyAction,
  getPublicState,
  getPrivateState,
  getResult,
};
