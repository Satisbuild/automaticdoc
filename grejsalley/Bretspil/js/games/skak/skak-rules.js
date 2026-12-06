// GrejsSkak – regelmotor (FIDE-regler).
//
// Brættet er et array med 64 felter: indeks 0 = a1, 7 = h1, 56 = a8, 63 = h8.
// Brikker skrives som i FEN: store bogstaver er hvide (KQRBNP), små er sorte.
//
// Alt i skak er offentligt, så hele tilstanden kan sendes til begge spillere
// (bortset fra stillingstælleren til gentagelsesreglen, som kun værten bruger).
//
// Afslutninger:
//   skakmat, opgivelse, pat, remis efter aftale, samme stilling tre gange,
//   50 træk uden slag eller bondetræk, og stillinger hvor ingen kan sætte mat.
// Gentagelse og 50-træksreglen afgøres automatisk, som på de fleste skaksider.

import { ok, fail, isInt } from '../../shared/validators.js';
import { cloneState } from '../../shared/game-base.js';

export const WHITE = 'w';
export const BLACK = 'b';
export const COLOR_NAMES = { w: 'Hvid', b: 'Sort' };
export const FILES = 'abcdefgh';
/** Danske brikbogstaver til notation: Konge, Dronning, Tårn, Løber, Springer. */
export const DK_LETTER = { k: 'K', q: 'D', r: 'T', b: 'L', n: 'S', p: '' };
export const PIECE_NAMES = { k: 'konge', q: 'dronning', r: 'tårn', b: 'løber', n: 'springer', p: 'bonde' };
export const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
export const PROMOS = ['q', 'r', 'b', 'n'];

export const sqName = (sq) => FILES[sq & 7] + ((sq >> 3) + 1);
export const fileOf = (sq) => sq & 7;
export const rankOf = (sq) => sq >> 3;
export const colorOf = (p) => (p ? (p === p.toUpperCase() ? WHITE : BLACK) : null);
export const typeOf = (p) => (p ? p.toLowerCase() : '');
export const other = (c) => (c === WHITE ? BLACK : WHITE);
const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);
const pieceFor = (color, type) => (color === WHITE ? type.toUpperCase() : type);

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

export function initialBoard() {
  const back = 'rnbqkbnr';
  const b = Array(64).fill('');
  for (let f = 0; f < 8; f++) {
    b[f] = back[f].toUpperCase();
    b[8 + f] = 'P';
    b[48 + f] = 'p';
    b[56 + f] = back[f];
  }
  return b;
}

/** Læser en FEN-stilling (bruges af tests og til fejlsøgning). */
export function fromFEN(fen) {
  const [placement, turn = 'w', cast = '-', ep = '-', half = '0', full = '1'] = fen.trim().split(/\s+/);
  const board = Array(64).fill('');
  placement.split('/').forEach((row, i) => {
    let f = 0;
    const r = 7 - i;
    for (const ch of row) {
      if (/\d/.test(ch)) f += Number(ch);
      else board[r * 8 + f++] = ch;
    }
  });
  const epSq = ep === '-' ? null : (Number(ep[1]) - 1) * 8 + FILES.indexOf(ep[0]);
  return {
    board,
    turn,
    castling: { K: cast.includes('K'), Q: cast.includes('Q'), k: cast.includes('k'), q: cast.includes('q') },
    ep: epSq,
    halfmove: Number(half),
    fullmove: Number(full),
  };
}

export function findKing(board, color) {
  return board.indexOf(color === WHITE ? 'K' : 'k');
}

/** Angribes feltet `sq` af en brik med farven `by`? */
export function isAttacked(board, sq, by) {
  const f = fileOf(sq);
  const r = rankOf(sq);
  const pawnRank = by === WHITE ? r - 1 : r + 1;
  const pawn = pieceFor(by, 'p');
  for (const df of [-1, 1]) {
    const t = at(f + df, pawnRank);
    if (t >= 0 && board[t] === pawn) return true;
  }
  const knight = pieceFor(by, 'n');
  for (const [df, dr] of KNIGHT) {
    const t = at(f + df, r + dr);
    if (t >= 0 && board[t] === knight) return true;
  }
  const king = pieceFor(by, 'k');
  for (const [df, dr] of KING) {
    const t = at(f + df, r + dr);
    if (t >= 0 && board[t] === king) return true;
  }
  const rays = (dirs, types) => {
    for (const [df, dr] of dirs) {
      let x = f + df;
      let y = r + dr;
      for (let t = at(x, y); t >= 0; x += df, y += dr, t = at(x, y)) {
        const p = board[t];
        if (!p) continue;
        if (colorOf(p) === by && types.includes(typeOf(p))) return true;
        break;
      }
    }
    return false;
  };
  return rays(ORTHO, 'rq') || rays(DIAG, 'bq');
}

