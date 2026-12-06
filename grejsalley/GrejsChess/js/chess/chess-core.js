// GrejsChess – skakregler (FIDE), FEN, SAN og PGN.
//
// En stilling (Position) er et almindeligt objekt:
//   { board: string[64], turn: 'w'|'b', castling: {K,Q,k,q}, ep: number|null, halfmove, fullmove }
// Felt 0 = a1, 7 = h1, 56 = a8, 63 = h8. Brikker skrives som i FEN (store = hvid).
//
// Et træk: { from, to, piece, captured, promo?, castle?: 'K'|'Q', ep?: true, double?: true }
// Notation gemmes internt på engelsk (standard-SAN og PGN), så filer kan deles med
// andre programmer. Visning på dansk eller med figurer klares af notation.js.
//
// Modulet er rent (ingen DOM) og testes med perft i tests/run-tests.js.

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const WHITE = 'w';
export const BLACK = 'b';
export const FILES = 'abcdefgh';
export const PROMOS = ['q', 'r', 'b', 'n'];
export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export const sqName = (sq) => FILES[sq & 7] + ((sq >> 3) + 1);
export const fileOf = (sq) => sq & 7;
export const rankOf = (sq) => sq >> 3;
export const colorOf = (p) => (p ? (p === p.toUpperCase() ? WHITE : BLACK) : null);
export const typeOf = (p) => (p ? p.toLowerCase() : '');
export const other = (c) => (c === WHITE ? BLACK : WHITE);
export const pieceFor = (color, type) => (color === WHITE ? type.toUpperCase() : type);
export function sqFromName(name) {
  if (typeof name !== 'string' || !/^[a-h][1-8]$/.test(name)) return -1;
  return (Number(name[1]) - 1) * 8 + FILES.indexOf(name[0]);
}
const at = (f, r) => (f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 8 + f : -1);

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

// ------------------------------------------------------------------ FEN

export class FenError extends Error {}

/** Læser FEN. Kaster FenError med en dansk forklaring, hvis den er ugyldig. */
export function parseFEN(fen, { strict = true } = {}) {
  if (typeof fen !== 'string') throw new FenError('FEN mangler.');
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) throw new FenError('FEN skal have mindst fire felter: stilling, tur, rokade og en passant.');
  const [placement, turn, cast, ep, half = '0', full = '1'] = parts;
  const rows = placement.split('/');
  if (rows.length !== 8) throw new FenError('Stillingen skal have 8 rækker adskilt af /.');
  const board = Array(64).fill('');
  rows.forEach((row, i) => {
    let f = 0;
    const r = 7 - i;
    for (const ch of row) {
      if (/[1-8]/.test(ch)) f += Number(ch);
      else if (/[pnbrqkPNBRQK]/.test(ch)) {
        if (f > 7) throw new FenError(`Række ${8 - i} har for mange felter.`);
        board[r * 8 + f++] = ch;
      } else throw new FenError(`Ukendt tegn "${ch}" i stillingen.`);
    }
    if (f !== 8) throw new FenError(`Række ${8 - i} har ${f} felter – der skal være 8.`);
  });
  if (turn !== 'w' && turn !== 'b') throw new FenError('Tur skal være w (hvid) eller b (sort).');
  if (!/^(-|K?Q?k?q?)$/.test(cast) || cast === '') throw new FenError('Ugyldigt rokadefelt.');
  let epSq = null;
  if (ep !== '-') {
    epSq = sqFromName(ep);
    if (epSq < 0 || (rankOf(epSq) !== 2 && rankOf(epSq) !== 5)) throw new FenError('Ugyldigt en passant-felt.');
  }
  const pos = {
    board,
    turn,
    castling: { K: cast.includes('K'), Q: cast.includes('Q'), k: cast.includes('k'), q: cast.includes('q') },
    ep: epSq,
    halfmove: Math.max(0, parseInt(half, 10) || 0),
    fullmove: Math.max(1, parseInt(full, 10) || 1),
  };
  if (strict) {
    const problem = validatePosition(pos);
    if (problem) throw new FenError(problem);
  }
  // Rettigheder der ikke kan passe (konge/tårn ikke på plads) fjernes stille.
  fixCastling(pos);
  if (pos.ep !== null) {
    const pawnSq = pos.turn === WHITE ? pos.ep - 8 : pos.ep + 8;
    if (pos.board[pawnSq] !== pieceFor(other(pos.turn), 'p')) pos.ep = null;
  }
  return pos;
}

