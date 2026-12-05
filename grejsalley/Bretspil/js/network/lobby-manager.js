// Lobby og spilsynkronisering – "host-authoritative" stjernenetværk.
//
//  Gæst ──┐
//  Gæst ──┼──> Vært (ejer den officielle spiltilstand og regelmotoren)
//  Gæst ──┘
//
// Gæster sender kun ANMODNINGER (GAME_ACTION). Værten validerer dem med spillets
// regelmotor, opdaterer tilstanden og sender:
//   GAME_STATE_UPDATE    – den offentlige tilstand (samme til alle)
//   PRIVATE_STATE_UPDATE – kun det den enkelte spiller må se (fx egne kort)
//
// Begge sessionstyper har samme `view`-objekt og samme metoder, så brugerfladen
// ikke behøver at vide, om den er vært eller gæst.
//
// Hændelser: 'change' {what}, 'chat' (besked), 'toast' {text, kind}, 'ended' {message}

import { NET, LIMITS } from '../config.js';
import { MSG, GUEST_TYPES, HOST_TYPES, makeMessage, newRequestId } from './message-protocol.js';
import { Link } from './connection-manager.js';
import { Reconnector } from './reconnect-manager.js';
import { storage } from '../storage.js';
import { cryptoRng } from '../shared/rng.js';
import { cleanText, isPlainObject, isSafeId, fail } from '../shared/validators.js';
import { sanitizeProfile } from '../shared/player-manager.js';
import { defaultSettings, sanitizeSettings } from '../shared/game-base.js';

class Session extends EventTarget {
  constructor({ pm, clientId, isHost }) {
    super();
    this.pm = pm;
    this.closed = false;
    this.view = {
      roomId: null,
      gameId: null,
      myId: clientId,
      hostId: null,
      isHost,
      phase: 'lobby', // 'lobby' | 'game'
      players: [],
      settings: {},
      minPlayers: 1,
      maxPlayers: 1,
      chat: [],
      game: null, // { pub, priv, version, events }
      result: null, // { winners, text } når spillet er slut
      connection: 'connecting', // 'connecting' | 'connected' | 'reconnecting' | 'lost'
    };
  }

  _emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
  _changed(what) {
    this._emit('change', { what });
  }
  _toast(text, kind = 'info') {
    this._emit('toast', { text, kind });
  }
  _pushChat(entry) {
    this.view.chat.push(entry);
    if (this.view.chat.length > LIMITS.chatHistory) this.view.chat.shift();
    this._emit('chat', entry);
  }
  player(id) {
    return this.view.players.find((p) => p.id === id) || null;
  }
  get me() {
    return this.player(this.view.myId);
  }
}

/* =============================== VÆRT =============================== */

export class HostSession extends Session {
  /**
   * @param {{ pm, profile, clientId, game, restore? }} opts
   *   game    – spilmodulet (med .rules)
   *   restore – gemt værtsspil fra localStorage, hvis spillet skal gendannes
   */
  constructor({ pm, profile, clientId, game, restore = null }) {
    super({ pm, clientId: restore?.hostId || clientId, isHost: true });
    this.game = game;
    this.rules = game.rules;
    this.links = new Map(); // playerId -> Link
    this.pending = new Set(); // links der endnu ikke har sendt JOIN_REQUEST
    this.banned = new Set();
    this.chatTimes = new Map();
    this.seenRequests = new Map();
    this.state = null;
    this.version = 0;

    const v = this.view;
    v.roomId = pm.id;
    v.gameId = game.id;
    v.hostId = v.myId;
    v.minPlayers = this.rules.minPlayers;
    v.maxPlayers = this.rules.maxPlayers;
    v.settings = defaultSettings(this.rules);
    v.players = [{ id: v.myId, ...sanitizeProfile(profile), isHost: true, ready: true, connected: true }];
    v.connection = 'connected';

    if (restore) this._restore(restore, profile);

    this._onConn = (e) => this._accept(e.detail);
    pm.addEventListener('connection', this._onConn);
    this._hb = setInterval(() => this._heartbeat(), NET.heartbeatMs);
    // Lukkes/genindlæses fanen, får gæsterne besked med det samme.
    this._onPageHide = () => this._broadcast(MSG.DISCONNECT_NOTICE, { reason: 'host-unload' });
    window.addEventListener('pagehide', this._onPageHide);
  }

