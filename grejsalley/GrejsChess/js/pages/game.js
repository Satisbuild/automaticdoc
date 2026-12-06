// Spilskærmen: bræt, spillerbjælker, ure, trækliste, botkommentarer, hjælp,
// chat (venneparti) og resultat. Bruges til lokale partier, botpartier,
// vennepartier og træningspartier fra en stilling.

import { h, mount, clear, fmtDuration, download } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast, openModal, confirmDialog, copyText } from '../ui/ui.js';
import { Board } from '../chess/board-ui.js';
import { getActive, setActive, clearActive } from '../chess/active.js';
import { GameController } from '../chess/game-session.js';
import { inCheck, findKing, other, parseFEN, moveFromUci, moveToSAN, sqName, typeOf, resultSentence, REASON_TEXT } from '../chess/chess-core.js';
import { PlayerBar, MoveList, EvalBar, navButtons, bindNavKeys, capturedInfo } from '../ui/game-widgets.js';
import { avatarFor, botAvatar, playerAvatar } from '../ui/avatars.js';
import { botById } from '../engine/bot-profiles.js';
import { engine, whiteCp, formatScore } from '../engine/stockfish-manager.js';
import { pickComment } from '../engine/bot-player.js';
import { settings, profile, onSettingsChange } from '../storage.js';
import { playMove, play } from '../ui/sound.js';
import { describeTimeControl, timeCategory } from '../chess/clock.js';
import { saveFinishedGame } from '../profile/records.js';
import { classifyMove, CLASSES, feedbackText } from '../analysis/classify.js';
import { displaySAN, PIECE_NAME_DEF } from '../chess/notation.js';
import { renderProfileBox } from '../app.js';
import { FriendSession, hasSavedFriendSession } from '../multiplayer/friend-session.js';

export default {
  title: 'Parti',
  wide: true,
  async render(root, params, { go }) {
    let act = getActive();
    if (!act && hasSavedFriendSession()) {
      await FriendSession.restore();
      act = getActive();
    }
    if (!act) {
      mount(root, h('div', { class: 'card', style: { maxWidth: '560px', margin: '40px auto' } },
        h('div', { class: 'empty' }, icon('board', { size: 44 }), h('h2', {}, 'Intet parti i gang'),
          h('p', { class: 'muted' }, 'Start et nyt parti mod en GrejsBot, en ven eller på samme enhed.'),
          h('div', { class: 'row', style: { justifyContent: 'center' } },
            h('a', { class: 'btn btn-primary btn-lg', href: '#/bots' }, icon('bot'), 'Spil mod computer'),
            h('a', { class: 'btn btn-lg', href: '#/play' }, icon('play'), 'Andre spilformer')))));
      return null;
    }
    const view = new GameView(root, act, go);
    return () => view.detach();
  },
};

const MODE_LABEL = { bot: 'Mod computer', local: 'To spillere på samme enhed', friend: 'Mod en ven', practice: 'Træningsparti' };

class GameView {
  constructor(root, act, go) {
    this.root = root;
    this.ctrl = act.ctrl;
    this.net = act.net;
    this.go = go;
    this.viewPly = null; // null = live
    this.evalCache = new Map();
    this.feedback = new Map(); // ply -> cls
    this.hintStep = 0;
    this.offs = [];
    this.st = settings.get();
    const c = this.ctrl;
    const my = c.myColor;
    this.orientation = my || (c.mode === 'local' && this.st.autoFlip ? c.turn : 'w');
    this.assistOn = c.mode === 'bot' || c.mode === 'practice';
    this.assist = { ...this.st.botAssist, ...c.assist };
    this._build();
    this._wire();
    this.render(false);
    if (!c._started) {
      c._started = true;
      c.start();
    } else if (!c.over && !this.net) c.start();
    if (c.over) this._showResult(true);
    this._analyseLive();
  }

