// GameController – styrer ét parti: regler, ur, botter, fortryd, remis, opgivelse
// og løbende gemning (så partiet overlever en genindlæsning).
//
// players[c] = { kind: 'human'|'bot'|'remote', name, rating?, botId?, avatar? }
// mode: 'local' (to på samme enhed) | 'bot' | 'friend' | 'practice'
//
// Hændelser: 'update' (alt kan være ændret), 'move' {entry, by}, 'end' {result},
// 'comment' {color, text}, 'thinking' {color, on}.

import { Game, START_FEN, other, moveToUci } from './chess-core.js';
import { Clock, parseTimeControl } from './clock.js';
import { session as sessionStore, settings } from '../storage.js';
import { botById, botRating } from '../engine/bot-profiles.js';
import { botThink, pickComment, lineValue } from '../engine/bot-player.js';
import { engine } from '../engine/stockfish-manager.js';
import { uid } from '../ui/dom.js';

export class GameController extends EventTarget {
  constructor(cfg) {
    super();
    this.id = cfg.id || uid('g');
    this.mode = cfg.mode || 'local';
    this.players = cfg.players;
    this.timeControl = cfg.timeControl || 'none';
    this.assist = { ...(cfg.assist || {}) };
    this.startFen = cfg.fen || START_FEN;
    this.game = new Game(this.startFen, {
      White: cfg.players.w.name, Black: cfg.players.b.name,
      ...(cfg.timeControl && cfg.timeControl !== 'none' ? { TimeControl: tcTag(cfg.timeControl) } : {}),
    });
    this.startedAt = cfg.startedAt || Date.now();
    this.endedAt = null;
    this.takebacks = cfg.takebacks || 0;
    this.botRatings = cfg.botRatings || {}; // farve -> styrke for botter
    this.lastBotValue = null; // bottens seneste vurdering (cp, fra bottens side)
    this.lastBotLines = null;
    this.drawOffer = null;
    this.thinking = null;
    this._token = 0;
    this.saved = false;
    this.persist = cfg.persist !== false && this.mode !== 'friend';
    this.clockAuthority = cfg.clockAuthority !== false; // gæsten i et venneparti afgør ikke tidsoverskridelser
    this.paused = false;
    this.meta = cfg.meta || {}; // fx { practiceId, lessonId }
    for (const u of cfg.moves || []) {
      if (!this.game.move(u)) break;
    }
    const tc = parseTimeControl(this.timeControl);
    this.clock = tc ? new Clock(tc) : null;
    if (this.clock && cfg.clock) this.clock.set(cfg.clock);
    this._timer = null;
    if (cfg.result) this.game.finish(cfg.result.winner, cfg.result.reason);
  }

  get position() {
    return this.game.position;
  }
  get turn() {
    return this.game.turn;
  }
  get over() {
    return this.game.over;
  }
  get result() {
    return this.game.result;
  }
  humanColors() {
    return ['w', 'b'].filter((c) => this.players[c].kind === 'human');
  }
  /** Den farve, en menneskelig spiller på denne enhed har (null ved lokalt parti for to). */
  get myColor() {
    const h = this.humanColors();
    return h.length === 1 ? h[0] : null;
  }

  start() {
    if (this.over) {
      this.emit('update');
      return;
    }
    if (this.clock && !this.clock.running && !this.paused) this.clock.start(this.turn);
    clearInterval(this._timer);
    this._timer = setInterval(() => this._tick(), 100);
    this.save();
    this.emit('update');
    this._maybeBot();
  }

  /** Når man forlader spilsiden: uret står stille, og partiet gemmes. */
  pause() {
    this._token++;
    clearInterval(this._timer);
    this._timer = null;
    if (this.thinking) {
      this.thinking = null;
      engine('play').stop();
    }
    this.clock?.stop();
    this.save();
  }

  /** Netværk: pausér uret (fx mens modstanderen genforbinder). */
  setPaused(on) {
    this.paused = !!on;
    if (!this.clock || this.over) return;
    if (on) this.clock.stop();
    else if (!this.clock.running) this.clock.start(this.turn);
    this.emit('update');
  }

  /** Netværk: værtens ur er det rigtige. */
  syncClock(snap) {
    if (!this.clock || !snap) return;
    this.clock.set({ w: snap.w, b: snap.b }, this.over || this.paused ? null : snap.running);
    this.emit('update');
  }

  /** Netværk: tag halvtræk tilbage (efter aftale). */
  networkUndo(n, clock = null) {
    for (let i = 0; i < n && this.game.ply; i++) this.game.undo();
    if (clock) this.syncClock(clock);
    else if (this.clock) this.clock.start(this.turn);
    this.takebacks++;
    this.emit('update', { takeback: n });
  }