function fixCastling(pos) {
  const b = pos.board;
  if (b[4] !== 'K') pos.castling.K = pos.castling.Q = false;
  if (b[60] !== 'k') pos.castling.k = pos.castling.q = false;
  if (b[7] !== 'R') pos.castling.K = false;
  if (b[0] !== 'R') pos.castling.Q = false;
  if (b[63] !== 'r') pos.castling.k = false;
  if (b[56] !== 'r') pos.castling.q = false;
}

/** Returnerer en dansk fejltekst, hvis stillingen ikke kan opstå i et parti, ellers null. */
export function validatePosition(pos) {
  const b = pos.board;
  const count = (p) => b.filter((x) => x === p).length;
  if (count('K') !== 1) return 'Der skal være præcis én hvid konge.';
  if (count('k') !== 1) return 'Der skal være præcis én sort konge.';
  for (let f = 0; f < 8; f++) {
    if (typeOf(b[f]) === 'p' || typeOf(b[56 + f]) === 'p') return 'Bønder kan ikke stå på første eller sidste række.';
  }
  if (count('P') > 8 || count('p') > 8) return 'En side kan højst have 8 bønder.';
  const wk = b.indexOf('K');
  const bk = b.indexOf('k');
  if (Math.abs(fileOf(wk) - fileOf(bk)) <= 1 && Math.abs(rankOf(wk) - rankOf(bk)) <= 1) return 'Kongerne må ikke stå ved siden af hinanden.';
  if (inCheck(pos, other(pos.turn))) return 'Spilleren, der ikke er i trækket, står i skak – det kan ikke ske i et parti.';
  return null;
}

export function toFEN(pos) {
  const rows = [];
  for (let r = 7; r >= 0; r--) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = pos.board[r * 8 + f];
      if (!p) empty++;
      else {
        if (empty) row += empty;
        empty = 0;
        row += p;
      }
    }
    if (empty) row += empty;
    rows.push(row);
  }
  const cast = ['K', 'Q', 'k', 'q'].filter((k) => pos.castling[k]).join('') || '-';
  return `${rows.join('/')} ${pos.turn} ${cast} ${pos.ep === null ? '-' : sqName(pos.ep)} ${pos.halfmove} ${pos.fullmove}`;
}

export const startPosition = () => parseFEN(START_FEN);
export const clonePosition = (pos) => ({ ...pos, board: pos.board.slice(), castling: { ...pos.castling } });

// ------------------------------------------------------------------ angreb og træk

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
  return rayHits(board, f, r, ORTHO, by, 'rq') || rayHits(board, f, r, DIAG, by, 'bq');
}

function rayHits(board, f, r, dirs, by, types) {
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
}

/** Alle felter med brikker af farven `by`, der angriber `sq` (til trusselsvisning). */
export function attackersOf(board, sq, by) {
  const out = [];
  for (let from = 0; from < 64; from++) {
    const p = board[from];
    if (!p || colorOf(p) !== by) continue;
    const test = Array(64).fill('');
    test[from] = p;
    // Brug den rigtige stilling for glidende brikker, så blokeringer tæller med.
    const b = typeOf(p) === 'r' || typeOf(p) === 'b' || typeOf(p) === 'q' ? board : test;
    if (attacksFrom(b, from, sq)) out.push(from);
  }
  return out;
}

function attacksFrom(board, from, sq) {
  const p = board[from];
  const type = typeOf(p);
  const f = fileOf(from);
  const r = rankOf(from);
  const tf = fileOf(sq);
  const tr = rankOf(sq);
  const df = tf - f;
  const dr = tr - r;
  if (type === 'p') return Math.abs(df) === 1 && dr === (colorOf(p) === WHITE ? 1 : -1);
  if (type === 'n') return (Math.abs(df) === 1 && Math.abs(dr) === 2) || (Math.abs(df) === 2 && Math.abs(dr) === 1);
  if (type === 'k') return Math.max(Math.abs(df), Math.abs(dr)) === 1;
  const straight = df === 0 || dr === 0;
  const diag = Math.abs(df) === Math.abs(dr);
  if ((type === 'r' && !straight) || (type === 'b' && !diag) || (type === 'q' && !straight && !diag) || (!df && !dr)) return false;
  const sx = Math.sign(df);
  const sy = Math.sign(dr);
  for (let x = f + sx, y = r + sy; x !== tf || y !== tr; x += sx, y += sy) {
    if (board[y * 8 + x]) return false;
  }
  return true;
}

