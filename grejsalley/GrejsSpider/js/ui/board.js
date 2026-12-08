// GrejsSpider – spillebordet: tegning, animation og input.
//
// Bordet ændrer ALDRIG kortdata selv. Det viser en tilstand (render) og melder
// spillerens hensigter tilbage via callbacks (onMove / onDeal), som går gennem
// spilmotoren. Animationer er rene CSS-overgange mellem to tegnede tilstande,
// så den logiske tilstand altid er den, der står på skærmen bagefter.

import { h } from './dom.js';
import { SUITS, RANK_LABELS, cardName, cardText } from '../deck.js';
import { COLUMNS, isMovableFrom, movableBase, canPlaceOn, topCard } from '../rules.js';

const DRAG_THRESHOLD = 6;

export class Board {
  /**
   * @param {HTMLElement} scroller  rullbar beholder, som bordet fylder
   * @param {object} cb { onMove(from,index,to) → {ok,reason}, onDeal() → {ok,reason}, onInvalid(reason), getSettings() }
   */
  constructor(scroller, cb) {
    this.scroller = scroller;
    this.cb = cb;
    this.state = null;
    this.cardEls = new Map();
    this.sel = null; // { col, index }
    this.drag = null;
    this.focusCol = 0;
    this.zTimers = [];
    this.hintTimer = null;
    this.geom = null;

    this.el = h('div.table', { role: 'application', 'aria-roledescription': 'kortbord', 'aria-label': 'Spillebord' });
    this.slotLayer = h('div.slot-layer');
    this.cardLayer = h('div.card-layer');
    this.colHits = [];
    for (let c = 0; c < COLUMNS; c++) {
      const b = h('button.col-hit', { type: 'button', dataset: { col: c }, tabindex: c === 0 ? 0 : -1 });
      b.addEventListener('focus', () => (this.focusCol = c));
      this.colHits.push(b);
      this.slotLayer.append(h('div.slot.col-slot', { dataset: { col: c } }));
    }
    this.stockSlot = h('div.slot.stock-slot');
    this.stockHit = h('button.stock-hit', { type: 'button' });
    this.foundSlots = Array.from({ length: 8 }, (_, i) => h('div.slot.found-slot', { dataset: { i } }));
    this.slotLayer.append(this.stockSlot, ...this.foundSlots);
    this.el.append(this.slotLayer, ...this.colHits, this.stockHit, this.cardLayer);
    scroller.append(this.el);

    this.stockHit.addEventListener('click', () => this.deal());
    this.el.addEventListener('pointerdown', (e) => this.onDown(e));
    this.el.addEventListener('pointermove', (e) => this.onMovePtr(e));
    this.el.addEventListener('pointerup', (e) => this.onUp(e));
    this.el.addEventListener('pointercancel', () => this.cancelDrag());
    this.el.addEventListener('dblclick', (e) => this.onDbl(e));
    this.el.addEventListener('keydown', (e) => this.onKey(e));
    this.el.addEventListener('contextmenu', (e) => {
      if (e.target.closest('.card')) e.preventDefault();
    });

    this.ro = new ResizeObserver(() => {
      if (this.state) this.render(this.state, { animate: false });
    });
    this.ro.observe(scroller);
  }

  destroy() {
    this.ro.disconnect();
    this.zTimers.forEach(clearTimeout);
    clearTimeout(this.hintTimer);
    this.el.remove();
  }

  get motion() {
    return !document.documentElement.classList.contains('no-motion');
  }