  // ---------------------------------------------------------------- opbygning
  _build() {
    const c = this.ctrl;
    const boardHost = h('div', { class: 'board-host' });
    this.bars = {};
    for (const color of ['w', 'b']) {
      const p = c.players[color];
      const bar = new PlayerBar({ avatar: this._avatar(color), name: p.name, rating: this._rating(color) });
      bar.color = color;
      this.bars[color] = bar;
    }
    this.evalBar = new EvalBar();
    this.evalBar.el.classList.toggle('hidden', !(this.assistOn && this.assist.evalBar));
    this.topSlot = h('div');
    this.bottomSlot = h('div');
    this.boardCol = h('div', { class: 'board-col' }, this.topSlot, h('div', { class: 'board-row' }, this.evalBar.el, boardHost), this.bottomSlot);

    this.board = new Board(boardHost, {
      orientation: this.orientation,
      getMoves: (sq) => (this.viewPly == null && this.ctrl.canMove(this.ctrl.turn) ? this.ctrl.game.legalMoves().filter((m) => m.from === sq) : []),
      onMove: (m) => this._onBoardMove(m),
    });

    // Sidepanel
    this.headTitle = h('div', { class: 'grow' }, h('strong', {}, MODE_LABEL[c.mode] || 'Parti'),
      h('div', { class: 'small faint' }, c.timeControl && c.timeControl !== 'none' ? `${timeCategory(c.timeControl)} · ${describeTimeControl(c.timeControl)}` : 'Uden ur'));
    const head = h('div', { class: 'sp-head' }, icon(c.mode === 'bot' ? 'bot' : c.mode === 'friend' ? 'users' : 'board'), this.headTitle,
      h('button', { class: 'icon-btn', type: 'button', title: 'Vend brættet', 'aria-label': 'Vend brættet', onclick: () => this.flip() }, icon('flip')));
    this.bubble = h('div', { class: 'bot-bubble hidden' });
    this.coach = h('div', { class: 'coach-box hidden' });
    this.status = h('div', { class: 'status-line', role: 'status', 'aria-live': 'polite' });
    this.moveList = new MoveList({ onSelect: (ply) => this.view(ply) });
    const body = h('div', { class: 'sp-body' }, this.moveList.el);
    this.actions = h('div', { class: 'action-bar' });
    this.extra = h('div', { class: 'action-bar' });
    const foot = h('div', { class: 'sp-foot' }, navButtons((k) => this.nav(k)), this.actions, this.extra);
    this.chatBox = this.net ? this._buildChat() : null;
    this.panel = h('aside', { class: 'side-panel', 'aria-label': 'Partiinformation' }, head, this.bubble, this.coach, this.status, body, foot, this.chatBox);
    mount(this.root, h('div', { class: 'play-layout' }, this.boardCol, this.panel));
    this._placeBars();
    if (c.mode === 'bot' && c.game.ply === 0 && !c._greeted) {
      const botColor = ['w', 'b'].find((x) => c.players[x].kind === 'bot');
      const bot = botColor ? botById(c.players[botColor].botId) : null;
      if (bot && c.assist.comments !== false && this.st.botComments) {
        c._greeted = true;
        this._say(botColor, pickComment(bot, 'hello'));
      }
    }
  }

  _avatar(color) {
    const p = this.ctrl.players[color];
    if (p.kind === 'bot') {
      const bot = botById(p.botId);
      if (bot) return botAvatar(bot);
    }
    if (p.kind === 'remote') return playerAvatar(p);
    if (this.ctrl.mode === 'local') return avatarFor({ avatar: color === 'w' ? 'king' : 'knight-dark' });
    return avatarFor(profile.get());
  }

  _rating(color) {
    const p = this.ctrl.players[color];
    if (p.kind === 'bot') return this.ctrl.botRatings[color] ?? p.rating ?? null;
    if (p.kind === 'human' && this.ctrl.mode !== 'local') return profile.get().rating;
    if (p.kind === 'remote') return p.rating ?? null;
    return null;
  }

  _placeBars() {
    const bottom = this.board.orientation;
    mount(this.topSlot, this.bars[other(bottom)].el);
    mount(this.bottomSlot, this.bars[bottom].el);
  }

  _buildChat() {
    this.chatLog = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite' });
    const input = h('input', { class: 'input', type: 'text', maxlength: 200, placeholder: 'Skriv til din ven …', 'aria-label': 'Chatbesked' });
    const form = h('form', {
      class: 'chat-form', onsubmit: (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (!text) return;
        if (this.net.sendChat(text)) {
          this._chatLine('Dig', text, 'me');
          input.value = '';
        } else toast('Vent lidt, før du skriver igen.', 'info');
      },
    }, input, h('button', { class: 'btn btn-sm', type: 'submit' }, 'Send'));
    for (const m of this.net.chatHistory || []) this._chatLine(m.from, m.text, m.me ? 'me' : '');
    return h('div', { class: 'chat' }, h('div', { class: 'small faint', style: { padding: '8px 12px 0' } }, icon('chat', { size: 14 }), ' Chat (kun tekst)'), this.chatLog, form);
  }

