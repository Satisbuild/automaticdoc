// Genbrugelige dele af spilskærmene: spillerbjælke, trækliste, evalueringsbjælke,
// navigationsknapper og slåede brikker.

import { h, mount, clear, fmtClock } from './dom.js';
import { icon } from './icons.js';
import { pieceImg } from '../chess/pieces.js';
import { displaySAN, movePairs } from '../chess/notation.js';
import { VALUE, typeOf, colorOf } from '../chess/chess-core.js';
import { settings } from '../storage.js';
import { CLASSES } from '../analysis/classify.js';

let currentMove = null;

// ------------------------------------------------------------------ slåede brikker

const FULL = { p: 8, n: 2, b: 2, r: 2, q: 1 };
/** Hvilke brikker hver farve har slået, og materialeforskellen. */
export function capturedInfo(board) {
  const count = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  let mat = { w: 0, b: 0 };
  for (const p of board) {
    if (!p) continue;
    const c = colorOf(p);
    const t = typeOf(p);
    if (t !== 'k') {
      count[c][t]++;
      mat[c] += VALUE[t];
    }
  }
  // Forvandlede brikker: tæl dem som "overskud" i stedet for at give negative tal.
  const taken = { w: [], b: [] }; // taken.w = brikker hvid har slået (sorte brikker)
  for (const c of ['w', 'b']) {
    const opp = c === 'w' ? 'b' : 'w';
    for (const t of ['q', 'r', 'b', 'n', 'p']) {
      const n = Math.max(0, FULL[t] - count[opp][t]);
      for (let i = 0; i < n; i++) taken[c].push(t);
    }
  }
  return { taken, diff: mat.w - mat.b };
}

// ------------------------------------------------------------------ spillerbjælke

export class PlayerBar {
  constructor({ avatar, name, rating = null, flag = null }) {
    this.nameEl = h('span', {}, name);
    this.ratingEl = h('span', { class: 'pl-rating' }, rating != null ? `(${rating})` : '');
    this.capsEl = h('div', { class: 'pl-caps' });
    this.thinkEl = h('span', { class: 'pl-thinking hidden' }, h('span', { class: 'dots' }, h('i'), h('i'), h('i')), 'tænker');
    this.clockEl = h('div', { class: 'clock hidden', role: 'timer' });
    this.el = h('div', { class: 'player-bar' }, avatar,
      h('div', { class: 'grow' }, h('div', { class: 'pl-name' }, this.nameEl, this.ratingEl, flag, this.thinkEl), this.capsEl),
      this.clockEl);
  }

  setName(name, rating = null) {
    this.nameEl.textContent = name;
    this.ratingEl.textContent = rating != null ? `(${rating})` : '';
  }

  setThinking(on, text = 'tænker') {
    this.thinkEl.classList.toggle('hidden', !on);
    this.thinkEl.lastChild.textContent = ` ${text}`;
  }

  setCaptured(list, advantage, set) {
    clear(this.capsEl);
    const color = this.color === 'w' ? 'b' : 'w';
    for (const t of list) this.capsEl.append(pieceImg(color === 'w' ? t.toUpperCase() : t, set, ''));
    if (advantage > 0) this.capsEl.append(h('span', { class: 'adv' }, `+${advantage}`));
  }

  setClock(ms, { active = false, white = false, visible = true } = {}) {
    this.clockEl.classList.toggle('hidden', !visible);
    if (!visible) return;
    this.clockEl.textContent = fmtClock(ms);
    this.clockEl.classList.toggle('active', active);
    this.clockEl.classList.toggle('white-clock', white);
    this.clockEl.classList.toggle('low', ms != null && ms < 20000);
  }
}

// ------------------------------------------------------------------ trækliste

/**
 * Trækliste med klik for at gå til et træk.
 * update({ history, startTurn, startNum, current, classes: {ply: cls} })
 */
export class MoveList {
  constructor({ onSelect }) {
    this.onSelect = onSelect;
    this.el = h('div', { class: 'moves', role: 'list', 'aria-label': 'Træk' });
  }

