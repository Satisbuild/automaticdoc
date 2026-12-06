// GrejsSkak – brugerflade.
//
// Brættet er et 8×8-gitter af knapper (felterne) med et brik-lag ovenpå.
// I 3D-visning vippes hele brættet bagover, og brikkerne rejses op, så de står
// på brættet. Klik/tryk og træk-og-slip virker i begge visninger, fordi det
// felt, man rammer, findes med elementFromPoint.
//
// Træk vises med det samme hos den, der trækker (optimistisk), og rettes til,
// når værtens bekræftede stilling kommer.

import { h, s, clear, add } from '../../shared/dom.js';
import { storage } from '../../storage.js';
import {
  WHITE, BLACK, COLOR_NAMES, PIECE_NAMES, PIECE_VALUE, DK_LETTER, PROMOS,
  legalMoves, makeMove, inCheck, colorOf, typeOf, other, sqName, fileOf, rankOf, findKing, colorOfPlayer,
} from './skak-rules.js';

// ------------------------------------------------------------------ brikker
// Egne, tegnede Staunton-agtige silhuetter i et 100×100-felt med foden ved y≈93.

const BASE = 'M21 93 Q21 86 27 85 H73 Q79 86 79 93 Z M27 85 Q27 80 32 79 H68 Q73 80 73 85 Z';
const SHAPES = {
  p: [BASE, 'M35 79 Q38 64 44 55 H56 Q62 64 65 79 Z', 'M37 55 Q37 50 50 50 Q63 50 63 55 Q63 58 50 58 Q37 58 37 55 Z', 'M50 26 A13 13 0 1 1 49.9 26 Z'],
  r: [BASE, 'M33 79 L36 44 H64 L67 79 Z', 'M31 45 Q31 40 50 40 Q69 40 69 45 Q69 48 50 48 Q31 48 31 45 Z',
    'M30 41 V20 H38 V27 H45 V20 H55 V27 H62 V20 H70 V41 Z'],
  n: [BASE, 'M31 79 C30 66 37 58 45 51 C39 52 31 56 26 52 C21 47 24 41 31 36 C37 31 40 24 46 19 L45 11 L53 17 C66 18 74 31 73 48 C72 62 68 70 69 79 Z'],
  b: [BASE, 'M35 79 Q42 64 44 55 H56 Q58 64 65 79 Z', 'M36 55 Q36 50 50 50 Q64 50 64 55 Q64 58 50 58 Q36 58 36 55 Z',
    'M50 17 C37 27 35 41 41 51 H59 C65 41 63 27 50 17 Z', 'M50 8 A4.5 4.5 0 1 1 49.9 8 Z'],
  q: [BASE, 'M34 79 Q44 61 42 47 H58 Q56 61 66 79 Z', 'M35 47 Q35 42 50 42 Q65 42 65 47 Q65 50 50 50 Q35 50 35 47 Z',
    'M37 43 L28 21 L40 31 L42 15 L50 28 L58 15 L60 31 L72 21 L63 43 Z',
    'M28 17 A3.6 3.6 0 1 1 27.9 17 Z', 'M42 11 A3.6 3.6 0 1 1 41.9 11 Z', 'M58 11 A3.6 3.6 0 1 1 57.9 11 Z', 'M72 17 A3.6 3.6 0 1 1 71.9 17 Z'],
  k: [BASE, 'M34 79 Q44 61 42 47 H58 Q56 61 66 79 Z', 'M35 47 Q35 42 50 42 Q65 42 65 47 Q65 50 50 50 Q35 50 35 47 Z',
    'M37 43 C31 33 37 25 50 25 C63 25 69 33 63 43 Z', 'M47.5 26 V19 H42 V14 H47.5 V7 H52.5 V14 H58 V19 H52.5 V26 Z'],
};
// Små detaljer (streger) der gør brikkerne lettere at kende.
const DETAILS = {
  n: ['M44 30.5 A2.6 2.6 0 1 1 43.9 30.5', 'M54 20 C62 26 66 36 66 48', 'M32 45 L36 43'],
  b: ['M55 27 L47 38'],
  k: ['M39 36 H61'],
  q: ['M39 38 H61'],
  r: ['M33 33 H67'],
};

