// GrejsSpider – spilsiden: værktøjslinje, status, bord, pause og sejr.

import { h, formatTime } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast, hideToast, openDialog } from '../ui/ui.js';
import { Board } from '../ui/board.js';
import { difficultyOf, SETS_TO_WIN, SUITS } from '../deck.js';
import { checkDeal } from '../rules.js';
import { findHints, stuckInfo, describeMove } from '../hints.js';
import { requestBestMove } from '../solver-client.js';
import { displayScore } from '../scoring.js';
import { getSettings, onSettingsChange, motionEnabled } from '../settings.js';
import { recordGame } from '../statistics.js';
import { play } from '../sound.js';
import { newGameDialog, suitBadge } from './new-game.js';

export function render(root, app) {
  const session = app.session;
  if (!session) {
    // Intet spil i gang – tilbage til forsiden (kan ske ved direkte link).
    queueMicrotask(() => app.go(''));
    return null;
  }

  // ------------------------------------------------------------ opbygning
  const btn = (id, ic, label, onclick, extra = {}) =>
    h('button.tool', { type: 'button', id, onclick, title: extra.title || label, 'aria-label': extra.aria || label, html: `${icon(ic)}<span>${label}</span>` });

  const bUndo = btn('t-undo', 'undo', 'Fortryd', () => undo(), { title: 'Fortryd (Ctrl+Z)' });
  const bHint = btn('t-hint', 'bulb', 'Tip', () => hint(), { title: 'Tip (H)' });
  const bDeal = btn('t-deal', 'deal', 'Del ud', () => deal(), { title: 'Del nye kort ud (D)' });
  const bPause = btn('t-pause', 'pause', 'Pause', () => togglePause(), { title: 'Pause (P)' });
  const bNew = btn('t-new', 'plus', 'Nyt spil', () => openNew(), { title: 'Nyt spil (N)' });
  const bRules = btn('t-rules', 'book', 'Regler', () => app.go('regler'));
  const bSettings = btn('t-settings', 'settings', 'Indstillinger', () => app.go('indstillinger'));

  const stat = (label, cls) => {
    const v = h('b', '–');
    return { el: h(`div.stat.${cls}`, h('span', label), v), v };
  };
  const sScore = stat('Point', 'st-score');
  const sTime = stat('Tid', 'st-time');
  const sMoves = stat('Træk', 'st-moves');
  const sDeals = stat('Uddelinger', 'st-deals');
  const sSets = stat('Sekvenser', 'st-sets');
  const diff = difficultyOf(session.state.suitCount);
  const sDiff = h(
    'div.stat.st-diff',
    { title: session.verified ? 'Computeren har vundet dette spil – det kan altså vindes.' : 'Tilfældigt spil' },
    h('span', 'Sværhedsgrad'),
    h('b', suitBadge(diff.suits), ` ${diff.label}`, session.verified ? h('i.verified', { 'aria-label': 'vindbart spil' }, '✓') : null)
  );

  const toolbar = h('div.toolbar.main-tools', { role: 'toolbar', 'aria-label': 'Spilhandlinger' }, bNew, bUndo, bHint, bDeal, bPause);
  const sideTools = h('div.toolbar.side-tools', { role: 'toolbar', 'aria-label': 'Regler og indstillinger' }, bRules, bSettings);
  const statusBar = h('div.statusbar', { role: 'group', 'aria-label': 'Spilstatus' }, sScore.el, sTime.el, sMoves.el, sDeals.el, sSets.el, sDiff);
  const banner = h('div.banner', { hidden: true, role: 'status' });
  const scroller = h('div.table-scroll');
  const pauseOverlay = h(
    'div.pause-overlay',
    { hidden: true },
    h(
      'div.pause-card',
      h('div.pause-ico', { html: icon('pause') }),
      h('h2', 'Pause'),
      h('p', 'Uret er stoppet. Kortene er skjult, mens du holder pause.'),
      h('button.btn.primary.big', { type: 'button', onclick: () => togglePause(false), html: `${icon('play')}<span>Fortsæt</span>` })
    )
  );
  const live = h('div.sr-only', { 'aria-live': 'polite', id: 'game-live' });
  const wrap = h('div.game', h('div.game-head', toolbar, statusBar, sideTools), banner, h('div.table-wrap', scroller, pauseOverlay), live);
  root.append(wrap);

  const board = new Board(scroller, {
    onMove: (from, index, to) => perform({ type: 'move', from, index, to }),
    onDeal: () => deal(),
    onInvalid: (reason) => {
      play('error');
      toast(reason, { kind: 'warn' });
    },
    onAnnounce: (text) => (live.textContent = text),
    getSettings,
  });

  // ------------------------------------------------------------ tilstand
  let hintList = null;
  let hintIdx = 0;
  let stagedTimer = null;
  let lastStuckText = '';
  let ended = false;

  function updateStatus() {
    const st = session.state;
    const s = getSettings();
    sScore.v.textContent = displayScore(st.score, s.allowNegativeScore);
    sMoves.v.textContent = st.moves;
    sDeals.v.textContent = `${st.deals}/5`;
    sSets.v.textContent = `${st.completed.length}/${SETS_TO_WIN}`;
    sTime.v.textContent = formatTime(session.elapsed);
    bUndo.disabled = !session.canUndo();
    const dealCheck = checkDeal(st);
    bDeal.disabled = !st.stock.length || st.won;
    bDeal.title = st.stock.length ? (dealCheck.ok ? 'Del nye kort ud (D)' : dealCheck.reason) : 'Bunken er tom';
    bDeal.querySelector('span').textContent = st.stock.length ? `Del ud (${st.stock.length / 10})` : 'Del ud';
    bHint.disabled = st.won;
    bPause.disabled = st.won;
  }

  function tick() {
    sTime.v.textContent = formatTime(session.elapsed);
  }

  function showBanner(info) {
    if (!info || !getSettings().showHelp) {
      banner.hidden = true;
      lastStuckText = '';
      return;
    }
    if (info.text === lastStuckText && !banner.hidden) return;
    lastStuckText = info.text;
    banner.textContent = '';
    banner.append(h('span.banner-ico', { html: icon(info.stuck ? 'flag' : 'bulb') }), h('span.banner-text', info.text));
    const acts = h('span.banner-actions');
    if (info.canDeal) acts.append(h('button.btn.small', { type: 'button', onclick: () => deal() }, 'Del ud'));
    if (info.stuck) {
      if (session.canUndo()) acts.append(h('button.btn.small.ghost', { type: 'button', onclick: () => undo() }, 'Fortryd'));
      acts.append(h('button.btn.small', { type: 'button', onclick: () => openNew() }, 'Nyt spil'));
    }
    banner.append(acts);
    banner.hidden = false;
  }

  /** Tegner tilstanden. `res` er resultatet fra spilmotoren (til animation). */
  function draw(res) {
    clearTimeout(stagedTimer);
    hintList = null;
    hintIdx = 0;
    board.clearHint();
    if (res && res.staged) {
      const moved = res.events.find((e) => e.type === 'deal');
      const wait = board.render(res.staged, moved ? { staggerIds: moved.ids, stagger: 45 } : {});
      stagedTimer = setTimeout(() => {
        const ids = res.events.filter((e) => e.type === 'complete').flatMap((e) => e.ids.slice().reverse());
        board.render(session.state, { staggerIds: ids, stagger: 28 });
        stagedTimer = null;
      }, Math.max(260, wait));
    } else if (res) {
      const dealt = res.events.find((e) => e.type === 'deal');
      board.render(session.state, dealt ? { staggerIds: dealt.ids, stagger: 45 } : {});
    } else {
      board.render(session.state, { animate: false });
    }
    updateStatus();
    showBanner(stuckInfo(session.state));
  }

  function flushStaged() {
    if (stagedTimer) {
      clearTimeout(stagedTimer);
      stagedTimer = null;
      board.render(session.state, { animate: false });
    }
  }

  // ------------------------------------------------------------ handlinger
  function perform(action) {
    if (session.paused || session.state.won) return { ok: false, reason: session.paused ? 'Spillet er sat på pause.' : 'Spillet er slut.' };
    flushStaged();
    const res = session.perform(action);
    if (!res.ok) return res;
    hideToast();
    session.startClock();
    const types = new Set(res.events.map((e) => e.type));
    if (types.has('deal')) play('deal');
    else play('move');
    if (types.has('flip')) setTimeout(() => play('flip'), 120);
    if (types.has('complete')) {
      setTimeout(() => play('complete'), 300);
      const n = session.state.completed.length;
      if (!types.has('win')) toast(`Sekvens færdig! ${n} af ${SETS_TO_WIN} – ${SETS_TO_WIN - n} tilbage.`, { kind: 'good' });
    }
    draw(res);
    app.save();
    if (types.has('win')) onWin();
    return res;
  }

  function deal() {
    const check = checkDeal(session.state);
    if (!check.ok) {
      play('error');
      toast(check.reason, { kind: 'warn' });
      return check;
    }
    return perform({ type: 'deal' });
  }

  function undo() {
    if (session.paused) return;
    flushStaged();
    if (!session.undo()) {
      toast('Der er ikke mere at fortryde.');
      return;
    }
    play('move');
    board.select(null);
    clearTimeout(stagedTimer);
    hintList = null;
    board.render(session.state);
    updateStatus();
    showBanner(stuckInfo(session.state));
    app.save();
  }

  let hintToken = 0;

  /** Spørger løseren om det bedste træk og lægger det forrest i tip-listen. */
  async function buildHints(st) {
    let list = findHints(st);
    const thinking = setTimeout(() => toast('Leder efter det bedste træk …', { ms: 2500 }), 300);
    let best = null;
    try {
      best = await Promise.race([requestBestMove(st), new Promise((r) => setTimeout(() => r(null), 3000))]);
    } catch {
      best = null;
    }
    clearTimeout(thinking);
    if (best && best.solved && best.move) {
      const m = best.move;
      const first =
        m.type === 'deal'
          ? { kind: 'deal', useful: true, text: 'Bedste træk: del nye kort ud fra bunken.' }
          : { kind: 'move', move: { from: m.from, index: m.index, to: m.to }, useful: true, text: describeMove(st, m).replace('Du kan flytte', 'Bedste træk: flyt') };
      const same = (x) => x.kind === first.kind && (x.kind === 'deal' || (x.move.from === m.from && x.move.index === m.index && x.move.to === m.to));
      list = [first, ...list.filter((x) => !same(x))];
    } else if (best && !best.solved && session.verified && list.length) {
      list[0] = { ...list[0], text: `${list[0].text} Computeren kan ikke finde en vej til sejr herfra – overvej at fortryde nogle træk.` };
    }
    return list;
  }

  async function hint() {
    if (session.paused || session.state.won) return;
    flushStaged();
    if (!hintList) {
      const st = session.state;
      const token = ++hintToken;
      const list = await buildHints(st);
      if (token !== hintToken || session.state !== st || session.paused) return; // stillingen er ændret imens
      hintList = list;
      hintIdx = 0;
    }
    if (!hintList.length) {
      board.showHint(null);
      const info = stuckInfo(session.state);
      toast(info ? info.text : 'Der er ingen mulige træk.', { kind: 'warn', ms: 5000 });
      return;
    }
    const hnt = hintList[hintIdx % hintList.length];
    hintIdx++;
    session.hintsUsed++;
    board.showHint(hnt);
    play('hint');
    const more = hintList.length > 1 ? ` (tip ${((hintIdx - 1) % hintList.length) + 1} af ${hintList.length})` : '';
    toast(hnt.text + more, { ms: 4000 });
  }

  function togglePause(force) {
    if (session.state.won) return;
    const p = force ?? !session.paused;
    session.setPaused(p);
    pauseOverlay.hidden = !p;
    scroller.classList.toggle('paused', p);
    bPause.innerHTML = `${icon(p ? 'play' : 'pause')}<span>${p ? 'Fortsæt' : 'Pause'}</span>`;
    bPause.setAttribute('aria-label', p ? 'Fortsæt' : 'Pause');
    bPause.setAttribute('aria-pressed', String(p));
    if (p) {
      [bUndo, bHint, bDeal].forEach((b) => (b.disabled = true));
      board.select(null);
      board.clearHint();
      pauseOverlay.querySelector('button').focus();
    } else {
      updateStatus();
    }
    tick();
    app.save();
  }

  async function openNew() {
    const wasPaused = session.paused;
    session.stopClock();
    const started = await newGameDialog(app);
    if (!started && !wasPaused && !ended) session.startClock();
  }

  // ------------------------------------------------------------ sejr
  function onWin() {
    ended = true;
    session.stopClock();
    const s = getSettings();
    const st = session.state;
    const score = displayScore(st.score, s.allowNegativeScore);
    let records = {};
    if (!session.recorded) {
      session.recorded = true;
      records = recordGame({ suits: st.suitCount, won: true, score, ms: session.elapsed, moves: st.moves, sets: st.completed.length }).records;
    }
    app.save(); // fjerner det gemte spil
    setTimeout(() => play('win'), 500);
    const delay = motionEnabled() ? 900 : 100;
    if (s.winAnimation && motionEnabled()) setTimeout(() => celebrate(wrap), 400);
    setTimeout(() => showWinDialog(score, records), delay);
  }

  function showWinDialog(score, records) {
    const st = session.state;
    const d = difficultyOf(st.suitCount);
    const recText = [];
    if (records.score) recText.push('bedste score');
    if (records.time) recText.push('hurtigste spil');
    if (records.moves) recText.push('færrest træk');
    openDialog({
      title: 'Du vandt!',
      labelledIcon: 'trophy',
      className: 'win-dialog',
      build: (close) => [
        h('p.win-lead', `Alle ${SETS_TO_WIN} sekvenser er samlet. Flot spillet!`),
        h(
          'dl.win-stats',
          h('div', h('dt', 'Point'), h('dd', String(score))),
          h('div', h('dt', 'Tid'), h('dd', formatTime(session.elapsed))),
          h('div', h('dt', 'Træk'), h('dd', String(st.moves))),
          h('div', h('dt', 'Sværhedsgrad'), h('dd', suitBadge(d.suits), ` ${d.label}`))
        ),
        recText.length ? h('p.win-record', h('span', { html: icon('trophy') }), `Ny personlig rekord: ${recText.join(', ')}!`) : null,
        h(
          'div.dialog-actions',
          h('button.btn.ghost', { type: 'button', onclick: () => close('menu') }, 'Tilbage til menu'),
          h('button.btn.primary', { type: 'button', 'data-autofocus': true, onclick: () => close('again') }, 'Spil igen')
        ),
      ],
    }).then((choice) => {
      if (choice === 'again') app.newGame(st.suitCount);
      else if (choice === 'menu') {
        app.session = null;
        app.go('');
      }
    });
  }

  // ------------------------------------------------------------ tastatur
  function onKey(e) {
    if (document.querySelector('dialog[open]')) return;
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === 'p') togglePause();
    else if (session.paused) return;
    else if (k === 'u' || k === 'backspace') undo();
    else if (k === 'h') hint();
    else if (k === 'd') deal();
    else if (k === 'n') openNew();
    else return;
    e.preventDefault();
  }

  // ------------------------------------------------------------ synlighed og tid
  function onVisibility() {
    if (document.hidden) {
      session.stopClock();
      app.save();
    } else if (!session.paused && !ended) {
      session.startClock();
    }
  }

  const offSettings = onSettingsChange(() => {
    board.render(session.state, { animate: false });
    updateStatus();
    showBanner(stuckInfo(session.state));
  });

  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onVisibility);
  const timer = setInterval(tick, 500);

  // ------------------------------------------------------------ første tegning
  const fresh = app.freshDeal;
  app.freshDeal = false;
  requestAnimationFrame(() => {
    if (fresh) {
      board.render(session.state, { fromStock: true });
      play('deal');
    } else board.render(session.state, { animate: false });
    updateStatus();
    showBanner(stuckInfo(session.state));
  });
  updateStatus();
  if (session.state.won) ended = true;
  else if (!document.hidden) session.startClock();
  if (session.paused) togglePause(true);

  return () => {
    clearInterval(timer);
    clearTimeout(stagedTimer);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVisibility);
    offSettings();
    session.stopClock();
    app.save();
    board.destroy();
    hideToast();
    document.querySelectorAll('.celebrate').forEach((el) => el.remove());
  };
}

/** Afdæmpet vinderanimation: kulørsymboler, der daler roligt ned. */
function celebrate(container) {
  const layer = h('div.celebrate', { 'aria-hidden': 'true' });
  const syms = Object.values(SUITS);
  for (let i = 0; i < 36; i++) {
    const s = syms[i % syms.length];
    const el = h(`span.${s.color}`, s.symbol);
    el.style.left = `${Math.random() * 100}%`;
    el.style.animationDelay = `${Math.random() * 1.6}s`;
    el.style.animationDuration = `${3 + Math.random() * 2.5}s`;
    el.style.fontSize = `${16 + Math.random() * 26}px`;
    el.style.setProperty('--drift', `${(Math.random() - 0.5) * 120}px`);
    layer.append(el);
  }
  container.append(layer);
  setTimeout(() => layer.remove(), 7000);
}