  // ---------------------------------------------------------------- geometri
  computeGeometry(state) {
    const W = this.scroller.clientWidth;
    const H = this.scroller.clientHeight;
    const pad = Math.max(6, Math.min(18, W * 0.014));
    const gap = Math.max(3, Math.min(14, W * 0.009));
    const cw = Math.max(30, Math.min(118, Math.floor((W - pad * 2 - gap * (COLUMNS - 1)) / COLUMNS)));
    const small = cw < 54;
    // Smalle, høje skærme (mobil på højkant): lidt højere kort udnytter pladsen bedre.
    const ch = Math.round(cw * (small && H > W ? 1.5 : 1.4));
    const used = cw * COLUMNS + gap * (COLUMNS - 1);
    const left = Math.max(pad, (W - used) / 2);
    const large = document.documentElement.dataset.cards === 'large';
    // Små kort får automatisk større hjørnetal, så de kan læses på mobil.
    const fs = large || small ? Math.max(11.5, Math.min(30, cw * 0.36)) : Math.max(10, Math.min(22, cw * 0.24));
    const upMin = Math.ceil(fs * 1.18 + cw * 0.06 + 2);
    const upPref = Math.max(upMin, Math.round(ch * 0.25));
    const downPref = Math.max(4, Math.round(ch * 0.1));
    const downMin = Math.max(3, Math.round(ch * 0.045));
    const topY = pad;
    const tabY = pad + ch + Math.max(10, gap * 1.6);
    const avail = Math.max(ch, H - tabY - pad);

    const offsets = state.columns.map((col) => {
      const nDown = col.filter((c) => !c.up).length;
      const nUp = Math.max(0, col.length - nDown - 1);
      let up = upPref;
      let down = downPref;
      const need = nDown * down + nUp * up + ch;
      if (need > avail && nDown + nUp > 0) {
        const extra = avail - ch;
        const f = Math.max(0, extra / (nDown * down + nUp * up));
        up = Math.max(upMin, up * f);
        down = Math.max(downMin, down * f);
        // Er der stadig for lidt plads, presses de lukkede kort mest.
        if (nDown * down + nUp * up + ch > avail && nDown) {
          down = Math.max(downMin, (extra - nUp * up) / nDown);
        }
      }
      return { up, down };
    });
    let bottom = tabY + ch;
    state.columns.forEach((col, c) => {
      const o = offsets[c];
      let y = tabY;
      for (let i = 0; i < col.length - 1; i++) y += col[i].up ? o.up : o.down;
      if (col.length) bottom = Math.max(bottom, y + ch);
    });
    return { W, H, pad, gap, cw, ch, left, fs, topY, tabY, offsets, height: Math.max(H, bottom + pad), small };
  }

  colX(c) {
    return this.geom.left + c * (this.geom.cw + this.geom.gap);
  }

  /** Hvor ligger hvert kort? Map id → { x, y, z, up, card } */
  positions(state) {
    const g = this.geom;
    const pos = new Map();
    // bunken: 5 små stakke (én pr. uddeling), den næste øverst til højre
    const pileStep = Math.min((g.cw + g.gap) * 0.22, g.cw * 0.25);
    state.stock.forEach((card, i) => {
      const p = Math.floor(i / COLUMNS);
      pos.set(card.id, { x: this.colX(0) + p * pileStep, y: g.topY, z: 1 + i, up: false, card, zone: 'stock' });
    });
    state.completed.forEach((set, j) => {
      set.forEach((card, k) => {
        pos.set(card.id, { x: this.colX(2 + j), y: g.topY, z: 200 + j * 20 + (13 - k), up: true, card, zone: 'found' });
      });
    });
    state.columns.forEach((col, c) => {
      const o = g.offsets[c];
      let y = g.tabY;
      col.forEach((card, i) => {
        pos.set(card.id, { x: this.colX(c), y, z: 10 + i, up: card.up, card, zone: 'col', col: c, index: i });
        y += card.up ? o.up : o.down;
      });
    });
    return pos;
  }

  // ---------------------------------------------------------------- tegning
  cardEl(card) {
    let el = this.cardEls.get(card.id);
    const key = card.suit + card.rank;
    if (!el) {
      el = h('div.card', { dataset: { id: card.id } });
      el._new = true;
      el.append(h('div.card-in', h('div.face.front'), h('div.face.back')));
      this.cardLayer.append(el);
      this.cardEls.set(card.id, el);
    }
    if (el.dataset.key !== key) {
      el.dataset.key = key;
      const s = SUITS[card.suit];
      const r = RANK_LABELS[card.rank - 1];
      const front = el.querySelector('.front');
      front.className = `face front ${s.color}${card.rank > 10 ? ' court' : ''}`;
      front.innerHTML =
        `<span class="ci"><b>${r}</b><i>${s.symbol}</i></span>` +
        (card.rank > 10 ? `<span class="cc court-c"><b>${r}</b><i>${s.symbol}</i></span>` : `<span class="cc">${s.symbol}</span>`) +
        `<span class="ci br"><b>${r}</b><i>${s.symbol}</i></span>`;
    }
    return el;
  }

