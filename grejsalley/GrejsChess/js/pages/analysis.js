// Analyse: analysebræt med motorlinjer, varianter og noter, partigennemgang
// (præcision, klassifikation, graf, nøgleøjeblikke) og åbningsudforsker.

import { h, s, mount, clear, download } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast, openModal, promptDialog, copyText, tabs } from '../ui/ui.js';
import { Board } from '../chess/board-ui.js';
import { toFEN, START_FEN, inCheck, findKing, moveFromUci, moveToSAN, makeMove, moveToUci, legalMoves, splitPGN } from '../chess/chess-core.js';
import { MoveTree, treeFromPGN, isTerminal, isMatePos } from '../analysis/tree.js';
import { engine, whiteCp, formatScore } from '../engine/stockfish-manager.js';
import { EvalBar, navButtons, bindNavKeys } from '../ui/game-widgets.js';
import { CLASSES, classifyMove, gameAccuracy, winPct } from '../analysis/classify.js';
import { findOpening, continuations } from '../data/openings.js';
import { displaySAN } from '../chess/notation.js';
import { db, settings, profile } from '../storage.js';
import { playMove, play } from '../ui/sound.js';
import { GameController } from '../chess/game-session.js';
import { setActive } from '../chess/active.js';
import { BOTS, botRating } from '../engine/bot-profiles.js';
import { uid } from '../ui/dom.js';

const SAVE_KEY = 'grejsChess_analysis_v1';
const REVIEW_VERSION = 1;
const MAX_PLIES = 600;

const saveSession = (data) => {
  try {
    sessionStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    /* fuld eller blokeret – ignorér */
  }
};
const loadSession = () => {
  try {
    const v = JSON.parse(sessionStorage.getItem(SAVE_KEY) || 'null');
    return v && typeof v.pgn === 'string' ? v : null;
  } catch {
    return null;
  }
};

/** Evaluering af en terminal stilling (mat/pat) uden motor. */
function terminalEval(pos) {
  if (!isTerminal(pos)) return null;
  if (isMatePos(pos)) return { cp: pos.turn === 'w' ? -10000 : 10000, text: pos.turn === 'w' ? '0-1' : '1-0', best: null };
  return { cp: 0, text: '½', best: null };
}

function phaseOf(pos, ply) {
  const pieces = pos.board.filter((p) => p && !'kKpP'.includes(p)).length;
  if (ply <= 20 && pieces >= 12) return 'opening';
  return pieces <= 6 ? 'endgame' : 'middlegame';
}

function cleanNote(text) {
  return String(text || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, 500);
}

export default {
  title: 'Analyse',
  wide: true,
  async render(root, params, { go }) {
    let tree = null;
    let game = null; // gemt partipost, hvis vi analyserer et parti
    let headers = {};
    let result = '*';
    let restorePath = [];
    try {
      if (params.game) {
        game = await db.get('games', params.game);
        if (!game) toast('Partiet blev ikke fundet på denne enhed.', 'error');
        else ({ tree, headers, result } = treeFromPGN(game.analysisPgn || game.pgn));
      } else if (params.fen) {
        tree = new MoveTree(params.fen);
      } else if (params.pgn === 'session') {
        const saved = loadSession();
        if (saved) ({ tree, headers, result } = treeFromPGN(saved.pgn));
      } else {
        const saved = loadSession();
        if (saved && !saved.gameId) {
          ({ tree, headers, result } = treeFromPGN(saved.pgn));
          restorePath = Array.isArray(saved.path) ? saved.path.slice(0, MAX_PLIES) : [];
        }
      }
    } catch (err) {
      toast(`Kunne ikke indlæse: ${err.message}`, 'error');
    }
    if (!tree) tree = new MoveTree();
    const view = new AnalysisView(root, { tree, game, headers, result, go, tab: params.tab, restorePath });
    if (params.review === '1' && game) view.startReview();
    return () => view.destroy();
  },
};

class AnalysisView {
  constructor(root, { tree, game, headers, result, go, tab, restorePath }) {
    this.root = root;
    this.tree = tree;
    this.gameRec = game;
    this.headers = headers || {};
    this.result = result || '*';
    this.go = go;
    this.engineOn = settings.get().analysisEngine !== false;
    this.multipv = Math.max(1, Math.min(3, settings.get().analysisLines || 2));
    this.lines = null;
    this.token = 0;
    this.review = null; // { evals: [...], moves: [...] } for hovedlinjen
    this.retry = null;
    this.tab = ['analyse', 'review', 'explorer'].includes(tab) ? tab : game ? 'review' : 'analyse';
    this.orientation = game?.myColor || 'w';
    this.node = tree.root;
    if (restorePath?.length) {
      let n = tree.root;
      for (const u of restorePath) {
        const c = n.children.find((x) => x.uci === u);
        if (!c) break;
        n = c;
      }
      this.node = n;
    }
    this._build();
    if (game?.review?.version === REVIEW_VERSION && game.review.evals?.length === this.tree.mainline().length) {
      this._applyReview(game.review.evals);
    }
    this.select(this.node, false);
    this.unbindKeys = bindNavKeys((k) => this.nav(k));
  }