  _chatLine(from, text, cls = '') {
    if (!this.chatLog) return;
    // Altid som tekst – aldrig som HTML.
    this.chatLog.append(h('div', { class: cls }, from ? h('b', {}, `${from}: `) : null, text));
    while (this.chatLog.children.length > 80) this.chatLog.firstChild.remove();
    this.chatLog.scrollTop = this.chatLog.scrollHeight;
  }

  // ---------------------------------------------------------------- hændelser
  _wire() {
    const c = this.ctrl;
    const on = (target, type, fn) => {
      target.addEventListener(type, fn);
      this.offs.push(() => target.removeEventListener(type, fn));
    };
    on(c, 'move', (e) => this._onMove(e.detail));
    on(c, 'update', (e) => {
      if (e.detail?.takeback) {
        this.viewPly = null;
        this.board.setArrows([]);
        for (const k of [...this.feedback.keys()]) if (k > c.game.ply) this.feedback.delete(k);
        this._analyseLive();
      }
      this.render(true);
    });
    on(c, 'thinking', (e) => {
      for (const col of ['w', 'b']) this.bars[col].setThinking(false);
      if (e.detail.on && e.detail.color) this.bars[e.detail.color].setThinking(true, c.players[e.detail.color].kind === 'bot' ? 'tænker' : 'trækker');
    });
    on(c, 'comment', (e) => this._say(e.detail.color, e.detail.text));
    on(c, 'end', () => this._onEnd());
    on(c, 'error', (e) => toast(e.detail.message, 'error', 6000));
    if (this.net) {
      on(this.net, 'chat', (e) => {
        this._chatLine(e.detail.from, e.detail.text);
        play('notify');
      });
      on(this.net, 'system', (e) => this._chatLine(null, e.detail.text, 'sys'));
      on(this.net, 'status', () => this.render(false));
      on(this.net, 'request', () => this.render(false));
    }
    this.offs.push(onSettingsChange((st, patch) => {
      if (patch?.profile) return;
      this.st = st;
      this.board.applySettings(st);
      this.render(false);
    }));
    this.offs.push(bindNavKeys((k) => this.nav(k)));
    this.clockTimer = setInterval(() => this._renderClocks(), 100);
  }

  detach() {
    clearInterval(this.clockTimer);
    this.offs.forEach((f) => f());
    engine('analysis').stop();
    // Lokale partier og botpartier pauses; vennepartier kører videre i baggrunden.
    if (!this.net && !this.ctrl.over) this.ctrl.pause();
    this.board.destroy();
  }

  async _onBoardMove(m) {
    const c = this.ctrl;
    if (this.viewPly != null) return false;
    if (this.net && !this.net.canPlay()) {
      toast('Forbindelsen til din ven er ikke klar endnu.', 'info');
      return false;
    }
    const before = c.game.ply;
    const entry = c.humanMove(m);
    if (!entry) {
      play('illegal');
      return false;
    }
    if (this.net) this.net.sendMove(entry, before + 1);
    return true;
  }

  _onMove({ entry, by }) {
    this.viewPly = null;
    this.hintStep = 0;
    this.board.setArrows([]);
    playMove(entry.move, entry.san);
    const c = this.ctrl;
    if (c.mode === 'local' && this.st.autoFlip && !c.over) {
      this.board.setOrientation(c.turn);
      this._placeBars();
    }
    this.render(true);
    if (this.assistOn && this.assist.feedback && c.players[by].kind === 'human') this._feedbackFor(c.game.ply);
    this._analyseLive();
  }

  async _onEnd() {
    const c = this.ctrl;
    this.render(true);
    const res = c.result;
    const my = c.myColor;
    if (my) play(res.winner === my ? 'win' : res.winner ? 'lose' : 'draw');
    else play(res.winner ? 'win' : 'draw');
    const ratingBefore = profile.get().rating;
    let rec = null;
    try {
      rec = await saveFinishedGame(c, this.net ? { opponentName: c.players[other(my)]?.name } : {});
    } catch (err) {
      console.error(err);
    }
    this.record = rec;
    renderProfileBox();
    if (getActive()?.ctrl === c && !this.net) {
      // Partiet er slut – det gemte parti ligger nu i Partier.
    }
    this._showResult(false, rec, ratingBefore);
  }

