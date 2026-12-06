// "Opgaver": vurderede opgaver, dagens opgave, temaer, Puzzle Rush og favoritter/historik.

import { h, mount, clear, fmtDate, localDateKey } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast, tabs } from '../ui/ui.js';
import { Board } from '../chess/board-ui.js';
import { PuzzleRunner, THEME_LABEL } from '../puzzles/puzzle-runner.js';
import { PUZZLES, puzzleById, dailyPuzzle, nextRated, saveAttempt, toggleFavorite, allRecords, themeCounts } from '../puzzles/puzzle-store.js';
import { profile, db, logActivity } from '../storage.js';
import { displaySAN } from '../chess/notation.js';
import { miniBoard } from '../ui/mini-board.js';
import { play } from '../ui/sound.js';
import { checkBadges } from '../profile/records.js';
import { renderProfileBox } from '../app.js';

export default {
  title: 'Opgaver',
  wide: true,
  async render(root, params, { go }) {
    let cleanup = null;
    const body = h('div');
    const tabList = [
      { id: 'rated', label: 'Opgaver', icon: 'puzzle' },
      { id: 'daily', label: 'Dagens opgave', icon: 'calendar' },
      { id: 'themes', label: 'Temaer', icon: 'target' },
      { id: 'rush', label: 'Puzzle Rush', icon: 'bolt' },
      { id: 'mine', label: 'Favoritter og historik', icon: 'star' },
    ];
    const show = async (id, extra = {}) => {
      cleanup?.();
      cleanup = null;
      clear(body);
      if (id === 'rated') cleanup = await ratedView(body, extra);
      else if (id === 'daily') cleanup = await dailyView(body);
      else if (id === 'themes') cleanup = await themesView(body, show);
      else if (id === 'rush') cleanup = await rushView(body);
      else cleanup = await mineView(body, show);
    };
    const start = tabList.some((t) => t.id === params.tab) ? params.tab : 'rated';
    mount(root, h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Opgaver'),
      h('p', {}, `${PUZZLES.length} originale opgaver lavet til GrejsChess. Din opgaverating er lokal: `, h('b', {}, String(profile.get().puzzleRating))))),
    tabs(tabList, start, (id) => show(id)), h('div', { style: { marginTop: '16px' } }, body));
    await show(start, { id: params.id, theme: params.theme });
    return () => cleanup?.();
  },
};

// ------------------------------------------------------------------ fælles opgavevisning

/**
 * Bygger bræt + panel for en opgave. opts: { title, rated, mode, onNext, extraInfo }
 * Returnerer { runner, destroy }.
 */