  // ------------------------------------------------------------------ opbygning
  _build() {
    const boardHost = h('div', { class: 'board-host' });
    this.evalBar = new EvalBar();
    this.evalBar.el.classList.toggle('hidden', !this.engineOn);
    const title = this.gameRec
      ? `${this.gameRec.white} – ${this.gameRec.black} · ${this.gameRec.resultTag || ''}`
      : this.headers.White ? `${this.headers.White} – ${this.headers.Black || '?'}` : 'Fri analyse';
    this.openingEl = h('div', { class: 'small faint' });
    const boardCol = h('div', { class: 'board-col' },
      h('div', { class: 'player-bar' }, h('div', { class: 'grow' }, h('strong', {}, title), this.openingEl)),
      h('div', { class: 'board-row' }, this.evalBar.el, boardHost));
    this.board = new Board(boardHost, {
      orientation: this.orientation,
      movable: 'both',
      getMoves: (sq) => {
        if (this.retry) return this.retry.done ? [] : legalMoves(this.retry.node.pos).filter((m) => m.from === sq);
        return legalMoves(this.node.pos).filter((m) => m.from === sq);
      },
      onMove: (m) => (this.retry ? this._retryMove(m) : this._userMove(m)),
    });

    // Sidepanel
    const head = h('div', { class: 'sp-head' }, icon('analysis'), h('strong', { class: 'grow' }, 'Analyse'),
      h('button', { class: 'icon-btn', type: 'button', title: 'Vend brættet', 'aria-label': 'Vend brættet', onclick: () => this.flip() }, icon('flip')));
    this.tabBody = h('div', { class: 'sp-body analysis-body' });
    this.tabHost = h('div', { class: 'sp-tabs' });
    this._mountTabs();
    this.navEl = navButtons((k) => this.nav(k));
    const foot = h('div', { class: 'sp-foot' }, this.navEl, h('div', { class: 'action-bar' },
      this._btn('Indlæs', 'upload', () => this.loadDialog()),
      this._btn('Ny', 'plus', () => this.reset()),
      this._btn('Kopiér', 'copy', () => this.exportMenu()),
      this._btn('Spil herfra', 'bot', () => this.playFrom()),
      this._btn('Stillingseditor', 'edit', () => this.go(`practice?tab=position&fen=${encodeURIComponent(this.node.fen)}`))));
    this.panel = h('aside', { class: 'side-panel analysis-panel', 'aria-label': 'Analyse' }, head, this.tabHost, this.tabBody, foot);
    mount(this.root, h('div', { class: 'play-layout' }, boardCol, this.panel));

    // Elementer i fanen "Analyse"
    this.engineHead = h('div', { class: 'engine-head' });
    this.linesEl = h('div', { class: 'engine-lines', 'aria-live': 'off' });
    this.treeEl = h('div', { class: 'move-tree', role: 'list', 'aria-label': 'Træk og varianter' });
    this.noteEl = h('textarea', {
      class: 'input note-input', rows: 2, maxlength: 500, placeholder: 'Skriv en note til dette træk …', 'aria-label': 'Note til trækket',
      oninput: () => {
        this.node.comment = cleanNote(this.noteEl.value);
        this._persist();
      },
      onchange: () => this._renderTree(),
    });
    this.nodeActions = h('div', { class: 'row wrap small' });
    this.reviewEl = h('div', { class: 'review' });
    this.explorerEl = h('div', { class: 'explorer' });
  }

  _mountTabs() {
    mount(this.tabHost, tabs([
      { id: 'analyse', label: 'Analyse', icon: 'analysis' },
      { id: 'review', label: 'Gennemgang', icon: 'chart' },
      { id: 'explorer', label: 'Åbninger', icon: 'book' },
    ], this.tab, (id) => {
      this.tab = id;
      this._renderTab();
    }));
  }

  /** Skift fane fra koden (holder fanebåndet i takt). */
  _setTab(id) {
    if (this.tab === id) return;
    this.tab = id;
    this._mountTabs();
  }

  _btn(label, ic, onclick, { kind = '' } = {}) {
    return h('button', { class: `btn btn-sm ${kind ? `btn-${kind}` : ''}`, type: 'button', onclick }, icon(ic, { size: 16 }), label);
  }

  _renderTab() {
    clear(this.tabBody);
    if (this.tab === 'analyse') {
      this.tabBody.append(this.engineHead, this.linesEl, this.treeEl, h('div', { class: 'note-box' }, this.noteEl, this.nodeActions));
      this._renderEngineHead();
      this._renderLines();
      this._renderTree();
      this._renderNodeActions();
    } else if (this.tab === 'review') {
      this.tabBody.append(this.reviewEl);
      this._renderReview();
    } else {
      this.tabBody.append(this.explorerEl);
      this._renderExplorer();
    }
  }

  // ------------------------------------------------------------------ navigation
  select(node, sound = true) {
    if (!node) return;
    this.node = node;
    const pos = node.pos;
    this.board.setPosition(pos.board, { lastMove: node.move, check: inCheck(pos) ? findKing(pos.board, pos.turn) : null, animate: sound });
    if (sound && node.move) playMove(node.move, node.san);
    const cls = this.review?.byId.get(node.id);
    this.board.setBadges(cls && node.move ? [{ sq: node.move.to, text: CLASSES[cls].sym, kind: CLASSES[cls].kind }] : []);
    this.board.setArrows([]);
    this.lines = null;
    this.noteEl.value = node.comment || '';
    this._updateOpening();
    if (this.retry && node !== this.retry.node) this._endRetry(false);
    this._renderTab();
    this._persist();
    this._runEngine();
  }

  nav(kind) {
    const n = this.node;
    if (kind === 'prev' && n.parent) this.select(n.parent);
    else if (kind === 'next' && n.children[0]) this.select(n.children[0]);
    else if (kind === 'first') this.select(this.tree.root, false);
    else if (kind === 'last') {
      const line = this.tree.mainline(n);
      this.select(line.at(-1), false);
    }
  }

  flip() {
    this.board.flip();
    this.orientation = this.board.orientation;
    this._showEval();
  }

  _userMove(m) {
    if (this.node.ply >= MAX_PLIES) {
      toast('Analysen er blevet for lang.', 'error');
      return false;
    }
    const node = this.tree.add(this.node, m);
    if (!node) return false;
    this.select(node);
    return true;
  }

  _persist() {
    if (this.gameRec) return;
    saveSession({ pgn: this.tree.pgn(this.headers, this.result), path: this.tree.path(this.node).slice(1).map((n) => n.uci) });
  }