  /** Netværk: erstat trækkene med værtens (fuld synkronisering). */
  loadMoves(moves, result = null, clock = null) {
    const wasOver = this.over;
    while (this.game.ply) this.game.undo();
    this.game.result = null;
    for (const u of moves) {
      if (!this.game.move(u)) break;
    }
    if (result) this.game.result = result;
    if (clock) this.clock?.set({ w: clock.w, b: clock.b }, this.over || this.paused ? null : clock.running);
    if (this.over && !wasOver) {
      this.emit('update', { takeback: 1 });
      this._end();
      return;
    }
    this.emit('update', { takeback: 1 });
  }

  _tick() {
    if (!this.clock || this.over || this.clockAuthority === false) return;
    const flag = this.clock.flagged();
    if (flag) {
      this.game.timeout(flag);
      this._end();
    }
  }

  emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  canMove(color) {
    return !this.over && this.turn === color && this.players[color].kind === 'human' && !this.thinking;
  }

  /** Et menneskeligt træk fra brættet. Returnerer true hvis det blev udført. */
  humanMove(input) {
    if (!this.canMove(this.turn)) return false;
    return !!this._apply(input, this.turn);
  }

  /** Træk fra en modstander over netværket (allerede valideret af netværkslaget). */
  remoteMove(uci, clock = null) {
    if (this.over || this.players[this.turn].kind !== 'remote') return null;
    const entry = this._apply(uci, this.turn, { clock });
    return entry;
  }

  _apply(input, color, { clock = null } = {}) {
    const entry = this.game.move(input);
    if (!entry) return null;
    if (this.clock) {
      if (clock) this.clock.set(clock, this.game.over ? null : other(color));
      else this.clock.press(color);
    }
    if (this.drawOffer && this.drawOffer !== color) this.drawOffer = null; // at trække afslår et tilbud
    this.emit('move', { entry, by: color });
    if (this.game.over) this._end();
    else {
      this.save();
      this.emit('update');
      this._maybeBot();
    }
    return entry;
  }

  // ---------------------------------------------------------------- botter
  _maybeBot() {
    const color = this.turn;
    const p = this.players[color];
    if (this.over || p.kind !== 'bot') return;
    const bot = botById(p.botId);
    if (!bot) return;
    const token = ++this._token;
    this.thinking = color;
    this.emit('thinking', { color, on: true });
    const started = Date.now();
    const rating = this.botRatings[color] ?? botRating(bot, {});
    const clockMs = this.clock ? this.clock.get(color) : null;
    // Første kommentar
    if (this.game.ply <= 1 && !this._greeted) {
      this._greeted = true;
      this.comment(color, 'hello');
    }
    botThink(this.game, bot, { rating, clockMs })
      .then(async (res) => {
        if (token !== this._token || this.over) return;
        // Lidt "tænketid", så botten ikke føles unaturligt hurtig.
        const minDelay = this.clock ? Math.min(600, (clockMs || 0) / 60) : 450 + Math.random() * 500;
        const wait = minDelay - (Date.now() - started);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        if (token !== this._token || this.over || !res) return;
        this._reactToPlayer(color, res);
        this.lastBotValue = res.chosenValue ?? res.value;
        this.lastBotLines = res.lines;
        this.thinking = null;
        this.emit('thinking', { color, on: false });
        this._apply(res.move, color);
      })
      .catch((err) => {
        if (token !== this._token) return;
        console.error(err);
        this.thinking = null;
        this.emit('thinking', { color, on: false });
        this.emit('error', { message: `Botten kunne ikke finde et træk: ${err.message}` });
      });
  }

  /** Botkommentarer ud fra hvordan modstanderens seneste træk ændrede stillingen. */
  _reactToPlayer(color, res) {
    if (this.lastBotValue == null || res.value == null) return;
    const delta = res.value - this.lastBotValue; // >0: modstanderen gjorde det værre for sig selv
    if (res.value > 15000 && this.lastBotValue < 15000) this.comment(color, 'playerBlunder', { delta, res });
    else if (delta >= 180) this.comment(color, 'playerBlunder', { delta, res });
    else if (delta <= -120) this.comment(color, 'playerGood');
    else if (this.game.lastMove && this.game.history.at(-1).san.includes('+') && Math.random() < 0.5) this.comment(color, 'check');
  }

  comment(color, kind, extra = {}) {
    const p = this.players[color];
    if (p.kind !== 'bot' || this.assist.comments === false || !settings.get().botComments) return;
    const bot = botById(p.botId);
    let text = pickComment(bot, kind);
    if (!text) return;
    if (bot.coach && kind === 'playerBlunder' && extra.res?.san) {
      const last = this.game.history.at(-1)?.san;
      text = `Efter ${last} kan jeg spille ${extra.res.san}${extra.res.value > 15000 ? ' – og det giver mat' : extra.delta >= 300 ? ' og vinde materiale' : ''}. ${this.takebacksAllowed() ? 'Du kan fortryde og prøve igen.' : ''}`.trim();
    }
    this.emit('comment', { color, text, kind });
  }

