// Slutspilstræning mod motoren: mat, bondeforvandling eller hold remis.
// Hændelser: 'status' { state: 'playing'|'won'|'lost', text }, 'update'

import { Game, inCheck, findKing, legalMoves, typeOf, colorOf, other } from '../chess/chess-core.js';
import { engine } from '../engine/stockfish-manager.js';
import { playMove, play } from '../ui/sound.js';

export class EndgameRunner extends EventTarget {
  constructor(board, eg) {
    super();
    this.board = board;
    this.eg = eg;
    this._token = 0;
    board.opts.getMoves = (sq) => (this.state === 'playing' && this.game.turn === this.eg.side && !this.thinking ? this.game.legalMoves().filter((m) => m.from === sq) : []);
    board.opts.onMove = (m) => this._onMove(m);
  }

  emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  get myMoves() {
    return this.game.history.filter((e) => colorOf(e.move.piece) === this.eg.side).length;
  }

  start() {
    this._token++;
    this.game = new Game(this.eg.fen);
    this.state = 'playing';
    this.thinking = false;
    this.board.setOrientation(this.eg.side);
    this.board.setArrows([]);
    this._render(false);
    this.board.setMovable(this.eg.side);
    this._status();
    engine('play').newGame();
    if (this.game.turn !== this.eg.side) this._engineMove();
  }

  _render(animate = true) {
    const pos = this.game.position;
    this.board.setPosition(pos.board, { lastMove: this.game.lastMove, check: inCheck(pos) ? findKing(pos.board, pos.turn) : null, animate });
  }

  _status(text = null) {
    const left = this.eg.limit - this.myMoves;
    const goal = { mate: `Sæt mat inden for ${this.eg.limit} træk.`, promote: 'Få en ny dronning (uden at det ender remis).', draw: `Hold remis i ${this.eg.limit} træk.` }[this.eg.goal];
    this.emit('status', { state: this.state, text: text || goal, left: Math.max(0, left) });
  }

  _finish(state, text) {
    this.state = state;
    this.board.setMovable(null);
    play(state === 'won' ? 'win' : 'lose');
    this._status(text);
  }

  async _onMove(m) {
    if (this.state !== 'playing' || this.thinking) return false;
    const entry = this.game.move(m);
    if (!entry) return false;
    playMove(entry.move, entry.san);
    this._render();
    if (this._check(true)) return true;
    this._engineMove();
    return true;
  }

  /** Tjek mål efter et træk. Returnerer true, hvis øvelsen er slut. */
  _check(byMe) {
    const g = this.game;
    const side = this.eg.side;
    const res = g.result;
    if (this.eg.goal === 'mate') {
      if (res?.winner === side) return this._finish('won', 'Skakmat – flot klaret!'), true;
      if (res) return this._finish('lost', res.reason === 'stalemate' ? 'Pat! Det blev remis. Husk at give kongen et felt at gå til.' : 'Partiet endte remis.'), true;
      if (byMe && this.myMoves >= this.eg.limit) return this._finish('lost', `Du nåede ikke at sætte mat på ${this.eg.limit} træk. Prøv igen.`), true;
    } else if (this.eg.goal === 'promote') {
      const last = g.history.at(-1);
      if (byMe && last?.move.promo) {
        if (res && !res.winner) return this._finish('lost', 'Du forvandlede – men det blev pat/remis.'), true;
        return this._finish('won', 'Ny dronning! Opgaven er løst.'), true;
      }
      if (res) return this._finish('lost', 'Partiet sluttede, før du fik en dronning.'), true;
      if (byMe && this.myMoves >= this.eg.limit) return this._finish('lost', 'For mange træk. Prøv igen.'), true;
      // Har modstanderen slået bonden, er øvelsen tabt.
      if (!g.position.board.some((p) => p && typeOf(p) === 'p' && colorOf(p) === side)) return this._finish('lost', 'Bonden er tabt. Prøv igen.'), true;
    } else if (this.eg.goal === 'draw') {
      if (res && !res.winner) return this._finish('won', 'Remis – godt forsvaret!'), true;
      if (res) return this._finish('lost', 'Du blev sat mat.'), true;
      const opp = other(side);
      const oppQueen = g.position.board.findIndex((p) => p && typeOf(p) === 'q' && colorOf(p) === opp);
      if (!byMe && oppQueen >= 0 && g.turn === side && !legalMoves(g.position).some((x) => x.to === oppQueen)) {
        return this._finish('lost', 'Modstanderen fik en dronning. Prøv igen – bliv foran bonden.'), true;
      }
      if (byMe && this.myMoves >= this.eg.limit) return this._finish('won', `Du holdt stillingen i ${this.eg.limit} træk – remis!`), true;
    }
    this._status();
    return false;
  }

  async _engineMove() {
    const token = this._token;
    this.thinking = true;
    this.emit('status', { state: 'playing', text: 'Motoren tænker …', left: this.eg.limit - this.myMoves });
    try {
      const g = this.game;
      const res = await engine('play').analyse(g.startFen, { moves: g.history.map((e) => e.uci), depth: 18, movetime: 700, multipv: 1 });
      if (token !== this._token || this.state !== 'playing') return;
      await new Promise((r) => setTimeout(r, 250));
      const entry = res.bestmove ? g.move(res.bestmove) : null;
      if (!entry) {
        // Motoren fandt intet træk (fx mat/pat) – tjek status.
        this.thinking = false;
        this._check(false);
        return;
      }
      playMove(entry.move, entry.san);
      this._render();
      this.thinking = false;
      this._check(false);
    } catch (err) {
      this.thinking = false;
      this._status(`Motorfejl: ${err.message}`);
    }
  }

  stop() {
    this._token++;
    this.state = 'stopped';
    engine('play').stop();
  }
}