  _updateOpening() {
    if (this.tree.startFen !== START_FEN) {
      this.openingEl.textContent = 'Egen startstilling';
      return;
    }
    const sans = this.tree.path(this.node).slice(1).map((n) => n.san);
    const o = findOpening(sans.length ? sans : []) || (this.gameRec?.opening ? { eco: '', name: this.gameRec.opening } : null);
    this.openingEl.textContent = o ? `${o.eco ? `${o.eco} · ` : ''}${o.name}` : sans.length ? 'Ukendt åbning' : 'Udgangsstilling';
  }

  // ------------------------------------------------------------------ motor
  _renderEngineHead() {
    clear(this.engineHead);
    const em = engine('analysis');
    const toggle = h('label', { class: 'switch' },
      h('input', {
        type: 'checkbox', checked: this.engineOn, 'aria-label': 'Motor til/fra',
        onchange: (e) => {
          this.engineOn = e.target.checked;
          settings.set({ analysisEngine: this.engineOn });
          this.evalBar.el.classList.toggle('hidden', !this.engineOn);
          if (!this.engineOn) {
            this.token++;
            em.stop();
            this.board.setArrows([]);
          }
          this._renderEngineHead();
          this._renderLines();
          this._runEngine();
        },
      }), h('span', { class: 'switch-track', 'aria-hidden': 'true' }));
    const mpv = h('select', {
      class: 'input input-sm', 'aria-label': 'Antal linjer', onchange: (e) => {
        this.multipv = Number(e.target.value);
        settings.set({ analysisLines: this.multipv });
        this._runEngine();
      },
    }, [1, 2, 3].map((n) => h('option', { value: n, selected: n === this.multipv }, `${n} ${n === 1 ? 'linje' : 'linjer'}`)));
    this.depthEl = h('span', { class: 'small faint' });
    this.engineHead.append(toggle, h('div', { class: 'grow' }, h('b', {}, em.kind ? em.label : 'Motor (starter …)'), ' ', this.depthEl), mpv);
  }

  _engineName() {
    const em = engine('analysis');
    return em.kind === 'stockfish' ? 'Stockfish 10' : em.kind === 'grejs' ? 'GrejsEngine' : 'Motor';
  }