  /* ---------- forbindelser ---------- */

  _accept(conn) {
    if (this.closed) return;
    const link = new Link(conn, {
      onMessage: (m, l) => this._handle(m, l),
      onClose: (l, r) => this._linkClosed(l, r),
    });
    this.pending.add(link);
    setTimeout(() => {
      if (this.pending.has(link)) {
        this.pending.delete(link);
        link.close('join-timeout');
      }
    }, NET.joinTimeoutMs);
  }

  _send(link, type, payload = {}, requestId = null) {
    return link.send(makeMessage(type, { roomId: this.view.roomId, playerId: this.view.hostId, payload, requestId }));
  }

  _broadcast(type, payload = {}) {
    for (const link of this.links.values()) this._send(link, type, payload);
  }

  _heartbeat() {
    for (const link of [...this.links.values()]) {
      if (link.isStale(NET.timeoutMs)) link.close('timeout');
      else this._send(link, MSG.PING);
    }
  }

  _handle(msg, link) {
    if (this.closed || !GUEST_TYPES.has(msg.type)) return;
    if (msg.roomId !== this.view.roomId) return;
    if (!link.playerId) {
      if (msg.type === MSG.JOIN_REQUEST) this._join(msg, link);
      return;
    }
    // En gæst kan kun handle som den spiller, forbindelsen tilhører.
    if (msg.playerId !== link.playerId) return;
    const player = this.player(link.playerId);
    if (!player) return;

    switch (msg.type) {
      case MSG.PLAYER_READY:
        if (this.view.phase !== 'lobby') return;
        player.ready = msg.payload.ready === true;
        this._broadcastLobby();
        break;
      case MSG.CHAT_MESSAGE:
        this._chat(player, msg.payload.text);
        break;
      case MSG.GAME_ACTION:
        this._act(player.id, msg.payload.action, msg.requestId);
        break;
      case MSG.DISCONNECT_NOTICE:
        this._removeOrMarkGone(player, 'forlod lobbyen');
        link.close('left');
        break;
      default:
        break; // PING: lastSeen er allerede opdateret af Link
    }
  }

  _join(msg, link) {
    const p = msg.payload;
    const clientId = p.clientId;
    const reject = (reason, fatal = false) => {
      this._send(link, MSG.JOIN_REJECTED, { reason, fatal });
      setTimeout(() => link.close('rejected'), 400);
      this.pending.delete(link);
    };
    if (!isSafeId(clientId, 32) || msg.playerId !== clientId || clientId === this.view.hostId) return reject('Ugyldig anmodning.', true);
    if (this.banned.has(clientId)) return reject('Værten har fjernet dig fra denne lobby.', true);

    const prof = sanitizeProfile(p.profile);
    let player = this.player(clientId);
    const returning = !!player;
    if (player) {
      Object.assign(player, prof, { connected: true });
    } else {
      if (this.view.phase !== 'lobby') return reject('Spillet er allerede i gang. Vent til værten starter en ny runde.', true);
      if (this.view.players.length >= this.rules.maxPlayers) return reject(`Lobbyen er fuld (max ${this.rules.maxPlayers} spillere).`, true);
      player = { id: clientId, ...prof, isHost: false, ready: false, connected: true };
      this.view.players.push(player);
    }

    this.pending.delete(link);
    link.playerId = clientId;
    const old = this.links.get(clientId);
    this.links.set(clientId, link);
    if (old && old !== link) old.close('replaced');

    this._send(link, MSG.JOIN_ACCEPTED, { playerId: clientId, lobby: this._snapshot(), chat: this.view.chat.slice(-30) });
    if (this.view.phase === 'game' && this.state) {
      this._send(link, MSG.GAME_START, { gameId: this.view.gameId });
      this._sendGameTo(clientId, []);
      if (this.view.result) this._send(link, MSG.GAME_OVER, { result: this.view.result });
    }
    this._systemChat(returning ? `${player.name} er tilbage.` : `${player.name} kom ind i lobbyen.`);
    this._broadcastLobby();
  }