  /** Fjerner alle kort (ved nyt spil, så id'er kan genbruges). */
  reset() {
    this.cardLayer.textContent = '';
    this.cardEls.clear();
    this.sel = null;
    this.clearHint();
  }

  /**
   * Tegner tilstanden. opts.animate: brug overgange. opts.stagger: forsinkelse
   * pr. flyttet kort i ms (uddeling / færdig sekvens). opts.fromStock: start
   * alle kort fra bunken (nyt spil).
   */
  render(state, opts = {}) {
    this.state = state;
    const animate = opts.animate !== false && this.motion;
    this.geom = this.computeGeometry(state);
    const g = this.geom;
    this.el.style.height = `${g.height}px`;
    this.el.style.setProperty('--cw', `${g.cw}px`);
    this.el.style.setProperty('--ch', `${g.ch}px`);
    this.el.style.setProperty('--fs', `${g.fs}px`);
    this.el.classList.toggle('small', g.small);

    // pladsholdere
    const setBox = (el, x, y, w = g.cw, hh = g.ch) => {
      el.style.transform = `translate(${x}px, ${y}px)`;
      el.style.width = `${w}px`;
      el.style.height = `${hh}px`;
    };
    this.slotLayer.querySelectorAll('.col-slot').forEach((el, c) => setBox(el, this.colX(c), g.tabY));
    const stockW = g.cw + Math.min((g.cw + g.gap) * 0.22, g.cw * 0.25) * 4;
    setBox(this.stockSlot, this.colX(0), g.topY);
    setBox(this.stockHit, this.colX(0), g.topY, stockW);
    this.stockBox = { x: this.colX(0), y: g.topY, w: stockW, h: g.ch };
    this.foundSlots.forEach((el, j) => {
      setBox(el, this.colX(2 + j), g.topY);
      el.classList.toggle('filled', j < state.completed.length);
    });
    this.colHits.forEach((b, c) => {
      setBox(b, this.colX(c) - g.gap / 2, g.tabY, g.cw + g.gap, Math.max(g.ch, g.height - g.tabY - g.pad));
      b.setAttribute('aria-label', this.describeColumn(state, c));
    });
    const left = Math.ceil(state.stock.length / COLUMNS);
    this.stockSlot.classList.toggle('empty', !state.stock.length);
    this.stockHit.disabled = !state.stock.length;
    this.stockHit.setAttribute(
      'aria-label',
      state.stock.length ? `Del nye kort ud – ${left} ${left === 1 ? 'uddeling' : 'uddelinger'} tilbage` : 'Bunken er tom'
    );
    this.stockHit.title = state.stock.length ? `Del kort ud (${left} tilbage)` : 'Bunken er tom';

    const pos = this.positions(state);
    const live = new Set(pos.keys());
    for (const [id, el] of [...this.cardEls]) {
      if (!live.has(id)) {
        el.remove();
        this.cardEls.delete(id);
      }
    }

    if (opts.fromStock && animate) {
      // Læg alle kort i bunken først, så de deles ud med animation.
      for (const [, p] of pos) {
        const el = this.cardEl(p.card);
        el._new = false;
        el.classList.add('no-trans', 'down');
        el.style.transform = `translate(${this.colX(0)}px, ${g.topY}px)`;
        el.style.zIndex = 1;
      }
      void this.el.offsetWidth;
    }

    this.zTimers.forEach(clearTimeout);
    this.zTimers = [];
    const staggerIds = opts.staggerIds ? new Map(opts.staggerIds.map((id, i) => [id, i])) : null;
    let maxDelay = 0;
    const instantEls = [];
    for (const [id, p] of pos) {
      const el = this.cardEl(p.card);
      const prev = el.style.transform;
      const next = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      const moved = prev !== next;
      const instant = !animate || el._new;
      el._new = false;
      el.classList.remove('dragging');
      el.classList.toggle('no-trans', instant);
      if (instant) instantEls.push(el);
      let delay = 0;
      if (!instant && opts.fromStock) delay = (p.col != null ? p.index * COLUMNS + p.col : 0) * 14;
      else if (!instant && staggerIds && staggerIds.has(id)) delay = staggerIds.get(id) * (opts.stagger || 40);
      el.style.setProperty('--d', `${delay}ms`);
      maxDelay = Math.max(maxDelay, delay);
      el.style.transform = next;
      el.classList.toggle('down', !p.up);
      // Kort i bevægelse flyver over de andre, indtil de er landet.
      el.style.zIndex = !instant && moved ? 1000 + p.z : p.z;
      el.dataset.zone = p.zone;
      el.dataset.col = p.col ?? '';
      el.dataset.index = p.index ?? '';
    }
    if (animate) {
      const t = setTimeout(() => {
        for (const [id, p] of pos) {
          const el = this.cardEls.get(id);
          if (el) el.style.zIndex = p.z;
        }
      }, maxDelay + 360);
      this.zTimers.push(t);
    }
    if (instantEls.length) {
      void this.el.offsetWidth;
      for (const el of instantEls) el.classList.remove('no-trans');
    }
    this.paintSelection();
    return maxDelay + (animate ? 320 : 0);
  }