  update({ history, startTurn = 'w', startNum = 1, current = history.length, classes = {} }) {
    clear(this.el);
    const mode = settings.get().notation;
    const rows = movePairs(history, startTurn, startNum);
    let curBtn = null;
    rows.forEach((r, i) => {
      const alt = i % 2 === 1 ? 'row-alt' : '';
      this.el.append(h('div', { class: `mv-num ${alt}` }, `${r.num}.`));
      for (const cell of [r.white, r.black]) {
        if (!cell) {
          this.el.append(h('div', { class: alt }));
          continue;
        }
        const cls = classes[cell.ply];
        const c = cls ? CLASSES[cls] : null;
        const btn = h('button', {
          class: `mv ${alt} ${cell.ply === current ? 'cur' : ''}`, type: 'button', role: 'listitem',
          onclick: () => this.onSelect?.(cell.ply),
        }, displaySAN(cell.san, mode),
        c && cls !== 'good' && cls !== 'excellent' ? h('span', { class: `mv-cls badge-${c.kind}`, title: c.label }, c.sym) : null);
        if (cell.ply === current) curBtn = btn;
        this.el.append(btn);
      }
    });
    if (curBtn) currentMove = curBtn;
    requestAnimationFrame(() => {
      const box = this.el.parentElement;
      if (!box || !curBtn) {
        if (box && current >= history.length) box.scrollTop = box.scrollHeight;
        return;
      }
      const r = curBtn.getBoundingClientRect();
      const b = box.getBoundingClientRect();
      if (r.top < b.top || r.bottom > b.bottom) box.scrollTop += r.top - b.top - b.height / 2;
    });
  }
}

/** Første/forrige/næste/sidste-knapper. go(kind) hvor kind ∈ first|prev|next|last */
export function navButtons(go, extra = []) {
  const b = (ic, kind, label) => h('button', { class: 'icon-btn', type: 'button', 'aria-label': label, title: label, onclick: () => go(kind) }, icon(ic));
  return h('div', { class: 'nav-bar' }, b('first', 'first', 'Første træk'), b('left', 'prev', 'Forrige træk'),
    b('right', 'next', 'Næste træk'), b('last', 'last', 'Sidste træk'), ...extra);
}

/** Piletaster til at bladre i træk (når fokus ikke er i et tekstfelt). */
export function bindNavKeys(go) {
  const onKey = (e) => {
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.target.closest?.('.cb')) return; // brættet bruger selv piletasterne
    const map = { ArrowLeft: 'prev', ArrowRight: 'next', Home: 'first', End: 'last' };
    if (map[e.key]) {
      e.preventDefault();
      go(map[e.key]);
    }
  };
  document.addEventListener('keydown', onKey);
  return () => document.removeEventListener('keydown', onKey);
}

// ------------------------------------------------------------------ evalueringsbjælke

export class EvalBar {
  constructor() {
    this.white = h('div', { class: 'eval-white' });
    this.top = h('span', { class: 'eval-num top' });
    this.bottom = h('span', { class: 'eval-num bottom' });
    this.el = h('div', { class: 'eval-bar', role: 'img', 'aria-label': 'Evaluering' }, this.white, this.top, this.bottom);
    this.set(0, '0.0');
  }

  /** cp: centibønder fra hvid (mat ≈ ±10000) · text: "+1.2" / "M3" */
  set(cp, text, orientation = 'w') {
    const clamp = Math.max(-1000, Math.min(1000, cp));
    const pct = Math.abs(cp) >= 9000 ? (cp > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.004 * clamp)) - 1);
    this.white.style.height = `${pct}%`;
    this.el.classList.toggle('flipped', orientation === 'b');
    const whiteBetter = cp >= 0;
    const label = String(text).replace(/^[+-]/, '');
    // Tallet står i den ende, der fører.
    const whiteEnd = orientation === 'w' ? this.bottom : this.top;
    const blackEnd = orientation === 'w' ? this.top : this.bottom;
    whiteEnd.textContent = whiteBetter ? label : '';
    blackEnd.textContent = whiteBetter ? '' : label;
    whiteEnd.style.color = '#333';
    blackEnd.style.color = '#eee';
    this.el.setAttribute('aria-label', `Evaluering ${text}`);
  }
}

export { mount };
