// "Træning": åbningstræner, slutspilstræner, klassiske partier (gæt trækket) og
// træning af egne stillinger (FEN/stillingseditor, spil mod bot, gem).

import { h, mount, clear, uid, fmtDate } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast, tabs, confirmDialog, promptDialog } from '../ui/ui.js';
import { Board } from '../chess/board-ui.js';
import { Game, parseFEN, toFEN, START_FEN, moveFromSAN, moveToUci, sqName, FenError } from '../chess/chess-core.js';
import { OPENINGS } from '../data/openings.js';
import { ENDGAMES } from '../data/endgames.js';
import { CLASSICS } from '../data/classics.js';
import { EndgameRunner } from '../learn/endgame-runner.js';
import { db, logActivity, profile, settings } from '../storage.js';
import { displaySAN } from '../chess/notation.js';
import { play, playMove } from '../ui/sound.js';
import { miniBoard } from '../ui/mini-board.js';
import { pieceURL } from '../chess/pieces.js';
import { BOTS, botById, botRating } from '../engine/bot-profiles.js';
import { GameController } from '../chess/game-session.js';
import { setActive } from '../chess/active.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export default {
  title: 'Træning',
  wide: true,
  async render(root, params, { go }) {
    let cleanup = null;
    const body = h('div', { style: { marginTop: '16px' } });
    const list = [
      { id: 'openings', label: 'Åbninger', icon: 'book' },
      { id: 'endgames', label: 'Slutspil', icon: 'target' },
      { id: 'classics', label: 'Klassiske partier', icon: 'trophy' },
      { id: 'position', label: 'Træn en stilling', icon: 'edit' },
    ];
    const show = async (id) => {
      cleanup?.();
      cleanup = null;
      clear(body);
      if (id === 'openings') cleanup = openingsView(body);
      else if (id === 'endgames') cleanup = await endgamesView(body);
      else if (id === 'classics') cleanup = classicsView(body);
      else cleanup = await positionView(body, go, params);
    };
    const start = list.some((t) => t.id === params.tab) ? params.tab : 'openings';
    mount(root, h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Træning'), h('p', {}, 'Øv åbninger, slutspil og klassiske partier – eller træn en stilling, du selv vælger.'))),
      tabs(list, start, show), body);
    await show(start);
    return () => cleanup?.();
  },
};

/** Fælles layout: bræt til venstre, panel til højre. */
function layout(host, title, sub = '') {
  const boardHost = h('div', { class: 'board-host' });
  const bodyEl = h('div', { class: 'sp-body', style: { padding: '14px' } });
  const foot = h('div', { class: 'sp-foot' });
  const head = h('div', { class: 'sp-head' }, h('div', { class: 'grow' }, h('strong', {}, title), sub ? h('div', { class: 'small faint' }, sub) : null));
  mount(host, h('div', { class: 'play-layout' }, h('div', { class: 'board-col' }, boardHost), h('aside', { class: 'side-panel' }, head, bodyEl, foot)));
  const board = new Board(boardHost, { movable: null });
  return { board, body: bodyEl, foot, head };
}

function msgBox() {
  const el = h('div', { class: 'pz-msg' });
  el.set = (kind, title, text = '') => {
    el.className = `pz-msg ${kind}`;
    mount(el, icon(kind === 'ok' ? 'check' : kind === 'bad' ? 'x' : 'info', { size: 22 }), h('div', {}, h('b', {}, title), text ? h('div', { class: 'small' }, text) : null));
  };
  return el;
}

// ------------------------------------------------------------------ åbningstræner
function openingsView(host) {
  const pickable = OPENINGS.filter((o) => o.moves.split(' ').length >= 3);
  const grid = h('div', { class: 'grid grid-auto' });
  db.meta('openingTrainer', {}).then((stats) => {
    for (const side of ['w', 'b']) {
      grid.append(h('h3', { class: 'grid-full' }, side === 'w' ? 'Åbninger for hvid' : 'Forsvar for sort'));
      for (const o of pickable.filter((x) => x.side === side)) {
        const st = stats[o.name] || { reps: 0, clean: 0 };
        grid.append(h('button', { class: 'card card-link', type: 'button', onclick: () => openingRun(host, o) },
          h('div', { class: 'row between' }, h('b', {}, o.name), h('span', { class: 'chip' }, o.eco)),
          h('p', { class: 'small faint' }, o.idea),
          h('div', { class: 'small' }, st.reps ? `Øvet ${st.reps} gange · ${st.clean} fejlfri` : 'Ikke øvet endnu')));
      }
    }
  });
  mount(host, h('p', { class: 'muted', style: { marginBottom: '12px' } }, 'Vælg en åbning. Du spiller din sides træk, og GrejsChess svarer med teoritrækkene. Træn, til du kan dem uden fejl.'), grid);
  return null;
}

