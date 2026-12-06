// Skakbrættet (DOM). Kender ikke reglerne selv – det får lovlige træk via getMoves()
// og melder træk tilbage via onMove(). Controlleren kalder derefter setPosition().
//
// Input: klik-på-brik/klik-på-felt, træk-og-slip (mus og touch), tastatur (piletaster +
// Enter), højreklik-træk for pile og cirkler. Bondeforvandling vælges i en lille menu.

import { h, s, clear, prefersReducedMotion } from '../ui/dom.js';
import { applyPieceSet, pieceURL, boardTheme } from './pieces.js';
import { sqName, fileOf, rankOf, colorOf, typeOf } from './chess-core.js';
import { PIECE_NAME } from './notation.js';
import { settings as store } from '../storage.js';

const ARROW_COLORS = { green: '#15781b', red: '#c0392b', blue: '#2563eb', orange: '#e8890c', engine: '#4a9fdc', hint: '#1f8f52' };

export class Board {
  constructor(container, opts = {}) {
    this.opts = {
      orientation: 'w',
      movable: null, // 'w' | 'b' | 'both' | null
      getMoves: () => [],
      onMove: null,
      onSquareClick: null,
      coords: true,
      showLegal: true,
      showLast: true,
      animate: true,
      autoQueen: false,
      ...opts,
    };
    this.orientation = this.opts.orientation;
    this.board = Array(64).fill('');
    this.pieces = new Map(); // sq -> { el, piece }
    this.selected = null;
    this.targets = [];
    this.lastMove = null;
    this.check = null;
    this.marks = new Map(); // sq -> klasse
    this.badges = new Map(); // sq -> { text, kind }
    this.userArrows = [];
    this.arrows = []; // programmatiske pile
    this.cursor = null;
    this.drag = null;
    this.promo = null;

    this.squaresEl = h('div', { class: 'cb-squares' });
    this.squareEls = [];
    for (let i = 0; i < 64; i++) {
      const el = h('div', { class: 'cb-sq' });
      this.squareEls.push(el);
      this.squaresEl.append(el);
    }
    this.piecesEl = h('div', { class: 'cb-pieces' });
    this.arrowsEl = s('svg', { class: 'cb-arrows', viewBox: '0 0 8 8', 'aria-hidden': 'true' });
    this.badgesEl = h('div', { class: 'cb-badges', 'aria-hidden': 'true' });
    this.live = h('div', { class: 'sr-only', 'aria-live': 'polite' });
    this.el = h('div', {
      class: 'cb', tabindex: 0, role: 'application',
      'aria-label': 'Skakbræt. Brug piletasterne til at flytte markøren og Enter til at vælge og flytte.',
    }, this.squaresEl, this.piecesEl, this.arrowsEl, this.badgesEl, this.live);
    container.append(this.el);

    this.applySettings(store.get());
    this._bind();
    this.renderSquares();
  }

  // ---------------------------------------------------------------- udseende
  applySettings(st) {
    this.opts.coords = st.coords;
    this.opts.showLegal = st.showLegal;
    this.opts.showLast = st.showLast;
    this.opts.animate = st.animations && !prefersReducedMotion();
    this.opts.autoQueen = st.autoQueen;
    const theme = boardTheme(st.boardTheme);
    this.el.style.setProperty('--sq-light', theme.light);
    this.el.style.setProperty('--sq-dark', theme.dark);
    this.el.dataset.theme = theme.id;
    applyPieceSet(this.el, st.pieceSet);
    this.pieceSet = st.pieceSet;
    this.renderSquares();
  }

  setOrientation(color) {
    if (color === this.orientation) return;
    this.orientation = color;
    this.renderSquares();
    for (const [sq, p] of this.pieces) this._place(p.el, sq);
    this.renderArrows();
    this.renderBadges();
  }

  flip() {
    this.setOrientation(this.orientation === 'w' ? 'b' : 'w');
  }

  setMovable(color) {
    this.opts.movable = color;
    if (!color) this.deselect();
    this.renderSquares();
  }

