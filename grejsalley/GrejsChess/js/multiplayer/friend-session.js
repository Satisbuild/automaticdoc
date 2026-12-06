// Spil mod en ven via PeerJS (WebRTC). Værten er autoritativ for ur, tidsoverskridelse
// og fuld synkronisering; begge sider validerer alle træk med de samme regler.
//
// Forløb: vært opretter lobby (kode) → gæst forbinder og siger "hello" → vært sender
// "welcome" + indstillinger → gæst melder klar → vært starter ("start") → træk sendes
// som "move" med partinummer (gid), halvtræksnummer (ply) og hash af stillingen.
// Gamle/dublerede træk afvises; ved uoverensstemmelse sender værten hele partiet ("state").
// Ved afbrydelse sættes uret på pause, og gæsten forsøger at genforbinde i 2 minutter.

import { loadPeerJS, openPeer, peerIdFor, makeCode, describePeerError, fenHash } from './peer.js';
import { validateMessage, cleanText, PROTOCOL_VERSION, LIMITS } from './protocol.js';
import { GameController } from '../chess/game-session.js';
import { setActive, getActive } from '../chess/active.js';
import { profile } from '../storage.js';
import { uid } from '../ui/dom.js';
import { START_FEN, other, parseFEN } from '../chess/chess-core.js';

const SAVE_KEY = 'grejsChess_friend_v1'; // sessionStorage: kun denne fane
const HEARTBEAT = 4000;
const TIMEOUT = 15000;
const RECONNECT_EVERY = 3000;
const RECONNECT_FOR = 120000;