function openingRun(host, o) {
  const sans = o.moves.split(' ');
  const { board, body, foot } = layout(host, o.name, `${o.eco} · du spiller ${o.side === 'w' ? 'hvid' : 'sort'}`);
  const msg = msgBox();
  const moveList = h('div', { class: 'pz-moves small' });
  mount(body, h('p', { class: 'muted' }, o.idea), msg, moveList);
  let game;
  let errors;
  let token = 0;
  const render = () => {
    board.setPosition(game.position.board, { lastMove: game.lastMove });
    mount(moveList, game.history.map((e) => h('span', { class: 'pz-mv' }, displaySAN(e.san))));
  };
  const finish = async () => {
    board.setMovable(null);
    play('correct');
    msg.set('ok', 'Hele varianten er spillet!', errors ? `${errors} fejl undervejs.` : 'Uden fejl – flot!');
    const stats = await db.meta('openingTrainer', {});
    const st = stats[o.name] || { reps: 0, clean: 0 };
    st.reps++;
    if (!errors) st.clean++;
    stats[o.name] = st;
    await db.setMeta('openingTrainer', stats);
    await logActivity('lessons', { title: `Åbningstræning: ${o.name}`, sub: errors ? `${errors} fejl` : 'Fejlfri', link: '#/practice?tab=openings' });
  };
  const auto = async () => {
    const t = token;
    while (game.ply < sans.length && game.turn !== o.side) {
      await wait(400);
      if (t !== token) return;
      const e = game.move(sans[game.ply]);
      playMove(e.move, e.san);
      render();
    }
    if (game.ply >= sans.length) return finish();
    board.setMovable(o.side);
    msg.set('', 'Din tur', `Hvad spiller man her i ${o.name}?`);
  };
  const start = () => {
    token++;
    game = new Game();
    errors = 0;
    board.setOrientation(o.side);
    board.setArrows([]);
    render();
    auto();
  };
  board.opts.getMoves = (sq) => (game.turn === o.side && game.ply < sans.length ? game.legalMoves().filter((m) => m.from === sq) : []);
  board.opts.onMove = (mv) => {
    const want = moveFromSAN(game.position, sans[game.ply]);
    const legal = game.legalMoves().find((x) => x.from === mv.from && x.to === mv.to && (x.promo || null) === (mv.promo || null));
    if (!legal) return false;
    if (moveToUci(legal) !== moveToUci(want)) {
      errors++;
      play('wrong');
      board.flash(legal.to, 'bad');
      msg.set('bad', 'Ikke teoritrækket', errors >= 2 ? `Her spiller man ${displaySAN(sans[game.ply])}.` : 'Prøv igen.');
      if (errors >= 2) board.setArrows([{ from: want.from, to: want.to, color: 'hint' }]);
      return false;
    }
    board.setArrows([]);
    const e = game.move(legal);
    playMove(e.move, e.san);
    render();
    board.setMovable(null);
    auto();
    return true;
  };
  mount(foot, h('div', { class: 'action-bar' },
    h('button', { class: 'btn btn-sm', type: 'button', onclick: start }, icon('undo', { size: 16 }), 'Forfra'),
    h('button', { class: 'btn btn-sm', type: 'button', onclick: () => openingsView(host) }, icon('left', { size: 16 }), 'Alle åbninger')));
  start();
}