function puzzleScreen(host, pz, opts = {}) {
  const boardHost = h('div', { class: 'board-host' });
  const status = h('div', { class: 'pz-status' });
  const movesBox = h('div', { class: 'pz-moves small' });
  const actions = h('div', { class: 'action-bar' });
  const info = h('div', { class: 'row', style: { flexWrap: 'wrap' } });
  const panel = h('aside', { class: 'side-panel pz-panel' },
    h('div', { class: 'sp-head' }, icon('puzzle'), h('div', { class: 'grow' }, h('strong', {}, opts.title || 'Opgave'), h('div', { class: 'small faint' }, `Sværhedsgrad ${pz.rating}`)),
      h('button', { class: 'icon-btn', type: 'button', title: 'Vend brættet', 'aria-label': 'Vend brættet', onclick: () => board.flip() }, icon('flip'))),
    h('div', { class: 'sp-body', style: { padding: '14px' } }, status, info, movesBox),
    h('div', { class: 'sp-foot' }, actions));
  mount(host, h('div', { class: 'play-layout' }, h('div', { class: 'board-col' }, boardHost), panel));
  const board = new Board(boardHost, { movable: null });
  const runner = new PuzzleRunner(board, pz);
  let solved = false;
  let hintText = null;

  const showThemes = () => {
    clear(info);
    if (!solved) return;
    for (const t of pz.themes || []) info.append(h('span', { class: 'chip' }, THEME_LABEL[t] || t));
  };
  const setStatus = (kind, title, text = '') => {
    mount(status, h('div', { class: `pz-msg ${kind}` },
      icon(kind === 'ok' ? 'check' : kind === 'bad' ? 'x' : kind === 'done' ? 'trophy' : 'pawn', { size: 22 }),
      h('div', {}, h('b', {}, title), text ? h('div', { class: 'small' }, text) : null)));
  };
  const renderMoves = () => {
    mount(movesBox, runner.history.map((e) => h('span', { class: `pz-mv ${e.by}` }, displaySAN(e.san))));
  };
  const renderActions = () => {
    clear(actions);
    if (!solved) {
      actions.append(h('button', {
        class: 'btn btn-sm', type: 'button', onclick: () => {
          hintText = runner.hint();
          if (hintText) setStatus('', 'Tip', hintText);
        },
      }, icon('bulb', { size: 16 }), 'Tip'));
      actions.append(h('button', { class: 'btn btn-sm', type: 'button', onclick: () => runner.showSolution() }, icon('eye', { size: 16 }), 'Vis løsning'));
    } else {
      if (opts.onNext) actions.append(h('button', { class: 'btn btn-primary', type: 'button', onclick: opts.onNext }, icon('right', { size: 16 }), opts.nextLabel || 'Næste opgave'));
      actions.append(h('button', {
        class: 'btn btn-sm', type: 'button', onclick: () => {
          runner.stop();
          opts.onRetry?.();
        },
      }, icon('undo', { size: 16 }), 'Prøv igen'));
      actions.append(h('a', { class: 'btn btn-sm', href: `#/analysis?fen=${encodeURIComponent(pz.fen)}` }, icon('analysis', { size: 16 }), 'Analysér'));
    }
    actions.append(favBtn(pz.id));
  };
  runner.addEventListener('ready', () => setStatus('', `${runner.side === 'w' ? 'Hvid' : 'Sort'} i trækket`, 'Find det bedste træk.'));
  runner.addEventListener('correct', () => {
    setStatus('ok', 'Rigtigt!', 'Bliv ved …');
    renderMoves();
  });
  runner.addEventListener('update', renderMoves);
  runner.addEventListener('wrong', (e) => {
    setStatus('bad', `${displaySAN(e.detail.san)} er ikke løsningen`, opts.rated && runner.mistakes === 1 ? 'Opgaven tæller som ikke løst, men du kan prøve igen.' : 'Prøv igen.');
    opts.onWrong?.(e.detail);
  });
  runner.addEventListener('solved', async (e) => {
    solved = true;
    renderMoves();
    showThemes();
    renderActions();
    const d = e.detail;
    if (d.shown) setStatus('bad', 'Løsningen er vist', 'Prøv en ny opgave – du lærer mest af selv at finde trækket.');
    else setStatus(d.clean ? 'done' : 'ok', d.clean ? 'Løst!' : 'Løst – med hjælp', d.clean ? 'Flot klaret i første forsøg.' : `${d.mistakes} fejl, ${d.hints} tip.`);
    const res = await opts.onSolved?.(d);
    if (res?.before != null) {
      const diff = res.after - res.before;
      status.append(h('p', { class: `small rating-change ${diff >= 0 ? 'up' : 'down'}`, style: { marginTop: '8px' } },
        `Opgaverating ${res.after} (${diff >= 0 ? '+' : ''}${diff})`));
      renderProfileBox();
    }
  });
  renderActions();
  runner.start();
  return { runner, board, destroy: () => { runner.stop(); board.destroy(); } };
}

function favBtn(id) {
  const btn = h('button', { class: 'icon-btn', type: 'button', title: 'Favorit', 'aria-label': 'Gem som favorit' }, icon('star'));
  db.get('puzzles', id).then((r) => btn.classList.toggle('on', !!r?.fav));
  btn.addEventListener('click', async () => {
    const on = await toggleFavorite(id);
    btn.classList.toggle('on', on);
    toast(on ? 'Gemt som favorit.' : 'Fjernet fra favoritter.');
  });
  return btn;
}