  takebacksAllowed() {
    if (this.mode === 'local') return true;
    if (this.mode === 'bot' || this.mode === 'practice') return this.assist.takebacks !== false;
    return false;
  }

  /** Fortryd: mod bot fjernes både bottens og dit træk. */
  takeback() {
    if (!this.takebacksAllowed() || !this.game.ply || this.over) return false;
    this._token++; // ignorér en igangværende bottanke
    engine('play').stop();
    if (this.thinking) {
      this.thinking = null;
      this.emit('thinking', { on: false });
    }
    const humans = this.humanColors();
    let n = 0;
    do {
      this.game.undo();
      n++;
    } while (this.game.ply && humans.length === 1 && !humans.includes(this.turn));
    if (humans.length === 1 && !humans.includes(this.turn)) {
      // Botten havde første træk – lad den trække igen.
    }
    this.takebacks++;
    this.lastBotValue = null;
    if (this.clock) this.clock.start(this.turn);
    this.save();
    this.emit('update', { takeback: n });
    this._maybeBot();
    return true;
  }

  resign(color) {
    if (this.over) return;
    this.game.finish(other(color), 'resign');
    this._end();
  }

  /** Tilbyd remis. Mod en bot svarer botten med det samme. Returnerer true/false/null (venter). */
  offerDraw(color) {
    if (this.over) return false;
    const opp = other(color);
    if (this.players[opp].kind === 'bot') {
      const v = this.lastBotValue ?? 0;
      const accept = (v < -120 && this.game.ply > 20) || (Math.abs(v) < 40 && this.game.ply >= 60);
      if (accept) {
        this.game.finish(null, 'agreement');
        this._end();
      } else this.comment(opp, 'hello');
      return accept;
    }
    this.drawOffer = color;
    this.emit('update');
    return null;
  }

  acceptDraw() {
    if (!this.drawOffer || this.over) return;
    this.game.finish(null, 'agreement');
    this._end();
  }

  declineDraw() {
    this.drawOffer = null;
    this.emit('update');
  }

  /** Afslut udefra (fx netværk: modstanderen forlod partiet). */
  finish(winner, reason) {
    if (this.over) return;
    this.game.finish(winner, reason);
    this._end();
  }

  _end() {
    this._token++;
    this.thinking = null;
    this.clock?.stop();
    clearInterval(this._timer);
    this.endedAt = Date.now();
    sessionStore.clear();
    const res = this.game.result;
    const bot = ['w', 'b'].map((c) => this.players[c]).find((p) => p.kind === 'bot');
    if (bot) {
      const botColor = this.players.w.kind === 'bot' ? 'w' : 'b';
      this.comment(botColor, !res.winner ? 'draw' : res.winner === botColor ? 'win' : 'lose');
    }
    this.emit('end', { result: res });
    this.emit('update');
  }

  // ---------------------------------------------------------------- gem/gendan
  toJSON() {
    return {
      v: 1,
      id: this.id,
      mode: this.mode,
      players: this.players,
      timeControl: this.timeControl,
      assist: this.assist,
      fen: this.startFen,
      moves: this.game.history.map((h) => h.uci),
      clock: this.clock ? this.clock.snapshot() : null,
      startedAt: this.startedAt,
      takebacks: this.takebacks,
      botRatings: this.botRatings,
      meta: this.meta,
      savedAt: Date.now(),
    };
  }

  save() {
    if (!this.persist || this.over || !settings.get().autosave) return;
    const data = this.toJSON();
    if (data.clock) data.clock.running = null; // uret står stille, mens siden er lukket
    sessionStore.set(data);
  }

  static fromSession(data) {
    if (!data || data.v !== 1 || !data.players) return null;
    try {
      return new GameController({ ...data, clock: data.clock ? { w: data.clock.w, b: data.clock.b } : null });
    } catch {
      return null;
    }
  }

  pgn() {
    return this.game.pgn({ White: this.players.w.name, Black: this.players.b.name });
  }

  durationMs() {
    return (this.endedAt || Date.now()) - this.startedAt;
  }

  destroy() {
    this._token++;
    clearInterval(this._timer);
    this.clock?.stop();
    if (!this.over) this.save();
  }
}

function tcTag(tc) {
  const m = String(tc).match(/^(\d+(?:\.\d+)?)\+(\d+)$/);
  return m ? `${Math.round(Number(m[1]) * 60)}+${m[2]}` : '-';
}

export { moveToUci, lineValue };