  _linkClosed(link) {
    this.pending.delete(link);
    const pid = link.playerId;
    if (!pid || this.links.get(pid) !== link || this.closed) return;
    this.links.delete(pid);
    const player = this.player(pid);
    if (player) this._removeOrMarkGone(player, 'mistede forbindelsen');
  }

  /** I lobbyen fjernes spilleren; under et spil markeres vedkommende som afbrudt. */
  _removeOrMarkGone(player, why) {
    if (this.view.phase === 'lobby') {
      this.view.players = this.view.players.filter((p) => p.id !== player.id);
      this._systemChat(`${player.name} ${why}.`);
    } else {
      if (!player.connected) return;
      player.connected = false;
      this._systemChat(`${player.name} ${why} – venter på at spilleren kommer tilbage.`);
    }
    const link = this.links.get(player.id);
    if (link) {
      this.links.delete(player.id);
      link.close('removed');
    }
    this._broadcastLobby();
  }

  _snapshot() {
    const v = this.view;
    return {
      gameId: v.gameId,
      hostId: v.hostId,
      phase: v.phase,
      players: v.players,
      settings: v.settings,
      minPlayers: v.minPlayers,
      maxPlayers: v.maxPlayers,
    };
  }

  _broadcastLobby() {
    this._broadcast(MSG.PLAYER_LIST_UPDATE, { lobby: this._snapshot() });
    this._changed('lobby');
  }

  /* ---------- chat ---------- */

  _chat(player, rawText) {
    const text = cleanText(rawText, LIMITS.chatLength);
    if (!text) return;
    const now = Date.now();
    const times = (this.chatTimes.get(player.id) || []).filter((t) => now - t < 5000);
    if (times.length >= LIMITS.chatRatePer5s) return; // spam-begrænsning
    times.push(now);
    this.chatTimes.set(player.id, times);
    const entry = { from: player.id, name: player.name, color: player.color, text, ts: now };
    this._pushChat(entry);
    this._broadcast(MSG.CHAT_MESSAGE, entry);
  }

  _systemChat(text) {
    const entry = { system: true, text, ts: Date.now() };
    this._pushChat(entry);
    this._broadcast(MSG.CHAT_MESSAGE, entry);
  }

  /* ---------- spil ---------- */

  _act(pid, action, requestId) {
    if (this.view.phase !== 'game' || !this.state) return this._reject(pid, 'Spillet er ikke i gang.', requestId);
    if (this.view.result) return this._reject(pid, 'Spillet er slut.', requestId);
    if (!isPlainObject(action) || typeof action.type !== 'string') return this._reject(pid, 'Ugyldig handling.', requestId);
    if (requestId) {
      const seen = this.seenRequests.get(pid) || [];
      if (seen.includes(requestId)) return; // dublet – ignoreres stille
      seen.push(requestId);
      if (seen.length > 50) seen.shift();
      this.seenRequests.set(pid, seen);
    }
    let res;
    try {
      res = this.rules.applyAction(this.state, pid, action, cryptoRng);
    } catch (err) {
      console.error('[Brætspil] Fejl i regelmotoren', err);
      res = fail('Intern fejl i regelmotoren – handlingen blev afvist.');
    }
    if (!res.ok) return this._reject(pid, res.error, requestId);

    this.state = res.state;
    this.version++;
    this._broadcastGame(res.events || []);

    const result = this.rules.getResult(this.state);
    if (result) {
      this.view.result = result;
      this._broadcast(MSG.GAME_OVER, { result });
      storage.recordGame(this.view.gameId, result.winners.includes(this.view.myId));
      storage.clearHostGame();
      this._changed('result');
    } else {
      this._autosave();
    }
  }