  // ---------------------------------------------------------------- koordinater
  /** Felt -> (kolonne, række) på skærmen (0..7, 0 = øverst). */
  cell(sq) {
    return this.orientation === 'w' ? { col: fileOf(sq), row: 7 - rankOf(sq) } : { col: 7 - fileOf(sq), row: rankOf(sq) };
  }
  sqAt(col, row) {
    if (col < 0 || col > 7 || row < 0 || row > 7) return -1;
    return this.orientation === 'w' ? (7 - row) * 8 + col : row * 8 + (7 - col);
  }
  sqFromPoint(x, y) {
    const r = this.el.getBoundingClientRect();
    const col = Math.floor(((x - r.left) / r.width) * 8);
    const row = Math.floor(((y - r.top) / r.height) * 8);
    return this.sqAt(col, row);
  }

  // ---------------------------------------------------------------- tegning
  renderSquares() {
    const legal = this.opts.showLegal ? this.targets : [];
    for (let i = 0; i < 64; i++) {
      const col = i % 8;
      const row = Math.floor(i / 8);
      const sq = this.sqAt(col, row);
      const el = this.squareEls[i];
      const light = (fileOf(sq) + rankOf(sq)) % 2 === 1;
      const tgt = legal.find((m) => m.to === sq);
      const cls = ['cb-sq', light ? 'light' : 'dark'];
      if (this.opts.showLast && this.lastMove && (sq === this.lastMove.from || sq === this.lastMove.to)) cls.push('last');
      if (sq === this.selected) cls.push('sel');
      if (tgt) cls.push(this.board[sq] || tgt.ep ? 'cap' : 'dot');
      if (sq === this.check) cls.push('check');
      if (sq === this.cursor) cls.push('cursor');
      if (this.drag?.over === sq && tgt) cls.push('hover');
      const mark = this.marks.get(sq);
      if (mark) cls.push(`mark-${mark}`);
      el.className = cls.join(' ');
      el.dataset.sq = sq;
      clear(el);
      if (this.opts.coords) {
        if (row === 7) el.append(h('span', { class: 'cb-coord file' }, 'abcdefgh'[fileOf(sq)]));
        if (col === 0) el.append(h('span', { class: 'cb-coord rank' }, String(rankOf(sq) + 1)));
      }
    }
  }

  _place(el, sq) {
    const { col, row } = this.cell(sq);
    el.style.transform = `translate(${col * 100}%, ${row * 100}%)`;
  }

  _pieceEl(piece) {
    const el = h('div', { class: `cb-piece ${colorOf(piece)}${piece.toUpperCase()}` });
    el.style.backgroundImage = `var(--p-${colorOf(piece)}${piece.toUpperCase()})`;
    return el;
  }

  /**
   * Viser en stilling. opts: { lastMove: {from,to}|null, check: sq|null, animate: bool }
   * Brikker, der er flyttet, glider; slåede brikker toner ud.
   */
  setPosition(board, { lastMove = null, check = null, animate = true } = {}) {
    const anim = animate && this.opts.animate;
    const old = this.pieces;
    const next = new Map();
    const vanished = [];
    for (const [sq, p] of old) {
      if (board[sq] === p.piece) {
        // Står brikken stadig her (fx et afvist træk-og-slip), sættes den tilbage på feltet.
        if (p.el.classList.contains('dropped') || p.el.classList.contains('dragging')) {
          p.el.classList.remove('dropped', 'dragging');
          p.el.style.left = p.el.style.top = '';
          p.el.classList.toggle('anim', anim);
          if (anim) setTimeout(() => p.el.classList.remove('anim'), 260);
        }
        this._place(p.el, sq);
        next.set(sq, p);
      } else vanished.push({ sq, ...p });
    }
    const missing = [];
    board.forEach((piece, sq) => {
      if (piece && !next.has(sq)) missing.push({ sq, piece });
    });
    for (const m of missing) {
      // Genbrug den nærmeste forsvundne brik af samme slags -> den glider hen.
      let bestI = -1;
      let bestD = 99;
      vanished.forEach((v, i) => {
        if (v.piece !== m.piece) return;
        const d = Math.abs(fileOf(v.sq) - fileOf(m.sq)) + Math.abs(rankOf(v.sq) - rankOf(m.sq));
        if (d < bestD) {
          bestD = d;
          bestI = i;
        }
      });
      if (bestI >= 0) {
        const v = vanished.splice(bestI, 1)[0];
        v.el.classList.toggle('anim', anim && !v.el.classList.contains('dropped'));
        v.el.classList.remove('dropped', 'dragging');
        v.el.style.left = v.el.style.top = '';
        this._place(v.el, m.sq);
        next.set(m.sq, { el: v.el, piece: m.piece });
        if (anim) setTimeout(() => v.el.classList.remove('anim'), 260);
      } else {
        const el = this._pieceEl(m.piece);
        this._place(el, m.sq);
        if (anim && old.size) el.classList.add('appear');
        this.piecesEl.append(el);
        next.set(m.sq, { el, piece: m.piece });
      }
    }
    for (const v of vanished) {
      if (anim) {
        v.el.classList.add('fade');
        setTimeout(() => v.el.remove(), 220);
      } else v.el.remove();
    }
    this.pieces = next;
    this.board = board.slice();
    this.lastMove = lastMove;
    this.check = check;
    if (this.selected !== null && !this._ownPiece(this.selected)) this.deselect(false);
    else if (this.selected !== null) this.targets = this.opts.getMoves(this.selected) || [];
    this.renderSquares();
  }