  // ---------------------------------------------------------------- tegning
  render(animate = true) {
    const c = this.ctrl;
    const g = c.game;
    const ply = this.viewPly ?? g.ply;
    const pos = g.positionAt(ply);
    const last = ply > 0 ? g.history[ply - 1].move : null;
    const check = inCheck(pos) ? findKing(pos.board, pos.turn) : null;
    this.board.setPosition(pos.board, { lastMove: last, check, animate });
    const live = this.viewPly == null;
    let movable = null;
    if (live && !c.over) {
      if (c.mode === 'local') movable = c.turn;
      else if (c.players[c.turn].kind === 'human') movable = c.turn;
    }
    this.board.setMovable(movable);
    this.board.setBadges(this._badges(ply));

    const cap = capturedInfo(pos.board);
    for (const col of ['w', 'b']) {
      const bar = this.bars[col];
      const adv = col === 'w' ? cap.diff : -cap.diff;
      bar.setCaptured(cap.taken[col], adv, this.st.pieceSet);
      bar.setName(c.players[col].name, this._rating(col));
    }
    this._renderClocks();
    this.moveList.update({ history: g.history, startTurn: g.start.turn, startNum: g.start.fullmove, current: ply, classes: Object.fromEntries(this.feedback) });
    this._renderStatus();
    this._renderActions();
    this._renderCoach();
  }

  _badges(ply) {
    const cls = this.feedback.get(ply);
    if (!cls || ply < 1) return [];
    const m = this.ctrl.game.history[ply - 1].move;
    const c = CLASSES[cls];
    return [{ sq: m.to, text: c.sym, kind: c.kind }];
  }

  _renderClocks() {
    const c = this.ctrl;
    for (const col of ['w', 'b']) {
      if (!c.clock) {
        this.bars[col].setClock(null, { visible: false });
        continue;
      }
      this.bars[col].setClock(c.clock.get(col), { active: c.clock.running === col && !c.over, white: col === 'w' });
    }
  }

  _renderStatus() {
    const c = this.ctrl;
    const st = this.status;
    clear(st);
    st.classList.toggle('over', c.over);
    const names = { w: c.players.w.name, b: c.players.b.name };
    if (c.over) {
      st.append(icon('trophy', { size: 16 }), ' ', resultSentence(c.result, names));
      return;
    }
    if (this.net) {
      const s = this.net.statusText();
      if (s) st.append(h('div', { class: 'small', style: { color: 'var(--warn)' } }, s));
      if (this.net.status === 'lost') {
        st.append(h('div', { class: 'row', style: { marginTop: '6px' } },
          h('button', { class: 'btn btn-sm btn-primary', type: 'button', onclick: () => this.net.claimWin() }, 'Kræv sejren'),
          h('button', { class: 'btn btn-sm', type: 'button', onclick: () => this.ctrl.finish(null, 'abandon') }, 'Afslut som remis')));
        return;
      }
      const req = this.net.pending;
      if (req) {
        const text = req.type === 'draw' ? 'Din ven tilbyder remis.' : 'Din ven beder om at fortryde sidste træk.';
        st.append(h('div', { class: 'row between' }, h('span', {}, text), h('span', { class: 'row' },
          h('button', { class: 'btn btn-sm btn-primary', type: 'button', onclick: () => this.net.answer(true) }, 'Accepter'),
          h('button', { class: 'btn btn-sm', type: 'button', onclick: () => this.net.answer(false) }, 'Afslå'))));
        return;
      }
      if (this.net.waiting) st.append(h('div', { class: 'small faint' }, this.net.waiting));
    }
    if (c.drawOffer && c.mode === 'local') {
      st.append(`${names[c.drawOffer]} tilbyder remis.`);
      return;
    }
    if (this.viewPly != null) {
      st.append(h('div', { class: 'row between' }, h('span', {}, `Du ser træk ${this.viewPly} af ${c.game.ply}.`),
        h('button', { class: 'btn btn-sm', type: 'button', onclick: () => this.view(null) }, 'Til partiet')));
      return;
    }
    const turnName = c.turn === 'w' ? 'Hvid' : 'Sort';
    const who = c.players[c.turn];
    let text = `${turnName} i trækket`;
    if (c.mode !== 'local') {
      if (who.kind === 'human') text = `Din tur (${turnName.toLowerCase()})`;
      else if (who.kind === 'bot') text = `${who.name} tænker …`;
      else text = `Venter på ${who.name} …`;
    }
    if (inCheck(c.position)) text += ' – skak!';
    st.append(text);
  }