// ------------------------------------------------------------------ slutspil
async function endgamesView(host) {
  const done = await db.meta('endgamesDone', {});
  mount(host, h('p', { class: 'muted', style: { marginBottom: '12px' } }, 'Spil de vigtigste slutspil mod motoren. Motoren forsvarer sig (eller angriber) så godt den kan.'),
    h('div', { class: 'grid grid-auto' }, ENDGAMES.map((eg) => h('button', { class: 'card card-link', type: 'button', onclick: () => endgameRun(host, eg) },
      miniBoard(eg.fen, { size: 140, orientation: eg.side }),
      h('div', { class: 'row between' }, h('b', {}, eg.title), done[eg.id] ? h('span', { class: 'chip green' }, icon('check', { size: 12 }), 'Klaret') : null),
      h('div', { class: 'small faint' }, `${eg.level} · ${{ mate: 'Sæt mat', promote: 'Få en dronning', draw: 'Hold remis' }[eg.goal]}`)))));
  return null;
}

function endgameRun(host, eg) {
  const { board, body, foot } = layout(host, eg.title, eg.level);
  const msg = msgBox();
  mount(body, msg, h('ul', { class: 'tips small muted' }, eg.tips.map((t) => h('li', {}, t))));
  const runner = new EndgameRunner(board, eg);
  runner.addEventListener('status', async (e) => {
    const d = e.detail;
    if (d.state === 'won') {
      msg.set('ok', 'Klaret!', d.text);
      const map = await db.meta('endgamesDone', {});
      map[eg.id] = Date.now();
      await db.setMeta('endgamesDone', map);
      await logActivity('lessons', { title: `Slutspil: ${eg.title}`, sub: 'Klaret', link: '#/practice?tab=endgames' });
    } else if (d.state === 'lost') msg.set('bad', 'Ikke denne gang', d.text);
    else msg.set('', d.text, d.left != null ? `${d.left} træk tilbage` : '');
  });
  mount(foot, h('div', { class: 'action-bar' },
    h('button', { class: 'btn btn-sm btn-primary', type: 'button', onclick: () => runner.start() }, icon('undo', { size: 16 }), 'Start forfra'),
    h('a', { class: 'btn btn-sm', href: `#/analysis?fen=${encodeURIComponent(eg.fen)}` }, icon('analysis', { size: 16 }), 'Analysér'),
    h('button', { class: 'btn btn-sm', type: 'button', onclick: () => { runner.stop(); endgamesView(host); } }, icon('left', { size: 16 }), 'Alle slutspil')));
  runner.start();
}

// ------------------------------------------------------------------ klassiske partier
function classicsView(host) {
  mount(host, h('p', { class: 'muted', style: { marginBottom: '12px' } }, 'Berømte partier fra skakhistorien. Bladr igennem – eller gæt vinderens træk og få point.'),
    h('div', { class: 'grid grid-auto' }, CLASSICS.map((c) => {
      const g = new Game();
      for (const s of c.pgn.split(' ')) g.move(s);
      return h('button', { class: 'card card-link', type: 'button', onclick: () => classicRun(host, c) },
        miniBoard(g.fen, { size: 140, orientation: c.result === '0-1' ? 'b' : 'w' }),
        h('b', {}, c.title), h('div', { class: 'small faint' }, `${c.white} – ${c.black}`), h('div', { class: 'small faint' }, `${c.place} ${c.year} · ${c.result}`));
    })));
  return null;
}