  // ---------------------------------------------------------------- markeringer, pile, mærker
  setMarks(map = {}) {
    this.marks = new Map(Object.entries(map).map(([k, v]) => [Number(k), v]));
    this.renderSquares();
  }

  setArrows(list = []) {
    this.arrows = list;
    this.renderArrows();
  }

  clearUserArrows() {
    if (!this.userArrows.length) return;
    this.userArrows = [];
    this.renderArrows();
  }

  renderArrows() {
    clear(this.arrowsEl);
    const defs = s('defs');
    const used = new Set();
    const all = [...this.arrows, ...this.userArrows];
    for (const a of all) {
      const color = ARROW_COLORS[a.color] || a.color || ARROW_COLORS.green;
      const opacity = a.opacity ?? (a.user ? 0.8 : 0.75);
      const A = this.cell(a.from);
      const x1 = A.col + 0.5;
      const y1 = A.row + 0.5;
      if (a.to == null || a.to === a.from) {
        this.arrowsEl.append(s('circle', { cx: x1, cy: y1, r: 0.46, fill: 'none', stroke: color, 'stroke-width': 0.07, opacity }));
        continue;
      }
      const id = `ah-${color.replace(/[^a-z0-9]/gi, '')}`;
      if (!used.has(id)) {
        used.add(id);
        defs.append(s('marker', { id, markerWidth: 4, markerHeight: 4, refX: 2.05, refY: 2, orient: 'auto', markerUnits: 'strokeWidth' },
          s('path', { d: 'M0,0 L4,2 L0,4 Z', fill: color })));
      }
      const B = this.cell(a.to);
      const x2 = B.col + 0.5;
      const y2 = B.row + 0.5;
      const len = Math.hypot(x2 - x1, y2 - y1);
      const w = a.width ?? 0.17;
      const shorten = 0.38 + w;
      const ex = x2 - ((x2 - x1) / len) * shorten;
      const ey = y2 - ((y2 - y1) / len) * shorten;
      this.arrowsEl.append(s('line', {
        x1: x1 + ((x2 - x1) / len) * 0.15, y1: y1 + ((y2 - y1) / len) * 0.15, x2: ex, y2: ey,
        stroke: color, 'stroke-width': w, 'stroke-linecap': 'round', opacity, 'marker-end': `url(#${id})`,
      }));
    }
    this.arrowsEl.prepend(defs);
  }

  /** Lille mærke i hjørnet af et felt (fx ?? ved en fejl i partigennemgangen). */
  setBadges(list = []) {
    this.badges = new Map(list.map((b) => [b.sq, b]));
    this.renderBadges();
  }

  renderBadges() {
    clear(this.badgesEl);
    for (const [sq, b] of this.badges) {
      const { col, row } = this.cell(sq);
      this.badgesEl.append(h('span', {
        class: `cb-badge badge-${b.kind}`,
        style: { left: `${(col + 1) * 12.5}%`, top: `${row * 12.5}%` },
      }, b.text));
    }
  }