  describeColumn(state, c) {
    const col = state.columns[c];
    if (!col.length) return `Kolonne ${c + 1}: tom`;
    const down = col.filter((x) => !x.up).length;
    const up = col.filter((x) => x.up).map(cardText).join(', ');
    const sel = this.sel && this.sel.col === c ? ' – valgt' : '';
    return `Kolonne ${c + 1}: ${down ? `${down} skjulte, ` : ''}åbne: ${up}${sel}`;
  }

  // ---------------------------------------------------------------- valg og tips
  paintSelection() {
    for (const el of this.cardLayer.querySelectorAll('.card.selected')) el.classList.remove('selected');
    if (!this.sel || !this.state) return;
    const col = this.state.columns[this.sel.col];
    if (!col || !isMovableFrom(col, this.sel.index)) {
      this.sel = null;
      return;
    }
    for (let i = this.sel.index; i < col.length; i++) this.cardEls.get(col[i].id)?.classList.add('selected');
  }

  select(col, index) {
    this.sel = col == null ? null : { col, index };
    this.clearHint();
    this.paintSelection();
    if (this.state && col != null) this.colHits[col].setAttribute('aria-label', this.describeColumn(this.state, col));
  }

  clearHint() {
    clearTimeout(this.hintTimer);
    this.el.querySelectorAll('.hint-src, .hint-dst').forEach((el) => el.classList.remove('hint-src', 'hint-dst'));
  }

  showHint(hint) {
    this.clearHint();
    this.select(null);
    if (!hint || !this.state) return;
    if (hint.kind === 'deal') {
      this.stockSlot.classList.add('hint-dst');
      this.state.stock.slice(-COLUMNS).forEach((c) => this.cardEls.get(c.id)?.classList.add('hint-src'));
    } else if (hint.kind === 'move') {
      const { from, index, to } = hint.move;
      const src = this.state.columns[from];
      for (let i = index; i < src.length; i++) this.cardEls.get(src[i].id)?.classList.add('hint-src');
      const dst = this.state.columns[to];
      if (dst.length) this.cardEls.get(topCard(dst).id)?.classList.add('hint-dst');
      else this.slotLayer.querySelectorAll('.col-slot')[to].classList.add('hint-dst');
    }
    this.hintTimer = setTimeout(() => this.clearHint(), 3200);
  }

  // ---------------------------------------------------------------- handlinger
  tryMove(from, index, to) {
    const res = this.cb.onMove(from, index, to);
    if (!res.ok) {
      this.cb.onInvalid(res.reason, { from, index });
      this.shake(from, index);
    }
    return res;
  }

  deal() {
    this.select(null);
    const res = this.cb.onDeal();
    if (res && !res.ok) this.cb.onInvalid(res.reason);
  }

  shake(col, index) {
    if (!this.state || col == null) return;
    const cards = this.state.columns[col].slice(Math.max(0, index));
    for (const c of cards) {
      const el = this.cardEls.get(c.id);
      if (!el) continue;
      el.classList.remove('shake');
      void el.offsetWidth;
      el.classList.add('shake');
      setTimeout(() => el.classList.remove('shake'), 400);
    }
  }

  /** Bedste destination for et kort (samme kulør > anden kulør > tom kolonne). */
  bestTarget(from, index) {
    const st = this.state;
    const card = st.columns[from][index];
    let best = -1;
    let bestScore = -1;
    for (let t = 0; t < COLUMNS; t++) {
      if (t === from || !canPlaceOn(card, st.columns[t])) continue;
      const dst = st.columns[t];
      let s = dst.length ? (topCard(dst).suit === card.suit ? 3 : 2) : index === 0 ? 0 : 1;
      if (s > bestScore) {
        bestScore = s;
        best = t;
      }
    }
    return bestScore > 0 ? best : -1;
  }

