// GrejsEngine – GrejsChess' egen skakmotor i ren JavaScript.
//
// Bruges som reserve, hvis Stockfish ikke kan indlæses (fx gammel browser eller
// manglende filer), og i tests. Den er ikke nær så stærk som Stockfish, men spiller
// lovligt, finder korte mat og taktik og kan levere flere kandidattræk (MultiPV).
//
// Teknik: 0x88-bræt, make/unmake, Zobrist-hash, transpositionstabel, alfa-beta (PVS)
// med iterativ uddybning, quiescence, null-move, late move reductions, dræbertræk,
// historik og en enkel trinvis (tapered) evaluering med brikfelttabeller.

const EMPTY = 0;
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const BLACKBIT = 8;
const WHITE = 0;
const BLACK = 8;
const INF = 32000;
const MATE = 30000;
const MATE_BOUND = MATE - 512;

const VAL = [0, 100, 320, 330, 500, 900, 0];
const PHASE_W = [0, 0, 1, 1, 2, 4, 0];
const FEN_PIECE = { P, N, B, R, Q, K };
const PIECE_CHAR = ['', 'p', 'n', 'b', 'r', 'q', 'k'];

const KNIGHT_D = [33, 31, 18, 14, -33, -31, -18, -14];
const KING_D = [1, -1, 16, -16, 15, 17, -15, -17];
const BISHOP_D = [15, 17, -15, -17];
const ROOK_D = [1, -1, 16, -16];

// Brikfelttabeller set fra hvid, række 8 øverst (Simplified Evaluation Function).
const PST_SRC = {
  [P]: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  [N]: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30,
    -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  [B]: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10,
    -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  [R]: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  [Q]: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5,
    0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  [K]: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};
const KING_EG_SRC = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
const PASSED_BONUS = [0, 5, 10, 20, 35, 60, 100, 0]; // efter hvor langt bonden er nået (relativ række)

// PST[farve 0/1][brik][0x88-felt] (mg) og KING_EG[farve][felt]
const PST = [[], []];
const KING_EG = [new Int16Array(128), new Int16Array(128)];
for (const c of [0, 1]) {
  for (let pc = P; pc <= K; pc++) {
    const t = new Int16Array(128);
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const idx = c === 0 ? (7 - r) * 8 + f : r * 8 + f;
        t[r * 16 + f] = PST_SRC[pc][idx];
        if (pc === K) KING_EG[c][r * 16 + f] = KING_EG_SRC[idx];
      }
    }
    PST[c][pc] = t;
  }
}

// Zobrist (to 32-bit halvdele)
let seed = 0x9e3779b9;
const rnd32 = () => {
  seed ^= seed << 13;
  seed ^= seed >>> 17;
  seed ^= seed << 5;
  return seed | 0;
};
const Z_PIECE_LO = new Int32Array(16 * 128);
const Z_PIECE_HI = new Int32Array(16 * 128);
for (let i = 0; i < Z_PIECE_LO.length; i++) {
  Z_PIECE_LO[i] = rnd32();
  Z_PIECE_HI[i] = rnd32();
}
const Z_SIDE_LO = rnd32();
const Z_SIDE_HI = rnd32();
const Z_CASTLE_LO = Int32Array.from({ length: 16 }, rnd32);
const Z_CASTLE_HI = Int32Array.from({ length: 16 }, rnd32);
const Z_EP_LO = Int32Array.from({ length: 128 }, rnd32);
const Z_EP_HI = Int32Array.from({ length: 128 }, rnd32);

// Rokaderettigheder der forsvinder, når der flyttes fra/til et felt.
const CASTLE_MASK = new Uint8Array(128).fill(15);
CASTLE_MASK[0x04] = 15 & ~3; // e1
CASTLE_MASK[0x00] = 15 & ~2; // a1
CASTLE_MASK[0x07] = 15 & ~1; // h1
CASTLE_MASK[0x74] = 15 & ~12; // e8
CASTLE_MASK[0x70] = 15 & ~8; // a8
CASTLE_MASK[0x77] = 15 & ~4; // h8

// Trækkodning: from | to<<7 | promo<<14 | flags<<17
const F_CAPTURE = 1, F_EP = 2, F_CASTLE = 4, F_DOUBLE = 8;
const mFrom = (m) => m & 127;
const mTo = (m) => (m >> 7) & 127;
const mPromo = (m) => (m >> 14) & 7;
const mFlags = (m) => (m >> 17) & 15;
const encode = (from, to, promo, flags) => from | (to << 7) | (promo << 14) | (flags << 17);