  /** Kort rød/grøn blink på et felt (fx forkert træk i en opgave). */
  flash(sq, kind = 'bad') {
    const i = this.squareEls.findIndex((el) => Number(el.dataset.sq) === sq);
    if (i < 0) return;
    const el = this.squareEls[i];
    el.classList.remove('flash-good', 'flash-bad');
    void el.offsetWidth;
    el.classList.add(`flash-${kind}`);
    setTimeout(() => el.classList.remove(`flash-${kind}`), 700);
  }

  // ---------------------------------------------------------------- valg og træk
  _ownPiece(sq) {
    const p = this.board[sq];
    if (!p || !this.opts.movable) return false;
    return this.opts.movable === 'both' || colorOf(p) === this.opts.movable;
  }

  select(sq) {
    this.selected = sq;
    this.targets = this.opts.getMoves(sq) || [];
    this.renderSquares();
  }

  deselect(render = true) {
    this.selected = null;
    this.targets = [];
    if (render) this.renderSquares();
  }

  async _tryMove(from, to, viaDrag = false) {
    const options = (this.opts.getMoves(from) || []).filter((m) => m.to === to);
    if (!options.length) return false;
    if (viaDrag) {
      const p = this.pieces.get(from);
      if (p) {
        p.el.classList.add('dropped');
        p.el.classList.remove('dragging');
        p.el.style.left = p.el.style.top = '';
        this._place(p.el, to);
      }
    }
    let promo = null;
    if (options[0].promo) {
      promo = this.opts.autoQueen ? 'q' : await this.askPromotion(to, colorOf(this.board[from]));
      if (!promo) {
        this.deselect();
        this.setPosition(this.board, { lastMove: this.lastMove, check: this.check, animate: true });
        return false;
      }
    }
    this.deselect(false);
    const ok = await this.opts.onMove?.({ from, to, promo });
    if (ok === false) {
      // Ulovligt eller afvist – vis den gamle stilling igen.
      this.setPosition(this.board, { lastMove: this.lastMove, check: this.check, animate: true });
    }
    this.renderSquares();
    return ok !== false;
  }

  /** Viser forvandlingsmenuen på målfeltet. Returnerer 'q'|'r'|'b'|'n' eller null. */
  askPromotion(to, color) {
    return new Promise((resolve) => {
      this.promo?.cancel();
      const { col, row } = this.cell(to);
      const down = row === 0;
      const box = h('div', { class: 'cb-promo', style: { left: `${col * 12.5}%`, top: down ? '0' : 'auto', bottom: down ? 'auto' : '0' } });
      const close = (v) => {
        box.remove();
        cover.remove();
        this.promo = null;
        resolve(v);
      };
      const cover = h('div', { class: 'cb-promo-cover', onpointerdown: (e) => { e.stopPropagation(); close(null); } });
      const order = down ? ['q', 'n', 'r', 'b'] : ['b', 'r', 'n', 'q'];
      for (const t of order) {
        const btn = h('button', {
          class: 'cb-promo-btn', type: 'button', 'aria-label': `Forvandl til ${PIECE_NAME[t]}`, title: PIECE_NAME[t],
          onpointerdown: (e) => e.stopPropagation(),
          onclick: () => close(t),
        });
        btn.style.backgroundImage = `url("${pieceURL(this.pieceSet, color, t)}")`;
        box.append(btn);
      }
      this.el.append(cover, box);
      this.promo = { cancel: () => close(null) };
      box.querySelector('button')?.focus();
    });
  }