// ------------------------------------------------------------------ vurderede opgaver
async function ratedView(host, { id } = {}) {
  let screen = null;
  const seen = new Set();
  const load = async (pz) => {
    screen?.destroy();
    seen.add(pz.id);
    let counted = false;
    let failed = false;
    screen = puzzleScreen(host, pz, {
      title: 'Vurderet opgave', rated: true,
      onWrong: async () => {
        if (!counted) {
          counted = true;
          failed = true;
          await saveAttempt(pz, { solved: false, clean: false, rated: true });
          renderProfileBox();
        }
      },
      onSolved: async (d) => {
        if (counted) {
          if (!d.shown) await saveAttempt(pz, { solved: true, clean: false, rated: false });
          return null;
        }
        counted = true;
        return saveAttempt(pz, { solved: !d.shown, clean: d.clean && !failed, rated: true });
      },
      onNext: async () => load(await nextRated(seen)),
      onRetry: () => load(pz),
    });
  };
  await load(puzzleById(id) || (await nextRated(seen)));
  return () => screen?.destroy();
}

// ------------------------------------------------------------------ dagens opgave
async function dailyView(host) {
  const { key, puzzle } = dailyPuzzle();
  const done = await db.meta('dailyDone', {});
  const top = h('div', { class: 'row between', style: { marginBottom: '12px' } },
    h('div', {}, h('h2', {}, 'Dagens opgave'), h('p', { class: 'muted small' }, `${fmtDate(Date.now(), { weekday: 'long', day: 'numeric', month: 'long' })} · samme opgave hele dagen, også offline`)),
    calendar(done));
  const area = h('div');
  mount(host, top, area);
  let screen = null;
  const load = () => {
    screen?.destroy();
    screen = puzzleScreen(area, puzzle, {
      title: 'Dagens opgave',
      onSolved: async (d) => {
        if (!d.shown) {
          const map = await db.meta('dailyDone', {});
          if (!map[key]) {
            map[key] = { at: Date.now(), clean: d.clean };
            await db.setMeta('dailyDone', map);
            await saveAttempt(puzzle, { solved: true, clean: d.clean, mode: 'daily' });
            mount(top.lastChild, calendar(map));
          }
        }
        return null;
      },
      onRetry: load,
    });
  };
  if (done[key]) toast('Du har allerede løst dagens opgave – prøv den gerne igen.');
  load();
  return () => screen?.destroy();
}

function calendar(done) {
  const box = h('div', { class: 'mini-cal', title: 'Løste dagsopgaver de sidste 4 uger' });
  const d = new Date();
  d.setDate(d.getDate() - 27);
  for (let i = 0; i < 28; i++) {
    const k = localDateKey(d);
    box.append(h('span', { class: done[k] ? 'on' : '', title: `${k}${done[k] ? ' – løst' : ''}` }));
    d.setDate(d.getDate() + 1);
  }
  return h('div', {}, box);
}

// ------------------------------------------------------------------ temaer
async function themesView(host, show) {
  const counts = themeCounts();
  const recs = await allRecords();
  const order = ['mateIn1', 'mateIn2', 'mateIn3', 'fork', 'hanging', 'sacrifice', 'promotion', 'backRank', 'quiet', 'defense', 'material', 'check', 'endgame', 'middlegame', 'opening'];
  const grid = h('div', { class: 'grid grid-auto' });
  for (const t of order) {
    if (!counts.get(t)) continue;
    const list = PUZZLES.filter((p) => p.themes.includes(t));
    const solved = list.filter((p) => recs.get(p.id)?.solved).length;
    grid.append(h('button', { class: 'card card-link theme-card', type: 'button', onclick: () => themeRun(host, t, show) },
      h('h3', {}, THEME_LABEL[t] || t), h('p', { class: 'small faint' }, `${list.length} opgaver · ${solved} løst`),
      h('div', { class: 'progress' }, h('i', { style: { width: `${Math.round((solved / list.length) * 100)}%` } }))));
  }
  mount(host, h('p', { class: 'muted', style: { marginBottom: '12px' } }, 'Træn et bestemt tema. Temaopgaver påvirker ikke din opgaverating.'), grid);
  return null;
}