  async _runEngine() {
    const token = ++this.token;
    if (!this.engineOn || this.retry || this.reviewing) return;
    const node = this.node;
    const term = terminalEval(node.pos);
    if (term) {
      node.eval = term;
      this.lines = [];
      this._showEval();
      this._renderLines();
      return;
    }
    let frame = 0;
    const update = (res) => {
      if (token !== this.token) return;
      this.lines = res.lines;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (token !== this.token) return;
        this._fromLines(node);
        this._renderLines();
        this._showEval();
      });
    };
    try {
      const res = await engine('analysis').analyse(node.fen, { depth: 22, movetime: 6000, multipv: this.multipv, onInfo: update });
      if (token !== this.token) return;
      this.lines = res.lines;
      this._fromLines(node);
      this._renderLines();
      this._showEval();
    } catch (err) {
      if (token === this.token) {
        this.lines = [];
        clear(this.linesEl);
        this.linesEl.append(h('p', { class: 'small muted' }, `Motoren svarer ikke: ${err.message}`));
      }
    }
  }

  _fromLines(node) {
    const l = this.lines?.[0];
    if (!l) return;
    node.eval = { cp: whiteCp(l.score, node.pos.turn), text: formatScore(l.score, node.pos.turn), best: l.pv?.[0] || null, depth: l.depth };
    const kind = engine('analysis').kind;
    if (kind !== this._headKind && this.tab === 'analyse') {
      this._headKind = kind;
      this._renderEngineHead();
    }
  }

  _showEval() {
    const ev = this.node.eval;
    if (!this.engineOn) return;
    if (ev) this.evalBar.set(ev.cp, ev.text, this.board.orientation);
    if (this.depthEl) this.depthEl.textContent = ev?.depth ? `dybde ${ev.depth}` : '';
    const arrows = [];
    (this.lines || []).slice(0, this.multipv).forEach((l, i) => {
      const m = l.pv?.[0] && moveFromUci(this.node.pos, l.pv[0]);
      if (m) arrows.push({ from: m.from, to: m.to, color: 'engine', opacity: i === 0 ? 0.8 : 0.45, width: i === 0 ? 0.17 : 0.12 });
    });
    this.board.setArrows(arrows);
  }

  _renderLines() {
    if (this.tab !== 'analyse') return;
    clear(this.linesEl);
    if (!this.engineOn) {
      this.linesEl.append(h('p', { class: 'small muted' }, 'Motoren er slået fra. Slå den til for at se de bedste træk.'));
      return;
    }
    if (isTerminal(this.node.pos)) {
      this.linesEl.append(h('p', { class: 'small muted' }, isMatePos(this.node.pos) ? 'Skakmat.' : 'Pat – remis.'));
      return;
    }
    if (!this.lines?.length) {
      this.linesEl.append(h('p', { class: 'small muted row' }, h('span', { class: 'spinner sm' }), 'Motoren tænker …'));
      return;
    }
    const mode = settings.get().notation;
    for (const l of this.lines) {
      const turn = this.node.pos.turn;
      const line = h('div', { class: 'engine-line' }, h('span', { class: `eval-chip ${whiteCp(l.score, turn) >= 0 ? 'w' : 'b'}` }, formatScore(l.score, turn)));
      let pos = this.node.pos;
      const seq = [];
      for (const u of (l.pv || []).slice(0, 14)) {
        const m = moveFromUci(pos, u);
        if (!m) break;
        const san = moveToSAN(pos, m);
        const label = pos.turn === 'w' ? `${pos.fullmove}. ${displaySAN(san, mode)}` : seq.length === 0 ? `${pos.fullmove}… ${displaySAN(san, mode)}` : displaySAN(san, mode);
        seq.push(u);
        const upto = seq.slice();
        line.append(h('button', { class: 'pv-move', type: 'button', title: 'Spil linjen hertil', onclick: () => this._playLine(upto) }, label));
        pos = makeMove(pos, m);
      }
      this.linesEl.append(line);
    }
  }

  _playLine(ucis) {
    let n = this.node;
    for (const u of ucis) {
      const next = this.tree.add(n, u);
      if (!next) break;
      n = next;
    }
    this.select(n);
  }

  // ------------------------------------------------------------------ træ og noter
  _renderTree() {
    if (this.tab !== 'analyse') return;
    clear(this.treeEl);
    const root = this.tree.root;
    if (root.comment) this.treeEl.append(h('span', { class: 'tree-comment' }, root.comment));
    if (!root.children.length) {
      this.treeEl.append(h('p', { class: 'small muted' }, 'Flyt brikkerne på brættet for at analysere. Varianter gemmes automatisk.'));
      return;
    }
    const mode = settings.get().notation;
    let curBtn = null;
    const renderLine = (first, container) => {
      let n = first;
      let needNum = true;
      while (n) {
        const p = n.parent.pos;
        const white = p.turn === 'w';
        if (white || needNum) container.append(h('span', { class: 'tree-num' }, white ? `${p.fullmove}.` : `${p.fullmove}…`));
        const cls = this.review?.byId.get(n.id);
        const c = cls ? CLASSES[cls] : null;
        const node = n;
        const btn = h('button', {
          class: `tree-mv ${n === this.node ? 'cur' : ''}`, type: 'button', role: 'listitem',
          onclick: () => this.select(node),
        }, displaySAN(n.san, mode), c && !['good', 'excellent', 'best'].includes(cls) ? h('span', { class: `mv-cls badge-${c.kind}`, title: c.label }, c.sym) : null);
        if (n === this.node) curBtn = btn;
        container.append(btn);
        needNum = false;
        if (n.comment) {
          container.append(h('span', { class: 'tree-comment' }, n.comment));
          needNum = true;
        }
        const sibs = n.parent.children;
        if (sibs[0] === n && sibs.length > 1) {
          for (const alt of sibs.slice(1)) {
            const box = h('div', { class: 'tree-var' });
            renderLine(alt, box);
            container.append(box);
          }
          needNum = true;
        }
        n = n.children[0] || null;
      }
    };
    renderLine(root.children[0], this.treeEl);
    if (this.result !== '*' && this.tree.isMainline(this.tree.mainline().at(-1))) this.treeEl.append(h('span', { class: 'tree-result' }, this.result.replace('1/2', '½')));
    requestAnimationFrame(() => curBtn?.scrollIntoView({ block: 'nearest' }));
  }

  _renderNodeActions() {
    clear(this.nodeActions);
    const n = this.node;
    if (!n.parent) return;
    if (!this.tree.isMainline(n)) {
      this.nodeActions.append(h('button', {
        class: 'btn btn-sm btn-ghost', type: 'button', onclick: () => {
          this.tree.promote(n);
          this._invalidateReview();
          this.select(n, false);
        },
      }, icon('check', { size: 14 }), 'Gør til hovedlinje'));
    }
    this.nodeActions.append(h('button', {
      class: 'btn btn-sm btn-ghost', type: 'button', onclick: () => {
        const parent = n.parent;
        const main = this.tree.isMainline(n);
        this.tree.remove(n);
        if (main) this._invalidateReview();
        this.select(parent, false);
      },
    }, icon('trash', { size: 14 }), 'Slet herfra'));
  }

  _invalidateReview() {
    if (!this.review) return;
    this.review = null;
    this.board.setBadges([]);
  }

  // ------------------------------------------------------------------ indlæs / eksport
  loadDialog() {
    const area = h('textarea', { class: 'input', rows: 8, maxlength: 200000, placeholder: 'Indsæt PGN eller FEN …', 'aria-label': 'PGN eller FEN' });
    const file = h('input', {
      type: 'file', accept: '.pgn,.txt,text/plain', class: 'input', 'aria-label': 'Vælg PGN-fil',
      onchange: async () => {
        const f = file.files?.[0];
        if (!f) return;
        if (f.size > 2_000_000) return toast('Filen er for stor (maks. 2 MB).', 'error');
        area.value = await f.text();
      },
    });
    openModal({
      title: 'Indlæs parti eller stilling',
      content: h('div', { class: 'stack' }, h('p', { class: 'small muted' }, 'PGN (også med varianter og kommentarer) eller en FEN-streng. Indeholder teksten flere partier, indlæses det første.'), area, file),
      actions: [
        { label: 'Annullér' },
        {
          label: 'Indlæs', kind: 'primary', onClick: () => {
            const text = area.value.trim();
            if (!text) return false;
            try {
              this.loadText(text);
              return true;
            } catch (err) {
              toast(err.message, 'error');
              return false;
            }
          },
        },
      ],
    });
  }

  loadText(text) {
    let tree;
    let headers = {};
    let result = '*';
    if (/^[rnbqkpRNBQKP1-8/]+\s+[wb]\b/.test(text) && !text.includes('[')) {
      tree = new MoveTree(text.split('\n')[0].trim());
    } else {
      const first = splitPGN(text)[0];
      if (!first) throw new Error('Ingen PGN fundet.');
      ({ tree, headers, result } = treeFromPGN(first));
    }
    this.tree = tree;
    this.headers = headers;
    this.result = result;
    this.gameRec = null;
    this.review = null;
    if (location.hash !== '#/analysis') history.replaceState(null, '', '#/analysis');
    this.select(this.tree.root, false);
    toast('Indlæst.', 'success');
  }

  reset() {
    this.tree = new MoveTree();
    this.headers = {};
    this.result = '*';
    this.gameRec = null;
    this.review = null;
    if (location.hash !== '#/analysis') history.replaceState(null, '', '#/analysis');
    this.select(this.tree.root, false);
  }

  exportMenu() {
    const pgn = this.tree.pgn(this.headers, this.result);
    openModal({
      title: 'Kopiér eller gem',
      content: h('div', { class: 'stack' },
        h('label', { class: 'field-label' }, 'FEN for den viste stilling'),
        h('input', { class: 'input mono', readonly: true, value: this.node.fen, onfocus: (e) => e.target.select() }),
        h('label', { class: 'field-label' }, 'PGN med varianter og noter'),
        h('textarea', { class: 'input mono', rows: 8, readonly: true, onfocus: (e) => e.target.select() }, pgn)),
      actions: [
        { label: 'Kopiér FEN', onClick: () => copyText(this.node.fen, 'FEN') && false },
        { label: 'Hent .pgn', onClick: () => download(`grejschess-analyse-${new Date().toISOString().slice(0, 10)}.pgn`, pgn, 'application/x-chess-pgn') && false },
        this.gameRec
          ? { label: 'Gem noter i partiet', kind: 'primary', onClick: () => this.saveToGame() }
          : { label: 'Gem i Partier', kind: 'primary', onClick: () => this.saveAsGame() },
        { label: 'Kopiér PGN', kind: 'primary', onClick: () => copyText(pgn, 'PGN') && false },
      ],
    });
  }

  async saveToGame() {
    if (!this.gameRec) return;
    this.gameRec.analysisPgn = this.tree.pgn(this.headers, this.result);
    await db.put('games', this.gameRec);
    toast('Noter og varianter er gemt i partiet.', 'success');
  }

  async saveAsGame() {
    const main = this.tree.mainline();
    const name = await promptDialog('Gem i Partier', { label: 'Navn', value: this.headers.Event && this.headers.Event !== 'GrejsChess-analyse' ? this.headers.Event : 'Analyse', maxlength: 60 });
    if (name == null) return;
    const res = this.result;
    const rec = {
      id: uid('imp'), date: Date.now(), mode: 'import', title: name.trim().slice(0, 60) || 'Analyse',
      white: (this.headers.White || 'Hvid').slice(0, 40), black: (this.headers.Black || 'Sort').slice(0, 40),
      myColor: null, opponent: null, score: null,
      result: res === '1-0' ? { winner: 'w', reason: 'resign' } : res === '0-1' ? { winner: 'b', reason: 'resign' } : res === '1/2-1/2' ? { winner: null, reason: 'agreement' } : null,
      resultTag: res, plies: main.length - 1, timeControl: 'none', category: 'Import', startFen: this.tree.startFen,
      opening: findOpening(main.slice(1).map((n) => n.san))?.name || null,
      pgn: this.tree.pgn(this.headers, this.result),
    };
    await db.put('games', rec);
    toast('Gemt under Partier.', 'success');
    this.gameRec = rec;
    history.replaceState(null, '', `#/analysis?game=${encodeURIComponent(rec.id)}`);
  }

  playFrom() {
    const fen = this.node.fen;
    if (isTerminal(this.node.pos)) return toast('Partiet er slut i denne stilling.', 'error');
    const pl = profile.get();
    const color = this.node.pos.turn;
    const botColor = color === 'w' ? 'b' : 'w';
    let lastId = null;
    try {
      lastId = localStorage.getItem('grejsChess_lastBot_v1');
    } catch {
      /* ignorér */
    }
    const bot = BOTS.find((b) => b.id === lastId) || BOTS.slice().sort((a, b) => Math.abs(a.rating - pl.rating) - Math.abs(b.rating - pl.rating))[0];
    const r = botRating(bot, { playerRating: pl.rating });
    const ctrl = new GameController({
      mode: 'practice', fen, timeControl: 'none', assist: { ...settings.get().botAssist },
      players: { [color]: { kind: 'human', name: pl.name }, [botColor]: { kind: 'bot', name: bot.name, botId: bot.id, rating: r } },
      botRatings: { [botColor]: r },
    });
    setActive(ctrl);
    toast(`Du spiller videre mod ${bot.name} (træningsparti, ikke ratet).`);
    this.go('game');
  }

  // ------------------------------------------------------------------ gennemgang
  _renderReview() {
    const el = this.reviewEl;
    clear(el);
    const main = this.tree.mainline();
    if (main.length < 3) {
      el.append(h('p', { class: 'muted' }, 'Gennemgangen kræver et parti på mindst to træk. Indlæs et parti, spil nogle træk, eller åbn et parti fra "Partier".'));
      return;
    }
    if (this.reviewing) {
      this.reviewProgress = h('div', { class: 'progress' }, h('i', { style: { width: `${this.reviewing.pct}%` } }));
      el.append(h('div', { class: 'stack' }, h('b', {}, 'Gennemgår partiet …'), this.reviewProgress,
        h('p', { class: 'small faint' }, `Motoren vurderer ${main.length} stillinger. Det tager typisk 10–60 sekunder.`),
        h('button', { class: 'btn btn-sm', type: 'button', onclick: () => this.cancelReview() }, 'Afbryd')));
      return;
    }
    if (!this.review) {
      el.append(h('div', { class: 'stack' },
        h('p', {}, 'Få motoren til at gennemgå hovedlinjen: præcision, fejl, misset chancer og de vigtigste øjeblikke.'),
        h('button', { class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: () => this.startReview() }, icon('chart'), 'Start gennemgang'),
        h('p', { class: 'small faint' }, 'Analysen kører lokalt i din browser. Intet sendes til en server.')));
      return;
    }
    const rv = this.review;
    const names = { w: this.gameRec?.white || this.headers.White || 'Hvid', b: this.gameRec?.black || this.headers.Black || 'Sort' };
    const accBox = (c) => h('div', { class: 'acc-box' },
      h('div', { class: 'small faint' }, names[c]), h('div', { class: 'acc-num' }, rv.accuracy[c] == null ? '–' : `${rv.accuracy[c].toFixed(1)}`),
      h('div', { class: 'small faint' }, 'præcision'));
    el.append(h('div', { class: 'acc-row' }, accBox('w'), accBox('b')));
    el.append(this._graph());

    // Optælling pr. klasse
    const table = h('table', { class: 'table cls-table' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, names.w), h('th', {}, names.b))));
    const tb = h('tbody');
    for (const k of ['book', 'best', 'excellent', 'good', 'inaccuracy', 'mistake', 'miss', 'blunder']) {
      const c = CLASSES[k];
      tb.append(h('tr', {}, h('td', {}, h('span', { class: `mv-cls badge-${c.kind}` }, c.sym), ' ', c.label),
        h('td', { class: 'num' }, String(rv.counts.w[k] || 0)), h('td', { class: 'num' }, String(rv.counts.b[k] || 0))));
    }
    table.append(tb);
    el.append(table);

    // Nøgleøjeblikke
    const keys = rv.moves.filter((m) => ['mistake', 'blunder', 'miss'].includes(m.cls)).sort((a, b) => b.drop - a.drop).slice(0, 5);
    el.append(h('h3', { class: 'section-title' }, 'Nøgleøjeblikke'));
    if (!keys.length) el.append(h('p', { class: 'small muted' }, 'Ingen store fejl i partiet – flot!'));
    for (const m of keys.sort((a, b) => a.node.ply - b.node.ply)) {
      const c = CLASSES[m.cls];
      const p = m.node.parent.pos;
      el.append(h('div', { class: 'key-moment' },
        h('span', { class: `mv-cls badge-${c.kind}` }, c.sym),
        h('div', { class: 'grow' }, h('b', {}, `${p.fullmove}${p.turn === 'w' ? '.' : '…'} ${displaySAN(m.node.san)}`), ` – ${c.label}`,
          m.bestSan ? h('div', { class: 'small faint' }, `Bedre var ${displaySAN(m.bestSan)}.`) : null),
        h('button', { class: 'btn btn-sm', type: 'button', onclick: () => this.select(m.node) }, 'Vis'),
        h('button', { class: 'btn btn-sm btn-primary', type: 'button', onclick: () => this.startRetry(m) }, 'Prøv igen')));
    }
    if (this.retryBox) el.append(this.retryBox);

    // Træningsanbefaling
    el.append(h('h3', { class: 'section-title' }, 'Anbefalet træning'), this._recommend());
    el.append(h('p', { class: 'notice small', style: { marginTop: '12px' } }, icon('info', { size: 16 }),
      h('span', {}, `Gennemgangen er en vejledende computervurdering (${rv.engineName}, lav dybde). Den kan tage fejl i komplicerede stillinger, og "præcision" er ikke en rating.`)));
    el.append(h('button', { class: 'btn btn-sm btn-ghost', type: 'button', style: { marginTop: '8px' }, onclick: () => this.startReview(true) }, icon('redo', { size: 14 }), 'Kør gennemgangen igen'));
  }

  cancelReview() {
    if (this.reviewing) this.reviewing.cancelled = true;
    engine('analysis').stop();
  }

  async startReview(force = false) {
    if (this.reviewing) return;
    const main = this.tree.mainline();
    if (main.length < 3) return;
    if (main.length > 401) return toast('Partiet er for langt til en gennemgang (maks. 200 træk).', 'error');
    if (this.review && !force) return;
    this._setTab('review');
    const job = (this.reviewing = { pct: 0, cancelled: false });
    this.token++; // stop livemotoren
    this.retryBox = null;
    this._renderTab();
    const evals = [];
    const em = engine('analysis');
    try {
      for (let i = 0; i < main.length; i++) {
        if (job.cancelled) break;
        const n = main[i];
        const term = terminalEval(n.pos);
        if (term) evals.push(term);
        else {
          const res = await em.analyse(n.fen, { depth: 13, movetime: 450, multipv: 1, interrupt: false });
          const l = res.lines[0];
          evals.push({ cp: l ? whiteCp(l.score, n.pos.turn) : 0, text: l ? formatScore(l.score, n.pos.turn) : '0.0', best: res.bestmove || null });
        }
        job.pct = Math.round(((i + 1) / main.length) * 100);
        if (this.reviewProgress) this.reviewProgress.firstChild.style.width = `${job.pct}%`;
      }
    } catch (err) {
      toast(`Gennemgangen stoppede: ${err.message}`, 'error');
      job.cancelled = true;
    }
    this.reviewing = null;
    if (job.cancelled || this.destroyed) {
      this._renderTab();
      this._runEngine();
      return;
    }
    this._applyReview(evals);
    if (this.gameRec) {
      this.gameRec.review = { version: REVIEW_VERSION, evals: evals.map((e) => ({ cp: e.cp, text: e.text, best: e.best })), engine: this._engineName(), at: Date.now() };
      db.put('games', this.gameRec).catch(() => {});
    }
    play('notify');
    this.select(this.node, false);
  }

  _applyReview(evals) {
    const main = this.tree.mainline();
    const sans = [];
    let book = this.tree.startFen === START_FEN;
    const moves = [];
    const byId = new Map();
    const counts = { w: {}, b: {} };
    const acc = { w: [], b: [] };
    for (let i = 1; i < main.length; i++) {
      const n = main[i];
      const color = n.parent.pos.turn;
      if (book) book = continuations(sans).some((c) => c.san === n.san);
      sans.push(n.san);
      const before = evals[i - 1];
      const after = evals[i];
      const isBest = !!before.best && before.best === n.uci;
      const r = classifyMove({ beforeCp: before.cp, afterCp: after.cp, color, isBest, isBook: book });
      let bestSan = null;
      if (before.best && !isBest) {
        const m = moveFromUci(n.parent.pos, before.best);
        if (m) bestSan = moveToSAN(n.parent.pos, m);
      }
      n.eval = { cp: after.cp, text: after.text, best: after.best };
      main[i - 1].eval = main[i - 1].eval || { cp: before.cp, text: before.text, best: before.best };
      const mv = { node: n, color, cls: r.cls, drop: r.drop, bestSan, best: before.best, beforeCp: before.cp, phase: phaseOf(n.parent.pos, i) };
      moves.push(mv);
      byId.set(n.id, r.cls);
      counts[color][r.cls] = (counts[color][r.cls] || 0) + 1;
      acc[color].push(r.accuracy);
    }
    this.review = {
      evals, moves, byId, counts,
      accuracy: { w: gameAccuracy(acc.w), b: gameAccuracy(acc.b) },
      engineName: this.gameRec?.review?.engine || this._engineName(),
    };
  }

  /** Graf over vinderchancen for hvid gennem partiet. Klik eller tastatur for at gå til et træk. */
  _graph() {
    const rv = this.review;
    const main = this.tree.mainline();
    const W = 600;
    const H = 130;
    const n = rv.evals.length;
    const x = (i) => (n <= 1 ? 0 : (i / (n - 1)) * W);
    const y = (cp) => H - (winPct(cp) / 100) * H;
    let d = `M0,${H} `;
    rv.evals.forEach((e, i) => {
      d += `L${x(i).toFixed(1)},${y(e.cp).toFixed(1)} `;
    });
    d += `L${W},${H} Z`;
    const tip = h('div', { class: 'graph-tip hidden', role: 'status' });
    const cursor = s('line', { class: 'eg-cursor', x1: 0, x2: 0, y1: 0, y2: H });
    const curIdx = main.indexOf(this.node);
    const svg = s('svg', { class: 'eval-graph', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': `Evalueringsgraf over ${n - 1} halvtræk. Brug træklisten for detaljer.` },
      s('rect', { class: 'eg-bg', x: 0, y: 0, width: W, height: H }),
      s('path', { class: 'eg-area', d }),
      s('line', { class: 'eg-mid', x1: 0, x2: W, y1: H / 2, y2: H / 2 }),
      curIdx >= 0 ? s('line', { class: 'eg-current', x1: x(curIdx), x2: x(curIdx), y1: 0, y2: H }) : null,
      cursor);
    for (const m of rv.moves) {
      if (!['mistake', 'blunder', 'miss', 'inaccuracy'].includes(m.cls)) continue;
      const i = main.indexOf(m.node);
      svg.append(s('circle', { class: `eg-dot k-${CLASSES[m.cls].kind}`, cx: x(i), cy: y(rv.evals[i].cp), r: 4.5 }));
    }
    const wrap = h('div', { class: 'graph-wrap' }, svg, tip);
    const idxAt = (e) => {
      const r = svg.getBoundingClientRect();
      return Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1))));
    };
    svg.addEventListener('pointermove', (e) => {
      const i = idxAt(e);
      const node = main[i];
      cursor.setAttribute('x1', x(i));
      cursor.setAttribute('x2', x(i));
      cursor.classList.add('on');
      const cls = rv.byId.get(node.id);
      const p = node.parent?.pos;
      clear(tip);
      tip.append(h('b', {}, node.parent ? `${p.fullmove}${p.turn === 'w' ? '.' : '…'} ${displaySAN(node.san)}` : 'Start'),
        h('span', {}, ` ${rv.evals[i].text}`), cls ? h('span', { class: 'faint' }, ` · ${CLASSES[cls].label}`) : null);
      tip.classList.remove('hidden');
      const r = svg.getBoundingClientRect();
      const px = (i / Math.max(1, n - 1)) * r.width;
      tip.style.left = `${Math.min(r.width - 150, Math.max(0, px - 60))}px`;
    });
    svg.addEventListener('pointerleave', () => {
      tip.classList.add('hidden');
      cursor.classList.remove('on');
    });
    svg.addEventListener('click', (e) => this.select(main[idxAt(e)]));
    return wrap;
  }

  _recommend() {
    const rv = this.review;
    const mine = this.gameRec?.myColor;
    const list = rv.moves.filter((m) => !mine || m.color === mine);
    const bad = list.filter((m) => ['mistake', 'blunder', 'miss'].includes(m.cls));
    const by = (phase) => bad.filter((m) => m.phase === phase).length;
    const recs = [];
    const blunders = list.filter((m) => m.cls === 'blunder').length;
    const misses = list.filter((m) => m.cls === 'miss').length;
    if (blunders >= 2) recs.push(['puzzle', 'Taktikopgaver', `${blunders} bommerter – træn at se trusler og ubeskyttede brikker.`, '#/puzzles?tab=themes']);
    if (misses) recs.push(['target', 'Udnyt din fordel', 'Du slap en vundet stilling. Træn afgørende kombinationer i Puzzle Rush.', '#/puzzles?tab=rush']);
    if (by('opening')) {
      const o = findOpening(this.tree.mainline().slice(1).map((n) => n.san));
      recs.push(['book', o ? `Åbningstræning: ${o.name}` : 'Åbningstræning', 'Der kom fejl tidligt i partiet. Øv åbningens første træk og idéer.', '#/practice?tab=openings']);
    }
    if (by('endgame')) recs.push(['flag', 'Slutspil', 'Der kom fejl i slutspillet. Øv de grundlæggende slutspil mod motoren.', '#/practice?tab=endgames']);
    if (by('middlegame') >= 2 && !blunders) recs.push(['grad', 'Strategi', 'Flere unøjagtigheder i midtspillet. Kurserne om strategi kan hjælpe.', '#/learn']);
    if (!recs.length) recs.push(['trophy', 'Prøv en stærkere modstander', 'Få store fejl – udfordr en bot på et højere niveau.', '#/bots']);
    return h('div', { class: 'stack' }, recs.slice(0, 3).map(([ic, t, d, href]) => h('a', { class: 'card card-link row', href },
      h('span', { class: 'card-icon' }, icon(ic)), h('div', {}, h('b', {}, t), h('div', { class: 'small muted' }, d)))));
  }

  // ------------------------------------------------------------------ prøv igen
  startRetry(m) {
    this.token++;
    engine('analysis').stop();
    this.retry = { node: m.node.parent, move: m, done: false, tries: 0 };
    this.select(m.node.parent, false);
    this.board.setOrientation(m.color);
    this.board.setArrows([]);
    this.board.setBadges([]);
    this.retryMsg = h('div', { class: 'pz-msg' }, `Find et bedre træk for ${m.color === 'w' ? 'hvid' : 'sort'} end ${displaySAN(m.node.san)}.`);
    this.retryBox = h('div', { class: 'card retry-box stack' }, h('b', {}, 'Prøv igen'), this.retryMsg,
      h('div', { class: 'row' },
        h('button', { class: 'btn btn-sm', type: 'button', onclick: () => this._retryShow() }, icon('eye', { size: 14 }), 'Vis bedste træk'),
        h('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: () => this._endRetry(true) }, 'Afslut')));
    this._setTab('review');
    this._renderTab();
  }

  async _retryMove(m) {
    const r = this.retry;
    if (!r || r.done || r.checking) return false;
    const pos = r.node.pos;
    const legal = legalMoves(pos).find((x) => x.from === m.from && x.to === m.to && (x.promo || null) === (m.promo || (x.promo ? 'q' : null)));
    if (!legal) return false;
    const uci = moveToUci(legal);
    const after = makeMove(pos, legal);
    this.board.setPosition(after.board, { lastMove: legal });
    playMove(legal, moveToSAN(pos, legal));
    r.tries++;
    const ok = (text) => {
      r.done = true;
      this.retryMsg.className = 'pz-msg ok';
      this.retryMsg.textContent = text;
      play('correct');
    };
    if (uci === r.move.best) {
      ok('Rigtigt! Det er motorens bedste træk.');
      return true;
    }
    if (uci === r.move.node.uci) {
      this._retryWrong('Det er det samme træk som i partiet. Prøv noget andet.', pos);
      return true;
    }
    r.checking = true;
    this.retryMsg.className = 'pz-msg';
    this.retryMsg.textContent = 'Motoren tjekker trækket …';
    let afterCp;
    const term = terminalEval(after);
    if (term) afterCp = term.cp;
    else {
      const res = await engine('analysis').analyse(toFEN(after), { depth: 13, movetime: 600, multipv: 1, interrupt: true }).catch(() => null);
      const l = res?.lines[0];
      afterCp = l ? whiteCp(l.score, after.turn) : 0;
    }
    r.checking = false;
    if (this.retry !== r) return true;
    const res = classifyMove({ beforeCp: r.move.beforeCp, afterCp, color: r.move.color });
    if (res.drop < 7) ok(res.drop < 3 ? 'Fremragende – lige så godt som motorens forslag!' : 'Godt fundet – det er et solidt træk.');
    else this._retryWrong('Ikke helt. Det træk taber også terræn – prøv igen.', pos);
    return true;
  }

  _retryWrong(text, pos) {
    this.retryMsg.className = 'pz-msg bad';
    this.retryMsg.textContent = text;
    play('wrong');
    setTimeout(() => {
      if (!this.retry || this.retry.done) return;
      this.board.setPosition(pos.board, { lastMove: this.retry.node.move });
    }, 700);
  }

  _retryShow() {
    const r = this.retry;
    if (!r) return;
    const m = r.move.best && moveFromUci(r.node.pos, r.move.best);
    if (!m) return;
    this.board.setPosition(r.node.pos.board, { lastMove: r.node.move });
    this.board.setArrows([{ from: m.from, to: m.to, color: 'green' }]);
    this.retryMsg.className = 'pz-msg';
    this.retryMsg.textContent = `Motorens forslag: ${displaySAN(moveToSAN(r.node.pos, m))}.`;
    r.done = true;
  }

  _endRetry(reselect) {
    this.retry = null;
    this.retryBox = null;
    this.board.setOrientation(this.orientation);
    if (reselect) this.select(this.node, false);
  }

  // ------------------------------------------------------------------ åbningsudforsker
  _renderExplorer() {
    const el = this.explorerEl;
    clear(el);
    if (this.tree.startFen !== START_FEN) {
      el.append(h('p', { class: 'muted' }, 'Åbningsudforskeren virker kun fra udgangsstillingen.'));
      return;
    }
    const sans = this.tree.path(this.node).slice(1).map((n) => n.san);
    const cur = findOpening(sans);
    if (cur) {
      el.append(h('div', { class: 'card stack' }, h('div', { class: 'row between' }, h('b', {}, cur.name), h('span', { class: 'chip' }, cur.eco)),
        h('p', { class: 'small' }, cur.idea),
        h('a', { class: 'btn btn-sm', href: '#/practice?tab=openings' }, icon('target', { size: 14 }), 'Træn åbninger')));
    }
    const next = continuations(sans);
    el.append(h('h3', { class: 'section-title' }, next.length ? 'Kendte fortsættelser' : 'Ingen kendte fortsættelser'));
    if (!next.length) {
      el.append(h('p', { class: 'small muted' }, sans.length ? 'Stillingen er uden for GrejsChess\' lille åbningsbog. Brug motoren til at finde gode træk.' : ''));
    }
    for (const c of next) {
      el.append(h('button', {
        class: 'explorer-row', type: 'button', onclick: () => {
          const n = this.tree.add(this.node, c.san);
          if (n) this.select(n);
        },
      }, h('b', { class: 'explorer-san' }, displaySAN(c.san)),
      h('span', { class: 'grow small' }, c.openings.slice(0, 3).map((o) => o.name).join(' · ') + (c.openings.length > 3 ? ` +${c.openings.length - 3}` : '')),
      h('span', { class: 'chip' }, `${c.openings.length}`)));
    }
    el.append(h('p', { class: 'small faint', style: { marginTop: '10px' } }, 'Udforskeren bygger på en lille, håndskrevet åbningsbog – ikke på en database med millioner af partier. Tallet viser, hvor mange kendte åbninger der fortsætter med trækket.'));
  }

  destroy() {
    this.destroyed = true;
    this.token++;
    if (this.reviewing) this.reviewing.cancelled = true;
    engine('analysis').stop();
    this.unbindKeys?.();
    this.board.destroy();
  }
}