  // ---------------------------------------------------------------- input
  _bind() {
    const el = this.el;
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => this._down(e));
    el.addEventListener('pointermove', (e) => this._move(e));
    el.addEventListener('pointerup', (e) => this._up(e));
    el.addEventListener('pointercancel', () => this._cancelDrag());
    el.addEventListener('keydown', (e) => this._key(e));
    el.addEventListener('blur', () => {
      this.cursor = null;
      this.renderSquares();
    });
  }

  _down(e) {
    if (this.promo) return;
    const sq = this.sqFromPoint(e.clientX, e.clientY);
    if (sq < 0) return;
    if (e.button === 2) {
      this.drawStart = sq;
      return;
    }
    if (e.button !== 0) return;
    this.clearUserArrows();
    this.opts.onSquareClick?.(sq);
    // Klik på et mål for den valgte brik = træk.
    if (this.selected !== null && this.selected !== sq && this.targets.some((m) => m.to === sq)) {
      this._tryMove(this.selected, sq);
      return;
    }
    if (this._ownPiece(sq)) {
      const wasSelected = this.selected === sq;
      this.select(sq);
      const p = this.pieces.get(sq);
      if (p && this.targets.length) {
        e.preventDefault();
        this.el.setPointerCapture?.(e.pointerId);
        this.drag = { from: sq, el: p.el, id: e.pointerId, x: e.clientX, y: e.clientY, active: false, wasSelected, over: null };
      }
      return;
    }
    this.deselect();
  }

  _move(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    if (!d.active) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return;
      d.active = true;
      d.el.classList.add('dragging');
    }
    const r = this.el.getBoundingClientRect();
    const size = r.width / 8;
    d.el.style.transform = 'none';
    d.el.style.left = `${e.clientX - r.left - size / 2}px`;
    d.el.style.top = `${e.clientY - r.top - size / 2}px`;
    const over = this.sqFromPoint(e.clientX, e.clientY);
    if (over !== d.over) {
      d.over = over;
      this.renderSquares();
    }
  }

  _up(e) {
    if (e.button === 2 && this.drawStart != null) {
      const to = this.sqFromPoint(e.clientX, e.clientY);
      const from = this.drawStart;
      this.drawStart = null;
      if (to < 0) return;
      const color = e.shiftKey ? 'red' : e.altKey ? 'blue' : e.ctrlKey ? 'orange' : 'green';
      const i = this.userArrows.findIndex((a) => a.from === from && a.to === to);
      if (i >= 0) this.userArrows.splice(i, 1);
      else this.userArrows.push({ from, to, color, user: true });
      this.renderArrows();
      return;
    }
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    if (!d.active) {
      if (d.wasSelected) this.deselect(); // klik igen på den valgte brik fravælger den
      return;
    }
    const to = this.sqFromPoint(e.clientX, e.clientY);
    if (to >= 0 && to !== d.from && this.targets.some((m) => m.to === to)) {
      this._tryMove(d.from, to, true);
      return;
    }
    this._cancelDrag(d);
  }

  _cancelDrag(d = this.drag) {
    this.drag = null;
    if (!d) return;
    d.el.classList.remove('dragging');
    d.el.style.left = d.el.style.top = '';
    this._place(d.el, d.from);
    this.renderSquares();
  }

  _key(e) {
    const keys = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
    if (keys[e.key]) {
      e.preventDefault();
      if (this.cursor == null) this.cursor = this.selected ?? this.sqAt(4, this.orientation === 'w' ? 6 : 1);
      const { col, row } = this.cell(this.cursor);
      const [dx, dy] = keys[e.key];
      const n = this.sqAt(Math.max(0, Math.min(7, col + dx)), Math.max(0, Math.min(7, row + dy)));
      this.cursor = n;
      this.renderSquares();
      const p = this.board[n];
      this.live.textContent = `${sqName(n)}${p ? `: ${colorOf(p) === 'w' ? 'hvid' : 'sort'} ${PIECE_NAME[typeOf(p)]}` : ''}`;
      return;
    }
    if ((e.key === 'Enter' || e.key === ' ') && this.cursor != null) {
      e.preventDefault();
      const sq = this.cursor;
      if (this.selected !== null && this.targets.some((m) => m.to === sq)) this._tryMove(this.selected, sq);
      else if (this._ownPiece(sq)) {
        this.select(sq);
        this.live.textContent = `${sqName(sq)} valgt – ${this.targets.length} mulige træk.`;
      } else this.deselect();
      return;
    }
    if (e.key === 'Escape') {
      this.promo?.cancel();
      this.deselect();
    }
  }

  destroy() {
    this.promo?.cancel();
    this.el.remove();
  }
}