function themeRun(host, theme, show) {
  const list = PUZZLES.filter((p) => p.themes.includes(theme)).sort((a, b) => a.rating - b.rating);
  let i = 0;
  let screen = null;
  const area = h('div');
  mount(host, h('div', { class: 'row', style: { marginBottom: '12px' } },
    h('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: () => { screen?.destroy(); show('themes'); } }, icon('left', { size: 16 }), 'Alle temaer'),
    h('h2', {}, THEME_LABEL[theme] || theme)), area);
  const load = () => {
    screen?.destroy();
    const pz = list[i % list.length];
    screen = puzzleScreen(area, pz, {
      title: `${THEME_LABEL[theme] || theme} · ${(i % list.length) + 1}/${list.length}`,
      onSolved: (d) => saveAttempt(pz, { solved: !d.shown, clean: d.clean, mode: 'theme' }).then(() => null),
      onNext: () => {
        i++;
        load();
      },
      onRetry: load,
    });
  };
  load();
}

// ------------------------------------------------------------------ Puzzle Rush
async function rushView(host) {
  const best = await db.meta('rushBest', {});
  const modes = [
    { id: '3', title: '3 minutter', text: 'Løs så mange som muligt på 3 minutter. Tre fejl, og det er slut.', ms: 180000 },
    { id: '5', title: '5 minutter', text: 'Lidt mere tid – samme regler.', ms: 300000 },
    { id: 'survival', title: 'Overlevelse', text: 'Ingen tidsgrænse. Opgaverne bliver sværere, indtil du laver tre fejl.', ms: null },
  ];
  mount(host, h('div', { class: 'grid grid-3' }, modes.map((m) => h('div', { class: 'card stack' },
    h('div', { class: 'row between' }, h('h3', {}, m.title), h('span', { class: 'chip gold' }, icon('trophy', { size: 14 }), `Rekord ${best[m.id] || 0}`)),
    h('p', { class: 'muted small' }, m.text),
    h('button', { class: 'btn btn-primary', type: 'button', onclick: () => rushRun(host, m) }, icon('bolt', { size: 18 }), 'Start')))),
  h('p', { class: 'small faint', style: { marginTop: '12px' } }, 'Puzzle Rush påvirker ikke din opgaverating. Rekorder gemmes lokalt.'));
  return null;
}

function rushRun(host, mode) {
  let score = 0;
  let lives = 3;
  let level = 0;
  let screen = null;
  let timer = null;
  const endAt = mode.ms ? Date.now() + mode.ms : null;
  const used = new Set();
  const sorted = PUZZLES.slice().sort((a, b) => a.rating - b.rating);
  const scoreEl = h('b', {}, '0');
  const livesEl = h('span', { class: 'rush-lives' });
  const clockEl = h('span', { class: 'clock active', style: { minWidth: '90px' } }, mode.ms ? '' : '∞');
  const area = h('div');
  const drawLives = () => mount(livesEl, [0, 1, 2].map((i) => h('span', { class: i < 3 - lives ? 'x' : '' }, i < 3 - lives ? '✗' : '●')));
  mount(host, h('div', { class: 'rush-bar card row between' },
    h('div', { class: 'row' }, icon('bolt'), h('span', {}, 'Point: '), scoreEl), livesEl, clockEl), area);
  drawLives();

  const pick = () => {
    // Sværhedsgraden stiger med antallet af løste opgaver.
    const target = 500 + level * 70;
    const pool = sorted.filter((p) => !used.has(p.id));
    if (!pool.length) return null;
    pool.sort((a, b) => Math.abs(a.rating - target) - Math.abs(b.rating - target));
    const pz = pool[Math.floor(Math.random() * Math.min(4, pool.length))];
    used.add(pz.id);
    return pz;
  };
  const finish = async (reason) => {
    clearInterval(timer);
    screen?.destroy();
    const best = await db.meta('rushBest', {});
    const record = score > (best[mode.id] || 0);
    if (record) {
      best[mode.id] = score;
      await db.setMeta('rushBest', best);
    }
    await logActivity('puzzles', { title: `Puzzle Rush (${mode.title}): ${score} point`, sub: record ? 'Ny rekord!' : '', link: '#/puzzles?tab=rush' });
    await checkBadges();
    play(record ? 'win' : 'draw');
    mount(area, h('div', { class: 'card', style: { textAlign: 'center', maxWidth: '480px', margin: '24px auto' } },
      icon('trophy', { size: 44 }), h('h2', {}, `${score} point`), h('p', { class: 'muted' }, reason),
      record ? h('p', { class: 'chip gold' }, 'Ny rekord!') : h('p', { class: 'small faint' }, `Rekord: ${best[mode.id] || 0}`),
      h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '12px' } },
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => rushRun(host, mode) }, 'Spil igen'),
        h('button', { class: 'btn', type: 'button', onclick: () => rushView(host) }, 'Tilbage'))));
  };
  const next = () => {
    const pz = pick();
    if (!pz) return finish('Du har løst alle opgaverne!');
    screen?.destroy();
    let missed = false;
    screen = puzzleScreen(area, pz, {
      title: `Puzzle Rush · opgave ${score + (3 - lives) + 1}`,
      onWrong: () => {
        if (missed) return;
        missed = true;
        lives--;
        drawLives();
        if (lives <= 0) setTimeout(() => finish('Tre fejl – runden er slut.'), 600);
        else setTimeout(next, 700);
      },
      onSolved: (d) => {
        if (missed || d.shown) return null;
        score++;
        level++;
        scoreEl.textContent = String(score);
        setTimeout(next, 450);
        return null;
      },
    });
    // Ingen tip/løsning i Rush
    screen.runner.hint = () => null;
    const foot = area.querySelector('.sp-foot');
    if (foot) foot.classList.add('hidden');
  };
  if (endAt) {
    timer = setInterval(() => {
      const left = endAt - Date.now();
      clockEl.textContent = `${Math.floor(Math.max(0, left) / 60000)}:${String(Math.floor((Math.max(0, left) % 60000) / 1000)).padStart(2, '0')}`;
      clockEl.classList.toggle('low', left < 20000);
      if (left <= 0) finish('Tiden er gået.');
    }, 200);
  }
  next();
}