  _btn(label, ic, onClick, { kind = '', disabled = false, title = null } = {}) {
    return h('button', { class: `btn btn-sm ${kind ? `btn-${kind}` : ''}`, type: 'button', disabled, title: title || label, onclick: onClick }, icon(ic, { size: 16 }), label);
  }

  _renderActions() {
    const c = this.ctrl;
    clear(this.actions);
    clear(this.extra);
    if (!c.over) {
      const canUndo = this.net ? c.game.ply > 0 && !this.net.pending : c.takebacksAllowed() && c.game.ply > 0;
      if (this.net || c.takebacksAllowed()) this.actions.append(this._btn('Fortryd', 'undo', () => this.takeback(), { disabled: !canUndo }));
      this.actions.append(this._btn('Remis', 'handshake', () => this.offerDraw(), { disabled: c.game.ply < 2 && c.mode !== 'local' }));
      this.actions.append(this._btn('Opgiv', 'flag', () => this.resign(), { kind: '' }));
      if (this.assistOn && this.assist.hints) this.extra.append(this._btn(this.hintStep ? 'Vis træk' : 'Tip', 'bulb', () => this.hint(), { disabled: c.turn !== c.myColor }));
      if (this.assistOn) this.extra.append(this._btn('Hjælp', 'settings', () => this.assistDialog()));
    } else {
      if (this.record) this.actions.append(this._btn('Analysér', 'analysis', () => this.go(`analysis?game=${encodeURIComponent(this.record.id)}`), { kind: 'primary' }));
      this.actions.append(this._btn(this.net ? 'Omkamp' : 'Spil igen', 'play', () => this.again()));
      this.actions.append(this._btn('Nyt parti', 'plus', () => this.go('play')));
    }
    this.extra.append(this._btn('FEN', 'copy', () => copyText(fenAt(this.ctrl.game, this.viewPly), 'FEN'), { title: 'Kopiér FEN for den viste stilling' }));
    this.extra.append(this._btn('PGN', 'download', () => this.pgnMenu(), { title: 'Kopiér eller gem partiet som PGN' }));
  }

  // ---------------------------------------------------------------- botkommentarer og hjælp
  _say(color, text) {
    if (!text) return;
    const p = this.ctrl.players[color];
    const bot = p?.kind === 'bot' ? botById(p.botId) : null;
    if (!bot) return;
    mount(this.bubble, botAvatar(bot, 'sm'), h('div', { class: 'bubble' }, h('b', { class: 'small' }, bot.name), h('div', {}, text)));
    this.bubble.classList.remove('hidden');
  }

  _renderCoach() {
    const box = this.coach;
    const c = this.ctrl;
    const fbPly = this.viewPly ?? c.game.ply;
    const info = this.fbText?.get(fbPly);
    clear(box);
    if (!this.assistOn) {
      box.classList.add('hidden');
      return;
    }
    let any = false;
    if (info) {
      const cls = CLASSES[info.cls];
      box.append(h('div', { class: 'cls' }, h('span', { class: `mv-cls badge-${cls.kind}` }, cls.sym), cls.label), h('div', { class: 'small muted' }, info.text));
      any = true;
    }
    if (this.threatText && this.viewPly == null && !c.over) {
      box.append(h('div', { class: 'small', style: { color: '#ff8d7a' } }, icon('info', { size: 14 }), ' ', this.threatText));
      any = true;
    }
    if (this.hintText && this.viewPly == null && !c.over) {
      box.append(h('div', { class: 'small', style: { color: 'var(--green)' } }, icon('bulb', { size: 14 }), ' ', this.hintText));
      any = true;
    }
    box.classList.toggle('hidden', !any);
  }