function classicRun(host, c) {
  const sans = c.pgn.split(' ');
  const side = c.result === '0-1' ? 'b' : 'w';
  const { board, body, foot } = layout(host, c.title, `${c.white} – ${c.black}, ${c.place} ${c.year}`);
  const msg = msgBox();
  const scoreEl = h('b', {}, '0');
  const moveList = h('div', { class: 'pz-moves small' });
  let game = new Game();
  let guess = false;
  let points = 0;
  let tries = 0;
  let token = 0;
  board.setOrientation(side);
  const render = () => {
    board.setPosition(game.position.board, { lastMove: game.lastMove });
    mount(moveList, game.history.map((e, i) => h('span', { class: 'pz-mv' }, `${i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : ''}${displaySAN(e.san)}`)));
    moveList.scrollTop = moveList.scrollHeight;
  };
  const step = (n) => {
    token++;
    const target = Math.max(0, Math.min(sans.length, game.ply + n));
    const g2 = new Game();
    for (let i = 0; i < target; i++) g2.move(sans[i]);
    game = g2;
    const last = game.history.at(-1);
    if (last && n === 1) playMove(last.move, last.san);
    render();
    if (game.ply === sans.length) msg.set('ok', `Slut: ${c.result}`, c.lesson);
  };
  const auto = async () => {
    const t = token;
    while (game.ply < sans.length && game.turn !== side) {
      await wait(500);
      if (t !== token) return;
      const e = game.move(sans[game.ply]);
      playMove(e.move, e.san);
      render();
    }
    if (game.ply >= sans.length) {
      board.setMovable(null);
      msg.set('ok', `Partiet er slut – ${points} point`, c.lesson);
      return;
    }
    tries = 0;
    board.setMovable(side);
    msg.set('', 'Gæt trækket', `Hvad spillede ${side === 'w' ? c.white : c.black} her?`);
  };
  board.opts.getMoves = (sq) => (guess && game.turn === side ? game.legalMoves().filter((m) => m.from === sq) : []);
  board.opts.onMove = (mv) => {
    const want = moveFromSAN(game.position, sans[game.ply]);
    const legal = game.legalMoves().find((x) => x.from === mv.from && x.to === mv.to && (x.promo || null) === (mv.promo || null));
    if (!legal) return false;
    if (moveToUci(legal) !== moveToUci(want)) {
      tries++;
      play('wrong');
      board.flash(legal.to, 'bad');
      if (tries >= 3) {
        msg.set('bad', `Det blev spillet: ${displaySAN(sans[game.ply])}`, 'Ingen point for dette træk.');
        const e = game.move(want);
        playMove(e.move, e.san);
        render();
        board.setMovable(null);
        setTimeout(auto, 900);
        return true;
      }
      msg.set('bad', 'Ikke det træk', `${3 - tries} forsøg tilbage.`);
      return false;
    }
    const p = tries === 0 ? 3 : tries === 1 ? 2 : 1;
    points += p;
    scoreEl.textContent = String(points);
    const e = game.move(legal);
    playMove(e.move, e.san);
    play('correct');
    render();
    msg.set('ok', `Rigtigt! +${p}`, '');
    board.setMovable(null);
    setTimeout(auto, 500);
    return true;
  };
  const modeBar = h('div', { class: 'action-bar' });
  const renderFoot = () => {
    mount(foot, modeBar);
    clear(modeBar);
    if (guess) {
      modeBar.append(h('span', { class: 'chip gold' }, 'Point: ', scoreEl),
        h('button', { class: 'btn btn-sm', type: 'button', onclick: () => { guess = false; token++; board.setMovable(null); renderFoot(); } }, 'Stop gætteleg'));
    } else {
      modeBar.append(
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Første træk', onclick: () => step(-999) }, icon('first')),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Forrige træk', onclick: () => step(-1) }, icon('left')),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Næste træk', onclick: () => step(1) }, icon('right')),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Sidste træk', onclick: () => step(999) }, icon('last')),
        h('button', {
          class: 'btn btn-sm btn-primary', type: 'button', onclick: () => {
            guess = true;
            points = 0;
            scoreEl.textContent = '0';
            game = new Game();
            token++;
            render();
            renderFoot();
            auto();
          },
        }, icon('target', { size: 16 }), 'Gæt trækket'),
        h('button', { class: 'btn btn-sm', type: 'button', onclick: () => classicsView(host) }, icon('left', { size: 16 }), 'Alle partier'));
    }
  };
  mount(body, h('p', { class: 'muted small' }, c.lesson), msg, moveList);
  msg.set('', 'Bladr i partiet', 'Brug pilene – eller start gætteleg, hvor du gætter vinderens træk.');
  render();
  renderFoot();
}

