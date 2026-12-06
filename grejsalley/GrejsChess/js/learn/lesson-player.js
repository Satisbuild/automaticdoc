// Afspiller en lektion trin for trin på et interaktivt bræt.
// Se trintyperne i js/data/lessons.js.

import { h, mount, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { Board } from '../chess/board-ui.js';
import { parseFEN, makeMove, legalMoves, moveToUci, moveFromUci, moveToSAN, moveFromSAN, inCheck, findKing, sqFromName, sqName, Game } from '../chess/chess-core.js';
import { mateIn, moveKeepsMate, bestDefense, isMate } from '../chess/mate-solver.js';
import { displaySAN } from '../chess/notation.js';
import { play, playMove } from '../ui/sound.js';
import { PUZZLES } from '../data/puzzles.js';
import { PuzzleRunner } from '../puzzles/puzzle-runner.js';
import { ENDGAMES } from '../data/endgames.js';
import { EndgameRunner } from './endgame-runner.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const lessonFEN = (fen) => parseFEN(fen, { strict: false });

export class LessonPlayer {
  /** onFinish({ mistakes }) kaldes, når sidste trin er klaret. */
  constructor(host, lesson, { onFinish, onExit }) {
    this.lesson = lesson;
    this.onFinish = onFinish;
    this.onExit = onExit;
    this.i = 0;
    this.mistakes = 0;
    this._token = 0;
    const boardHost = h('div', { class: 'board-host' });
    this.dots = h('div', { class: 'step-dots', 'aria-hidden': 'true' });
    this.body = h('div', { class: 'lesson-body' });
    this.foot = h('div', { class: 'sp-foot' });
    this.panel = h('aside', { class: 'side-panel lesson-panel' },
      h('div', { class: 'sp-head' }, h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Tilbage til lektionerne', title: 'Tilbage', onclick: () => this.onExit?.() }, icon('left')),
        h('div', { class: 'grow' }, h('strong', {}, lesson.title), this.dots)),
      h('div', { class: 'sp-body', style: { padding: '16px' } }, this.body), this.foot);
    mount(host, h('div', { class: 'play-layout' }, h('div', { class: 'board-col' }, boardHost), this.panel));
    this.board = new Board(boardHost, { movable: null, coords: true });
    this.board.opts.onSquareClick = (sq) => this._onClick?.(sq);
    this.renderStep();
  }

  destroy() {
    this._token++;
    this.runner?.stop?.();
    this.board.destroy();
  }

  get step() {
    return this.lesson.steps[this.i];
  }

  _dots() {
    mount(this.dots, this.lesson.steps.map((_, k) => h('i', { class: k < this.i ? 'done' : k === this.i ? 'cur' : '' })));
  }

  _setPos(pos, lastMove = null, animate = true) {
    this.pos = pos;
    const check = pos.board.includes(pos.turn === 'w' ? 'K' : 'k') && inCheck(pos) ? findKing(pos.board, pos.turn) : null;
    this.board.setPosition(pos.board, { lastMove, check, animate });
  }

  _marks(step) {
    const map = {};
    for (const [sq, c] of Object.entries(step.marks || {})) map[sqFromName(sq)] = c;
    this.board.setMarks(map);
    this.board.setArrows((step.arrows || []).map((a) => ({ from: sqFromName(a.slice(0, 2)), to: sqFromName(a.slice(2, 4)), color: 'green' })));
  }

  _msg(kind, title, text = '') {
    this.msg.className = `pz-msg ${kind}`;
    mount(this.msg, icon(kind === 'ok' ? 'check' : kind === 'bad' ? 'x' : 'info', { size: 22 }), h('div', {}, h('b', {}, title), text ? h('div', { class: 'small' }, text) : null));
  }

  _next(label = 'Fortsæt') {
    clear(this.foot);
    this.foot.append(h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: () => this.advance() }, label, icon('right', { size: 18 })));
  }

  _footButtons(list) {
    clear(this.foot);
    const row = h('div', { class: 'action-bar' });
    for (const b of list) row.append(h('button', { class: `btn btn-sm ${b.kind ? `btn-${b.kind}` : ''}`, type: 'button', onclick: b.onClick }, b.icon ? icon(b.icon, { size: 16 }) : null, b.label));
    this.foot.append(row);
  }

  advance() {
    this.runner?.stop?.();
    this.runner = null;
    this.i++;
    if (this.i >= this.lesson.steps.length) {
      this._dots();
      this.onFinish?.({ mistakes: this.mistakes });
      return;
    }
    this.renderStep();
  }

  renderStep() {
    this._token++;
    this._onClick = null;
    const s = this.step;
    this._dots();
    clear(this.body);
    clear(this.foot);
    this.board.setMarks({});
    this.board.setArrows([]);
    this.board.setBadges([]);
    this.board.setMovable(null);
    this.board.opts.getMoves = () => [];
    this.board.opts.onMove = null;
    this.msg = h('div', { class: 'pz-msg' });
    const fn = this[`_${s.t}`];
    if (fn) fn.call(this, s);
    else this.advance();
  }

  // ---------------------------------------------------------------- trintyper
  _text(s) {
    if (s.fen) {
      const pos = lessonFEN(s.fen);
      this.board.setOrientation('w');
      this._setPos(pos, null, false);
    }
    this._marks(s);
    this.body.append(h('p', { class: 'lesson-text' }, s.text));
    this._next();
  }

  _interactive(s, side = null) {
    const pos = lessonFEN(s.fen);
    this.board.setOrientation(side || pos.turn);
    this._setPos(pos, null, false);
    this._marks(s);
    this.body.append(h('p', { class: 'lesson-task' }, icon('pawn', { size: 18 }), ' ', s.text), this.msg);
    return pos;
  }

  _goalOk(s, pos, m, next) {
    const g = s.goal || {};
    const uci = moveToUci(m);
    if (g.moves) return g.moves.includes(uci);
    if (g.mate) return isMate(next);
    if (g.check) return inCheck(next);
    if (g.capture) return !!m.captured;
    if (g.castle) return !!m.castle;
    if (g.promo) return m.promo === g.promo;
    if (g.defend) return !legalMoves(next).some((r) => isMate(makeMove(next, r)));
    return true; // any
  }

  async _move(s) {
    let pos = this._interactive(s);
    const token = this._token;
    if (s.pre) {
      this.board.setMovable(null);
      await wait(600);
      if (token !== this._token) return;
      const pm = moveFromUci(pos, s.pre);
      pos = makeMove(pos, pm);
      this._setPos(pos, pm);
      playMove(pm, '');
    }
    const start = pos;
    let tries = 0;
    this.board.opts.getMoves = (sq) => legalMoves(this.pos).filter((m) => m.from === sq);
    this.board.setOrientation(pos.turn);
    this.board.setMovable(pos.turn);
    this._msg('', 'Din tur', '');
    this.board.opts.onMove = ({ from, to, promo }) => {
      const m = legalMoves(this.pos).find((x) => x.from === from && x.to === to && (x.promo || null) === (promo || null));
      if (!m) return false;
      const next = makeMove(this.pos, m);
      const uci = moveToUci(m);
      if (this._goalOk(s, this.pos, m, next)) {
        this._setPos(next, m);
        playMove(m, isMate(next) ? '#' : inCheck(next) ? '+' : '');
        this.board.setMovable(null);
        this.board.setBadges([{ sq: m.to, text: '✓', kind: 'ok' }]);
        play('correct');
        this._msg('ok', 'Rigtigt!', s.success || '');
        this._next();
        return true;
      }
      tries++;
      this.mistakes++;
      play('wrong');
      this.board.flash(m.to, 'bad');
      const why = s.wrong?.[uci] || s.wrongText || 'Det var ikke det rigtige træk. Prøv igen.';
      this._msg('bad', 'Ikke helt', why);
      if (tries >= 2 && s.goal?.moves) {
        const sol = moveFromUci(start, s.goal.moves[0]);
        if (sol) this._footButtons([{ label: 'Vis løsning', icon: 'eye', onClick: () => this.board.setArrows([{ from: sol.from, to: sol.to, color: 'hint' }]) }]);
      }
      return false;
    };
  }

  _clicks(s) {
    this._interactive(s);
    const targets = s.targets.map(sqFromName);
    const found = new Set();
    this._onClick = (sq) => {
      if (found.size === targets.length) return;
      if (targets.includes(sq)) {
        found.add(sq);
        this.board.flash(sq, 'good');
        const marks = {};
        for (const t of found) marks[t] = 'green';
        this.board.setMarks(marks);
        if (found.size === targets.length) {
          play('correct');
          this._msg('ok', 'Rigtigt!', `Det er ${s.targets.join(', ')}.`);
          this._next();
        }
      } else {
        this.mistakes++;
        play('wrong');
        this.board.flash(sq, 'bad');
        this._msg('bad', `Det er ${sqName(sq)}`, 'Find først bogstavet (linjen), og så tallet (rækken).');
      }
    };
  }

  _collect(s) {
    const pos0 = this._interactive(s);
    const stars = new Set(s.stars.map(sqFromName));
    let moves = 0;
    const draw = () => this.board.setBadges([...stars].map((sq) => ({ sq, text: '★', kind: 'inacc' })));
    const reset = () => {
      stars.clear();
      s.stars.forEach((x) => stars.add(sqFromName(x)));
      moves = 0;
      this._setPos(pos0, null, false);
      draw();
      this._msg('', 'Saml stjernerne', `Højst ${s.limit} træk.`);
    };
    reset();
    this.board.opts.getMoves = (sq) => legalMoves(this.pos).filter((m) => m.from === sq);
    this.board.setMovable('w');
    this.board.opts.onMove = ({ from, to }) => {
      const m = legalMoves(this.pos).find((x) => x.from === from && x.to === to);
      if (!m) return false;
      const next = { ...makeMove(this.pos, m), turn: 'w', ep: null };
      moves++;
      this._setPos(next, m);
      playMove(m, '');
      if (stars.delete(m.to)) play('correct');
      draw();
      if (!stars.size) {
        this.board.setMovable(null);
        this._msg('ok', 'Alle stjerner samlet!', `Du brugte ${moves} træk.`);
        this._next();
      } else if (moves >= s.limit) {
        this.mistakes++;
        this._msg('bad', 'For mange træk', 'Prøv igen – tænk over den korteste vej.');
        setTimeout(reset, 900);
      } else this._msg('', `${stars.size} stjerne${stars.size === 1 ? '' : 'r'} tilbage`, `${s.limit - moves} træk tilbage.`);
      return true;
    };
  }

  _seq(s) {
    let pos = this._interactive(s);
    const start = pos;
    let idx = 0;
    const token = this._token;
    this.board.opts.getMoves = (sq) => legalMoves(this.pos).filter((m) => m.from === sq);
    this.board.setMovable(pos.turn);
    this._msg('', 'Din tur', '');
    this.board.opts.onMove = async ({ from, to, promo }) => {
      const m = legalMoves(this.pos).find((x) => x.from === from && x.to === to && (x.promo || null) === (promo || null));
      if (!m) return false;
      const next = makeMove(this.pos, m);
      const last = idx === s.line.length - 1;
      if (moveToUci(m) !== s.line[idx] && !(last && isMate(next))) {
        this.mistakes++;
        play('wrong');
        this.board.flash(m.to, 'bad');
        const sol = moveFromUci(this.pos, s.line[idx]);
        this._msg('bad', 'Ikke helt', idx === 0 ? 'Tænk på skakker og slag – hvad tvinger modstanderen?' : `Prøv ${displaySAN(moveToSAN(this.pos, sol))}.`);
        return false;
      }
      pos = next;
      this._setPos(next, m);
      playMove(m, inCheck(next) ? '+' : '');
      idx++;
      if (idx >= s.line.length) {
        this.board.setMovable(null);
        play('correct');
        this._msg('ok', 'Rigtigt!', s.success || '');
        this._next();
        return true;
      }
      this._msg('ok', 'Godt!', 'Modstanderen svarer …');
      this.board.setMovable(null);
      await wait(550);
      if (token !== this._token) return true;
      const r = moveFromUci(this.pos, s.line[idx]);
      const after = makeMove(this.pos, r);
      this._setPos(after, r);
      playMove(r, '');
      idx++;
      this.board.setMovable(after.turn);
      this._msg('', 'Din tur igen', '');
      return true;
    };
    void start;
  }

  _mate(s) {
    const pos0 = this._interactive(s);
    const token = this._token;
    let left = s.n;
    this.board.opts.getMoves = (sq) => legalMoves(this.pos).filter((m) => m.from === sq);
    this.board.setMovable(pos0.turn);
    this._msg('', `Mat i ${s.n}`, 'Alle forsvar tæller – modstanderen forsvarer sig bedst muligt.');
    this.board.opts.onMove = async ({ from, to, promo }) => {
      const m = legalMoves(this.pos).find((x) => x.from === from && x.to === to && (x.promo || null) === (promo || null));
      if (!m) return false;
      if (!moveKeepsMate(this.pos, m, left)) {
        this.mistakes++;
        play('wrong');
        this.board.flash(m.to, 'bad');
        this._msg('bad', 'Det sætter ikke mat i tide', 'Prøv et mere forcerende træk.');
        return false;
      }
      const next = makeMove(this.pos, m);
      this._setPos(next, m);
      playMove(m, inCheck(next) ? '+' : '');
      left--;
      if (isMate(next)) {
        this.board.setMovable(null);
        play('correct');
        this._msg('ok', 'Skakmat!', '');
        this._next();
        return true;
      }
      this.board.setMovable(null);
      await wait(550);
      if (token !== this._token) return true;
      const r = bestDefense(next, left);
      const after = makeMove(next, r);
      this._setPos(after, r);
      playMove(r, '');
      this.board.setMovable(after.turn);
      this._msg('', `Mat i ${left}`, 'Fortsæt.');
      return true;
    };
    void mateIn;
  }

  _line(s) {
    const sans = s.opening.split(' ');
    const game = new Game();
    this.board.setOrientation(s.side);
    this._setPos(game.position, null, false);
    this.body.append(h('p', { class: 'lesson-task' }, icon('book', { size: 18 }), ' ', s.text), this.msg);
    const token = this._token;
    let errors = 0;
    const autoplay = async () => {
      while (game.ply < sans.length && game.turn !== s.side) {
        await wait(450);
        if (token !== this._token) return;
        const e = game.move(sans[game.ply]);
        this._setPos(e.pos, e.move);
        playMove(e.move, e.san);
      }
      if (game.ply >= sans.length) {
        this.board.setMovable(null);
        play('correct');
        this._msg('ok', 'Varianten er spillet!', `Du kender nu de første ${Math.ceil(sans.length / 2)} træk.`);
        this._next();
        return;
      }
      this.board.setMovable(s.side);
      this._msg('', 'Din tur', `Træk ${Math.floor(game.ply / 2) + 1}.`);
    };
    this.board.opts.getMoves = (sq) => (game.turn === s.side ? game.legalMoves().filter((m) => m.from === sq) : []);
    this.board.opts.onMove = (mv) => {
      const legal = game.legalMoves().find((x) => x.from === mv.from && x.to === mv.to && (x.promo || null) === (mv.promo || null));
      if (!legal) return false;
      const want = moveFromSAN(game.position, sans[game.ply]);
      if (!want || moveToUci(want) !== moveToUci(legal)) {
        errors++;
        this.mistakes++;
        play('wrong');
        this.board.flash(legal.to, 'bad');
        this._msg('bad', 'Ikke i denne variant', errors >= 2 ? `Her spiller man ${displaySAN(sans[game.ply])}.` : 'Prøv igen – tænk på åbningens idé.');
        if (errors >= 2) this.board.setArrows([{ from: want.from, to: want.to, color: 'hint' }]);
        return false;
      }
      errors = 0;
      this.board.setArrows([]);
      const e = game.move(legal);
      this._setPos(e.pos, e.move);
      playMove(e.move, e.san);
      this.board.setMovable(null);
      autoplay();
      return true;
    };
    autoplay();
  }

  _play(s) {
    const eg = ENDGAMES.find((e) => e.id === s.endgame);
    if (!eg) return this.advance();
    this.body.append(h('p', { class: 'lesson-task' }, icon('target', { size: 18 }), ' ', s.text), this.msg,
      h('ul', { class: 'tips small muted' }, eg.tips.map((t) => h('li', {}, t))));
    const runner = new EndgameRunner(this.board, eg);
    this.runner = runner;
    runner.addEventListener('status', (e) => {
      const d = e.detail;
      if (d.state === 'won') {
        this._msg('ok', 'Klaret!', d.text);
        this._next();
      } else if (d.state === 'lost') {
        this.mistakes++;
        this._msg('bad', 'Ikke denne gang', d.text);
        this._footButtons([{ label: 'Prøv igen', icon: 'undo', kind: 'primary', onClick: () => { clear(this.foot); runner.start(); } },
          { label: 'Spring over', onClick: () => this.advance() }]);
      } else this._msg('', eg.title, `${d.text}${d.left != null ? ` · ${d.left} træk tilbage` : ''}`);
    });
    runner.start();
  }

  _puzzle(s) {
    const list = PUZZLES.filter((p) => p.themes.includes(s.theme)).sort((a, b) => a.rating - b.rating);
    if (!list.length) return this.advance();
    const count = Math.min(s.count || 1, list.length);
    let k = 0;
    this.body.append(h('p', { class: 'lesson-task' }, icon('puzzle', { size: 18 }), ' ', s.text), this.msg);
    const run = () => {
      this.runner?.stop?.();
      const pz = list[(k * 3) % list.length];
      const runner = new PuzzleRunner(this.board, pz);
      this.runner = runner;
      runner.addEventListener('ready', () => this._msg('', `Opgave ${k + 1} af ${count}`, `${runner.side === 'w' ? 'Hvid' : 'Sort'} i trækket.`));
      runner.addEventListener('wrong', () => {
        this.mistakes++;
        this._msg('bad', 'Ikke det træk', 'Prøv igen.');
        this._footButtons([{ label: 'Tip', icon: 'bulb', onClick: () => { const t = runner.hint(); if (t) this._msg('', 'Tip', t); } }]);
      });
      runner.addEventListener('correct', () => this._msg('ok', 'Rigtigt!', 'Bliv ved …'));
      runner.addEventListener('solved', () => {
        k++;
        if (k >= count) {
          this._msg('ok', 'Alle opgaver løst!', '');
          this._next();
        } else {
          this._msg('ok', 'Løst!', '');
          this._footButtons([{ label: 'Næste opgave', kind: 'primary', icon: 'right', onClick: () => { clear(this.foot); run(); } }]);
        }
      });
      runner.start();
    };
    run();
  }

  _quiz(s) {
    const box = h('div', { class: 'quiz' });
    let answered = false;
    s.options.forEach((opt, k) => {
      const btn = h('button', {
        class: 'quiz-opt', type: 'button', onclick: () => {
          if (answered) return;
          if (k === s.answer) {
            answered = true;
            btn.classList.add('right');
            play('correct');
            this._msg('ok', 'Rigtigt!', s.explain || '');
            this._next();
          } else {
            this.mistakes++;
            btn.classList.add('wrong');
            btn.disabled = true;
            play('wrong');
            this._msg('bad', 'Ikke helt', 'Prøv et andet svar.');
          }
        },
      }, opt);
      box.append(btn);
    });
    this.body.append(h('p', { class: 'lesson-task' }, icon('info', { size: 18 }), ' ', s.q), box, this.msg);
  }
}