export function inCheck(board, color) {
  const k = findKing(board, color);
  return k >= 0 && isAttacked(board, k, other(color));
}

/** Alle træk uden hensyn til egen konge. `pos` = { board, castling, ep }. */
function pseudoMoves(pos, color) {
  const { board } = pos;
  const out = [];
  const add = (from, to, extra = {}) => out.push({ from, to, piece: board[from], captured: board[to] || '', ...extra });

  for (let from = 0; from < 64; from++) {
    const p = board[from];
    if (!p || colorOf(p) !== color) continue;
    const f = fileOf(from);
    const r = rankOf(from);
    const type = typeOf(p);

    if (type === 'p') {
      const dir = color === WHITE ? 1 : -1;
      const startRank = color === WHITE ? 1 : 6;
      const lastRank = color === WHITE ? 7 : 0;
      const push = (to, extra = {}) => {
        if (rankOf(to) === lastRank) for (const promo of PROMOS) add(from, to, { ...extra, promo });
        else add(from, to, extra);
      };
      const one = at(f, r + dir);
      if (one >= 0 && !board[one]) {
        push(one);
        const two = at(f, r + 2 * dir);
        if (r === startRank && !board[two]) add(from, two, { double: true });
      }
      for (const df of [-1, 1]) {
        const t = at(f + df, r + dir);
        if (t < 0) continue;
        if (board[t] && colorOf(board[t]) !== color) push(t);
        else if (t === pos.ep && !board[t]) add(from, t, { ep: true, captured: pieceFor(other(color), 'p') });
      }
      continue;
    }

    if (type === 'n' || type === 'k') {
      for (const [df, dr] of type === 'n' ? KNIGHT : KING) {
        const t = at(f + df, r + dr);
        if (t >= 0 && colorOf(board[t]) !== color) add(from, t);
      }
      if (type === 'k') addCastles(pos, color, from, add);
      continue;
    }

    const dirs = type === 'r' ? ORTHO : type === 'b' ? DIAG : [...ORTHO, ...DIAG];
    for (const [df, dr] of dirs) {
      let x = f + df;
      let y = r + dr;
      for (let t = at(x, y); t >= 0; x += df, y += dr, t = at(x, y)) {
        if (!board[t]) {
          add(from, t);
          continue;
        }
        if (colorOf(board[t]) !== color) add(from, t);
        break;
      }
    }
  }
  return out;
}

function addCastles(pos, color, from, add) {
  const { board, castling } = pos;
  const home = color === WHITE ? 4 : 60;
  if (from !== home) return;
  const opp = other(color);
  const [kRight, qRight] = color === WHITE ? ['K', 'Q'] : ['k', 'q'];
  const rook = pieceFor(color, 'r');
  if (!castling[kRight] && !castling[qRight]) return;
  if (isAttacked(board, home, opp)) return;
  if (castling[kRight] && board[home + 3] === rook && !board[home + 1] && !board[home + 2]
    && !isAttacked(board, home + 1, opp) && !isAttacked(board, home + 2, opp)) {
    add(home, home + 2, { castle: 'K' });
  }
  if (castling[qRight] && board[home - 4] === rook && !board[home - 1] && !board[home - 2] && !board[home - 3]
    && !isAttacked(board, home - 1, opp) && !isAttacked(board, home - 2, opp)) {
    add(home, home - 2, { castle: 'Q' });
  }
}

const CORNER_RIGHT = { 0: 'Q', 7: 'K', 56: 'q', 63: 'k' };

/** Udfører et træk og returnerer en ny { board, castling, ep } – ændrer ikke `pos`. */
export function makeMove(pos, m) {
  const board = pos.board.slice();
  const color = colorOf(m.piece);
  board[m.from] = '';
  board[m.to] = m.promo ? pieceFor(color, m.promo) : m.piece;
  if (m.ep) board[at(fileOf(m.to), rankOf(m.from))] = '';
  if (m.castle) {
    const [rf, rt] = m.castle === 'K' ? [m.from + 3, m.from + 1] : [m.from - 4, m.from - 1];
    board[rt] = board[rf];
    board[rf] = '';
  }
  const castling = { ...pos.castling };
  if (typeOf(m.piece) === 'k') {
    if (color === WHITE) castling.K = castling.Q = false;
    else castling.k = castling.q = false;
  }
  if (CORNER_RIGHT[m.from]) castling[CORNER_RIGHT[m.from]] = false;
  if (CORNER_RIGHT[m.to]) castling[CORNER_RIGHT[m.to]] = false;
  const ep = m.double ? (m.from + m.to) / 2 : null;
  return { board, castling, ep };
}