function pieceSVG(piece, cls = '') {
  const white = colorOf(piece) === WHITE;
  const type = typeOf(piece);
  const fill = `url(#${white ? 'skg-w' : 'skg-b'})`;
  const stroke = white ? '#8d6c39' : '#140a04';
  return s('svg', { viewBox: '0 0 100 100', class: `sk-svg ${cls}`, 'aria-hidden': 'true' },
    s('path', { d: SHAPES[type].join(' '), fill, stroke, 'stroke-width': 2.2, 'stroke-linejoin': 'round' }),
    ...(DETAILS[type] || []).map((d) => s('path', {
      d, fill: d.includes('A') ? (white ? '#5a3f19' : '#e9c58c') : 'none',
      stroke: white ? 'rgba(110,80,35,.75)' : 'rgba(230,190,130,.45)', 'stroke-width': 1.8, 'stroke-linecap': 'round',
    })),
    // glans
    s('path', { d: 'M40 84 Q41 66 46 57', fill: 'none', stroke: white ? 'rgba(255,255,255,.7)' : 'rgba(255,210,160,.25)', 'stroke-width': 2.4, 'stroke-linecap': 'round' }));
}

function gradientDefs() {
  const lin = (id, stops) => s('linearGradient', { id, x1: '0', x2: '1', y1: '0', y2: '0' },
    ...stops.map(([o, c]) => s('stop', { offset: o, 'stop-color': c })));
  return s('svg', { class: 'sk-defs', width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' },
    s('defs', {},
      lin('skg-w', [['0', '#c9a565'], ['0.32', '#fff3d4'], ['0.62', '#f1dca9'], ['1', '#b99350']]),
      lin('skg-b', [['0', '#1c0e06'], ['0.32', '#6e3f22'], ['0.6', '#45250f'], ['1', '#160a04']])));
}

const VIEW_KEY = 'skakView';

export function createUI(root, api) {
  let pub = null;
  let myColor = null;
  let selected = null;
  let legal = [];
  let pending = null; // { m, len, timer } – mit eget træk, mens vi venter på værten
  let drag = null;
  let promoAsk = null;
  let lastLen = -1;
  const pref = { flip: false, view3d: !window.matchMedia?.('(max-width: 600px)').matches, hints: true, ...(storage.getSettings()[VIEW_KEY] || {}) };
  const savePref = () => storage.setSettings({ [VIEW_KEY]: { view3d: pref.view3d, hints: pref.hints } });

  // ---------------------------------------------------------------- DOM
  const squares = [];
  const squareGrid = h('div', { class: 'sk-squares', role: 'group', 'aria-label': 'Skakbræt' });
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const btn = h('button', {
        type: 'button',
        class: `sk-sq ${(row + col) % 2 ? 'dark' : 'light'}`,
        style: { '--gx': `${(row * 37 + col * 61) % 100}%`, '--gy': `${(row * 53 + col * 29) % 100}%` },
      });
      squares.push(btn);
      squareGrid.append(btn);
    }
  }
  const piecesLayer = h('div', { class: 'sk-pieces' });
  const board = h('div', { class: 'sk-board' }, squareGrid, piecesLayer);
  const filesRow = h('div', { class: 'sk-coords sk-coords-files', 'aria-hidden': 'true' });
  const ranksCol = h('div', { class: 'sk-coords sk-coords-ranks', 'aria-hidden': 'true' });
  const frame = h('div', { class: 'sk-frame' }, board, filesRow, ranksCol);
  const promoBox = h('div', { class: 'sk-promo', hidden: true });
  const stage = h('div', { class: 'sk-stage' }, frame, promoBox);
  const panel = h('div', { class: 'action-panel sk-panel' });
  root.append(gradientDefs(), h('div', { class: 'board-wrap sk-wrap' }, stage), panel);

  // ---------------------------------------------------------------- hjælpere
  const flipped = () => (myColor === BLACK) !== pref.flip;
  const sqAt = (row, col) => (flipped() ? row * 8 + (7 - col) : (7 - row) * 8 + col);
  const cellOf = (sq) => (flipped() ? { row: rankOf(sq), col: 7 - fileOf(sq) } : { row: 7 - rankOf(sq), col: fileOf(sq) });
  const myTurn = () => pub && pub.status === 'play' && pub.turn === myColor && !pending;

  /** Den stilling der vises: værtens, eller min egen med mit ventende træk. */
  function shownPosition() {
    if (pending) return { ...makeMove(pub, pending.m), turn: other(myColor) };
    return pub;
  }

  function computeLegal() {
    legal = myTurn() ? legalMoves(pub, myColor) : [];
  }
  const targetsOf = (from) => legal.filter((m) => m.from === from);

  // ---------------------------------------------------------------- tegning
  function renderCoords() {
    clear(filesRow);
    clear(ranksCol);
    for (let i = 0; i < 8; i++) {
      filesRow.append(h('span', {}, 'abcdefgh'[flipped() ? 7 - i : i]));
      ranksCol.append(h('span', {}, String(flipped() ? i + 1 : 8 - i)));
    }
  }

  function renderSquares() {
    const pos = shownPosition();
    const last = pending ? { f: pending.m.from, t: pending.m.to } : pub.history.at(-1);
    const checkSq = !pending && pub.check ? findKing(pub.board, pub.check) : -1;
    const targets = selected !== null ? targetsOf(selected) : [];
    squares.forEach((btn, i) => {
      const sq = sqAt(Math.floor(i / 8), i % 8);
      const p = pos.board[sq];
      btn.dataset.sq = sq;
      const tgt = pref.hints && targets.some((m) => m.to === sq);
      btn.classList.toggle('sel', sq === selected);
      btn.classList.toggle('last', !!last && (sq === last.f || sq === last.t));
      btn.classList.toggle('target', tgt);
      btn.classList.toggle('capture', tgt && (!!p || targets.some((m) => m.to === sq && m.ep)));
      btn.classList.toggle('check', sq === checkSq);
      btn.classList.toggle('movable', myTurn() && legal.some((m) => m.from === sq));
      btn.setAttribute('aria-label', `${sqName(sq)}${p ? `, ${colorOf(p) === WHITE ? 'hvid' : 'sort'} ${PIECE_NAMES[typeOf(p)]}` : ''}${tgt ? ', mulig træk' : ''}`);
      btn.setAttribute('aria-pressed', sq === selected ? 'true' : 'false');
    });
  }

  function placePiece(el, sq) {
    const { row, col } = cellOf(sq);
    el.style.left = `${col * 12.5}%`;
    el.style.top = `${row * 12.5}%`;
  }

  function pieceEl(piece, sq) {
    const el = h('div', { class: `sk-piece ${colorOf(piece) === WHITE ? 'white' : 'black'}`, 'data-sq': sq },
      h('div', { class: 'sk-hop' }, h('div', { class: 'sk-stand' }, pieceSVG(piece))));
    placePiece(el, sq);
    return el;
  }

  /**
   * Tegner brikkerne. `anim` = { from, to, rook?: [from, to], captured?: { piece, sq } }
   * glider brikken fra `from` til `to` med et lille hop.
   */
  let piecesKey = '';
  function renderPieces(anim = null, force = false) {
    const pos = shownPosition();
    // Uændret stilling (fx når værten bekræfter mit træk): rør ikke brikkerne,
    // så en igangværende animation ikke afbrydes.
    const key = `${flipped()}|${pos.board.join(',')}`;
    if (!anim && !force && key === piecesKey) return;
    piecesKey = key;
    clear(piecesLayer);
    const els = new Map();
    pos.board.forEach((p, sq) => {
      if (!p) return;
      const el = pieceEl(p, sq);
      if (drag?.active && drag.from === sq) el.classList.add('lifted');
      els.set(sq, el);
      piecesLayer.append(el);
    });
    if (!anim) return;
    const slide = (fromSq, toSq, delay = 0) => {
      const el = els.get(toSq);
      if (!el) return;
      const a = cellOf(fromSq);
      const b = cellOf(toSq);
      el.style.transition = 'none';
      el.style.transform = `translate(${(a.col - b.col) * 100}%, ${(a.row - b.row) * 100}%)`;
      el.classList.add('moving');
      el.style.zIndex = 5;
      void el.offsetWidth; // tving start-positionen igennem, før vi animerer
      el.style.transition = '';
      el.style.transitionDelay = `${delay}ms`;
      el.style.transform = '';
      const done = () => {
        el.classList.remove('moving');
        el.style.zIndex = '';
      };
      // Kun brikkens egen glidning – ikke skyggens eller 3D-vippets overgange.
      const onEnd = (e) => {
        if (e.target !== el || e.propertyName !== 'transform' || e.pseudoElement) return;
        el.removeEventListener('transitionend', onEnd);
        done();
      };
      el.addEventListener('transitionend', onEnd);
      setTimeout(done, 700 + delay);
    };
    if (anim.captured) {
      const ghost = pieceEl(anim.captured.piece, anim.captured.sq);
      ghost.classList.add('captured');
      ghost.style.animationDelay = anim.slide === false ? '0ms' : '170ms';
      piecesLayer.append(ghost);
      setTimeout(() => ghost.remove(), 900);
    }
    if (anim.slide !== false) slide(anim.from, anim.to);
    if (anim.rook) slide(anim.rook[0], anim.rook[1], 90);
    const landed = els.get(anim.to);
    if (landed) {
      landed.classList.add('landing');
      setTimeout(() => landed.classList.remove('landing'), 900);
    }
  }

  /** Animation for et træk (bruges både for mine og modstanderens træk). */
  function animFor(pos, m) {
    const a = { from: m.from, to: m.to, slide: !m.dragged };
    if (typeOf(m.piece) === 'k' && Math.abs(m.to - m.from) === 2) {
      a.rook = m.to > m.from ? [m.from + 3, m.from + 1] : [m.from - 4, m.from - 1];
    }
    const victimSq = m.ep ? rankOf(m.from) * 8 + fileOf(m.to) : m.to;
    const victim = pos.board[victimSq];
    if (victim) a.captured = { piece: victim, sq: victimSq };
    return a;
  }

  function soundFor(evt) {
    if (evt.capture) api.sound('capture');
    api.sound('place');
    if (evt.check) setTimeout(() => api.sound('check'), 120);
  }

  // ---------------------------------------------------------------- panel
  function capturedBy(color) {
    // Brikker som `color` har slået (dvs. modstanderens farve).
    return pub.history.filter((x, i) => x.x && (i % 2 === 0) === (color === WHITE)).map((x) => x.x)
      .sort((a, b) => PIECE_VALUE[typeOf(b)] - PIECE_VALUE[typeOf(a)]);
  }
  function material(color) {
    return pub.board.reduce((n, p) => n + (p && colorOf(p) === color ? PIECE_VALUE[typeOf(p)] : 0), 0);
  }

  function playerRow(color) {
    const pid = pub.players[color === WHITE ? 0 : 1];
    const diff = material(color) - material(other(color));
    const turn = pub.status === 'play' && pub.turn === color;
    return h('div', { class: `sk-player ${turn ? 'turn' : ''}` },
      h('span', { class: `sk-swatch ${color === WHITE ? 'white' : 'black'}`, 'aria-hidden': 'true' }),
      h('div', { class: 'sk-player-main' },
        h('strong', {}, pid === api.myId ? `${api.nameOf(pid)} (dig)` : api.nameOf(pid)),
        h('small', {}, `${COLOR_NAMES[color]}${turn ? ' · i trækket' : ''}`)),
      h('div', { class: 'sk-taken', 'aria-label': 'Slåede brikker' },
        ...capturedBy(color).map((p) => pieceSVG(p, 'sk-mini')),
        diff > 0 ? h('b', { class: 'sk-adv' }, `+${diff}`) : null));
  }

  function moveList() {
    const list = h('ol', { class: 'sk-moves' });
    for (let i = 0; i < pub.history.length; i += 2) {
      const w = pub.history[i];
      const b = pub.history[i + 1];
      const lastIdx = pub.history.length - 1;
      list.append(h('li', {},
        h('span', { class: `sk-mv ${i === lastIdx ? 'cur' : ''}` }, w.san),
        b ? h('span', { class: `sk-mv ${i + 1 === lastIdx ? 'cur' : ''}` }, b.san) : null));
    }
    if (!pub.history.length) list.append(h('li', { class: 'muted sk-empty' }, 'Ingen træk endnu – hvid starter.'));
    requestAnimationFrame(() => (list.scrollTop = list.scrollHeight));
    return list;
  }

  function toggle(label, checked, onChange) {
    return h('label', { class: 'sk-toggle' },
      h('span', { class: 'switch' },
        h('input', { type: 'checkbox', checked, onchange: (e) => onChange(e.target.checked) }),
        h('span', { class: 'switch-track', 'aria-hidden': 'true' })),
      h('span', {}, label));
  }

  function renderPanel() {
    clear(panel);
    const opp = other(myColor || WHITE);
    add(panel, playerRow(myColor ? opp : BLACK));

    if (pub.status === 'play') {
      let text;
      if (pub.turn === myColor) text = pub.check === myColor ? 'Skak! Du skal redde din konge.' : 'Din tur.';
      else text = `${api.nameOf(pub.players[pub.turn === WHITE ? 0 : 1])} tænker…${pub.check === pub.turn ? ' (står i skak)' : ''}`;
      add(panel, h('p', { class: `sk-status ${pub.check ? 'check' : ''} ${pub.turn === myColor ? 'mine' : ''}` }, text));

      if (pub.drawOffer && pub.drawOffer !== myColor && myColor) {
        add(panel, h('div', { class: 'sk-offer' },
          h('strong', {}, `${api.nameOf(pub.players[pub.drawOffer === WHITE ? 0 : 1])} tilbyder remis`),
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn btn-gold', type: 'button', onclick: () => api.act({ type: 'acceptDraw' }) }, 'Tag imod'),
            h('button', { class: 'btn', type: 'button', onclick: () => api.act({ type: 'declineDraw' }) }, 'Afslå'))));
      } else if (pub.drawOffer === myColor) {
        add(panel, h('p', { class: 'action-hint' }, 'Du har tilbudt remis. Venter på svar…'));
      }
      if (myColor) {
        add(panel, h('div', { class: 'btn-row sk-actions' },
          h('button', {
            class: 'btn', type: 'button', disabled: !!pub.drawOffer || pub.history.length < pub.drawBlockedUntil[myColor],
            onclick: () => api.act({ type: 'offerDraw' }),
          }, '½ Tilbyd remis'),
          h('button', {
            class: 'btn btn-danger', type: 'button',
            onclick: () => api.confirm('Opgiv partiet?', 'Din modstander vinder partiet.', 'Opgiv').then((yes) => yes && api.act({ type: 'resign' })),
          }, 'Opgiv')));
      }
    } else if (pub.result) {
      const { winner } = pub.result;
      add(panel, h('p', { class: `sk-status over ${winner === myColor ? 'won' : ''}` },
        winner ? `${COLOR_NAMES[winner]} vandt` : 'Remis', ' – ', reasonShort(pub.result.reason)));
    }

    add(panel, h('h4', { class: 'panel-title' }, 'Træk'), moveList());
    add(panel, playerRow(myColor || WHITE));
    add(panel, h('div', { class: 'sk-view' },
      h('button', {
        class: 'btn btn-sm', type: 'button', 'aria-pressed': pref.view3d ? 'true' : 'false',
        onclick: () => {
          pref.view3d = !pref.view3d;
          savePref();
          applyView();
          renderPanel();
        },
      }, pref.view3d ? '⬛ Flad visning' : '♟ 3D-visning'),
      h('button', {
        class: 'btn btn-sm', type: 'button',
        onclick: () => {
          pref.flip = !pref.flip;
          renderAll();
        },
      }, '⇅ Vend brættet'),
      toggle('Vis mulige træk', pref.hints, (v) => {
        pref.hints = v;
        savePref();
        renderSquares();
      })));
  }

  function reasonShort(r) {
    return {
      mate: 'skakmat', resign: 'opgivet', stalemate: 'pat', material: 'for lidt materiale',
      repetition: 'tre gange samme stilling', fifty: '50-træksreglen', agreement: 'efter aftale',
    }[r];
  }

  function applyView() {
    stage.classList.toggle('sk-3d', pref.view3d);
  }

  function renderAll(anim = null) {
    renderCoords();
    renderSquares();
    renderPieces(anim);
    renderPanel();
  }

  // ---------------------------------------------------------------- træk
  function select(sq) {
    selected = sq;
    renderSquares();
  }

  async function tryMove(from, to, dragged = false) {
    const options = legal.filter((m) => m.from === from && m.to === to);
    if (!options.length) return false;
    let m = options[0];
    if (m.promo) {
      const promo = await askPromotion(to);
      if (!promo) {
        selected = null;
        renderAll();
        return true;
      }
      m = options.find((o) => o.promo === promo);
    }
    // Vis trækket med det samme. Det ventende træk gemmes FØR api.act, fordi
    // værten behandler sit eget træk synkront og kalder update() inden act returnerer.
    const before = shownPosition();
    const len = pub.history.length + 1;
    const restore = () => {
      if (!pending || pending.len !== len) return;
      clearTimeout(pending.timer);
      pending = null;
      computeLegal();
      renderAll();
    };
    selected = null;
    pending = { m: { ...m, dragged }, len, timer: setTimeout(restore, 4000) }; // intet svar/afvist → ryd op
    legal = [];
    renderAll(animFor(before, { ...m, dragged }));
    soundFor({ capture: !!m.captured, check: inCheck(makeMove(before, m).board, other(myColor)) });
    if (api.act({ type: 'move', from, to, ...(m.promo ? { promo: m.promo } : {}) }) === false) restore();
    return true;
  }

  function askPromotion(to) {
    return new Promise((resolve) => {
      clear(promoBox);
      const finish = (v) => {
        promoBox.hidden = true;
        promoAsk = null;
        resolve(v);
      };
      promoAsk = finish;
      promoBox.append(h('div', { class: 'sk-promo-card', role: 'dialog', 'aria-label': 'Vælg forvandling' },
        h('strong', {}, `Bonden når ${sqName(to)} – forvandl til:`),
        h('div', { class: 'sk-promo-row' }, PROMOS.map((t) => h('button', {
          class: 'sk-promo-btn', type: 'button', 'aria-label': PIECE_NAMES[t], title: `${PIECE_NAMES[t]} (${DK_LETTER[t]})`,
          onclick: () => finish(t),
        }, pieceSVG(myColor === WHITE ? t.toUpperCase() : t), h('span', {}, PIECE_NAMES[t])))),
        h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => finish(null) }, 'Fortryd')));
      promoBox.hidden = false;
      promoBox.querySelector('.sk-promo-btn')?.focus();
    });
  }

  // ---------------------------------------------------------------- input
  const sqFromEvent = (e) => {
    const el = e.target.closest?.('[data-sq]');
    return el && board.contains(el) ? Number(el.dataset.sq) : null;
  };
  const sqFromPoint = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest?.('[data-sq]');
    return el && board.contains(el) ? Number(el.dataset.sq) : null;
  };
  const ownPieceAt = (sq) => {
    const p = pub.board[sq];
    return !!p && colorOf(p) === myColor;
  };

  /** Fælles for klik, tryk og tastatur. Returnerer true hvis der blev valgt en brik. */
  function pressSquare(sq) {
    if (!myTurn() || sq === null) return false;
    if (selected !== null && selected !== sq && targetsOf(selected).some((m) => m.to === sq)) {
      tryMove(selected, sq);
      return false;
    }
    if (ownPieceAt(sq) && legal.some((m) => m.from === sq)) {
      select(sq);
      api.sound('click');
      return true;
    }
    if (ownPieceAt(sq)) api.sound('error');
    select(null);
    return false;
  }

  board.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || promoAsk) return;
    const sq = sqFromEvent(e);
    if (sq === null) return;
    const wasSelected = selected === sq;
    if (!pressSquare(sq)) return;
    e.preventDefault();
    drag = { from: sq, x: e.clientX, y: e.clientY, id: e.pointerId, active: false, ghost: null, wasSelected };
    board.setPointerCapture?.(e.pointerId);
  });

  board.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.active = true;
      const size = squares[0].getBoundingClientRect().width * (pref.view3d ? 1.35 : 1.15);
      drag.ghost = h('div', { class: 'sk-ghost', style: { width: `${size}px`, height: `${size}px` } }, pieceSVG(pub.board[drag.from]));
      root.append(drag.ghost);
      piecesLayer.querySelector(`[data-sq="${drag.from}"]`)?.classList.add('lifted');
    }
    drag.ghost.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -62%)`;
    const over = sqFromPoint(e.clientX, e.clientY);
    squares.forEach((b) => b.classList.toggle('hover', Number(b.dataset.sq) === over && b.classList.contains('target')));
  });

  function endDrag(e, cancelled = false) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    squares.forEach((b) => b.classList.remove('hover'));
    if (d.ghost) d.ghost.remove();
    if (!d.active) {
      if (d.wasSelected && !cancelled) select(null); // klik igen på valgt brik = fravælg
      return;
    }
    const to = cancelled ? null : sqFromPoint(e.clientX, e.clientY);
    if (to !== null && to !== d.from && targetsOf(d.from).some((m) => m.to === to)) {
      tryMove(d.from, to, true);
      return;
    }
    renderPieces(null, true); // brikken går tilbage på plads
  }
  board.addEventListener('pointerup', (e) => endDrag(e));
  board.addEventListener('pointercancel', (e) => endDrag(e, true));

  // Tastatur: Enter/mellemrum på et felt (klik uden mus har detail 0).
  board.addEventListener('click', (e) => {
    if (e.detail !== 0) return;
    pressSquare(sqFromEvent(e));
  });
  const onKey = (e) => {
    if (e.key === 'Escape') {
      if (promoAsk) promoAsk(null);
      else if (selected !== null) select(null);
    }
  };
  document.addEventListener('keydown', onKey);

  applyView();

  return {
    update({ pub: p, events }) {
      const prevPub = pub;
      pub = p;
      myColor = colorOfPlayer(pub, api.myId);
      const moveEvt = events.find((e) => e.kind === 'move');
      let anim = null;

      if (pending && pub.history.length >= pending.len) {
        // Værten har bekræftet mit træk – det er allerede vist og animeret.
        clearTimeout(pending.timer);
        pending = null;
      } else if (moveEvt && prevPub && pub.history.length === lastLen + 1) {
        const piece = prevPub.board[moveEvt.from];
        const ep = typeOf(piece) === 'p' && fileOf(moveEvt.from) !== fileOf(moveEvt.to) && !prevPub.board[moveEvt.to];
        anim = animFor(prevPub, { from: moveEvt.from, to: moveEvt.to, piece, ep });
        if (moveEvt.by !== myColor) soundFor(moveEvt);
      }
      lastLen = pub.history.length;

      for (const e of events) {
        if (e.kind === 'drawOffer' && e.by !== myColor) api.sound('notify');
        if (e.kind === 'drawDeclined' && e.by !== myColor) api.toast('Remistilbuddet blev afslået.');
      }

      if (pub.status !== 'play') {
        selected = null;
        if (promoAsk) promoAsk(null);
      }
      computeLegal();
      if (selected !== null && !legal.some((m) => m.from === selected)) selected = null;
      renderAll(anim);
    },
    destroy() {
      document.removeEventListener('keydown', onKey);
      if (pending) clearTimeout(pending.timer);
      drag?.ghost?.remove();
    },
  };
}