export function inCheck(pos, color = pos.turn) {
  const k = findKing(pos.board, color);
  return k >= 0 && isAttacked(pos.board, k, other(color));
}

function pseudoMoves(pos, color) {
  const { board } = pos;
  const out = [];
  const add = (from, to, extra) => out.push({ from, to, piece: board[from], captured: board[to] || '', ...extra });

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
      const push = (to) => {
        if (rankOf(to) === lastRank) for (const promo of PROMOS) add(from, to, { promo });
        else add(from, to);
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
  const [kRight, qRight] = color === WHITE ? ['K', 'Q'] : ['k', 'q'];
  if (!castling[kRight] && !castling[qRight]) return;
  const opp = other(color);
  const rook = pieceFor(color, 'r');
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

/** Udfører et træk og returnerer en NY stilling (inkl. tur, halvtræk og træknummer). */
export function makeMove(pos, m) {
  const board = pos.board.slice();
  const color = colorOf(m.piece);
  board[m.from] = '';
  board[m.to] = m.promo ? pieceFor(color, m.promo) : m.piece;
  if (m.ep) board[rankOf(m.from) * 8 + fileOf(m.to)] = '';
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
  return {
    board,
    turn: other(pos.turn),
    castling,
    ep: m.double ? (m.from + m.to) / 2 : null,
    halfmove: typeOf(m.piece) === 'p' || m.captured ? 0 : pos.halfmove + 1,
    fullmove: pos.fullmove + (pos.turn === BLACK ? 1 : 0),
  };
}

/** Alle lovlige træk for siden i trækket (eller `color`). */
export function legalMoves(pos, color = pos.turn) {
  const p = color === pos.turn ? pos : { ...pos, turn: color };
  return pseudoMoves(p, color).filter((m) => !inCheck(makeMove(p, m), color));
}

export function movesFrom(pos, sq) {
  return legalMoves(pos).filter((m) => m.from === sq);
}

export const moveToUci = (m) => sqName(m.from) + sqName(m.to) + (m.promo || '');

/** Finder et lovligt træk ud fra UCI-tekst (fx "e7e8q"). Returnerer null hvis ulovligt. */
export function moveFromUci(pos, uci) {
  if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  const from = sqFromName(uci.slice(0, 2));
  const to = sqFromName(uci.slice(2, 4));
  const promo = uci[4] || null;
  const list = legalMoves(pos).filter((m) => m.from === from && m.to === to);
  if (!list.length) return null;
  if (list[0].promo) return list.find((m) => m.promo === (promo || 'q')) || null;
  return list[0];
}

// ------------------------------------------------------------------ status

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

/** Kan siden `color` overhovedet sætte mat (til "tid udløbet mod for lidt materiale"). */
export function canMate(board, color) {
  const mine = board.filter((p) => p && colorOf(p) === color && typeOf(p) !== 'k').map(typeOf);
  if (!mine.length) return false;
  if (mine.some((t) => t === 'p' || t === 'r' || t === 'q')) return true;
  if (mine.length >= 2) return true; // fx to løbere, løber+springer (eller to springere med hjælp)
  // Én let officer kan kun sætte mat, hvis modstanderen har brikker, der kan spærre.
  return board.some((p) => p && colorOf(p) !== color && typeOf(p) !== 'k');
}

/** Nøgle til gentagelsesreglen (brikker, tur, rokade, brugbar en passant). */
export function repetitionKey(pos) {
  const cast = ['K', 'Q', 'k', 'q'].filter((k) => pos.castling[k]).join('');
  let ep = '-';
  if (pos.ep !== null && legalMoves(pos).some((m) => m.ep)) ep = String(pos.ep);
  return `${pos.board.map((p) => p || '.').join('')}${pos.turn}${cast}${ep}`;
}

// ------------------------------------------------------------------ SAN

export function moveToSAN(pos, m, legal = legalMoves(pos)) {
  let san;
  if (m.castle) san = m.castle === 'K' ? 'O-O' : 'O-O-O';
  else {
    const type = typeOf(m.piece);
    const capture = !!m.captured;
    if (type === 'p') {
      san = (capture ? `${FILES[fileOf(m.from)]}x` : '') + sqName(m.to);
      if (m.promo) san += `=${m.promo.toUpperCase()}`;
    } else {
      const rivals = legal.filter((o) => o.to === m.to && o.from !== m.from && o.piece === m.piece);
      let dis = '';
      if (rivals.length) {
        if (!rivals.some((o) => fileOf(o.from) === fileOf(m.from))) dis = FILES[fileOf(m.from)];
        else if (!rivals.some((o) => rankOf(o.from) === rankOf(m.from))) dis = String(rankOf(m.from) + 1);
        else dis = sqName(m.from);
      }
      san = type.toUpperCase() + dis + (capture ? 'x' : '') + sqName(m.to);
    }
  }
  const next = makeMove(pos, m);
  if (inCheck(next)) san += legalMoves(next).length ? '+' : '#';
  return san;
}

const DK_TO_EN = { K: 'K', D: 'Q', T: 'R', L: 'B', S: 'N' };

/**
 * Finder trækket for en SAN-tekst. Tolerant: accepterer 0-0, e8Q, e8=Q, manglende
 * +/#, !/? -annoteringer, danske bogstaver (D T L S) og koordinater (e2e4 / e2-e4).
 */
export function moveFromSAN(pos, input) {
  if (typeof input !== 'string') return null;
  let s = input.trim().replace(/[!?+#]+$/g, '').replace(/[+#]/g, '').replace(/^\d+\.+\s*/, '');
  if (!s) return null;
  const legal = legalMoves(pos);
  if (/^[0O]-?[0O]-?[0O]$/i.test(s)) return legal.find((m) => m.castle === 'Q') || null;
  if (/^[0O]-?[0O]$/i.test(s)) return legal.find((m) => m.castle === 'K') || null;
  const coord = s.match(/^([a-h][1-8])[-x]?([a-h][1-8])=?([qrbnQRBN])?$/);
  if (coord) {
    const hit = moveFromUci(pos, coord[1] + coord[2] + (coord[3] || '').toLowerCase());
    if (hit) return hit;
  }
  // Danske brikbogstaver -> engelske (kun som første tegn, så "b" for b-linjen bevares)
  if (/^[DTLS]/.test(s)) s = DK_TO_EN[s[0]] + s.slice(1);
  s = s.replace(/^([a-h](?:x[a-h])?[18])=?([DTLS])$/, (_, sq, l) => `${sq}=${DK_TO_EN[l]}`);
  const m = s.match(/^([KQRBN])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([QRBNqrbn]))?$/);
  if (!m) return null;
  const [, pc, ff, fr, dest, promo] = m;
  const to = sqFromName(dest);
  const type = pc ? pc.toLowerCase() : 'p';
  const cands = legal.filter((mv) => mv.to === to && typeOf(mv.piece) === type
    && (!ff || FILES[fileOf(mv.from)] === ff)
    && (!fr || String(rankOf(mv.from) + 1) === fr)
    && (mv.promo ? mv.promo === (promo ? promo.toLowerCase() : 'q') : !promo));
  return cands.length === 1 ? cands[0] : null;
}

// ------------------------------------------------------------------ Game

/**
 * Et parti: startstilling + træk. Holder styr på SAN, gentagelser og resultat.
 * Brug game.move(...) / game.undo(). Resultatet beregnes automatisk efter hvert træk.
 */
export class Game {
  constructor(fen = START_FEN, headers = {}) {
    this.startFen = fen;
    this.start = parseFEN(fen);
    this.headers = { ...headers };
    this.history = []; // [{ move, san, uci, fen, pos }]
    this.result = null; // { winner: 'w'|'b'|null, reason }
    this._reps = new Map([[repetitionKey(this.start), 1]]);
  }

  get position() {
    return this.history.length ? this.history.at(-1).pos : this.start;
  }
  get turn() {
    return this.position.turn;
  }
  get fen() {
    return toFEN(this.position);
  }
  get over() {
    return !!this.result;
  }
  get ply() {
    return this.history.length;
  }
  get lastMove() {
    return this.history.at(-1)?.move || null;
  }
  positionAt(ply) {
    return ply <= 0 ? this.start : this.history[Math.min(ply, this.history.length) - 1].pos;
  }
  legalMoves() {
    return this.over ? [] : legalMoves(this.position);
  }

  /** Accepterer et træk-objekt, UCI-tekst eller SAN-tekst. Returnerer historikposten eller null. */
  move(input) {
    if (this.over) return null;
    const pos = this.position;
    let m = null;
    if (input && typeof input === 'object') {
      m = legalMoves(pos).find((x) => x.from === input.from && x.to === input.to && (x.promo || null) === (input.promo || (x.promo ? 'q' : null))) || null;
    } else if (typeof input === 'string') {
      m = moveFromUci(pos, input) || moveFromSAN(pos, input);
    }
    if (!m) return null;
    const legal = legalMoves(pos);
    const entry = { move: m, san: moveToSAN(pos, m, legal), uci: moveToUci(m), pos: makeMove(pos, m) };
    entry.fen = toFEN(entry.pos);
    this.history.push(entry);
    const key = repetitionKey(entry.pos);
    this._reps.set(key, (this._reps.get(key) || 0) + 1);
    this.result = this._evaluate(entry.pos, key);
    return entry;
  }

  undo() {
    const entry = this.history.pop();
    if (!entry) return null;
    const key = repetitionKey(entry.pos);
    const n = this._reps.get(key) - 1;
    if (n > 0) this._reps.set(key, n);
    else this._reps.delete(key);
    this.result = null;
    return entry;
  }

  _evaluate(pos, key) {
    const replies = legalMoves(pos);
    if (!replies.length) return inCheck(pos) ? { winner: other(pos.turn), reason: 'mate' } : { winner: null, reason: 'stalemate' };
    if (insufficientMaterial(pos.board)) return { winner: null, reason: 'material' };
    if (this._reps.get(key) >= 3) return { winner: null, reason: 'repetition' };
    if (pos.halfmove >= 100) return { winner: null, reason: 'fifty' };
    return null;
  }

  /** Afslut partiet udefra (opgivelse, tid, aftalt remis, afbrudt). */
  finish(winner, reason) {
    this.result = { winner, reason };
  }

  /** Tid udløbet: modstanderen vinder – medmindre han ikke kan sætte mat (så remis). */
  timeout(color) {
    const opp = other(color);
    this.result = canMate(this.position.board, opp) ? { winner: opp, reason: 'time' } : { winner: null, reason: 'timeMaterial' };
  }

  resultTag() {
    if (!this.result) return '*';
    return this.result.winner === WHITE ? '1-0' : this.result.winner === BLACK ? '0-1' : '1/2-1/2';
  }

  pgn(extraHeaders = {}) {
    const h = {
      Event: 'GrejsChess-parti',
      Site: 'GrejsChess',
      Date: pgnDate(new Date()),
      Round: '-',
      White: '?',
      Black: '?',
      ...this.headers,
      ...extraHeaders,
      Result: this.resultTag(),
    };
    if (this.startFen !== START_FEN) {
      h.SetUp = '1';
      h.FEN = this.startFen;
    }
    const head = Object.entries(h).map(([k, v]) => `[${k} "${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`).join('\n');
    return `${head}\n\n${wrap(this.movetext())}\n`;
  }

  movetext() {
    const parts = [];
    let num = this.start.fullmove;
    let white = this.start.turn === WHITE;
    if (!white) parts.push(`${num}...`);
    for (const e of this.history) {
      if (white) parts.push(`${num}.`);
      parts.push(e.san);
      if (!white) num++;
      white = !white;
    }
    parts.push(this.resultTag());
    return parts.join(' ');
  }
}

function pgnDate(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`;
}

function wrap(text, width = 80) {
  const out = [];
  let line = '';
  for (const word of text.split(' ')) {
    if (line && line.length + word.length + 1 > width) {
      out.push(line);
      line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) out.push(line);
  return out.join('\n');
}

// ------------------------------------------------------------------ PGN-import

export class PgnError extends Error {}

/** Deler en tekst med flere partier op i enkelte PGN-tekster. */
export function splitPGN(text) {
  const games = [];
  let cur = [];
  let seenMoves = false;
  for (const raw of String(text).replace(/\r/g, '').split('\n')) {
    const line = raw.trim();
    if (line.startsWith('[') && seenMoves) {
      games.push(cur.join('\n'));
      cur = [];
      seenMoves = false;
    }
    if (line && !line.startsWith('[') && !line.startsWith('%')) seenMoves = true;
    cur.push(raw);
  }
  if (cur.join('').trim()) games.push(cur.join('\n'));
  return games.filter((g) => g.trim());
}

/**
 * Læser ét PGN-parti. Varianter ( ... ), kommentarer { ... } og ; ..., NAG'er ($1)
 * springes over – hovedlinjen bruges. Kommentarer bevares pr. træk i `comments`.
 */
export function parsePGN(text) {
  const headers = {};
  const body = String(text).replace(/\r/g, '').replace(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm, (_, k, v) => {
    headers[k] = v.replace(/\\(["\\])/g, '$1');
    return '';
  });
  const fen = headers.FEN && headers.SetUp !== '0' ? headers.FEN : START_FEN;
  let game;
  try {
    game = new Game(fen, headers);
  } catch (err) {
    throw new PgnError(`Ugyldig FEN i PGN: ${err.message}`);
  }
  const comments = {};
  let depth = 0;
  let i = 0;
  const src = body;
  let result = headers.Result || '*';
  while (i < src.length) {
    const ch = src[i];
    if (ch === '{') {
      const end = src.indexOf('}', i);
      const c = src.slice(i + 1, end < 0 ? src.length : end).trim();
      if (depth === 0 && c) comments[game.ply] = comments[game.ply] ? `${comments[game.ply]} ${c}` : c;
      i = end < 0 ? src.length : end + 1;
      continue;
    }
    if (ch === ';') {
      const end = src.indexOf('\n', i);
      i = end < 0 ? src.length : end + 1;
      continue;
    }
    if (ch === '(') {
      depth++;
      i++;
      continue;
    }
    if (ch === ')') {
      depth = Math.max(0, depth - 1);
      i++;
      continue;
    }
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    let j = i;
    while (j < src.length && !/[\s{}();]/.test(src[j])) j++;
    const tok = src.slice(i, j);
    i = j;
    if (depth > 0) continue;
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok)) {
      result = tok;
      continue;
    }
    if (/^\$\d+$/.test(tok) || /^\d+\.+$/.test(tok)) continue;
    const san = tok.replace(/^\d+\.+/, '');
    if (!san) continue;
    if (game.over) break;
    if (!game.move(san)) throw new PgnError(`Ulovligt eller ukendt træk "${san}" efter ${game.ply} halvtræk.`);
  }
  if (!game.result && result !== '*') {
    const winner = result === '1-0' ? WHITE : result === '0-1' ? BLACK : null;
    game.finish(winner, winner ? 'resign' : 'agreement');
  }
  return { game, headers, comments, result };
}

// ------------------------------------------------------------------ tekster

export const REASON_TEXT = {
  mate: 'skakmat',
  resign: 'opgivelse',
  time: 'tiden løb ud',
  timeMaterial: 'tiden løb ud, men modstanderen kunne ikke sætte mat',
  stalemate: 'pat',
  material: 'for lidt materiale til mat',
  repetition: 'samme stilling tre gange',
  fifty: '50-træksreglen',
  agreement: 'aftalt remis',
  abandon: 'modstanderen forlod partiet',
};

export function resultSentence(result, names = { w: 'Hvid', b: 'Sort' }) {
  if (!result) return '';
  if (!result.winner) return `Remis – ${REASON_TEXT[result.reason] || result.reason}.`;
  return `${names[result.winner]} vinder – ${REASON_TEXT[result.reason] || result.reason}.`;
}