  autoMove(col, index) {
    const t = this.bestTarget(col, index);
    if (t < 0) {
      this.cb.onInvalid('Der er ingen ledig plads til det kort lige nu.');
      this.shake(col, index);
      return false;
    }
    this.select(null);
    this.tryMove(col, index, t);
    return true;
  }

  // ---------------------------------------------------------------- pointer
  hitAt(e) {
    const cardEl = e.target.closest && e.target.closest('.card');
    if (cardEl && cardEl.dataset.zone === 'col') {
      return { zone: 'col', col: +cardEl.dataset.col, index: +cardEl.dataset.index };
    }
    if (cardEl && cardEl.dataset.zone === 'stock') return { zone: 'stock' };
    if (cardEl && cardEl.dataset.zone === 'found') return null;
    const g = this.geom;
    const rect = this.el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sb = this.stockBox;
    if (sb && x >= sb.x && x <= sb.x + sb.w && y >= sb.y && y <= sb.y + sb.h) return { zone: 'stock' };
    const c = this.colFromX(x);
    if (c >= 0 && y >= g.tabY - 4) return { zone: 'col', col: c, index: -1 };
    return null;
  }

  localX(clientX) {
    return clientX - this.el.getBoundingClientRect().left;
  }

  colFromX(x) {
    const g = this.geom;
    if (!g) return -1;
    const c = Math.floor((x - g.left + g.gap / 2) / (g.cw + g.gap));
    return c >= 0 && c < COLUMNS ? c : -1;
  }

  onDown(e) {
    if (!this.state || this.state.won) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const hit = this.hitAt(e);
    if (!hit || hit.zone !== 'col' || hit.index < 0) {
      this.drag = { hit, x: e.clientX, y: e.clientY, active: false, canDrag: false };
      return;
    }
    const col = this.state.columns[hit.col];
    const canDrag = isMovableFrom(col, hit.index);
    this.drag = { hit, x: e.clientX, y: e.clientY, active: false, canDrag, pointerId: e.pointerId };
    if (canDrag) e.preventDefault();
  }