/** Alle lovlige træk for `color` i stillingen `pos` = { board, castling, ep }. */
export function legalMoves(pos, color) {
  return pseudoMoves(pos, color).filter((m) => !inCheck(makeMove(pos, m).board, color));
}

/** Nøgle til gentagelsesreglen: brikker, tur, rokaderet og (kun hvis det kan bruges) en passant. */
function positionKey(pos, turn) {
  const cast = ['K', 'Q', 'k', 'q'].filter((k) => pos.castling[k]).join('') || '-';
  let ep = '-';
  if (pos.ep !== null && legalMoves(pos, turn).some((m) => m.ep)) ep = sqName(pos.ep);
  return `${pos.board.map((p) => p || '.').join('')} ${turn} ${cast} ${ep}`;
}

/** Kan ingen af spillerne sætte mat uanset spil? (K–K, K+let officer–K, kun løbere på samme feltfarve) */
export function insufficientMaterial(board) {
  const rest = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (p && typeOf(p) !== 'k') rest.push({ t: typeOf(p), sq });
  }
  if (rest.length === 0) return true;
  if (rest.length === 1 && (rest[0].t === 'b' || rest[0].t === 'n')) return true;
  if (rest.every((x) => x.t === 'b')) {
    const shade = (sq) => (fileOf(sq) + rankOf(sq)) % 2;
    return rest.every((x) => shade(x.sq) === shade(rest[0].sq));
  }
  return false;
}

/** Trækket i dansk algebraisk notation (fx Sf3, exd5, O-O, e8=D+). */
export function toSAN(pos, m, legal) {
  let san;
  if (m.castle) san = m.castle === 'K' ? 'O-O' : 'O-O-O';
  else {
    const type = typeOf(m.piece);
    const capture = !!m.captured;
    if (type === 'p') {
      san = (capture ? `${FILES[fileOf(m.from)]}x` : '') + sqName(m.to);
      if (m.promo) san += `=${DK_LETTER[m.promo]}`;
    } else {
      const rivals = legal.filter((o) => o.to === m.to && o.from !== m.from && o.piece === m.piece);
      let dis = '';
      if (rivals.length) {
        if (!rivals.some((o) => fileOf(o.from) === fileOf(m.from))) dis = FILES[fileOf(m.from)];
        else if (!rivals.some((o) => rankOf(o.from) === rankOf(m.from))) dis = String(rankOf(m.from) + 1);
        else dis = sqName(m.from);
      }
      san = DK_LETTER[type] + dis + (capture ? 'x' : '') + sqName(m.to);
    }
  }
  const color = colorOf(m.piece);
  const next = makeMove(pos, m);
  if (inCheck(next.board, other(color))) san += legalMoves(next, other(color)).length ? '+' : '#';
  return san;
}

// ---------------------------------------------------------------- spillet

export const settings = [
  {
    key: 'colors',
    label: 'Farver',
    type: 'select',
    default: 'random',
    options: [
      { value: 'random', label: 'Tilfældige' },
      { value: 'host', label: 'Værten spiller hvid' },
      { value: 'guest', label: 'Gæsten spiller hvid' },
    ],
  },
];

export function setup(players, opts, rng) {
  if (players.length !== 2) throw new Error('Skak kræver 2 spillere');
  let ids = players.map((p) => p.id);
  if (opts.colors === 'guest' || (opts.colors !== 'host' && rng(2) === 1)) ids = [ids[1], ids[0]];
  const state = {
    settings: { ...opts },
    players: ids, // [hvid, sort]
    board: initialBoard(),
    turn: WHITE,
    castling: { K: true, Q: true, k: true, q: true },
    ep: null,
    halfmove: 0,
    fullmove: 1,
    history: [],
    positions: {},
    status: 'play',
    result: null,
    drawOffer: null,
    drawBlockedUntil: { w: 0, b: 0 },
  };
  state.positions[positionKey(state, WHITE)] = 1;
  return state;
}

export const colorOfPlayer = (state, pid) => (state.players[0] === pid ? WHITE : state.players[1] === pid ? BLACK : null);
export const playerOfColor = (state, color) => state.players[color === WHITE ? 0 : 1];

function finish(state, winner, reason) {
  state.status = 'over';
  state.drawOffer = null;
  state.result = { winner, reason };
}