// ------------------------------------------------------------------ favoritter og historik
async function mineView(host, show) {
  const recs = [...(await allRecords()).values()];
  const favs = recs.filter((r) => r.fav).map((r) => puzzleById(r.id)).filter(Boolean);
  const recent = recs.filter((r) => r.attempts).sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0)).slice(0, 24);
  const card = (pz, rec) => h('a', { class: 'card card-link pz-card', href: `#/puzzles?tab=rated&id=${pz.id}`, onclick: (e) => { e.preventDefault(); show('rated', { id: pz.id }); } },
    miniBoard(pz.fen, { size: 150 }),
    h('div', { class: 'row between' }, h('b', {}, String(pz.rating)), rec ? h('span', { class: `chip ${rec.solved ? 'green' : 'red'}` }, rec.solved ? 'Løst' : 'Ikke løst') : null),
    h('div', { class: 'small faint' }, (pz.themes || []).slice(0, 2).map((t) => THEME_LABEL[t] || t).join(' · ')));
  const solved = recs.filter((r) => r.solved).length;
  mount(host,
    h('div', { class: 'grid grid-4', style: { marginBottom: '16px' } },
      stat('Opgaverating', profile.get().puzzleRating), stat('Løste opgaver', solved),
      stat('Løst i første forsøg', recs.filter((r) => r.firstTry).length), stat('Favoritter', favs.length)),
    h('h2', {}, 'Favoritter'),
    favs.length ? h('div', { class: 'grid grid-auto', style: { marginTop: '10px' } }, favs.map((p) => card(p, recs.find((r) => r.id === p.id))))
      : h('p', { class: 'muted', style: { margin: '8px 0 16px' } }, 'Tryk på stjernen ved en opgave for at gemme den her.'),
    h('h2', { style: { marginTop: '20px' } }, 'Seneste opgaver'),
    recent.length ? h('div', { class: 'grid grid-auto', style: { marginTop: '10px' } }, recent.map((r) => puzzleById(r.id) && card(puzzleById(r.id), r)))
      : h('p', { class: 'muted' }, 'Du har ikke løst nogen opgaver endnu.'));
  return null;
}

function stat(label, value) {
  return h('div', { class: 'stat' }, h('small', {}, label), h('b', {}, String(value)));
}