  onMovePtr(e) {
    const d = this.drag;
    if (!d || !d.canDrag) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.active) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      d.active = true;
      this.clearHint();
      try {
        this.el.setPointerCapture(d.pointerId);
      } catch {
        /* ignorer */
      }
      const col = this.state.columns[d.hit.col];
      d.items = col.slice(d.hit.index).map((c, i) => {
        const el = this.cardEls.get(c.id);
        const m = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(el.style.transform) || [0, 0, 0];
        el.classList.add('dragging');
        el.style.setProperty('--d', '0ms');
        el.style.zIndex = 3000 + i;
        return { el, x: +m[1], y: +m[2] };
      });
      this.el.classList.add('is-dragging');
    }
    for (const it of d.items) it.el.style.transform = `translate(${it.x + dx}px, ${it.y + dy}px)`;
    // Fremhæv mulig destination
    const target = this.dropTarget(d, dx);
    this.colHits.forEach((b, i) => b.classList.toggle('drop-ok', i === target.col && target.ok));
  }

  dropTarget(d, dx) {
    const g = this.geom;
    const centerX = d.items[0].x + dx + g.cw / 2;
    const c = this.colFromX(centerX);
    if (c < 0 || c === d.hit.col) return { col: -1, ok: false };
    const card = this.state.columns[d.hit.col][d.hit.index];
    return { col: c, ok: canPlaceOn(card, this.state.columns[c]) };
  }

  onUp(e) {
    const d = this.drag;
    this.drag = null;
    this.colHits.forEach((b) => b.classList.remove('drop-ok'));
    this.el.classList.remove('is-dragging');
    if (!d) return;
    if (d.active) {
      const target = this.dropTarget(d, e.clientX - d.x);
      this.select(null);
      if (target.col >= 0) {
        const res = this.cb.onMove(d.hit.col, d.hit.index, target.col);
        if (!res.ok) {
          this.render(this.state);
          this.cb.onInvalid(res.reason);
        }
      } else {
        this.render(this.state); // tilbage på plads
      }
      return;
    }
    // Ellers et klik/tryk
    if (d.hit && d.hit.zone === 'stock') {
      if (this.state.stock.length) this.deal();
      return;
    }
    if (d.hit) this.tap(d.hit);
    else this.select(null);
  }

  cancelDrag() {
    if (this.drag && this.drag.active && this.state) this.render(this.state);
    this.drag = null;
    this.el.classList.remove('is-dragging');
  }

  onDbl(e) {
    const hit = this.hitAt(e);
    if (!hit || hit.zone !== 'col' || hit.index < 0 || !this.state) return;
    const col = this.state.columns[hit.col];
    // Dobbeltklik flytter kortet (og evt. rækken ovenpå) til den bedste ledige plads.
    if (isMovableFrom(col, hit.index)) this.autoMove(hit.col, hit.index);
  }

  tap(hit) {
    const st = this.state;
    const col = st.columns[hit.col];
    const idx = hit.index;
    const settings = this.cb.getSettings();
    if (this.sel) {
      const sel = this.sel;
      if (sel.col === hit.col) {
        if (idx >= 0 && idx !== sel.index && isMovableFrom(col, idx)) this.select(hit.col, idx);
        else this.select(null);
        return;
      }
      const card = st.columns[sel.col][sel.index];
      if (canPlaceOn(card, col)) {
        this.select(null);
        this.tryMove(sel.col, sel.index, hit.col);
        return;
      }
      // Ikke en lovlig destination: vælg i stedet det trykkede kort, hvis det kan flyttes.
      if (idx >= 0 && isMovableFrom(col, idx)) {
        this.select(hit.col, idx);
        return;
      }
      this.cb.onInvalid('Kortet skal lægges på et kort, der er præcis én højere – eller i en tom kolonne.');
      this.shake(sel.col, sel.index);
      return;
    }
    if (idx < 0) return; // tom plads uden valg
    if (!col[idx].up) {
      this.cb.onInvalid('Kortet vender nedad. Det vendes, når kortene ovenpå er flyttet.');
      return;
    }
    if (!isMovableFrom(col, idx)) {
      this.cb.onInvalid('Kun en faldende række i samme kulør kan flyttes samlet.');
      this.shake(hit.col, idx);
      return;
    }
    if (settings.tapToMove) this.autoMove(hit.col, idx);
    else this.select(hit.col, idx);
  }

  // ---------------------------------------------------------------- tastatur
  focusColumn(c) {
    const i = (c + COLUMNS) % COLUMNS;
    this.colHits.forEach((b, j) => (b.tabIndex = j === i ? 0 : -1));
    this.colHits[i].focus();
    this.focusCol = i;
  }

  onKey(e) {
    if (!this.state) return;
    const onCol = e.target.classList && e.target.classList.contains('col-hit');
    if (!onCol) return;
    const c = +e.target.dataset.col;
    const col = this.state.columns[c];
    switch (e.key) {
      case 'ArrowRight':
        e.preventDefault();
        this.focusColumn(c + 1);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        this.focusColumn(c - 1);
        break;
      case 'ArrowUp':
      case 'ArrowDown': {
        if (!this.sel || this.sel.col !== c) return;
        e.preventDefault();
        const base = movableBase(col);
        const next = this.sel.index + (e.key === 'ArrowUp' ? -1 : 1);
        if (next >= base && next < col.length) this.select(c, next);
        this.cb.onAnnounce?.(`${col.length - this.sel.index} kort valgt fra ${cardName(col[this.sel.index])}`);
        break;
      }
      case 'Enter':
      case ' ': {
        e.preventDefault();
        if (this.sel) {
          this.tap({ zone: 'col', col: c, index: -1 });
        } else {
          const base = movableBase(col);
          if (base < 0) {
            this.cb.onInvalid(col.length ? 'Ingen kort kan flyttes fra denne kolonne.' : 'Kolonnen er tom.');
            return;
          }
          this.select(c, base);
          this.cb.onAnnounce?.(
            `${col.length - base} kort valgt fra ${cardName(col[base])}. Vælg en kolonne med piletasterne og tryk Enter. Pil op/ned ændrer antal.`
          );
        }
        break;
      }
      case 'Escape':
        if (this.sel) {
          e.preventDefault();
          e.stopPropagation();
          this.select(null);
        }
        break;
      default:
        break;
    }
  }
}