export function applyAction(prev, pid, action) {
  const color = colorOfPlayer(prev, pid);
  if (!color) return fail('Du er ikke med i spillet.');
  if (prev.status !== 'play') return fail('Partiet er slut.');
  const state = cloneState(prev);
  const opp = other(color);

  switch (action.type) {
    case 'move': {
      if (state.turn !== color) return fail('Det er ikke din tur.');
      if (!isInt(action.from, 0, 63) || !isInt(action.to, 0, 63)) return fail('Ugyldigt træk.');
      if (action.promo !== undefined && !PROMOS.includes(action.promo)) return fail('Ugyldig forvandling.');
      const legal = legalMoves(state, color);
      const candidates = legal.filter((m) => m.from === action.from && m.to === action.to);
      if (!candidates.length) {
        const p = state.board[action.from];
        if (!p || colorOf(p) !== color) return fail('Vælg en af dine egne brikker.');
        return fail(inCheck(state.board, color) ? 'Du står i skak – trækket skal redde kongen.' : 'Det træk er ikke lovligt.');
      }
      let m = candidates[0];
      if (m.promo) {
        if (!action.promo) return fail('Vælg hvilken brik bonden skal forvandles til.');
        m = candidates.find((c) => c.promo === action.promo);
      }
      const san = toSAN(state, m, legal);
      const next = makeMove(state, m);
      state.board = next.board;
      state.castling = next.castling;
      state.ep = next.ep;
      const irreversible = typeOf(m.piece) === 'p' || !!m.captured;
      state.halfmove = irreversible ? 0 : state.halfmove + 1;
      if (color === BLACK) state.fullmove += 1;
      state.turn = opp;
      state.history.push({ f: m.from, t: m.to, san, x: m.captured, ...(m.promo ? { p: m.promo } : {}) });
      if (state.drawOffer === opp) state.drawOffer = null; // et træk afslår modstanderens remistilbud

      if (irreversible) state.positions = {}; // ældre stillinger kan aldrig gentages
      const key = positionKey(state, opp);
      state.positions[key] = (state.positions[key] || 0) + 1;

      const check = inCheck(state.board, opp);
      const replies = legalMoves(state, opp).length;
      if (!replies) finish(state, check ? color : null, check ? 'mate' : 'stalemate');
      else if (insufficientMaterial(state.board)) finish(state, null, 'material');
      else if (state.positions[key] >= 3) finish(state, null, 'repetition');
      else if (state.halfmove >= 100) finish(state, null, 'fifty');

      return ok(state, [{
        kind: 'move', by: color, from: m.from, to: m.to, capture: !!m.captured,
        castle: m.castle || null, promo: m.promo || null, check, mate: check && !replies,
      }]);
    }

    case 'resign':
      finish(state, opp, 'resign');
      state.result.resigned = color;
      return ok(state, [{ kind: 'resign', by: color }]);

    case 'offerDraw':
      if (state.drawOffer) return fail(state.drawOffer === color ? 'Du har allerede tilbudt remis.' : 'Din modstander har tilbudt remis – svar på det.');
      if (state.history.length < state.drawBlockedUntil[color]) return fail('Spil et træk, før du tilbyder remis igen.');
      state.drawOffer = color;
      return ok(state, [{ kind: 'drawOffer', by: color }]);

    case 'acceptDraw':
      if (state.drawOffer !== opp) return fail('Der er intet remistilbud at tage imod.');
      finish(state, null, 'agreement');
      return ok(state, [{ kind: 'drawAccepted', by: color }]);

    case 'declineDraw':
      if (state.drawOffer !== opp) return fail('Der er intet remistilbud.');
      state.drawOffer = null;
      // Den, der tilbød, skal have spillet to halvtræk mere, før der kan tilbydes igen.
      state.drawBlockedUntil[opp] = state.history.length + 1;
      return ok(state, [{ kind: 'drawDeclined', by: color }]);

    default:
      return fail('Ukendt handling.');
  }
}

export function getPublicState(state) {
  const { positions, ...pub } = state;
  return {
    ...pub,
    check: state.status === 'play' && inCheck(state.board, state.turn) ? state.turn : null,
  };
}

export const getPrivateState = () => null;

const REASON_TEXT = {
  mate: (w) => `Skakmat! ${COLOR_NAMES[w]} vinder.`,
  resign: (w) => `${COLOR_NAMES[other(w)]} opgav. ${COLOR_NAMES[w]} vinder.`,
  stalemate: () => 'Pat – spilleren i trækket har ingen lovlige træk, men står ikke i skak. Remis.',
  material: () => 'Remis – ingen af jer har brikker nok til at sætte mat.',
  repetition: () => 'Remis – den samme stilling er opstået tre gange.',
  fifty: () => 'Remis – 50 træk i træk uden slag eller bondetræk.',
  agreement: () => 'Remis efter aftale.',
};

export function resultText(result) {
  return REASON_TEXT[result.reason](result.winner);
}

export function getResult(state) {
  if (state.status !== 'over') return null;
  const { winner } = state.result;
  return {
    winners: winner ? [playerOfColor(state, winner)] : [],
    draw: !winner,
    text: `${resultText(state.result)} (${state.history.length ? `${Math.ceil(state.history.length / 2)} træk` : 'ingen træk'})`,
  };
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