const sq88Name = (s) => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
const nameToSq88 = (n) => (Number(n[1]) - 1) * 16 + 'abcdefgh'.indexOf(n[0]);

const TT_BITS = 19;
const TT_SIZE = 1 << TT_BITS;
const TT_MASK = TT_SIZE - 1;
const TT_EXACT = 1, TT_LOWER = 2, TT_UPPER = 3;
const MAX_PLY = 64;

export class GrejsEngine {
  constructor() {
    this.board = new Int8Array(128);
    this.side = WHITE;
    this.castle = 0;
    this.ep = -1;
    this.halfmove = 0;
    this.kings = [0, 0];
    this.hashLo = 0;
    this.hashHi = 0;
    // undo-stak
    this.stack = [];
    this.history = []; // hash-historik til gentagelse
    this.ttKey = new Int32Array(TT_SIZE);
    this.ttMove = new Int32Array(TT_SIZE);
    this.ttScore = new Int16Array(TT_SIZE);
    this.ttDepth = new Int8Array(TT_SIZE);
    this.ttFlag = new Int8Array(TT_SIZE);
    this.killers = Array.from({ length: MAX_PLY }, () => [0, 0]);
    this.histTable = new Int32Array(16 * 128);
    this.pvTable = Array.from({ length: MAX_PLY }, () => new Int32Array(MAX_PLY));
    this.pvLen = new Int32Array(MAX_PLY);
    this.moveBuf = Array.from({ length: MAX_PLY + 1 }, () => []);
    this.stopFlag = false;
    this.setFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  }

  clearTT() {
    this.ttKey.fill(0);
    this.ttDepth.fill(0);
    this.ttFlag.fill(0);
    this.ttMove.fill(0);
    this.histTable.fill(0);
  }

  // ---------------------------------------------------------------- stilling
  setFEN(fen) {
    const [placement, turn = 'w', cast = '-', ep = '-', half = '0'] = fen.trim().split(/\s+/);
    this.board.fill(EMPTY);
    placement.split('/').forEach((row, i) => {
      let f = 0;
      const r = 7 - i;
      for (const ch of row) {
        if (/\d/.test(ch)) f += Number(ch);
        else {
          const pc = FEN_PIECE[ch.toUpperCase()] | (ch === ch.toLowerCase() ? BLACKBIT : 0);
          this.board[r * 16 + f] = pc;
          if ((pc & 7) === K) this.kings[pc & BLACKBIT ? 1 : 0] = r * 16 + f;
          f++;
        }
      }
    });
    this.side = turn === 'b' ? BLACK : WHITE;
    this.castle = (cast.includes('K') ? 1 : 0) | (cast.includes('Q') ? 2 : 0) | (cast.includes('k') ? 4 : 0) | (cast.includes('q') ? 8 : 0);
    this.ep = ep !== '-' ? nameToSq88(ep) : -1;
    this.halfmove = parseInt(half, 10) || 0;
    this.stack = [];
    this.computeHash();
    this.history = [this.hashLo];
  }

