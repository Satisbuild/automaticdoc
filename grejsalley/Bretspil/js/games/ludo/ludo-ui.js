// GrejsLudo – brugerflade. Brættet er tegnet i SVG (15 x 15 felter, 10 enheder pr. felt).

import { h, s, clear } from '../../shared/dom.js';
import { createDie, rollDie, setDie } from '../../shared/dice.js';
import { GOAL, LAST_TRACK, COLOR_NAMES, absSquare } from './ludo-rules.js';

export const HEX = { red: '#e5484d', green: '#2fa866', yellow: '#efbf2c', blue: '#3e7bfa' };
const TINT = { red: '#f6d2d3', green: '#cfeedd', yellow: '#fbeec2', blue: '#d6e2fd' };
const U = 10;

/** De 52 banefelter som [række, kolonne], startende ved Røds startfelt og med uret. */
const TRACK = (() => {
  const p = [];
  const push = (r, c) => p.push([r, c]);
  for (let c = 1; c <= 5; c++) push(6, c);
  for (let r = 5; r >= 0; r--) push(r, 6);
  push(0, 7);
  push(0, 8);
  for (let r = 1; r <= 5; r++) push(r, 8);
  for (let c = 9; c <= 14; c++) push(6, c);
  push(7, 14);
  push(8, 14);
  for (let c = 13; c >= 9; c--) push(8, c);
  for (let r = 9; r <= 14; r++) push(r, 8);
  push(14, 7);
  push(14, 6);
  for (let r = 13; r >= 9; r--) push(r, 6);
  for (let c = 5; c >= 0; c--) push(8, c);
  push(7, 0);
  push(6, 0);
  return p;
})();

const YARD = { red: [0, 0], green: [0, 9], yellow: [9, 9], blue: [9, 0] }; // [række, kolonne]
const YARD_SPOTS = [[1.9, 1.9], [4.1, 1.9], [1.9, 4.1], [4.1, 4.1]];
const GOAL_POS = { red: [6.45, 7.5], green: [7.5, 6.45], yellow: [8.55, 7.5], blue: [7.5, 8.55] }; // [x, y]

function homeCell(color, rel) {
  const k = rel - 50; // 1..5
  if (color === 'red') return [7, k];
  if (color === 'green') return [k, 7];
  if (color === 'yellow') return [7, 14 - k];
  return [14 - k, 7];
}

/** Midtpunkt (i felt-enheder) for en brik. */
function cellCenter(color, rel, index) {
  if (rel === -1) {
    const [r0, c0] = YARD[color];
    const [ox, oy] = YARD_SPOTS[index];
    return [c0 + ox, r0 + oy];
  }
  if (rel === GOAL) return GOAL_POS[color];
  const [r, c] = rel <= LAST_TRACK ? TRACK[absSquare(color, rel)] : homeCell(color, rel);
  return [c + 0.5, r + 0.5];
}

function buildBoard() {
  const g = s('g', { class: 'ludo-board' });
  g.append(s('rect', { x: 0, y: 0, width: 150, height: 150, rx: 6, class: 'ludo-bg' }));

  // Gårde
  for (const [color, [r0, c0]] of Object.entries(YARD)) {
    g.append(s('rect', { x: c0 * U + 1, y: r0 * U + 1, width: 6 * U - 2, height: 6 * U - 2, rx: 6, fill: HEX[color] }));
    g.append(s('rect', { x: c0 * U + 9, y: r0 * U + 9, width: 4 * U + 2 - 0, height: 4 * U + 2, rx: 6, fill: '#fbf8f0', opacity: 0.95 }));
    for (const [ox, oy] of YARD_SPOTS) {
      g.append(s('circle', { cx: (c0 + ox) * U, cy: (r0 + oy) * U, r: 4.6, fill: TINT[color], stroke: HEX[color], 'stroke-width': 1 }));
    }
  }

  // Banefelter
  TRACK.forEach(([r, c], i) => {
    const startColor = Object.entries({ red: 0, green: 13, yellow: 26, blue: 39 }).find(([, v]) => v === i)?.[0];
    g.append(s('rect', {
      x: c * U + 0.5, y: r * U + 0.5, width: U - 1, height: U - 1, rx: 1.6,
      fill: startColor ? HEX[startColor] : '#fbf8f0', class: 'ludo-cell',
    }));
    if (startColor) g.append(starIcon((c + 0.5) * U, (r + 0.5) * U));
  });

  // Målsøjler
  for (const color of Object.keys(HEX)) {
    for (let rel = 51; rel <= 55; rel++) {
      const [r, c] = homeCell(color, rel);
      g.append(s('rect', { x: c * U + 0.5, y: r * U + 0.5, width: U - 1, height: U - 1, rx: 1.6, fill: TINT[color], stroke: HEX[color], 'stroke-width': 0.6 }));
    }
  }

  // Midte / mål
  const C = (x, y) => `${x * U},${y * U}`;
  g.append(s('polygon', { points: `${C(6, 6)} ${C(6, 9)} ${C(7.5, 7.5)}`, fill: HEX.red }));
  g.append(s('polygon', { points: `${C(6, 6)} ${C(9, 6)} ${C(7.5, 7.5)}`, fill: HEX.green }));
  g.append(s('polygon', { points: `${C(9, 6)} ${C(9, 9)} ${C(7.5, 7.5)}`, fill: HEX.yellow }));
  g.append(s('polygon', { points: `${C(6, 9)} ${C(9, 9)} ${C(7.5, 7.5)}`, fill: HEX.blue }));
  g.append(s('circle', { cx: 75, cy: 75, r: 4.2, fill: '#fbf8f0', opacity: 0.85 }));
  g.append(s('text', { x: 75, y: 76.6, 'text-anchor': 'middle', class: 'ludo-g', text: 'G' }));
  return g;
}