  /** Vurder en stilling med analysemotoren (huskes pr. FEN). */
  async _eval(fen, { movetime = 350, depth = 14 } = {}) {
    if (this.evalCache.has(fen)) return this.evalCache.get(fen);
    const pos = parseFEN(fen, { strict: false });
    const res = await engine('analysis').analyse(fen, { movetime, depth, multipv: 1, interrupt: false });
    const line = res.lines[0];
    const out = { cp: line ? whiteCp(line.score, pos.turn) : 0, text: line ? formatScore(line.score, pos.turn) : '0.0', best: res.bestmove, pv: line?.pv || [] };
    if (line) this.evalCache.set(fen, out);
    return out;
  }

  async _analyseLive() {
    const c = this.ctrl;
    if (!this.assistOn) return;
    const need = this.assist.evalBar || this.assist.feedback || this.assist.threats || this.assist.hints;
    if (!need || c.over) return;
    const token = (this._liveToken = (this._liveToken || 0) + 1);
    const fen = c.game.fen;
    try {
      const ev = await this._eval(fen);
      if (token !== this._liveToken) return;
      if (this.assist.evalBar) this.evalBar.set(ev.cp, ev.text, this.board.orientation);
      this.threatText = null;
      if (this.assist.threats && c.turn === c.myColor) await this._threats(fen, token);
      this._renderCoach();
    } catch (err) {
      console.warn(err);
    }
  }

  async _threats(fen, token) {
    const parts = fen.split(' ');
    parts[1] = parts[1] === 'w' ? 'b' : 'w';
    parts[3] = '-';
    const swapped = parts.join(' ');
    let pos;
    try {
      pos = parseFEN(swapped);
    } catch {
      return; // du står i skak – truslen er allerede tydelig
    }
    const res = await engine('analysis').analyse(swapped, { movetime: 250, depth: 10, multipv: 1, interrupt: false });
    if (token !== this._liveToken || !res.bestmove) return;
    const m = moveFromUci(pos, res.bestmove);
    if (!m) return;
    const san = moveToSAN(pos, m);
    const base = this.evalCache.get(fen)?.cp ?? 0;
    const after = res.lines[0] ? whiteCp(res.lines[0].score, pos.turn) : base;
    const gain = (pos.turn === 'w' ? 1 : -1) * (after - base);
    if (m.captured || san.includes('+') || gain > 120) {
      this.board.setArrows([...(this.board.arrows || []).filter((a) => a.color !== 'red'), { from: m.from, to: m.to, color: 'red', opacity: 0.6 }]);
      this.threatText = `Trussel: modstanderen vil gerne spille ${displaySAN(san)}${m.captured ? ` og slå ${PIECE_NAME_DEF[typeOf(m.captured)]}` : ''}.`;
    }
  }

  async _feedbackFor(ply) {
    const g = this.ctrl.game;
    const entry = g.history[ply - 1];
    const beforeFen = ply > 1 ? g.history[ply - 2].fen : g.startFen;
    try {
      const before = await this._eval(beforeFen);
      const after = await this._eval(entry.fen);
      if (g.history[ply - 1] !== entry) return; // fortrudt imens
      const color = g.positionAt(ply - 1).turn;
      const r = classifyMove({ beforeCp: before.cp, afterCp: after.cp, color, isBest: before.best === entry.uci });
      this.feedback.set(ply, r.cls);
      let bestSan = null;
      if (before.best && before.best !== entry.uci) {
        const pos = g.positionAt(ply - 1);
        const bm = moveFromUci(pos, before.best);
        if (bm) bestSan = displaySAN(moveToSAN(pos, bm));
      }
      this.fbText = this.fbText || new Map();
      this.fbText.set(ply, { cls: r.cls, text: feedbackText(r.cls, bestSan, displaySAN(entry.san)) });
      this.render(false);
    } catch (err) {
      console.warn(err);
    }
  }

  async hint() {
    const c = this.ctrl;
    if (c.turn !== c.myColor || c.over) return;
    try {
      const ev = await this._eval(c.game.fen, { movetime: 600, depth: 16 });
      const m = ev.best ? moveFromUci(c.position, ev.best) : null;
      if (!m) return;
      if (this.hintStep === 0) {
        this.hintStep = 1;
        this.board.setArrows([{ from: m.from, to: m.from, color: 'hint' }]);
        this.hintText = `Se på ${PIECE_NAME_DEF[typeOf(m.piece)]} på ${sqName(m.from)}.`;
      } else {
        this.hintStep = 2;
        this.board.setArrows([{ from: m.from, to: m.to, color: 'hint' }]);
        this.hintText = `Motoren foreslår ${displaySAN(moveToSAN(c.position, m))}.`;
      }
      this.render(false);
    } catch (err) {
      toast(`Tip kunne ikke beregnes: ${err.message}`, 'error');
    }
  }