  _reject(pid, error, requestId) {
    if (pid === this.view.hostId) {
      this._toast(error, 'error');
      return;
    }
    const link = this.links.get(pid);
    if (link) this._send(link, MSG.ACTION_REJECTED, { error }, requestId);
  }

  _broadcastGame(events) {
    for (const p of this.view.players) this._sendGameTo(p.id, events);
  }

  /** Sender offentlig tilstand + KUN denne spillers private tilstand. */
  _sendGameTo(pid, events) {
    const pub = this.rules.getPublicState(this.state);
    const priv = this.rules.getPrivateState(this.state, pid);
    if (pid === this.view.hostId) {
      this.view.game = { pub, priv, version: this.version, events };
      this._changed('game');
      return;
    }
    const link = this.links.get(pid);
    if (!link) return;
    this._send(link, MSG.GAME_STATE_UPDATE, { pub, events, version: this.version });
    this._send(link, MSG.PRIVATE_STATE_UPDATE, { priv, version: this.version });
  }

  _autosave() {
    const v = this.view;
    storage.saveHostGame({
      roomId: v.roomId,
      gameId: v.gameId,
      hostId: v.hostId,
      savedAt: Date.now(),
      players: v.players.map(({ id, name, avatar, color, isHost }) => ({ id, name, avatar, color, isHost })),
      settings: v.settings,
      state: this.state,
      version: this.version,
    });
  }

  _restore(saved, profile) {
    const v = this.view;
    v.players = saved.players.map((p) => ({
      ...p,
      ...(p.id === v.hostId ? sanitizeProfile(profile) : {}),
      ready: true,
      connected: p.id === v.hostId,
    }));
    v.settings = sanitizeSettings(this.rules, saved.settings);
    v.phase = 'game';
    this.state = saved.state;
    this.version = saved.version || 1;
    this._sendGameTo(v.hostId, []);
    this._systemChat('Spillet er gendannet. Venter på at de andre spillere genforbinder…');
  }

  /* ---------- offentlige metoder (bruges af brugerfladen) ---------- */

  setReady() {
    /* værten er altid klar */
  }

  sendChat(text) {
    this._chat(this.me, text);
  }

  act(action) {
    this._act(this.view.hostId, action, null);
    return true;
  }

  kick(pid) {
    if (pid === this.view.hostId || this.view.phase !== 'lobby') return;
    const player = this.player(pid);
    if (!player) return;
    this.banned.add(pid);
    const link = this.links.get(pid);
    if (link) {
      this._send(link, MSG.DISCONNECT_NOTICE, { reason: 'kicked' });
      this.links.delete(pid);
      setTimeout(() => link.close('kicked'), 300);
    }
    this.view.players = this.view.players.filter((p) => p.id !== pid);
    this._systemChat(`${player.name} blev fjernet af værten.`);
    this._broadcastLobby();
  }

  updateSettings(patch) {
    if (this.view.phase !== 'lobby') return;
    this.view.settings = sanitizeSettings(this.rules, { ...this.view.settings, ...patch });
    // Ændrede regler betyder at alle skal bekræfte igen.
    for (const p of this.view.players) if (!p.isHost) p.ready = false;
    this._broadcastLobby();
  }