// ------------------------------------------------------------------ træn en stilling
async function positionView(host, go, params) {
  const saved = (await db.getAll('positions')).sort((a, b) => b.date - a.date);
  const area = h('div');
  const editorBox = h('div');
  mount(host, editorBox, h('section', { class: 'section' }, h('h2', {}, 'Gemte stillinger'), area));
  const renderSaved = (list) => {
    clear(area);
    if (!list.length) return area.append(h('p', { class: 'muted', style: { marginTop: '8px' } }, 'Ingen gemte stillinger endnu. Brug "Gem stilling" ovenfor.'));
    area.append(h('div', { class: 'grid grid-auto', style: { marginTop: '10px' } }, list.map((p) => h('div', { class: 'card stack' },
      miniBoard(p.fen, { size: 150 }), h('b', {}, p.name), h('span', { class: 'small faint' }, fmtDate(p.date)),
      h('div', { class: 'row' },
        h('button', { class: 'btn btn-sm btn-primary', type: 'button', onclick: () => editor.load(p.fen) }, 'Åbn'),
        h('a', { class: 'btn btn-sm', href: `#/analysis?fen=${encodeURIComponent(p.fen)}` }, 'Analysér'),
        h('button', {
          class: 'icon-btn', type: 'button', 'aria-label': 'Slet stilling', title: 'Slet', onclick: async () => {
            if (!(await confirmDialog('Slet stilling?', `"${p.name}" slettes fra denne enhed.`, { ok: 'Slet', danger: true }))) return;
            await db.delete('positions', p.id);
            renderSaved((await db.getAll('positions')).sort((a, b) => b.date - a.date));
          },
        }, icon('trash', { size: 18 })))))));
  };
  const editor = positionEditor(editorBox, {
    fen: params.fen || START_FEN,
    onPlay: (fen, color, botId) => {
      const bot = botById(botId);
      const pl = profile.get();
      const r = botRating(bot, { playerRating: pl.rating });
      const botColor = color === 'w' ? 'b' : 'w';
      const ctrl = new GameController({
        mode: 'practice', fen, timeControl: 'none', assist: { ...settings.get().botAssist },
        players: { [color]: { kind: 'human', name: pl.name }, [botColor]: { kind: 'bot', name: bot.name, botId: bot.id, rating: r } },
        botRatings: { [botColor]: r },
      });
      setActive(ctrl);
      go('game');
    },
    onSave: async (fen) => {
      const name = await promptDialog('Gem stilling', { label: 'Navn', value: `Stilling ${saved.length + 1}`, maxlength: 40 });
      if (name == null) return;
      await db.put('positions', { id: uid('pos'), date: Date.now(), fen, name: name.trim().slice(0, 40) || 'Stilling' });
      toast('Stillingen er gemt.', 'success');
      renderSaved((await db.getAll('positions')).sort((a, b) => b.date - a.date));
    },
  });
  renderSaved(saved);
  return () => editor.destroy();
}

