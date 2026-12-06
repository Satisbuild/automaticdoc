// Kører én opgave på et Board: viser modstanderens forrige træk, tjekker spillerens træk,
// spiller modstanderens svar og giver tips. Bruges af Opgaver, Puzzle Rush og lektioner.
//
// Hændelser: 'ready', 'correct' {san}, 'wrong' {san}, 'solved' {clean}, 'update'

import { parseFEN, makeMove, moveFromUci, moveToSAN, moveToUci, legalMoves, inCheck, findKing, toFEN } from '../chess/chess-core.js';
import { playMove, play } from '../ui/sound.js';
import { PIECE_NAME_DEF } from '../chess/notation.js';

export const THEME_LABEL = {
  mateIn1: 'Mat i 1', mateIn2: 'Mat i 2', mateIn3: 'Mat i 3', material: 'Vind materiale', defense: 'Forsvar',
  fork: 'Gaffel', hanging: 'Hængende brik', promotion: 'Bondeforvandling', sacrifice: 'Offer', check: 'Skak',
  quiet: 'Stille træk', backRank: 'Baglinjemat', endgame: 'Slutspil', opening: 'Åbning', middlegame: 'Midtspil',
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class PuzzleRunner extends EventTarget {
  constructor(board, puzzle, { animateMs = 450 } = {}) {
    super();
    this.board = board;
    this.pz = puzzle;
    this.animateMs = animateMs;
    this.idx = 0;
    this.mistakes = 0;
    this.hints = 0;
    this.done = false;
    this.busy = false;
    this.pos = parseFEN(puzzle.fen);
    this.side = this.pos.turn;
    this.history = []; // [{ san, uci, by: 'me'|'opp', fen }]
    this._token = 0;
    board.opts.getMoves = (sq) => (this.done || this.busy ? [] : legalMoves(this.pos).filter((m) => m.from === sq));
    board.opts.onMove = (m) => this._onMove(m);
  }

  emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  get isMatePuzzle() {
    return (this.pz.themes || []).some((t) => t.startsWith('mateIn'));
  }

  async start() {
    const token = ++this._token;
    this.board.setOrientation(this.side);
    this.board.setArrows([]);
    this.board.setBadges([]);
    this.board.setMovable(null);
    if (this.pz.pre) {
      const prePos = parseFEN(this.pz.pre.fen);
      this.board.setPosition(prePos.board, { animate: false });
      await wait(500);
      if (token !== this._token) return;
      const m = moveFromUci(prePos, this.pz.pre.move);
      this._show(this.pos, m);
      if (m) playMove(m, moveToSAN(prePos, m));
    } else this._show(this.pos, null, false);
    this.board.setMovable(this.side);
    this.emit('ready');
  }

  _show(pos, lastMove, animate = true) {
    const check = inCheck(pos) ? findKing(pos.board, pos.turn) : null;
    this.board.setPosition(pos.board, { lastMove, check, animate });
  }

  async _onMove({ from, to, promo }) {
    if (this.done || this.busy) return false;
    const m = legalMoves(this.pos).find((x) => x.from === from && x.to === to && (x.promo || null) === (promo || null));
    if (!m) return false;
    const uci = moveToUci(m);
    const expected = this.pz.moves[this.idx];
    const san = moveToSAN(this.pos, m);
    const next = makeMove(this.pos, m);
    const isLast = this.idx === this.pz.moves.length - 1;
    // Ved matopgaver tæller ethvert mat i sidste træk som rigtigt.
    const altMate = isLast && this.isMatePuzzle && inCheck(next) && legalMoves(next).length === 0;
    if (uci !== expected && !altMate) {
      this.mistakes++;
      play('wrong');
      this.board.flash(m.to, 'bad');
      this.emit('wrong', { san, uci });
      return false;
    }
    this.history.push({ san, uci, by: 'me', fen: toFEN(next) });
    this.pos = next;
    this.idx++;
    this._show(next, m);
    playMove(m, san);
    this.board.setArrows([]);
    this.board.setBadges([{ sq: m.to, text: '✓', kind: 'ok' }]);
    if (this.idx >= this.pz.moves.length) {
      this.done = true;
      this.board.setMovable(null);
      play('correct');
      this.emit('solved', { clean: this.mistakes === 0 && this.hints === 0, mistakes: this.mistakes, hints: this.hints });
      return true;
    }
    this.emit('correct', { san });
    // Modstanderens svar
    this.busy = true;
    const token = this._token;
    await wait(this.animateMs);
    if (token !== this._token) return true;
    const reply = moveFromUci(this.pos, this.pz.moves[this.idx]);
    const rsan = moveToSAN(this.pos, reply);
    this.pos = makeMove(this.pos, reply);
    this.history.push({ san: rsan, uci: this.pz.moves[this.idx], by: 'opp', fen: toFEN(this.pos) });
    this.idx++;
    this.board.setBadges([]);
    this._show(this.pos, reply);
    playMove(reply, rsan);
    this.busy = false;
    this.emit('update');
    return true;
  }

  /** Første tip: marker brikken. Andet tip: vis trækket som pil. Returnerer tekst. */
  hint() {
    if (this.done) return null;
    const m = moveFromUci(this.pos, this.pz.moves[this.idx]);
    if (!m) return null;
    this.hints++;
    if (this.hints === 1) {
      this.board.setArrows([{ from: m.from, to: m.from, color: 'hint' }]);
      return `Se på ${PIECE_NAME_DEF[m.piece.toLowerCase()]}.`;
    }
    this.board.setArrows([{ from: m.from, to: m.to, color: 'hint' }]);
    return `Prøv ${moveToSAN(this.pos, m)}.`;
  }

  /** Vis resten af løsningen trin for trin. */
  async showSolution() {
    if (this.done) return;
    this.done = true;
    this.hints += 10;
    this.board.setMovable(null);
    const token = ++this._token;
    while (this.idx < this.pz.moves.length) {
      const m = moveFromUci(this.pos, this.pz.moves[this.idx]);
      const san = moveToSAN(this.pos, m);
      this.pos = makeMove(this.pos, m);
      this.history.push({ san, uci: this.pz.moves[this.idx], by: this.idx % 2 === 0 ? 'me' : 'opp', fen: toFEN(this.pos) });
      this.idx++;
      this._show(this.pos, m);
      playMove(m, san);
      this.emit('update');
      await wait(700);
      if (token !== this._token) return;
    }
    this.emit('solved', { clean: false, shown: true, mistakes: this.mistakes, hints: this.hints });
  }

  stop() {
    this._token++;
    this.done = true;
  }

  /** FEN for den viste stilling (til analyse). */
  get fen() {
    return toFEN(this.pos);
  }
}