  assistDialog() {
    const keys = [
      ['evalBar', 'Evalueringsbjælke', 'Viser hvem der står bedst ifølge motoren.'],
      ['hints', 'Tip', 'Knap der viser en brik og derefter et godt træk.'],
      ['threats', 'Vis trusler', 'Rød pil for modstanderens farligste idé.'],
      ['feedback', 'Trækfeedback', 'Vurdering af dine træk undervejs.'],
      ['comments', 'Botkommentarer', 'Botten kommenterer partiet.'],
      ['takebacks', 'Tillad fortryd', 'Du kan tage træk tilbage.'],
    ];
    const box = h('div', { class: 'stack' }, h('p', { class: 'muted small' }, 'Hjælp gælder dette parti. Standarden for nye partier ændres under Indstillinger.'));
    for (const [k, label, hint] of keys) {
      const row = h('label', { class: 'switch-row' }, h('span', { class: 'switch-text' }, h('span', {}, label), h('small', {}, hint)),
        h('span', { class: 'switch' }, h('input', {
          type: 'checkbox', checked: !!this.assist[k], onchange: (e) => {
            this.assist[k] = e.target.checked;
            this.ctrl.assist[k] = e.target.checked;
            this.ctrl.save();
            this.evalBar.el.classList.toggle('hidden', !this.assist.evalBar);
            if (!this.assist.threats) {
              this.threatText = null;
              this.board.setArrows([]);
            }
            this.render(false);
            this._analyseLive();
          },
        }), h('span', { class: 'switch-track' })));
      box.append(row);
    }
    openModal({ title: 'Hjælp i dette parti', content: box, actions: [{ label: 'Luk', kind: 'primary' }] });
  }

  // ---------------------------------------------------------------- handlinger
  nav(kind) {
    const g = this.ctrl.game;
    const cur = this.viewPly ?? g.ply;
    const target = { first: 0, prev: cur - 1, next: cur + 1, last: g.ply }[kind];
    this.view(target);
  }

  view(ply) {
    const g = this.ctrl.game;
    if (ply == null || ply >= g.ply) this.viewPly = null;
    else this.viewPly = Math.max(0, ply);
    this.board.deselect?.();
    this.render(true);
  }

  flip() {
    this.board.flip();
    this._placeBars();
    const ev = this.evalCache.get(this.ctrl.game.fen);
    if (ev) this.evalBar.set(ev.cp, ev.text, this.board.orientation);
  }

  async takeback() {
    const c = this.ctrl;
    if (this.net) {
      this.net.request('takeback');
      toast('Du har bedt om at fortryde. Venter på svar …');
      return;
    }
    this.hintText = null;
    this.threatText = null;
    if (!c.takeback()) toast('Der er ikke noget at fortryde.');
  }

  async offerDraw() {
    const c = this.ctrl;
    if (this.net) {
      this.net.request('draw');
      toast('Remistilbud sendt.');
      return;
    }
    if (c.mode === 'local') {
      if (await confirmDialog('Remis?', 'Er begge spillere enige om remis?', { ok: 'Ja, remis' })) c.finish(null, 'agreement');
      return;
    }
    const res = c.offerDraw(c.myColor);
    if (res === false) toast(`${c.players[other(c.myColor)].name} afslår remis.`);
  }

  async resign() {
    const c = this.ctrl;
    let color = c.myColor;
    if (c.mode === 'local') {
      const pick = await new Promise((resolve) => {
        openModal({
          title: 'Hvem opgiver?',
          content: h('p', {}, 'Vælg den spiller, der opgiver partiet.'),
          actions: [{ label: 'Annullér', onClick: () => resolve(null) }, { label: 'Hvid opgiver', onClick: () => resolve('w') }, { label: 'Sort opgiver', onClick: () => resolve('b') }],
          onClose: () => resolve(null),
        });
      });
      if (!pick) return;
      color = pick;
    } else if (this.st.confirmResign && !(await confirmDialog('Opgiv partiet?', 'Er du sikker på, at du vil opgive?', { ok: 'Opgiv', danger: true }))) return;
    if (this.net) this.net.resign();
    else c.resign(color);
  }