  canStart() {
    const v = this.view;
    const n = v.players.length;
    if (n < this.rules.minPlayers) return { ok: false, reason: `Der skal være mindst ${this.rules.minPlayers} spillere.` };
    if (n > this.rules.maxPlayers) return { ok: false, reason: `Der må højst være ${this.rules.maxPlayers} spillere.` };
    if (v.players.some((p) => !p.connected)) return { ok: false, reason: 'En spiller er ikke forbundet.' };
    if (v.players.some((p) => !p.isHost && !p.ready)) return { ok: false, reason: 'Alle spillere skal være klar.' };
    return { ok: true };
  }

  startGame() {
    const c = this.canStart();
    if (!c.ok) return this._toast(c.reason, 'error');
    const v = this.view;
    try {
      this.state = this.rules.setup(v.players.map((p) => ({ id: p.id, name: p.name })), v.settings, cryptoRng);
    } catch (err) {
      console.error(err);
      return this._toast('Spillet kunne ikke startes.', 'error');
    }
    this.version = 1;
    v.phase = 'game';
    v.result = null;
    this.seenRequests.clear();
    this._broadcast(MSG.GAME_START, { gameId: v.gameId });
    this._broadcastLobby();
    this._broadcastGame([{ kind: 'start' }]);
    this._autosave();
    this._changed('start');
  }

  /** Tilbage til lobbyen (efter et spil, eller hvis værten afbryder). */
  returnToLobby() {
    const v = this.view;
    v.phase = 'lobby';
    v.game = null;
    v.result = null;
    this.state = null;
    v.players = v.players.filter((p) => p.connected);
    for (const p of v.players) if (!p.isHost) p.ready = false;
    storage.clearHostGame();
    this._broadcastLobby();
  }

  leave() {
    this._broadcast(MSG.DISCONNECT_NOTICE, { reason: 'host-left' });
    storage.clearHostGame();
    this.dispose();
  }

  dispose() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this._hb);
    window.removeEventListener('pagehide', this._onPageHide);
    this.pm.removeEventListener('connection', this._onConn);
    const links = [...this.links.values(), ...this.pending];
    // Lille pause, så DISCONNECT_NOTICE når frem før forbindelsen lukkes.
    setTimeout(() => links.forEach((l) => l.close('dispose')), 250);
  }
}

/* =============================== GÆST =============================== */

export class GuestSession extends Session {
  constructor({ pm, profile, clientId, roomId, gameId = null }) {
    super({ pm, clientId, isHost: false });
    this.profile = sanitizeProfile(profile);
    this.view.roomId = roomId;
    this.view.gameId = gameId;
    this.link = null;
    this._pendingJoin = null;
    this._bufferedPub = null;
    this.reconnector = null;
    this._hb = setInterval(() => this._heartbeat(), NET.heartbeatMs);
  }

  /** Forbind og bliv accepteret. Kaster en fejl med `.fatal` hvis værten afviser. */
  async join() {
    await this._connectOnce();
    this.view.connection = 'connected';
    this._changed('connection');
  }