/** Stillingseditor: placér brikker, vælg tur og rokade, FEN-felt. */
export function positionEditor(host, { fen = START_FEN, onPlay, onSave, onAnalyse = null }) {
  const boardHost = h('div', { class: 'board-host' });
  let pos = parseFEN(fen, { strict: false });
  let tool = 'P';
  const board = new Board(boardHost, { movable: null, animate: false });
  const fenIn = h('input', { class: 'input mono', type: 'text', maxlength: 100, 'aria-label': 'FEN' });
  const err = h('p', { class: 'small', style: { color: 'var(--danger)', minHeight: '1.2em' } });
  const turnSel = h('select', { class: 'input', 'aria-label': 'Hvem er i trækket' }, h('option', { value: 'w' }, 'Hvid i trækket'), h('option', { value: 'b' }, 'Sort i trækket'));
  const castleBox = h('div', { class: 'row' });
  const castles = {};
  for (const [k, label] of [['K', 'Hvid O-O'], ['Q', 'Hvid O-O-O'], ['k', 'Sort O-O'], ['q', 'Sort O-O-O']]) {
    castles[k] = h('input', { type: 'checkbox', onchange: () => sync(true) });
    castleBox.append(h('label', { class: 'small row', style: { gap: '4px' } }, castles[k], label));
  }
  const palette = h('div', { class: 'palette' });
  const tools = ['K', 'Q', 'R', 'B', 'N', 'P', 'k', 'q', 'r', 'b', 'n', 'p', 'x'];
  const drawPalette = () => mount(palette, tools.map((t) => h('button', {
    type: 'button', class: `pal ${tool === t ? 'on' : ''}`, title: t === 'x' ? 'Viskelæder' : t, 'aria-label': t === 'x' ? 'Viskelæder' : `Brik ${t}`,
    onclick: () => { tool = t; drawPalette(); },
  }, t === 'x' ? icon('trash', { size: 18 }) : h('img', { src: pieceURL(settings.get().pieceSet, t === t.toUpperCase() ? 'w' : 'b', t.toLowerCase()), alt: '' }))));
  drawPalette();
  const botSel = h('select', { class: 'input', 'aria-label': 'Bot' }, BOTS.filter((b) => !b.adaptive).map((b) => h('option', { value: b.id, selected: b.id === 'grejs-taktiker' }, `${b.name} (${b.rating})`)));
  const colorSel = h('select', { class: 'input', 'aria-label': 'Din farve' }, h('option', { value: 'turn' }, 'Jeg spiller siden i trækket'), h('option', { value: 'w' }, 'Jeg spiller hvid'), h('option', { value: 'b' }, 'Jeg spiller sort'));

  const currentFEN = () => toFEN({ ...pos, turn: turnSel.value, castling: { K: castles.K.checked, Q: castles.Q.checked, k: castles.k.checked, q: castles.q.checked }, ep: null, halfmove: 0, fullmove: 1 });
  const validate = () => {
    try {
      parseFEN(currentFEN());
      err.textContent = '';
      return true;
    } catch (e) {
      err.textContent = e instanceof FenError ? e.message : 'Ugyldig stilling.';
      return false;
    }
  };
  const sync = (fromControls = false) => {
    if (!fromControls) {
      turnSel.value = pos.turn;
      for (const k of ['K', 'Q', 'k', 'q']) castles[k].checked = !!pos.castling[k];
    }
    board.setPosition(pos.board, { animate: false });
    fenIn.value = currentFEN();
    validate();
  };
  board.opts.onSquareClick = (sq) => {
    const piece = tool === 'x' ? '' : tool;
    pos = { ...pos, board: pos.board.slice() };
    pos.board[sq] = pos.board[sq] === piece ? '' : piece;
    sync(true);
  };
  turnSel.addEventListener('change', () => sync(true));
  fenIn.addEventListener('change', () => {
    try {
      pos = parseFEN(fenIn.value.trim(), { strict: false });
      sync();
    } catch (e) {
      err.textContent = e.message;
    }
  });
  const load = (f) => {
    pos = parseFEN(f, { strict: false });
    sync();
  };
  const btn = (label, ic, fn, kind = '') => h('button', { class: `btn btn-sm ${kind ? `btn-${kind}` : ''}`, type: 'button', onclick: fn }, ic ? icon(ic, { size: 16 }) : null, label);
  mount(host, h('div', { class: 'play-layout' }, h('div', { class: 'board-col' }, boardHost, palette),
    h('aside', { class: 'side-panel' }, h('div', { class: 'sp-head' }, icon('edit'), h('strong', {}, 'Stillingseditor')),
      h('div', { class: 'sp-body stack', style: { padding: '14px' } },
        h('p', { class: 'small muted' }, 'Vælg en brik nedenfor brættet og klik på felterne. Klik igen for at fjerne den.'),
        h('div', { class: 'row' }, btn('Startstilling', 'board', () => load(START_FEN)), btn('Tomt bræt', 'trash', () => load('4k3/8/8/8/8/8/8/4K3 w - - 0 1')), btn('Vend', 'flip', () => board.flip())),
        turnSel, castleBox, h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'FEN'), fenIn), err,
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Spil fra stillingen mod'), botSel, colorSel)),
      h('div', { class: 'sp-foot' }, h('div', { class: 'action-bar' },
        btn('Spil mod bot', 'play', () => {
          if (!validate()) return toast('Stillingen er ikke gyldig endnu.', 'error');
          const f = currentFEN();
          const color = colorSel.value === 'turn' ? turnSel.value : colorSel.value;
          onPlay?.(f, color, botSel.value);
        }, 'primary'),
        h('a', { class: 'btn btn-sm', href: '#', onclick: (e) => { e.preventDefault(); if (!validate()) return toast('Stillingen er ikke gyldig endnu.', 'error'); if (onAnalyse) onAnalyse(currentFEN()); else location.hash = `#/analysis?fen=${encodeURIComponent(currentFEN())}`; } }, icon('analysis', { size: 16 }), 'Analysér'),
        btn('Gem stilling', 'download', () => (validate() ? onSave?.(currentFEN()) : toast('Stillingen er ikke gyldig endnu.', 'error'))))))));
  sync();
  return { load, destroy: () => board.destroy(), fen: currentFEN };
}

export { sqName };