  computeHash() {
    let lo = 0, hi = 0;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) continue;
      const pc = this.board[s];
      if (pc) {
        lo ^= Z_PIECE_LO[pc * 128 + s];
        hi ^= Z_PIECE_HI[pc * 128 + s];
      }
    }
    if (this.side === BLACK) {
      lo ^= Z_SIDE_LO;
      hi ^= Z_SIDE_HI;
    }
    lo ^= Z_CASTLE_LO[this.castle];
    hi ^= Z_CASTLE_HI[this.castle];
    if (this.ep >= 0) {
      lo ^= Z_EP_LO[this.ep];
      hi ^= Z_EP_HI[this.ep];
    }
    this.hashLo = lo;
    this.hashHi = hi;
  }

  // ---------------------------------------------------------------- angreb
  attacked(sq, by) {
    const b = this.board;
    if (by === WHITE) {
      if (!((sq - 15) & 0x88) && b[sq - 15] === P) return true;
      if (!((sq - 17) & 0x88) && b[sq - 17] === P) return true;
    } else {
      if (!((sq + 15) & 0x88) && b[sq + 15] === (P | BLACKBIT)) return true;
      if (!((sq + 17) & 0x88) && b[sq + 17] === (P | BLACKBIT)) return true;
    }
    const n = N | by, k = K | by, bb = B | by, rr = R | by, q = Q | by;
    for (const d of KNIGHT_D) {
      const t = sq + d;
      if (!(t & 0x88) && b[t] === n) return true;
    }
    for (const d of KING_D) {
      const t = sq + d;
      if (!(t & 0x88) && b[t] === k) return true;
    }
    for (const d of BISHOP_D) {
      for (let t = sq + d; !(t & 0x88); t += d) {
        const pc = b[t];
        if (pc) {
          if (pc === bb || pc === q) return true;
          break;
        }
      }
    }
    for (const d of ROOK_D) {
      for (let t = sq + d; !(t & 0x88); t += d) {
        const pc = b[t];
        if (pc) {
          if (pc === rr || pc === q) return true;
          break;
        }
      }
    }
    return false;
  }

  inCheck(side = this.side) {
    return this.attacked(this.kings[side ? 1 : 0], side ^ BLACKBIT);
  }

  // ---------------------------------------------------------------- trækgenerering (pseudo-lovlige)
  generate(out, capturesOnly = false) {
    out.length = 0;
    const b = this.board;
    const us = this.side;
    const them = us ^ BLACKBIT;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) {
        s += 7;
        continue;
      }
      const pc = b[s];
      if (!pc || (pc & BLACKBIT) !== us) continue;
      const type = pc & 7;
      if (type === P) {
        const dir = us === WHITE ? 16 : -16;
        const startRank = us === WHITE ? 1 : 6;
        const promoRank = us === WHITE ? 6 : 1;
        const rank = s >> 4;
        const one = s + dir;
        if (!capturesOnly || rank === promoRank) {
          if (!(one & 0x88) && !b[one]) {
            if (rank === promoRank) for (let pr = Q; pr >= N; pr--) out.push(encode(s, one, pr, 0));
            else {
              out.push(encode(s, one, 0, 0));
              const two = one + dir;
              if (rank === startRank && !b[two]) out.push(encode(s, two, 0, F_DOUBLE));
            }
          }
        }
        for (const d of [dir - 1, dir + 1]) {
          const t = s + d;
          if (t & 0x88) continue;
          if (b[t] && (b[t] & BLACKBIT) === them) {
            if (rank === promoRank) for (let pr = Q; pr >= N; pr--) out.push(encode(s, t, pr, F_CAPTURE));
            else out.push(encode(s, t, 0, F_CAPTURE));
          } else if (t === this.ep) out.push(encode(s, t, 0, F_CAPTURE | F_EP));
        }
        continue;
      }
      if (type === N || type === K) {
        for (const d of type === N ? KNIGHT_D : KING_D) {
          const t = s + d;
          if (t & 0x88) continue;
          const tp = b[t];
          if (!tp) {
            if (!capturesOnly) out.push(encode(s, t, 0, 0));
          } else if ((tp & BLACKBIT) === them) out.push(encode(s, t, 0, F_CAPTURE));
        }
        if (type === K && !capturesOnly) this.genCastles(out, s);
        continue;
      }
      const dirs = type === B ? BISHOP_D : type === R ? ROOK_D : KING_D;
      for (const d of dirs) {
        for (let t = s + d; !(t & 0x88); t += d) {
          const tp = b[t];
          if (!tp) {
            if (!capturesOnly) out.push(encode(s, t, 0, 0));
            continue;
          }
          if ((tp & BLACKBIT) === them) out.push(encode(s, t, 0, F_CAPTURE));
          break;
        }
      }
    }
    return out;
  }

  genCastles(out, s) {
    const b = this.board;
    const us = this.side;
    const them = us ^ BLACKBIT;
    if (us === WHITE && s === 0x04) {
      if (this.castle & 1 && !b[5] && !b[6] && b[7] === R && !this.attacked(4, them) && !this.attacked(5, them) && !this.attacked(6, them)) out.push(encode(4, 6, 0, F_CASTLE));
      if (this.castle & 2 && !b[3] && !b[2] && !b[1] && b[0] === R && !this.attacked(4, them) && !this.attacked(3, them) && !this.attacked(2, them)) out.push(encode(4, 2, 0, F_CASTLE));
    } else if (us === BLACK && s === 0x74) {
      const r = R | BLACKBIT;
      if (this.castle & 4 && !b[0x75] && !b[0x76] && b[0x77] === r && !this.attacked(0x74, them) && !this.attacked(0x75, them) && !this.attacked(0x76, them)) out.push(encode(0x74, 0x76, 0, F_CASTLE));
      if (this.castle & 8 && !b[0x73] && !b[0x72] && !b[0x71] && b[0x70] === r && !this.attacked(0x74, them) && !this.attacked(0x73, them) && !this.attacked(0x72, them)) out.push(encode(0x74, 0x72, 0, F_CASTLE));
    }
  }

  // ---------------------------------------------------------------- make / unmake
  /** Udfører trækket. Returnerer false (og fortryder) hvis egen konge står i skak bagefter. */
  make(m) {
    const b = this.board;
    const from = mFrom(m), to = mTo(m), promo = mPromo(m), flags = mFlags(m);
    const pc = b[from];
    const us = this.side;
    let captured = b[to];
    let capSq = to;
    if (flags & F_EP) {
      capSq = us === WHITE ? to - 16 : to + 16;
      captured = b[capSq];
    }
    this.stack.push({ m, captured, castle: this.castle, ep: this.ep, half: this.halfmove, lo: this.hashLo, hi: this.hashHi });
    let lo = this.hashLo, hi = this.hashHi;
    if (captured) {
      b[capSq] = EMPTY;
      lo ^= Z_PIECE_LO[captured * 128 + capSq];
      hi ^= Z_PIECE_HI[captured * 128 + capSq];
    }
    b[from] = EMPTY;
    lo ^= Z_PIECE_LO[pc * 128 + from];
    hi ^= Z_PIECE_HI[pc * 128 + from];
    const placed = promo ? promo | us : pc;
    b[to] = placed;
    lo ^= Z_PIECE_LO[placed * 128 + to];
    hi ^= Z_PIECE_HI[placed * 128 + to];
    if ((pc & 7) === K) this.kings[us ? 1 : 0] = to;
    if (flags & F_CASTLE) {
      const [rf, rt] = to > from ? [from + 3, from + 1] : [from - 4, from - 1];
      const rook = b[rf];
      b[rf] = EMPTY;
      b[rt] = rook;
      lo ^= Z_PIECE_LO[rook * 128 + rf] ^ Z_PIECE_LO[rook * 128 + rt];
      hi ^= Z_PIECE_HI[rook * 128 + rf] ^ Z_PIECE_HI[rook * 128 + rt];
    }
    lo ^= Z_CASTLE_LO[this.castle];
    hi ^= Z_CASTLE_HI[this.castle];
    this.castle &= CASTLE_MASK[from] & CASTLE_MASK[to];
    lo ^= Z_CASTLE_LO[this.castle];
    hi ^= Z_CASTLE_HI[this.castle];
    if (this.ep >= 0) {
      lo ^= Z_EP_LO[this.ep];
      hi ^= Z_EP_HI[this.ep];
    }
    this.ep = flags & F_DOUBLE ? (from + to) >> 1 : -1;
    if (this.ep >= 0) {
      lo ^= Z_EP_LO[this.ep];
      hi ^= Z_EP_HI[this.ep];
    }
    this.halfmove = (pc & 7) === P || captured ? 0 : this.halfmove + 1;
    this.side ^= BLACKBIT;
    lo ^= Z_SIDE_LO;
    hi ^= Z_SIDE_HI;
    this.hashLo = lo;
    this.hashHi = hi;
    this.history.push(lo);
    if (this.attacked(this.kings[us ? 1 : 0], this.side)) {
      this.unmake();
      return false;
    }
    return true;
  }

  unmake() {
    const u = this.stack.pop();
    this.history.pop();
    const b = this.board;
    const { m } = u;
    const from = mFrom(m), to = mTo(m), promo = mPromo(m), flags = mFlags(m);
    this.side ^= BLACKBIT;
    const us = this.side;
    const moved = b[to];
    b[from] = promo ? P | us : moved;
    b[to] = EMPTY;
    if (flags & F_EP) b[us === WHITE ? to - 16 : to + 16] = u.captured;
    else b[to] = u.captured;
    if ((b[from] & 7) === K) this.kings[us ? 1 : 0] = from;
    if (flags & F_CASTLE) {
      const [rf, rt] = to > from ? [from + 3, from + 1] : [from - 4, from - 1];
      b[rf] = b[rt];
      b[rt] = EMPTY;
    }
    this.castle = u.castle;
    this.ep = u.ep;
    this.halfmove = u.half;
    this.hashLo = u.lo;
    this.hashHi = u.hi;
  }

  makeNull() {
    this.stack.push({ m: 0, captured: 0, castle: this.castle, ep: this.ep, half: this.halfmove, lo: this.hashLo, hi: this.hashHi, isNull: true });
    let lo = this.hashLo ^ Z_SIDE_LO, hi = this.hashHi ^ Z_SIDE_HI;
    if (this.ep >= 0) {
      lo ^= Z_EP_LO[this.ep];
      hi ^= Z_EP_HI[this.ep];
    }
    this.ep = -1;
    this.side ^= BLACKBIT;
    this.hashLo = lo;
    this.hashHi = hi;
    this.history.push(lo);
  }

  unmakeNull() {
    const u = this.stack.pop();
    this.history.pop();
    this.side ^= BLACKBIT;
    this.ep = u.ep;
    this.hashLo = u.lo;
    this.hashHi = u.hi;
  }

  /** Lovlige træk som kodede tal. */
  legalMoves() {
    const out = [];
    for (const m of this.generate([])) {
      if (this.make(m)) {
        this.unmake();
        out.push(m);
      }
    }
    return out;
  }

  perft(depth) {
    if (depth === 0) return 1;
    const list = this.generate([]);
    let n = 0;
    for (const m of list) {
      if (!this.make(m)) continue;
      n += depth === 1 ? 1 : this.perft(depth - 1);
      this.unmake();
    }
    return n;
  }

  moveToUci(m) {
    return sq88Name(mFrom(m)) + sq88Name(mTo(m)) + (mPromo(m) ? PIECE_CHAR[mPromo(m)] : '');
  }

  uciToMove(uci) {
    const from = nameToSq88(uci.slice(0, 2));
    const to = nameToSq88(uci.slice(2, 4));
    const promo = uci[4] ? FEN_PIECE[uci[4].toUpperCase()] : 0;
    return this.legalMoves().find((m) => mFrom(m) === from && mTo(m) === to && mPromo(m) === promo) || 0;
  }

  /** Spil en række UCI-træk fra den nuværende stilling. */
  playUci(list) {
    for (const u of list) {
      const m = this.uciToMove(u);
      if (!m || !this.make(m)) throw new Error(`Ulovligt træk: ${u}`);
    }
    this.stack = []; // historikken behøver ikke kunne fortrydes ud over søgeroden
  }

  // ---------------------------------------------------------------- evaluering
  /** Evaluering i centibønder set fra siden i trækket. */
  evaluate() {
    const b = this.board;
    let mg = [0, 0], eg = [0, 0], phase = 0;
    const bishops = [0, 0];
    const pawnFiles = [new Int8Array(8), new Int8Array(8)];
    const material = [0, 0];
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) {
        s += 7;
        continue;
      }
      const pc = b[s];
      if (!pc) continue;
      const c = pc & BLACKBIT ? 1 : 0;
      const type = pc & 7;
      phase += PHASE_W[type];
      if (type === K) {
        mg[c] += PST[c][K][s];
        eg[c] += KING_EG[c][s];
        continue;
      }
      material[c] += VAL[type];
      mg[c] += VAL[type] + PST[c][type][s];
      eg[c] += VAL[type] + (type === P ? 0 : PST[c][type][s] >> 1);
      if (type === B) bishops[c]++;
      if (type === P) pawnFiles[c][s & 7]++;
    }
    // Bønder: fribønder, dobbelt- og isolerede bønder
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) {
        s += 7;
        continue;
      }
      const pc = b[s];
      if ((pc & 7) !== P) continue;
      const c = pc & BLACKBIT ? 1 : 0;
      const f = s & 7;
      const rank = s >> 4;
      const rel = c === 0 ? rank : 7 - rank;
      if (!(f > 0 && pawnFiles[c][f - 1]) && !(f < 7 && pawnFiles[c][f + 1])) {
        mg[c] -= 12;
        eg[c] -= 15;
      }
      if (this.isPassed(s, c)) {
        mg[c] += PASSED_BONUS[rel] >> 1;
        eg[c] += PASSED_BONUS[rel] + 10;
      }
      eg[c] += rel * 4; // bønder skal frem i slutspillet
    }
    for (const c of [0, 1]) {
      for (let f = 0; f < 8; f++) if (pawnFiles[c][f] > 1) {
        mg[c] -= 10 * (pawnFiles[c][f] - 1);
        eg[c] -= 20 * (pawnFiles[c][f] - 1);
      }
      if (bishops[c] >= 2) {
        mg[c] += 30;
        eg[c] += 50;
      }
    }
    // "Mop-up": i vundne slutspil skubbes den svage konge ud mod kanten.
    const diff = material[0] - material[1];
    if (phase <= 6 && Math.abs(diff) >= 300) {
      const strong = diff > 0 ? 0 : 1;
      const weak = 1 - strong;
      const wk = this.kings[weak], sk = this.kings[strong];
      const centerDist = Math.max(3 - (wk & 7), (wk & 7) - 4) + Math.max(3 - (wk >> 4), (wk >> 4) - 4);
      const kingDist = Math.abs((wk & 7) - (sk & 7)) + Math.abs((wk >> 4) - (sk >> 4));
      eg[strong] += 10 * centerDist + 4 * (14 - kingDist);
    }
    const ph = Math.min(phase, 24);
    const score = ((mg[0] - mg[1]) * ph + (eg[0] - eg[1]) * (24 - ph)) / 24;
    return (this.side === WHITE ? score : -score) | 0;
  }

  isPassed(s, c) {
    const b = this.board;
    const enemyPawn = c === 0 ? P | BLACKBIT : P;
    const dir = c === 0 ? 16 : -16;
    const f = s & 7;
    for (let t = s + dir; !(t & 0x88); t += dir) {
      for (const df of [-1, 0, 1]) {
        const ff = f + df;
        if (ff < 0 || ff > 7) continue;
        if (b[(t & 0x70) + ff] === enemyPawn) return false;
      }
    }
    return true;
  }

  isRepetition() {
    const h = this.history;
    const last = h.length - 1;
    const stop = Math.max(0, last - this.halfmove);
    for (let i = last - 2; i >= stop; i -= 2) if (h[i] === this.hashLo) return true;
    return false;
  }

  hasNonPawnMaterial(side) {
    const b = this.board;
    for (let s = 0; s < 128; s++) {
      if (s & 0x88) {
        s += 7;
        continue;
      }
      const pc = b[s];
      if (pc && (pc & BLACKBIT) === side) {
        const t = pc & 7;
        if (t !== P && t !== K) return true;
      }
    }
    return false;
  }

  // ---------------------------------------------------------------- søgning
  scoreMoves(list, ply, ttMove) {
    const b = this.board;
    const scores = new Array(list.length);
    const [k1, k2] = this.killers[ply] || [0, 0];
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      if (m === ttMove) scores[i] = 1e7;
      else if (mFlags(m) & F_CAPTURE) {
        const victim = mFlags(m) & F_EP ? P : b[mTo(m)] & 7;
        scores[i] = 1e6 + VAL[victim] * 10 - (b[mFrom(m)] & 7);
      } else if (mPromo(m)) scores[i] = 9e5 + mPromo(m);
      else if (m === k1) scores[i] = 8e5;
      else if (m === k2) scores[i] = 7e5;
      else scores[i] = this.histTable[b[mFrom(m)] * 128 + mTo(m)];
    }
    return scores;
  }

  static pick(list, scores, i) {
    let best = i;
    for (let j = i + 1; j < list.length; j++) if (scores[j] > scores[best]) best = j;
    if (best !== i) {
      [list[i], list[best]] = [list[best], list[i]];
      [scores[i], scores[best]] = [scores[best], scores[i]];
    }
    return list[i];
  }

  checkTime() {
    if ((++this.nodes & 2047) === 0) {
      if (Date.now() >= this.deadline || (this.maxNodes && this.nodes >= this.maxNodes)) this.stopFlag = true;
    }
  }

  quiesce(alpha, beta, ply) {
    this.checkTime();
    if (this.stopFlag) return 0;
    const stand = this.evaluate();
    if (ply >= MAX_PLY - 1) return stand;
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    const list = this.generate(this.moveBuf[ply], true);
    const scores = this.scoreMoves(list, ply, 0);
    for (let i = 0; i < list.length; i++) {
      const m = GrejsEngine.pick(list, scores, i);
      // Delta-beskæring: et slag, der ikke kan hæve alfa, springes over.
      if (!mPromo(m)) {
        const victim = mFlags(m) & F_EP ? P : this.board[mTo(m)] & 7;
        if (stand + VAL[victim] + 200 < alpha) continue;
      }
      if (!this.make(m)) continue;
      const score = -this.quiesce(-beta, -alpha, ply + 1);
      this.unmake();
      if (this.stopFlag) return 0;
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  search(depth, alpha, beta, ply, allowNull = true) {
    this.pvLen[ply] = ply;
    if (ply > 0 && (this.halfmove >= 100 || this.isRepetition())) return 0;
    const inCheck = this.inCheck();
    if (inCheck) depth++;
    if (depth <= 0) return this.quiesce(alpha, beta, ply);
    this.checkTime();
    if (this.stopFlag) return 0;
    if (ply >= MAX_PLY - 1) return this.evaluate();

    // Mat-afstand-beskæring
    alpha = Math.max(alpha, -MATE + ply);
    beta = Math.min(beta, MATE - ply - 1);
    if (alpha >= beta) return alpha;

    const isPV = beta - alpha > 1;
    const idx = this.hashLo & TT_MASK;
    let ttMove = 0;
    if (this.ttKey[idx] === this.hashHi && this.ttFlag[idx]) {
      ttMove = this.ttMove[idx];
      if (ply > 0 && !isPV && this.ttDepth[idx] >= depth) {
        let s = this.ttScore[idx];
        if (s > MATE_BOUND) s -= ply;
        else if (s < -MATE_BOUND) s += ply;
        const flag = this.ttFlag[idx];
        if (flag === TT_EXACT || (flag === TT_LOWER && s >= beta) || (flag === TT_UPPER && s <= alpha)) return s;
      }
    }

    // Null-træk: kan vi passe og stadig ligge over beta, er stillingen god nok.
    if (allowNull && !isPV && !inCheck && depth >= 3 && ply > 0 && this.hasNonPawnMaterial(this.side) && this.evaluate() >= beta) {
      this.makeNull();
      const score = -this.search(depth - 3, -beta, -beta + 1, ply + 1, false);
      this.unmakeNull();
      if (this.stopFlag) return 0;
      if (score >= beta) return beta;
    }

    const list = this.generate(this.moveBuf[ply]);
    const scores = this.scoreMoves(list, ply, ttMove);
    let best = -INF;
    let bestMove = 0;
    let legal = 0;
    const origAlpha = alpha;
    for (let i = 0; i < list.length; i++) {
      const m = GrejsEngine.pick(list, scores, i);
      if (!this.make(m)) continue;
      legal++;
      const quiet = !(mFlags(m) & F_CAPTURE) && !mPromo(m);
      let score;
      if (legal === 1) score = -this.search(depth - 1, -beta, -alpha, ply + 1);
      else {
        // Sene, stille træk søges først mindre dybt (LMR).
        let red = 0;
        if (depth >= 3 && legal > 3 && quiet && !inCheck && !this.inCheck()) red = legal > 8 ? 2 : 1;
        score = -this.search(depth - 1 - red, -alpha - 1, -alpha, ply + 1);
        if (score > alpha && red) score = -this.search(depth - 1, -alpha - 1, -alpha, ply + 1);
        if (score > alpha && score < beta) score = -this.search(depth - 1, -beta, -alpha, ply + 1);
      }
      this.unmake();
      if (this.stopFlag) return 0;
      if (score > best) {
        best = score;
        bestMove = m;
        if (score > alpha) {
          alpha = score;
          const pv = this.pvTable[ply];
          pv[ply] = m;
          for (let j = ply + 1; j < this.pvLen[ply + 1]; j++) pv[j] = this.pvTable[ply + 1][j];
          this.pvLen[ply] = this.pvLen[ply + 1];
          if (score >= beta) {
            if (quiet) {
              const k = this.killers[ply];
              if (k[0] !== m) {
                k[1] = k[0];
                k[0] = m;
              }
              this.histTable[this.board[mFrom(m)] * 128 + mTo(m)] += depth * depth;
            }
            break;
          }
        }
      }
    }
    if (!legal) return inCheck ? -MATE + ply : 0;

    let stored = best;
    if (stored > MATE_BOUND) stored += ply;
    else if (stored < -MATE_BOUND) stored -= ply;
    this.ttKey[idx] = this.hashHi;
    this.ttMove[idx] = bestMove;
    this.ttScore[idx] = stored;
    this.ttDepth[idx] = depth;
    this.ttFlag[idx] = best >= beta ? TT_LOWER : best > origAlpha ? TT_EXACT : TT_UPPER;
    return best;
  }

  /**
   * Søger fra den nuværende stilling.
   * opts: { depth, movetime, nodes, multipv, exclude: Set<uci>, onInfo(line) }
   * Returnerer { bestmove, lines: [{ move, score: {cp}|{mate}, depth, pv }] } sorteret efter styrke.
   */
  go({ depth = 64, movetime = 1000, nodes = 0, multipv = 1, onInfo = null } = {}) {
    const start = Date.now();
    this.deadline = start + Math.max(10, movetime);
    this.maxNodes = nodes;
    this.nodes = 0;
    this.stopFlag = false;
    for (const k of this.killers) k[0] = k[1] = 0;

    const rootMoves = this.legalMoves();
    if (!rootMoves.length) return { bestmove: null, lines: [] };
    const want = Math.max(1, Math.min(multipv, rootMoves.length));
    let results = rootMoves.map((m) => ({ m, score: -INF, pv: [m], depth: 0 }));
    let done = results.map((r) => ({ ...r, score: 0 }));

    for (let d = 1; d <= Math.min(depth, MAX_PLY - 2); d++) {
      // Søg hvert rodtræk; de `want` bedste med fuldt vindue, så deres værdier er præcise.
      const ordered = results.slice().sort((a, b) => b.score - a.score);
      const next = [];
      for (const r of ordered) {
        if (!this.make(r.m)) continue;
        const sorted = next.map((x) => x.score).sort((a, b) => b - a);
        const floor = sorted.length >= want ? sorted[want - 1] : -INF;
        let score;
        if (floor === -INF) score = -this.search(d - 1, -INF, INF, 1);
        else {
          score = -this.search(d - 1, -floor - 1, -floor, 1);
          if (score > floor && !this.stopFlag) score = -this.search(d - 1, -INF, -floor, 1);
        }
        const pv = [r.m];
        for (let j = 1; j < this.pvLen[1]; j++) pv.push(this.pvTable[1][j]);
        this.unmake();
        if (this.stopFlag) break;
        next.push({ m: r.m, score, pv, depth: d });
      }
      if (this.stopFlag && next.length < ordered.length) {
        // Ufuldstændig iteration: brug kun hvis det bedste træk allerede er forbedret.
        if (next.length && d > 1) {
          const keep = new Set(next.map((x) => x.m));
          const merged = [...next, ...done.filter((x) => !keep.has(x.m))].sort((a, b) => b.score - a.score);
          if (merged[0] && next.some((x) => x.m === merged[0].m)) done = merged;
        }
        break;
      }
      done = next.sort((a, b) => b.score - a.score);
      results = done;
      if (onInfo) {
        done.slice(0, want).forEach((r, i) => onInfo(this.lineInfo(r, i + 1, d, Date.now() - start)));
      }
      if (Math.abs(done[0].score) > MATE_BOUND && d >= 2 && want === 1) break; // fundet mat
      if (Date.now() - start > (this.deadline - start) * 0.55) break; // næste iteration når ikke at blive færdig
    }
    const lines = done.slice(0, want).map((r, i) => this.lineInfo(r, i + 1, r.depth, Date.now() - start));
    return { bestmove: lines[0].move, lines };
  }

  lineInfo(r, multipv, depth, time) {
    const s = r.score;
    const score = Math.abs(s) > MATE_BOUND
      ? { mate: s > 0 ? Math.ceil((MATE - s) / 2) : -Math.ceil((MATE + s) / 2) }
      : { cp: s };
    return { multipv, depth, score, move: this.moveToUci(r.m), pv: r.pv.map((m) => this.moveToUci(m)), nodes: this.nodes, time };
  }
}