  pgnMenu() {
    const pgn = this.ctrl.pgn();
    openModal({
      title: 'PGN',
      content: h('textarea', { class: 'input mono', rows: 10, readonly: true, value: pgn }),
      actions: [
        { label: 'Hent fil', icon: 'download', onClick: () => download(`grejschess-${new Date().toISOString().slice(0, 10)}.pgn`, pgn, 'application/x-chess-pgn') },
        { label: 'Kopiér', icon: 'copy', kind: 'primary', onClick: () => copyText(pgn, 'PGN') },
      ],
    });
  }

  again() {
    const c = this.ctrl;
    if (this.net) {
      this.net.rematch();
      return;
    }
    const swap = c.mode !== 'local';
    const players = swap ? { w: c.players.b, b: c.players.w } : c.players;
    const botRatings = swap ? { w: c.botRatings.b, b: c.botRatings.w } : c.botRatings;
    const ctrl = new GameController({ mode: c.mode, players, timeControl: c.timeControl, assist: c.assist, fen: c.startFen, botRatings, meta: c.meta });
    setActive(ctrl);
    this.go('game');
  }

  // ---------------------------------------------------------------- resultat
  _showResult(quiet, rec = null, ratingBefore = null) {
    const c = this.ctrl;
    const res = c.result;
    if (!res) return;
    const my = c.myColor;
    const names = { w: c.players.w.name, b: c.players.b.name };
    let title = !res.winner ? 'Remis' : `${names[res.winner]} vandt`;
    if (my) title = !res.winner ? 'Remis' : res.winner === my ? 'Du vandt!' : 'Du tabte';
    if (quiet) return; // kun statuslinjen ved genåbning af et afsluttet parti
    const reason = REASON_TEXT[res.reason] || res.reason;
    const pl = (color) => h('div', { class: res.winner === color ? 'winner' : '' }, this._avatar(color), h('span', {}, names[color]),
      h('span', { class: 'small faint' }, color === 'w' ? 'Hvid' : 'Sort'));
    let ratingLine = null;
    if (rec?.ratingAfter != null) {
      const d = rec.ratingAfter - rec.ratingBefore;
      ratingLine = h('p', {}, 'Lokal rating: ', h('b', {}, String(rec.ratingAfter)), ' ',
        h('span', { class: `rating-change ${d >= 0 ? 'up' : 'down'}` }, `(${d >= 0 ? '+' : ''}${d})`));
    }
    const content = h('div', { class: 'result-card' },
      h('div', {}, h('div', { class: 'res-title' }, title), h('div', { class: 'muted' }, `Ved ${reason}`)),
      h('div', { class: 'res-players' }, pl('w'), h('b', { class: 'faint' }, c.game.resultTag().replace('1/2-1/2', '½–½')), pl('b')),
      h('div', { class: 'row', style: { justifyContent: 'center', gap: '18px' } },
        h('span', { class: 'chip' }, icon('clock', { size: 14 }), fmtDuration(c.durationMs())),
        h('span', { class: 'chip' }, icon('list', { size: 14 }), `${Math.ceil(c.game.ply / 2)} træk`),
        c.takebacks ? h('span', { class: 'chip' }, icon('undo', { size: 14 }), `${c.takebacks} fortrudt`) : null),
      ratingLine,
      !my && c.mode === 'local' ? h('p', { class: 'small faint' }, 'Lokale partier for to påvirker ikke din rating.') : null);
    const actions = [];
    if (rec) actions.push({ label: 'Analysér', icon: 'analysis', kind: 'primary', onClick: () => this.go(`analysis?game=${encodeURIComponent(rec.id)}`) });
    actions.push({ label: this.net ? 'Omkamp' : 'Spil igen', icon: 'play', onClick: () => this.again() });
    actions.push({ label: 'Kopiér PGN', icon: 'copy', onClick: () => { copyText(c.pgn(), 'PGN'); return false; } });
    actions.push({ label: 'Tilbage', onClick: () => this.go(c.mode === 'bot' ? 'bots' : c.mode === 'friend' ? 'friend' : 'play') });
    openModal({ title: 'Partiet er slut', content, actions });
  }
}

function fenAt(game, viewPly) {
  const ply = viewPly ?? game.ply;
  return ply === 0 ? game.startFen : game.history[ply - 1].fen;
}

export { clearActive };
