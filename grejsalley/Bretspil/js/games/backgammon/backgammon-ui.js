// GrejsBackgammon – brugerflade. Brættet tegnes fra spillerens egen side,
// så dit hjemmebræt altid ligger nederst til højre.

import { h, s, clear, add } from '../../shared/dom.js';
import { createDie, rollDie, setDie } from '../../shared/dice.js';
import { WHITE, BLACK, COLOR_NAMES, colorOfPlayer } from './backgammon-rules.js';

const W = 960;
const H = 640;
const R = 27; // brikradius
const TOP = 20;
const BOTTOM = 620;
const POINT_LEN = 250;
const BAR_X = 380;
const TRAY_X = 820;

const colX = (col) => (col < 6 ? 20 + col * 60 : 440 + (col - 6) * 60);

/** Placering af et point set fra beskuerens side. */
function slot(point, flip) {
  const v = flip ? 25 - point : point;
  if (v <= 12) return { col: 12 - v, top: false, label: v };
  return { col: v - 13, top: true, label: v };
}

function stackY(top, k, n) {
  const step = n > 1 ? Math.min(2 * R, (POINT_LEN - 2 * R) / (n - 1)) : 0;
  return top ? TOP + R + k * step : BOTTOM - R - k * step;
}

function checker(cx, cy, color, cls = '') {
  const fill = color === WHITE ? 'url(#bg-white)' : 'url(#bg-black)';
  return s('g', { class: `bg-checker ${cls}` },
    s('circle', { cx: cx + 1.5, cy: cy + 2.5, r: R, fill: 'rgba(0,0,0,.35)' }),
    s('circle', { cx, cy, r: R, fill, stroke: color === WHITE ? '#bdb29b' : '#050505', 'stroke-width': 2 }),
    s('circle', { cx, cy, r: R - 8, fill: 'none', stroke: color === WHITE ? 'rgba(150,130,100,.45)' : 'rgba(255,255,255,.14)', 'stroke-width': 2 }));
}