function starIcon(cx, cy) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const r = i % 2 ? 1.6 : 3.4;
    pts.push(`${cx + Math.cos(a) * r},${cy + Math.sin(a) * r}`);
  }
  return s('polygon', { points: pts.join(' '), fill: '#fff', opacity: 0.9 });
}

export function createUI(root, api) {
  const svgEl = s('svg', { viewBox: '0 0 150 150', class: 'ludo-svg', role: 'img', 'aria-label': 'Ludo-bræt' });
  const defs = s('defs');
  for (const [color, hex] of Object.entries(HEX)) {
    const grad = s('radialGradient', { id: `lp-${color}`, cx: '35%', cy: '30%', r: '75%' },
      s('stop', { offset: '0%', 'stop-color': '#ffffff', 'stop-opacity': 0.85 }),
      s('stop', { offset: '35%', 'stop-color': hex }),
      s('stop', { offset: '100%', 'stop-color': hex, 'stop-opacity': 1 }));
    defs.append(grad);
  }
  svgEl.append(defs, buildBoard());
  const targetLayer = s('g', { class: 'ludo-targets' });
  const pieceLayer = s('g', { class: 'ludo-pieces' });
  svgEl.append(targetLayer, pieceLayer);

  const die = createDie({ size: 72 });
  const rollBtn = h('button', { class: 'btn btn-gold btn-lg', type: 'button' }, 'Slå med terningen');
  const hint = h('p', { class: 'action-hint' });
  const logList = h('ol', { class: 'game-log' });
  const myBadge = h('div', { class: 'seat-badge' });

  const board = h('div', { class: 'board-wrap board-wrap--square' }, svgEl);
  const panel = h('div', { class: 'action-panel' },
    myBadge,
    h('div', { class: 'dice-row' }, die),
    rollBtn,
    hint,
    h('h4', { class: 'panel-title' }, 'Seneste'),
    logList);
  root.append(board, panel);

  const pieceEls = new Map();
  let pub = null;
  let autoTimer = null;

  rollBtn.addEventListener('click', () => api.act({ type: 'roll' }));
  die.addEventListener('click', () => {
    if (canRoll()) api.act({ type: 'roll' });
  });

  const onKey = (e) => {
    if (!pub || e.target.closest('input, textarea')) return;
    if ((e.key === ' ' || e.key === 'Enter') && canRoll()) {
      e.preventDefault();
      api.act({ type: 'roll' });
    }
    const n = Number(e.key);
    if (n >= 1 && n <= 4 && myTurn() && pub.phase === 'move' && pub.legal.some((m) => m.piece === n - 1)) {
      api.act({ type: 'move', piece: n - 1 });
    }
  };
  document.addEventListener('keydown', onKey);

  const myTurn = () => pub && pub.turn === api.myId;
  const canRoll = () => myTurn() && pub.phase === 'roll';

  function pieceEl(pid, color, i) {
    const key = `${pid}:${i}`;
    let g = pieceEls.get(key);
    if (g) return g;
    g = s('g', { class: 'ludo-piece', tabindex: -1, 'aria-label': `${COLOR_NAMES[color]} brik ${i + 1}` },
      s('ellipse', { cx: 0.4, cy: 1.6, rx: 3.6, ry: 1.8, class: 'ludo-piece-shadow' }),
      s('circle', { r: 3.7, fill: `url(#lp-${color})`, stroke: '#1d1d1d', 'stroke-width': 0.55 }),
      s('circle', { r: 1.7, fill: 'none', stroke: 'rgba(255,255,255,.75)', 'stroke-width': 0.5 }),
      s('text', { y: 1.1, 'text-anchor': 'middle', class: 'ludo-piece-num', text: String(i + 1) }));
    g.addEventListener('click', () => {
      if (myTurn() && pub.phase === 'move' && pid === api.myId) api.act({ type: 'move', piece: i });
    });
    g.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        g.dispatchEvent(new Event('click'));
      }
    });
    g.addEventListener('mouseenter', () => showTarget(pid, i));
    g.addEventListener('mouseleave', () => showTarget(null));
    g.addEventListener('focus', () => showTarget(pid, i));
    g.addEventListener('blur', () => showTarget(null));
    pieceEls.set(key, g);
    pieceLayer.append(g);
    return g;
  }

  function showTarget(pid, i) {
    clear(targetLayer);
    if (pid == null || !pub || pid !== api.myId || pub.phase !== 'move' || !myTurn()) return;
    const m = pub.legal.find((x) => x.piece === i);
    if (!m) return;
    const color = pub.seats.find((x) => x.id === pid).color;
    const [x, y] = cellCenter(color, m.to, i);
    targetLayer.append(s('circle', { cx: x * U, cy: y * U, r: 4.6, class: 'ludo-target' }));
  }

  function layoutPieces() {
    // Find hvor alle brikker skal stå, og spred dem lidt hvis flere deler felt.
    const spots = new Map();
    for (const seat of pub.seats) {
      pub.pieces[seat.id].forEach((rel, i) => {
        const [x, y] = cellCenter(seat.color, rel, i);
        const key = rel === -1 ? `y${seat.id}${i}` : `${x.toFixed(2)},${y.toFixed(2)}`;
        if (!spots.has(key)) spots.set(key, []);
        spots.get(key).push({ seat, i, x, y });
      });
    }
    const legal = myTurn() && pub.phase === 'move' ? new Set(pub.legal.map((m) => m.piece)) : new Set();
    for (const group of spots.values()) {
      const n = group.length;
      group.forEach((item, k) => {
        let dx = 0;
        let dy = 0;
        if (n > 1) {
          const off = n === 2 ? [[-0.2, 0], [0.2, 0]] : [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]];
          [dx, dy] = off[k % off.length];
        }
        const g = pieceEl(item.seat.id, item.seat.color, item.i);
        g.style.transform = `translate(${(item.x + dx) * U}px, ${(item.y + dy) * U}px) scale(${n > 2 ? 0.8 : n === 2 ? 0.9 : 1})`;
        const isLegal = item.seat.id === api.myId && legal.has(item.i);
        g.classList.toggle('legal', isLegal);
        g.setAttribute('tabindex', isLegal ? 0 : -1);
        g.classList.toggle('mine', item.seat.id === api.myId);
        g.classList.toggle('last-moved', pub.lastMove?.by === item.seat.id && pub.lastMove?.piece === item.i);
      });
    }
  }

  function update({ pub: next, events }) {
    pub = next;
    clearTimeout(autoTimer);
    const mySeat = pub.seats.find((x) => x.id === api.myId);
    clear(myBadge);
    if (mySeat) {
      myBadge.append(h('span', { class: 'seat-dot', style: { background: HEX[mySeat.color] } }), `Du spiller ${COLOR_NAMES[mySeat.color].toLowerCase()}`);
    } else myBadge.append('Du ser med');

    const rolled = events.find((e) => e.kind === 'roll');
    if (rolled) {
      rollDie(die, rolled.value);
      api.sound('dice');
    } else setDie(die, pub.dice);
    if (events.some((e) => e.kind === 'capture')) setTimeout(() => api.sound('capture'), 150);
    else if (events.some((e) => e.kind === 'move')) api.sound('move');
    if (events.some((e) => e.kind === 'goal')) setTimeout(() => api.sound('goal'), 200);

    die.classList.toggle('clickable', canRoll());
    rollBtn.disabled = !canRoll();
    rollBtn.hidden = !myTurn() || pub.phase === 'over';
    const turnSeat = pub.seats.find((x) => x.id === pub.turn);
    if (pub.phase === 'over') hint.textContent = 'Spillet er slut.';
    else if (!myTurn()) hint.textContent = `Venter på ${api.nameOf(pub.turn)} (${COLOR_NAMES[turnSeat.color].toLowerCase()}).`;
    else if (pub.phase === 'roll') hint.textContent = pub.rollsLeft > 1 ? `Slå en 6'er for at komme ud – ${pub.rollsLeft} forsøg tilbage.` : 'Tryk på terningen eller mellemrum for at slå.';
    else hint.textContent = pub.legal.length === 1 ? 'Kun ét muligt træk – brikken flyttes automatisk.' : 'Vælg en lysende brik (eller tast 1–4).';

    clear(logList);
    for (const line of pub.log.slice(-6).reverse()) logList.append(h('li', {}, line));

    layoutPieces();

    // Ét lovligt træk: flyt automatisk efter et kort øjeblik.
    if (myTurn() && pub.phase === 'move' && pub.legal.length === 1) {
      const v = pub;
      autoTimer = setTimeout(() => {
        if (pub === v) api.act({ type: 'move', piece: v.legal[0].piece });
      }, 700);
    }
  }

  return {
    update,
    destroy() {
      clearTimeout(autoTimer);
      document.removeEventListener('keydown', onKey);
    },
  };
}