  async _connectOnce() {
    const conn = await this.pm.connect(this.view.roomId, { timeout: NET.joinTimeoutMs });
    if (this.closed) {
      conn.close();
      throw Object.assign(new Error('Afbrudt'), { fatal: true });
    }
    return new Promise((resolve, reject) => {
      const link = new Link(conn, {
        onMessage: (m, l) => this._handle(m, l),
        onClose: (l, r) => this._linkClosed(l, r),
      });
      const timer = setTimeout(() => {
        this._pendingJoin = null;
        link.close('join-timeout');
        reject(new Error('Værten svarede ikke.'));
      }, NET.joinTimeoutMs);
      this._pendingJoin = {
        resolve: () => {
          clearTimeout(timer);
          resolve();
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      };
      const prev = this.link;
      this.link = link;
      if (prev && prev !== link) prev.close('replaced');
      this._send(MSG.JOIN_REQUEST, {
        clientId: this.view.myId,
        profile: this.profile,
        gameId: this.view.gameId,
      });
    });
  }

  _send(type, payload = {}, requestId = null) {
    if (!this.link) return false;
    return this.link.send(makeMessage(type, { roomId: this.view.roomId, playerId: this.view.myId, payload, requestId }));
  }

  _heartbeat() {
    if (!this.link || this.link.closed || this.view.connection !== 'connected') return;
    if (this.link.isStale(NET.timeoutMs)) this.link.close('timeout');
    else this._send(MSG.PING);
  }

  _handle(msg, link) {
    if (this.closed || link !== this.link || msg.roomId !== this.view.roomId) return;
    if (!HOST_TYPES.has(msg.type)) return;
    if (this.view.hostId && msg.playerId !== this.view.hostId) return;
    const p = msg.payload;
    const v = this.view;

    switch (msg.type) {
      case MSG.JOIN_ACCEPTED: {
        this._applySnapshot(p.lobby);
        v.chat = Array.isArray(p.chat) ? p.chat.map(sanitizeChat).filter(Boolean) : [];
        v.connection = 'connected';
        this._everJoined = true;
        storage.setGuestSession(v.roomId, v.gameId);
        const pj = this._pendingJoin;
        this._pendingJoin = null;
        pj?.resolve();
        this._changed('lobby');
        break;
      }
      case MSG.JOIN_REJECTED: {
        const pj = this._pendingJoin;
        this._pendingJoin = null;
        const err = Object.assign(new Error(cleanText(p.reason, 200) || 'Værten afviste forbindelsen.'), { fatal: !!p.fatal });
        if (pj) pj.reject(err);
        else this._end(err.message);
        break;
      }
      case MSG.PLAYER_LIST_UPDATE:
        this._applySnapshot(p.lobby);
        this._changed('lobby');
        break;
      case MSG.CHAT_MESSAGE: {
        const entry = sanitizeChat(p);
        if (entry) this._pushChat(entry);
        break;
      }
      case MSG.GAME_START:
        v.phase = 'game';
        v.result = null;
        v.game = null;
        this._bufferedPub = null;
        this._changed('start');
        break;
      case MSG.GAME_STATE_UPDATE:
        // Gemmes til den matchende PRIVATE_STATE_UPDATE kommer (sendes altid lige efter),
        // så skærmen kun tegnes én gang pr. opdatering.
        this._bufferedPub = { pub: p.pub, events: Array.isArray(p.events) ? p.events : [], version: p.version };
        break;
      case MSG.PRIVATE_STATE_UPDATE: {
        const b = this._bufferedPub;
        if (!b || b.version !== p.version) return;
        this._bufferedPub = null;
        v.phase = 'game';
        v.game = { pub: b.pub, priv: p.priv ?? null, version: b.version, events: b.events };
        this._changed('game');
        break;
      }
      case MSG.GAME_OVER:
        if (!v.result && isPlainObject(p.result)) {
          v.result = { winners: Array.isArray(p.result.winners) ? p.result.winners : [], text: cleanText(p.result.text, 200) };
          storage.recordGame(v.gameId, v.result.winners.includes(v.myId));
          this._changed('result');
        }
        break;
      case MSG.ACTION_REJECTED:
        this._toast(cleanText(p.error, 200) || 'Handlingen blev afvist.', 'error');
        break;
      case MSG.DISCONNECT_NOTICE:
        if (p.reason === 'kicked') this._end('Værten har fjernet dig fra lobbyen.');
        else if (p.reason === 'host-left') this._end('Værten har lukket lobbyen.');
        else if (p.reason === 'host-unload') {
          if (v.phase === 'game') {
            this._toast('Værten har forladt siden. Venter på at værten gendanner spillet…', 'warn');
            link.close('host-unload');
          } else {
            this._end('Værten har lukket siden. Lobbyen er afsluttet.');
          }
        }
        break;
      default:
        break;
    }
  }

  _applySnapshot(lobby) {
    if (!isPlainObject(lobby)) return;
    const v = this.view;
    v.gameId = typeof lobby.gameId === 'string' ? lobby.gameId : v.gameId;
    v.hostId = typeof lobby.hostId === 'string' ? lobby.hostId : v.hostId;
    v.minPlayers = lobby.minPlayers | 0;
    v.maxPlayers = lobby.maxPlayers | 0;
    v.settings = isPlainObject(lobby.settings) ? lobby.settings : {};
    v.players = Array.isArray(lobby.players)
      ? lobby.players.filter((p) => isPlainObject(p) && typeof p.id === 'string').map((p) => ({
          id: p.id,
          ...sanitizeProfile(p),
          isHost: !!p.isHost,
          ready: !!p.ready,
          connected: p.connected !== false,
        }))
      : [];
    if (lobby.phase === 'lobby' && v.phase === 'game') {
      v.game = null;
      v.result = null;
    }
    v.phase = lobby.phase === 'game' ? 'game' : 'lobby';
  }

  _linkClosed(link) {
    if (this.closed || link !== this.link) return;
    if (this._pendingJoin) {
      const pj = this._pendingJoin;
      this._pendingJoin = null;
      pj.reject(new Error('Forbindelsen blev lukket.'));
      return;
    }
    // Kun genforbindelse hvis vi har været accepteret i lobbyen mindst én gang.
    if (this._everJoined) this._startReconnect();
  }

  _startReconnect() {
    if (this.reconnector?.running || this.closed) return;
    this.view.connection = 'reconnecting';
    this._changed('connection');
    this.reconnector = new Reconnector(() => this._connectOnce(), {
      intervalMs: NET.reconnectIntervalMs,
      maxMs: NET.reconnectMaxMs,
      onSuccess: () => {
        this.view.connection = 'connected';
        this._changed('connection');
        this._toast('Forbindelsen er genoprettet.', 'ok');
      },
      onGiveUp: (err) => {
        this._end(err?.fatal ? err.message : 'Forbindelsen til værten er mistet, og lobbyen er afsluttet.');
      },
    });
    this.reconnector.start();
  }

  _end(message) {
    if (this.closed) return;
    this.view.connection = 'lost';
    storage.clearGuestSession();
    this.dispose();
    this._emit('ended', { message });
  }

  /* ---------- offentlige metoder ---------- */

  setReady(ready) {
    this._send(MSG.PLAYER_READY, { ready: !!ready });
  }

  sendChat(text) {
    const t = cleanText(text, LIMITS.chatLength);
    if (t) this._send(MSG.CHAT_MESSAGE, { text: t });
  }

  act(action) {
    if (this.view.connection !== 'connected') {
      this._toast('Du er ikke forbundet til værten lige nu.', 'error');
      return false;
    }
    return this._send(MSG.GAME_ACTION, { action }, newRequestId());
  }

  kick() {}
  updateSettings() {}
  startGame() {}
  returnToLobby() {}
  canStart() {
    return { ok: false, reason: 'Kun værten kan starte spillet.' };
  }

  leave() {
    this._send(MSG.DISCONNECT_NOTICE, { reason: 'left' });
    storage.clearGuestSession();
    this.dispose();
  }

  dispose() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this._hb);
    this.reconnector?.stop();
    const link = this.link;
    setTimeout(() => link?.close('dispose'), 250);
  }
}

function sanitizeChat(p) {
  if (!isPlainObject(p)) return null;
  const text = cleanText(p.text, LIMITS.chatLength);
  if (!text) return null;
  if (p.system) return { system: true, text, ts: Number(p.ts) || Date.now() };
  return {
    from: typeof p.from === 'string' ? p.from : '',
    name: cleanText(p.name, LIMITS.nameLength) || 'Ukendt',
    color: /^#[0-9a-fA-F]{6}$/.test(p.color) ? p.color : '#cccccc',
    text,
    ts: Number(p.ts) || Date.now(),
  };
}