let current = null;
export const currentFriend = () => current;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class FriendSession extends EventTarget {
  constructor(role) {
    super();
    this.role = role;
    this.code = null;
    this.peer = null;
    this.conn = null;
    this.status = 'idle';
    this.error = null;
    this.myName = cleanText(profile.get().name, LIMITS.name) || 'Spiller';
    this.oppName = null;
    this.oppRating = null;
    this.config = { tc: '10+0', hostColor: 'random', fen: null };
    this.guestReady = false;
    this.token = null;
    this.gid = null;
    this.guestColor = null;
    this.ctrl = null;
    this.chatHistory = [];
    this.pending = null; // indkommende anmodning { type, ply }
    this.waiting = null; // tekst om vores egen anmodning
    this.rematchMe = false;
    this.rematchOpp = false;
    this._chatTimes = [];
    this._inTimes = [];
    this._closed = false;
    this._lastIn = 0;
    this._hb = null;
    this._lostAt = null;
  }

  get myColor() {
    if (!this.guestColor) return null;
    return this.role === 'guest' ? this.guestColor : other(this.guestColor);
  }
  get phase() {
    if (!this.ctrl) return 'lobby';
    return this.ctrl.over ? 'over' : 'playing';
  }

  emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  _setStatus(status, error = null) {
    this.status = status;
    if (error) this.error = error;
    this.emit('status', { status, error });
  }

  system(text) {
    this.chatHistory.push({ from: null, text, sys: true });
    this.emit('system', { text });
  }

  // ---------------------------------------------------------------- opret / deltag
  static async host(config) {
    current?.leave();
    const s = new FriendSession('host');
    current = s;
    s.config = { ...s.config, ...config };
    s.code = makeCode();
    await s._openHost();
    s._save();
    return s;
  }

  static async join(code) {
    current?.leave();
    const s = new FriendSession('guest');
    current = s;
    s.code = code;
    await s._openGuest(true);
    return s;
  }

  /** Genopret efter genindlæsning (samme fane). */
  static async restore() {
    if (current) return current;
    let data;
    try {
      data = JSON.parse(sessionStorage.getItem(SAVE_KEY) || 'null');
    } catch {
      data = null;
    }
    if (!data || !data.code || !['host', 'guest'].includes(data.role)) return null;
    const s = new FriendSession(data.role);
    current = s;
    Object.assign(s, {
      code: data.code, token: data.token, oppName: data.oppName, config: data.config || s.config,
      gid: data.gid, guestColor: data.guestColor, chatHistory: [],
    });
    if (data.gid && data.moves) {
      s._buildCtrl({ gid: data.gid, guestColor: data.guestColor, fen: data.fen, tc: data.tc, moves: data.moves, clock: data.clock, result: data.result });
      s.ctrl.setPaused(true);
    }
    try {
      if (s.role === 'host') await s._openHost(true);
      else await s._openGuest(false);
    } catch (err) {
      s._setStatus('error', err.message);
    }
    return s;
  }

  async _openHost(reuse = false) {
    this._setStatus('opening');
    try {
      await loadPeerJS();
    } catch (err) {
      this._setStatus('error', err.message);
      throw err;
    }
    let lastErr = null;
    // Ved genindlæsning kan PeerJS Cloud holde det gamle id et øjeblik.
    for (let i = 0; i < (reuse ? 12 : 4); i++) {
      try {
        this.peer = await openPeer(peerIdFor(this.code));
        break;
      } catch (err) {
        lastErr = err;
        if (err.type === 'unavailable-id' && !reuse) this.code = makeCode();
        else if (err.type === 'unavailable-id') await sleep(5000);
        else if (['network', 'server-error', 'socket-error', 'timeout'].includes(err.type)) await sleep(1500 * (i + 1));
        else break;
      }
    }
    if (!this.peer) {
      const msg = describePeerError(lastErr);
      this._setStatus('error', msg);
      throw new Error(msg);
    }
    this._wirePeer();
    this.peer.on('connection', (conn) => this._incoming(conn));
    this._setStatus(this.ctrl ? 'reconnecting' : 'waiting');
    if (this.ctrl) this._lostAt = Date.now();
  }

  async _openGuest(first) {
    this._setStatus('connecting');
    try {
      await loadPeerJS();
      this.peer = await openPeer(null);
    } catch (err) {
      const msg = err.type ? describePeerError(err) : err.message;
      this._setStatus('error', msg);
      throw new Error(msg);
    }
    this._wirePeer();
    if (first) {
      await this._connectToHost(true);
    } else {
      this._lostAt = Date.now();
      this._setStatus('reconnecting');
      this._retry();
    }
  }

  _wirePeer() {
    this.peer.on('disconnected', () => {
      // Kun signaleringsserveren – datakanalen kan stadig virke.
      if (!this._closed && !this.peer.destroyed) setTimeout(() => this.peer && !this.peer.destroyed && this.peer.reconnect(), 2000);
    });
    this.peer.on('error', (err) => {
      if (err.type === 'peer-unavailable') {
        this.emit('peer-unavailable');
        return;
      }
      console.warn('PeerJS', err);
    });
  }

  _connectToHost(first = false) {
    return new Promise((resolve, reject) => {
      if (this._closed) return reject(new Error('Lukket'));
      const conn = this.peer.connect(peerIdFor(this.code), { reliable: true, serialization: 'json' });
      let done = false;
      const fail = (msg) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.removeEventListener('peer-unavailable', onUnavail);
        try {
          conn.close();
        } catch {
          /* ignorér */
        }
        if (first) this._setStatus('error', msg);
        reject(new Error(msg));
      };
      const onUnavail = () => fail(describePeerError({ type: 'peer-unavailable' }));
      this.addEventListener('peer-unavailable', onUnavail);
      const timer = setTimeout(() => fail('Din ven svarede ikke. Måske blokerer netværket en direkte forbindelse (se hjælp).'), 15000);
      conn.on('open', () => {
        // Svar på hello kommer som "welcome"
        this._useConn(conn);
        this._send({ t: 'hello', v: PROTOCOL_VERSION, name: this.myName, token: this.token, rating: profile.get().rating });
        const onWelcome = () => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          this.removeEventListener('peer-unavailable', onUnavail);
          resolve();
        };
        this.addEventListener('welcomed', onWelcome, { once: true });
      });
      conn.on('error', () => fail('Forbindelsen kunne ikke oprettes.'));
    });
  }

  async _retry() {
    while (!this._closed && this.status !== 'connected') {
      if (Date.now() - this._lostAt > RECONNECT_FOR) {
        this._setStatus('lost');
        this.system('Forbindelsen kunne ikke genoprettes.');
        return;
      }
      try {
        if (!this.peer || this.peer.destroyed) this.peer = await openPeer(null);
        await this._connectToHost(false);
        return;
      } catch {
        await sleep(RECONNECT_EVERY);
      }
    }
  }

  _incoming(conn) {
    if (this._closed) return conn.close();
    conn.on('open', () => {
      const helloTimer = setTimeout(() => conn !== this.conn && conn.close(), 10000);
      const first = (raw) => {
        clearTimeout(helloTimer);
        conn.off?.('data', first);
        const msg = validateMessage(raw);
        if (!msg || msg.t !== 'hello') return conn.close();
        if (msg.badVersion) {
          conn.send({ t: 'bye' });
          return setTimeout(() => conn.close(), 300);
        }
        const returning = this.token && msg.token === this.token;
        const free = !this.conn && !this.ctrl && !this.token;
        if (!returning && !free) {
          // En tredje person – lobbyen er fuld.
          conn.send({ t: 'bye' });
          return setTimeout(() => conn.close(), 300);
        }
        if (!this.token) this.token = uid('t');
        this.oppName = msg.name;
        this.oppRating = msg.rating;
        this._useConn(conn, false);
        this._send({ t: 'welcome', name: this.myName, token: this.token, config: this.config, rating: profile.get().rating });
        if (this.ctrl) {
          this.ctrl.players[this.guestColor].name = this.oppName;
          this.ctrl.setPaused(false);
          this._sendState();
          this.system(returning ? `${this.oppName} er tilbage.` : `${this.oppName} er forbundet.`);
        } else {
          this.system(`${this.oppName} er kommet ind i lobbyen.`);
        }
        this._save();
        this.emit('lobby');
      };
      conn.on('data', first);
    });
  }

  _useConn(conn, wireData = true) {
    if (this.conn && this.conn !== conn) {
      try {
        this.conn.close();
      } catch {
        /* ignorér */
      }
    }
    this.conn = conn;
    this._lastIn = Date.now();
    conn.on('data', (raw) => {
      if (this.conn !== conn) return;
      this._lastIn = Date.now();
      this._onData(raw);
    });
    conn.on('close', () => {
      if (this.conn === conn) this._lost();
    });
    if (!wireData) {
      /* første besked håndteres af _incoming */
    }
    this._setStatus('connected');
    this._lostAt = null;
    clearInterval(this._hb);
    this._hb = setInterval(() => {
      if (this.conn !== conn) return;
      if (Date.now() - this._lastIn > TIMEOUT) {
        try {
          conn.close();
        } catch {
          /* ignorér */
        }
        this._lost();
        return;
      }
      this._send({ t: 'ping', at: Date.now() });
    }, HEARTBEAT);
  }

  _lost() {
    if (this._closed || this.status === 'reconnecting' || this.status === 'lost') return;
    this.conn = null;
    clearInterval(this._hb);
    this._lostAt = Date.now();
    if (this.ctrl && !this.ctrl.over) this.ctrl.setPaused(true);
    this._setStatus('reconnecting');
    this.system(`Forbindelsen til ${this.oppName || 'din ven'} blev afbrudt. ${this.role === 'guest' ? 'Prøver at genforbinde …' : 'Venter på, at din ven kommer tilbage …'}`);
    if (this.role === 'guest') this._retry();
    else {
      setTimeout(() => {
        if (!this._closed && this.status === 'reconnecting' && Date.now() - this._lostAt >= RECONNECT_FOR - 50) {
          this._setStatus('lost');
          this.system('Din ven er ikke kommet tilbage.');
        }
      }, RECONNECT_FOR);
    }
  }

  _send(msg) {
    if (!this.conn || !this.conn.open) return false;
    try {
      this.conn.send(msg);
      return true;
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------- beskeder
  _onData(raw) {
    const msg = validateMessage(raw);
    if (!msg) return; // ugyldig besked ignoreres
    // Simpel beskyttelse mod oversvømmelse
    const now = Date.now();
    this._inTimes = this._inTimes.filter((t) => now - t < 1000);
    this._inTimes.push(now);
    if (this._inTimes.length > 40) return;
    const fn = this[`_on_${msg.t}`];
    if (fn) fn.call(this, msg);
  }

  _on_ping(m) {
    this._send({ t: 'pong', at: m.at });
  }
  _on_pong() {}

  _on_bye() {
    const conn = this.conn;
    this.conn = null;
    clearInterval(this._hb);
    if (this.role === 'host') {
      // Gæsten forlod lobbyen/partiet med vilje.
      if (!this.ctrl) {
        this.token = null;
        this.oppName = null;
        this.guestReady = false;
        this._setStatus('waiting');
        this.system('Din ven forlod lobbyen.');
      } else {
        this._lostAt = Date.now() - 1000 * 1000; // ingen grund til at vente
        if (!this.ctrl.over) this.ctrl.setPaused(true);
        this._setStatus('lost');
        this.system(`${this.oppName || 'Din ven'} forlod partiet.`);
      }
      this.emit('lobby');
    } else if (!this.oppName) {
      this._closed = true;
      this._setStatus('error', 'Lobbyen er fuld, eller din ven bruger en anden version af GrejsChess.');
    } else {
      this._closed = true;
      if (this.ctrl && !this.ctrl.over) this.ctrl.setPaused(true);
      this._setStatus('lost');
      this.system(`${this.oppName} lukkede lobbyen.`);
    }
    setTimeout(() => conn?.close(), 200);
  }

  _on_welcome(m) {
    if (this.role !== 'guest') return;
    this.oppName = m.name;
    this.oppRating = m.rating;
    this.token = m.token;
    if (m.config) this.config = m.config;
    this._save();
    this.emit('welcomed');
    this.emit('lobby');
    this.system(this.ctrl ? `Forbundet til ${m.name} igen.` : `Du er i ${m.name}s lobby.`);
  }

  _on_config(m) {
    if (this.role !== 'guest') return;
    this.config = m.config;
    this.emit('lobby');
  }

  _on_ready(m) {
    if (this.role !== 'host') return;
    this.guestReady = m.ready;
    this.emit('lobby');
  }

  _on_start(m) {
    if (this.role !== 'guest') return;
    this.rematchMe = this.rematchOpp = false;
    this._buildCtrl(m);
    this._save();
    this.emit('started');
    goGame();
  }

  _on_state(m) {
    if (this.role !== 'guest') return;
    if (!this.ctrl || this.ctrl.id !== m.gid) {
      this._buildCtrl(m);
      this.emit('started');
      goGame();
    } else {
      this.ctrl.paused = m.paused;
      this.ctrl.loadMoves(m.moves, m.result, m.clock);
    }
    this._save();
  }

  _on_resync(m) {
    if (this.role === 'host' && m.gid === this.gid) this._sendState();
  }

  _on_move(m) {
    const c = this.ctrl;
    if (!c || m.gid !== this.gid || c.over) return;
    const expected = c.game.ply + 1;
    if (m.ply < expected) {
      // Dublet (fx gensendt) – værten bekræfter igen med uret.
      if (this.role === 'host') this._send({ t: 'ack', gid: this.gid, ply: c.game.ply, clock: c.clock?.snapshot() || null });
      return;
    }
    const oppColor = other(this.myColor);
    if (m.ply > expected || c.turn !== oppColor) return this._outOfSync();
    const entry = c.remoteMove(m.uci, this.role === 'guest' ? m.clock : null);
    if (!entry) return this._outOfSync();
    if (fenHash(entry.fen) !== m.hash) return this._outOfSync();
    if (this.role === 'host') this._send({ t: 'ack', gid: this.gid, ply: c.game.ply, clock: c.clock?.snapshot() || null });
    this.pending = null;
    this.waiting = null;
    this._save();
  }

  _on_ack(m) {
    if (this.role !== 'guest' || !this.ctrl || m.gid !== this.gid) return;
    if (m.ply === this.ctrl.game.ply && m.clock) this.ctrl.syncClock(m.clock);
    else if (m.ply !== this.ctrl.game.ply) this._outOfSync();
  }

  _outOfSync() {
    this.system('Partiet var ude af takt – synkroniserer …');
    if (this.role === 'host') this._sendState();
    else this._send({ t: 'resync', gid: this.gid });
  }

  _on_chat(m) {
    const now = Date.now();
    this._chatIn = (this._chatIn || []).filter((t) => now - t < 5000);
    if (this._chatIn.length >= 6) return;
    this._chatIn.push(now);
    const entry = { from: this.oppName || 'Ven', text: m.text };
    this.chatHistory.push(entry);
    if (this.chatHistory.length > 80) this.chatHistory.shift();
    this.emit('chat', entry);
  }

  _on_req(m) {
    if (!this.ctrl || this.ctrl.over || m.gid !== this.gid || m.ply !== this.ctrl.game.ply) return;
    if (m.kind === 'takeback' && this.ctrl.game.ply === 0) return;
    this.pending = { type: m.kind, ply: m.ply };
    this.system(m.kind === 'draw' ? `${this.oppName} tilbyder remis.` : `${this.oppName} beder om at fortryde.`);
    this.emit('request');
  }

  _on_ans(m) {
    if (!this.ctrl || m.gid !== this.gid) return;
    this.waiting = null;
    if (!m.accept) {
      this.system(m.kind === 'draw' ? 'Remistilbuddet blev afslået.' : 'Din ven afslog at fortryde.');
      this.emit('request');
      return;
    }
    if (m.ply !== this.ctrl.game.ply) return this._outOfSync();
    this._applyRequest(m.kind, this.myColor);
    this.emit('request');
  }

  _applyRequest(kind, requester) {
    const c = this.ctrl;
    if (kind === 'draw') {
      c.finish(null, 'agreement');
      return;
    }
    const n = Math.min(c.game.ply, c.turn === requester ? 2 : 1);
    c.networkUndo(n);
    this.system(`${n === 2 ? 'To halvtræk' : 'Et halvtræk'} blev taget tilbage.`);
    if (this.role === 'host') this._sendState();
    this._save();
  }

  _on_resign(m) {
    if (!this.ctrl || m.gid !== this.gid || this.ctrl.over) return;
    this.ctrl.resign(other(this.myColor));
  }

  _on_end(m) {
    if (this.role !== 'guest' || !this.ctrl || m.gid !== this.gid) return;
    if (!this.ctrl.over) this.ctrl.finish(m.result.winner, m.result.reason);
    else this.ctrl.game.result = m.result;
    this._save();
  }

  _on_rematch() {
    this.rematchOpp = true;
    this.system(`${this.oppName} vil gerne have en omkamp.`);
    this.emit('request');
    if (this.role === 'host' && this.rematchMe) this.startGame(true);
  }

  // ---------------------------------------------------------------- parti
  _buildCtrl({ gid, guestColor, fen, tc, moves = [], clock = null, result = null }) {
    this.gid = gid;
    this.guestColor = guestColor;
    const my = this.myColor;
    const opp = other(my);
    const players = {
      [my]: { kind: 'human', name: this.myName },
      [opp]: { kind: 'remote', name: this.oppName || 'Ven', rating: this.oppRating },
    };
    const prev = this.ctrl;
    const ctrl = new GameController({
      id: gid, mode: 'friend', players, timeControl: tc, fen, moves, persist: false,
      clockAuthority: this.role === 'host', clock, result,
    });
    if (prev && prev !== ctrl) prev.destroy();
    this.ctrl = ctrl;
    ctrl._started = true;
    ctrl.addEventListener('end', () => {
      if (this.role === 'host') this._send({ t: 'end', gid: this.gid, result: ctrl.result });
      this.pending = null;
      this.waiting = null;
      this._save();
    });
    ctrl.addEventListener('move', () => this._save());
    setActive(ctrl, this);
    if (!ctrl.over) ctrl.start();
    if (clock && ctrl.clock) ctrl.clock.set({ w: clock.w, b: clock.b }, ctrl.over ? null : clock.running);
    return ctrl;
  }

  setConfig(cfg) {
    if (this.role !== 'host' || this.ctrl) return;
    this.config = { ...this.config, ...cfg };
    this._send({ t: 'config', config: this.config });
    this._save();
    this.emit('lobby');
  }

  setReady(ready) {
    if (this.role !== 'guest') return;
    this.guestReady = !!ready;
    this._send({ t: 'ready', ready: this.guestReady });
    this.emit('lobby');
  }

  /** Værten starter partiet (eller en omkamp med byttede farver). */
  startGame(rematch = false) {
    if (this.role !== 'host' || this.status !== 'connected') return false;
    let guestColor;
    if (rematch && this.guestColor) guestColor = other(this.guestColor);
    else if (this.config.hostColor === 'random') guestColor = Math.random() < 0.5 ? 'w' : 'b';
    else guestColor = other(this.config.hostColor);
    let fen = START_FEN;
    if (this.config.fen) {
      try {
        parseFEN(this.config.fen);
        fen = this.config.fen;
      } catch {
        fen = START_FEN;
      }
    }
    this.rematchMe = this.rematchOpp = false;
    const gid = uid('f');
    const msg = { t: 'start', gid, guestColor, fen, tc: this.config.tc, moves: [] };
    this._buildCtrl(msg);
    this._send(msg);
    this._save();
    this.emit('started');
    goGame();
    return true;
  }

  _sendState() {
    const c = this.ctrl;
    if (!c) return;
    this._send({
      t: 'state', gid: this.gid, guestColor: this.guestColor, fen: c.startFen, tc: c.timeControl,
      moves: c.game.history.map((e) => e.uci), clock: c.clock?.snapshot() || null, result: c.result, paused: !!c.paused,
    });
  }

  canPlay() {
    return this.status === 'connected' && !!this.ctrl && !this.ctrl.over;
  }

  sendMove(entry, ply) {
    const c = this.ctrl;
    this.pending = null;
    this.waiting = null;
    this._send({ t: 'move', gid: this.gid, ply, uci: entry.uci, hash: fenHash(entry.fen), clock: this.role === 'host' ? c.clock?.snapshot() || null : null });
    this._save();
  }

  sendChat(text) {
    const clean = cleanText(text, LIMITS.chat);
    if (!clean) return false;
    const now = Date.now();
    this._chatTimes = this._chatTimes.filter((t) => now - t < 5000);
    if (this._chatTimes.length >= 5) return false;
    this._chatTimes.push(now);
    this._send({ t: 'chat', text: clean });
    this.chatHistory.push({ from: 'Dig', text: clean, me: true });
    if (this.chatHistory.length > 80) this.chatHistory.shift();
    return true;
  }

  request(kind) {
    if (!this.ctrl || this.ctrl.over || this.waiting) return;
    this._send({ t: 'req', kind, ply: this.ctrl.game.ply, gid: this.gid });
    this.waiting = kind === 'draw' ? 'Remistilbud sendt – venter på svar …' : 'Venter på svar om at fortryde …';
    this.emit('request');
  }

  answer(accept) {
    const p = this.pending;
    if (!p || !this.ctrl) return;
    this.pending = null;
    this._send({ t: 'ans', kind: p.type, ply: p.ply, accept, gid: this.gid });
    if (accept && p.ply === this.ctrl.game.ply) this._applyRequest(p.type, other(this.myColor));
    this.emit('request');
  }

  resign() {
    if (!this.ctrl || this.ctrl.over) return;
    this._send({ t: 'resign', gid: this.gid });
    this.ctrl.resign(this.myColor);
  }

  /** Når forbindelsen er tabt for godt: tag sejren (modstanderen forlod partiet). */
  claimWin() {
    if (!this.ctrl || this.ctrl.over) return;
    this.ctrl.finish(this.myColor, 'abandon');
  }

  rematch() {
    this.rematchMe = true;
    this._send({ t: 'rematch' });
    this.system('Du har bedt om en omkamp.');
    this.emit('request');
    if (this.role === 'host' && this.rematchOpp) this.startGame(true);
  }

  statusText() {
    switch (this.status) {
      case 'connected': return null;
      case 'waiting': return 'Venter på, at din ven slutter sig til.';
      case 'opening':
      case 'connecting': return 'Forbinder …';
      case 'reconnecting': return `Forbindelsen er afbrudt – ${this.role === 'guest' ? 'prøver at genoprette' : 'venter på din ven'}. Uret står stille.`;
      case 'lost': return 'Forbindelsen kunne ikke genoprettes.';
      case 'error': return this.error || 'Forbindelsesfejl.';
      default: return null;
    }
  }

  _save() {
    if (this._closed) return;
    const c = this.ctrl;
    const data = {
      role: this.role, code: this.code, token: this.token, oppName: this.oppName, config: this.config,
      gid: this.gid, guestColor: this.guestColor,
      fen: c?.startFen, tc: c?.timeControl, moves: c ? c.game.history.map((e) => e.uci) : null,
      clock: c?.clock ? { ...c.clock.snapshot(), running: null } : null, result: c?.result || null,
    };
    try {
      sessionStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      /* ignorér */
    }
  }

  leave() {
    if (this._closed) return;
    this._closed = true;
    this._send({ t: 'bye' });
    clearInterval(this._hb);
    setTimeout(() => {
      try {
        this.conn?.close();
        this.peer?.destroy();
      } catch {
        /* ignorér */
      }
    }, 200);
    try {
      sessionStorage.removeItem(SAVE_KEY);
    } catch {
      /* ignorér */
    }
    this.status = 'closed';
    if (current === this) current = null;
    const act = getActive();
    if (act?.net === this && this.ctrl && !this.ctrl.over) this.ctrl.destroy();
    this.emit('status', { status: 'closed' });
  }
}

function goGame() {
  if (location.hash === '#/game') window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = '#/game';
}

export function hasSavedFriendSession() {
  try {
    return !!sessionStorage.getItem(SAVE_KEY);
  } catch {
    return false;
  }
}