export function createUI(root, api) {
  let pub = null;
  let selected = null;
  let myColor = -1;
  let flip = false;

  const svgEl = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'bg-svg', role: 'img', 'aria-label': 'Backgammon-bræt' });
  svgEl.append(s('defs', {},
    s('radialGradient', { id: 'bg-white', cx: '35%', cy: '30%', r: '80%' },
      s('stop', { offset: '0%', 'stop-color': '#ffffff' }), s('stop', { offset: '100%', 'stop-color': '#ddd3bf' })),
    s('radialGradient', { id: 'bg-black', cx: '35%', cy: '30%', r: '80%' },
      s('stop', { offset: '0%', 'stop-color': '#5a5a60' }), s('stop', { offset: '100%', 'stop-color': '#151517' }))));
  const layer = s('g');
  svgEl.append(layer);

  const diceRow = h('div', { class: 'dice-row' });
  const dieEls = [0, 1, 2, 3].map(() => createDie({ size: 52 }));
  diceRow.append(...dieEls);
  const btnRoll = h('button', { class: 'btn btn-gold btn-lg', type: 'button', onclick: () => api.act({ type: 'roll' }) }, 'Slå med terningerne');
  const btnUndo = h('button', { class: 'btn', type: 'button', onclick: () => { selected = null; api.act({ type: 'undo' }); } }, 'Fortryd');
  const btnEnd = h('button', { class: 'btn btn-gold', type: 'button', onclick: () => { selected = null; api.act({ type: 'endTurn' }); } }, 'Afslut tur');
  const btnNext = h('button', { class: 'btn btn-gold btn-lg', type: 'button', onclick: () => api.act({ type: 'nextGame' }) }, 'Næste spil');
  const hint = h('p', { class: 'action-hint' });
  const info = h('div', { class: 'bg-info' });

  root.append(
    h('div', { class: 'board-wrap board-wrap--wide' }, svgEl),
    h('div', { class: 'action-panel' }, info, diceRow, btnRoll, h('div', { class: 'btn-row' }, btnUndo, btnEnd), btnNext, hint));

  const myTurn = () => pub && myColor === pub.turn;
  const canMove = () => myTurn() && pub.phase === 'move';
  const sources = () => (canMove() ? new Set(pub.legal.map((m) => m.from)) : new Set());
  const targetsFrom = (from) => (canMove() ? pub.legal.filter((m) => m.from === from).map((m) => m.to) : []);

  function clickSource(from) {
    if (!canMove()) return;
    if (selected !== null && targetsFrom(selected).includes(from)) {
      move(selected, from);
      return;
    }
    if (sources().has(from)) {
      selected = selected === from ? null : from;
      draw();
    } else if (selected !== null) {
      selected = null;
      draw();
    }
  }

  function move(from, to) {
    selected = null;
    api.act({ type: 'move', from, to });
  }

  function draw() {
    clear(layer);
    const src = sources();
    if (selected !== null && !src.has(selected)) selected = null;
    if (selected === null && src.size === 1) selected = [...src][0];
    const targets = new Set(selected !== null ? targetsFrom(selected) : []);

    // Ramme og filt
    layer.append(s('rect', { x: 0, y: 0, width: W, height: H, rx: 18, class: 'bg-frame' }));
    layer.append(s('rect', { x: 20, y: TOP, width: 360, height: BOTTOM - TOP, class: 'bg-felt' }));
    layer.append(s('rect', { x: 440, y: TOP, width: 360, height: BOTTOM - TOP, class: 'bg-felt' }));
    layer.append(s('rect', { x: BAR_X, y: TOP, width: 60, height: BOTTOM - TOP, class: 'bg-bar' }));
    layer.append(s('rect', { x: TRAY_X, y: TOP, width: 120, height: BOTTOM - TOP, rx: 8, class: 'bg-tray' }));

    for (let p = 1; p <= 24; p++) {
      const { col, top, label } = slot(p, flip);
      const x0 = colX(col);
      const base = top ? TOP : BOTTOM;
      const tip = top ? TOP + POINT_LEN : BOTTOM - POINT_LEN;
      const isTarget = targets.has(p);
      const isSource = src.has(p);
      layer.append(s('polygon', {
        points: `${x0 + 2},${base} ${x0 + 58},${base} ${x0 + 30},${tip}`,
        class: `bg-point ${(col + (top ? 1 : 0)) % 2 ? 'a' : 'b'}${isTarget ? ' target' : ''}`,
      }));
      layer.append(s('text', { x: x0 + 30, y: top ? TOP - 5 : BOTTOM + 15, class: 'bg-label', 'text-anchor': 'middle', text: String(label) }));

      const n = Math.abs(pub.points[p]);
      const color = pub.points[p] > 0 ? WHITE : BLACK;
      const shown = Math.min(n, 6);
      for (let k = 0; k < shown; k++) {
        const isTopChecker = k === shown - 1;
        const cls = `${isTopChecker && isSource ? 'movable' : ''} ${isTopChecker && selected === p ? 'selected' : ''}`;
        layer.append(checker(x0 + 30, stackY(top, k, shown), color, cls));
      }
      if (n > 6) {
        layer.append(s('text', { x: x0 + 30, y: stackY(top, shown - 1, shown) + 7, class: `bg-count ${color === WHITE ? 'on-white' : ''}`, 'text-anchor': 'middle', text: String(n) }));
      }
      if (isTarget) {
        layer.append(s('circle', { cx: x0 + 30, cy: stackY(top, Math.min(n, 5), Math.max(shown, Math.min(n + 1, 6))), r: R - 4, class: 'bg-ghost' }));
      }
      // Usynligt klikområde over hele pointet
      const hit = s('rect', { x: x0, y: top ? TOP : BOTTOM - POINT_LEN, width: 60, height: POINT_LEN, class: 'bg-hit' });
      hit.addEventListener('click', () => clickSource(p));
      layer.append(hit);
    }

    // Baren: dine egne brikker nederst, modstanderens øverst.
    const viewer = myColor >= 0 ? myColor : WHITE;
    for (const c of [WHITE, BLACK]) {
      const n = pub.bar[c];
      const mine = c === viewer;
      for (let k = 0; k < Math.min(n, 4); k++) {
        const cy = mine ? 380 + k * 44 : 260 - k * 44;
        const cls = mine && src.has('bar') && k === 0 ? `movable${selected === 'bar' ? ' selected' : ''}` : '';
        layer.append(checker(BAR_X + 30, cy, c, cls));
      }
      if (n > 4) layer.append(s('text', { x: BAR_X + 30, y: mine ? 560 : 100, class: 'bg-count light', 'text-anchor': 'middle', text: `${n}` }));
    }
    const barHit = s('rect', { x: BAR_X, y: TOP, width: 60, height: BOTTOM - TOP, class: 'bg-hit' });
    barHit.addEventListener('click', () => clickSource('bar'));
    layer.append(barHit);

    // Bakke med afbårne brikker
    for (const c of [WHITE, BLACK]) {
      const mine = c === viewer;
      for (let k = 0; k < pub.off[c]; k++) {
        const y = mine ? BOTTOM - 14 - k * 16 : TOP + 4 + k * 16;
        layer.append(s('rect', { x: TRAY_X + 16, y, width: 88, height: 12, rx: 4, class: `bg-slab ${c === WHITE ? 'white' : 'black'}` }));
      }
    }
    if (targets.has('off')) {
      layer.append(s('rect', { x: TRAY_X + 4, y: H / 2 + 4, width: 112, height: BOTTOM - H / 2 - 8, rx: 8, class: 'bg-tray-target' }));
      layer.append(s('text', { x: TRAY_X + 60, y: H / 2 + 40, class: 'bg-label strong', 'text-anchor': 'middle', text: 'Tag af' }));
    }
    const trayHit = s('rect', { x: TRAY_X, y: TOP, width: 120, height: BOTTOM - TOP, class: 'bg-hit' });
    trayHit.addEventListener('click', () => {
      if (selected !== null && targets.has('off')) move(selected, 'off');
    });
    layer.append(trayHit);
  }

  function pips(c) {
    let total = pub.bar[c] * 25;
    for (let p = 1; p <= 24; p++) {
      const n = c === WHITE ? Math.max(0, pub.points[p]) : Math.max(0, -pub.points[p]);
      total += n * (c === WHITE ? p : 25 - p);
    }
    return total;
  }

  function renderPanel(events) {
    clear(info);
    const nameOfColor = (c) => api.nameOf(pub.players[c]);
    add(info, 
      h('div', { class: 'bg-score' },
        h('span', {}, h('i', { class: 'bg-dot white' }), `${nameOfColor(WHITE)} ${pub.score[WHITE]}`),
        h('span', { class: 'muted' }, `Kamp til ${pub.matchLength}`),
        h('span', {}, `${pub.score[BLACK]} ${nameOfColor(BLACK)}`, h('i', { class: 'bg-dot black' }))),
      h('div', { class: 'bg-pips muted' }, `Pip: hvid ${pips(WHITE)} · sort ${pips(BLACK)} · Spil ${pub.gameNo}`),
      myColor >= 0 ? h('div', { class: 'seat-badge' }, h('i', { class: `bg-dot ${myColor === WHITE ? 'white' : 'black'}` }), `Du spiller ${COLOR_NAMES[myColor].toLowerCase()}`) : null,
    );

    // Terninger
    const rolled = pub.rolled || [];
    const doubles = rolled.length === 2 && rolled[0] === rolled[1];
    const values = doubles ? [rolled[0], rolled[0], rolled[0], rolled[0]] : rolled;
    const remaining = (pub.dice || []).slice();
    const usedFlags = values.map((v) => {
      const i = remaining.indexOf(v);
      if (i >= 0) {
        remaining.splice(i, 1);
        return false;
      }
      return true;
    });
    if (doubles) usedFlags.reverse(); // vis brugte terninger sidst
    const rollEvent = events.find((e) => e.kind === 'roll' || e.kind === 'newgame');
    dieEls.forEach((el, i) => {
      el.hidden = i >= Math.max(2, values.length);
      if (i < values.length) {
        if (rollEvent) rollDie(el, values[i], { used: usedFlags[i] });
        else setDie(el, values[i], { used: usedFlags[i] });
      } else setDie(el, null);
    });
    if (rollEvent) api.sound('dice');

    const over = pub.phase === 'gameOver';
    btnRoll.hidden = !(myTurn() && pub.phase === 'roll');
    btnUndo.hidden = !(canMove() && pub.history.length);
    btnEnd.hidden = !canMove();
    btnEnd.disabled = pub.legal.length > 0;
    btnNext.hidden = !(over && pub.matchWinner === null);

    if (over) {
      const r = pub.gameResult;
      const kind = r.kind === 'enkelt' ? '' : ` (${r.kind})`;
      hint.textContent = `${nameOfColor(r.winner)} vandt spillet og får ${r.points} point${kind}.`;
    } else if (!myTurn()) {
      hint.textContent = `${pub.message || ''} Venter på ${nameOfColor(pub.turn)}.`.trim();
    } else if (pub.phase === 'roll') {
      hint.textContent = `${pub.message || ''} Din tur – slå med terningerne.`.trim();
    } else if (pub.legal.length) {
      hint.textContent = selected !== null ? 'Vælg et af de markerede felter.' : 'Vælg en brik, der kan flyttes (lyser).';
    } else {
      hint.textContent = pub.history.length ? 'Ikke flere træk. Afslut turen – eller fortryd.' : 'Ingen lovlige træk.';
    }
  }

  return {
    update({ pub: p, events }) {
      const prevTurn = pub?.turn;
      pub = p;
      myColor = colorOfPlayer(pub, api.myId);
      flip = myColor === BLACK;
      if (prevTurn !== pub.turn) selected = null;
      if (events.some((e) => e.kind === 'move' && e.hit)) api.sound('capture');
      else if (events.some((e) => e.kind === 'move')) api.sound('move');
      draw();
      renderPanel(events);
    },
    destroy() {},
  };
}
