// EngineManager – én skakmotor i en Web Worker, så brugerfladen aldrig fryser.
//
// Først prøves Stockfish 10 (lichess' stockfish.js, WebAssembly – asm.js i ældre
// browsere). Svarer den ikke inden for få sekunder, eller mangler filerne, bruges
// GrejsChess' egen motor (GrejsEngine) i stedet, og brugeren får besked om det.
//
// Begge motorer tales med via UCI. `analyse()` returnerer et Promise med
//   { bestmove, lines: [{ multipv, depth, score: {cp}|{mate}, pv: [uci], move }] }
// Scorer er set fra siden i trækket (UCI-standard).

const BASE = new URL('../../assets/engine/', import.meta.url);
const OWN_WORKER = new URL('./engine-worker.js', import.meta.url);

const wasmSupported = () => {
  try {
    return typeof WebAssembly === 'object' && WebAssembly.validate(Uint8Array.of(0x0, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00));
  } catch {
    return false;
  }
};

export function parseInfo(line) {
  if (!line.startsWith('info ') || !line.includes(' pv ')) return null;
  const tok = line.split(/\s+/);
  const out = { multipv: 1, depth: 0, score: null, pv: [], bound: null };
  for (let i = 1; i < tok.length; i++) {
    const t = tok[i];
    if (t === 'depth') out.depth = Number(tok[++i]);
    else if (t === 'multipv') out.multipv = Number(tok[++i]);
    else if (t === 'score') {
      const kind = tok[++i];
      const v = Number(tok[++i]);
      out.score = kind === 'mate' ? { mate: v } : { cp: v };
      if (tok[i + 1] === 'lowerbound' || tok[i + 1] === 'upperbound') out.bound = tok[++i];
    } else if (t === 'nodes') out.nodes = Number(tok[++i]);
    else if (t === 'pv') {
      out.pv = tok.slice(i + 1);
      break;
    }
  }
  if (!out.score || !out.pv.length) return null;
  out.move = out.pv[0];
  return out;
}

export class EngineManager extends EventTarget {
  constructor() {
    super();
    this.worker = null;
    this.kind = null; // 'stockfish' | 'grejs'
    this.name = '';
    this.ready = null;
    this.job = null;
    this.queue = Promise.resolve();
    this.options = {};
    this.listeners = new Set();
  }

  /** Starter motoren (kun én gang). */
  init() {
    if (!this.ready) {
      this.ready = this._startStockfish().catch((err) => {
        console.warn('Stockfish kunne ikke startes – bruger GrejsEngine.', err);
        this.dispatchEvent(new CustomEvent('fallback', { detail: { reason: err.message } }));
        return this._startOwn();
      });
    }
    return this.ready;
  }

  get label() {
    return this.kind === 'stockfish' ? 'Stockfish 10' : this.kind === 'grejs' ? 'GrejsEngine (reserve)' : 'Motor';
  }

  _boot(worker, timeoutMs) {
    return new Promise((resolve, reject) => {
      let name = '';
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error('Motoren svarede ikke i tide.'));
      }, timeoutMs);
      const onMsg = (e) => {
        const line = String(e.data);
        if (line.startsWith('id name ')) name = line.slice(8);
        if (line === 'uciok') worker.postMessage('isready');
        if (line === 'readyok') {
          cleanup();
          resolve(name);
        }
      };
      const onErr = (e) => {
        cleanup();
        reject(new Error(e.message || 'Motorfilen kunne ikke indlæses.'));
      };
      const cleanup = () => {
        clearTimeout(timer);
        worker.removeEventListener('message', onMsg);
        worker.removeEventListener('error', onErr);
      };
      worker.addEventListener('message', onMsg);
      worker.addEventListener('error', onErr);
      worker.postMessage('uci');
    });
  }

  async _startStockfish() {
    if (typeof Worker === 'undefined') throw new Error('Browseren understøtter ikke Web Workers.');
    const file = wasmSupported() ? 'stockfish.wasm.js' : 'stockfish.js';
    const worker = new Worker(new URL(file, BASE));
    try {
      this.name = await this._boot(worker, 12000);
    } catch (err) {
      worker.terminate();
      throw err;
    }
    this._attach(worker, 'stockfish');
  }

  async _startOwn() {
    const worker = new Worker(OWN_WORKER, { type: 'module' });
    this.name = await this._boot(worker, 8000);
    this._attach(worker, 'grejs');
  }

  _attach(worker, kind) {
    this.worker = worker;
    this.kind = kind;
    worker.addEventListener('message', (e) => this._onLine(String(e.data)));
    worker.addEventListener('error', (e) => {
      console.error('Motorfejl', e);
      this._finishJob(new Error('Motoren stoppede uventet.'));
    });
    this.dispatchEvent(new CustomEvent('ready', { detail: { kind, name: this.name } }));
  }

  _send(cmd) {
    this.worker.postMessage(cmd);
  }

  _setOption(name, value) {
    if (this.options[name] === value) return;
    this.options[name] = value;
    this._send(`setoption name ${name} value ${value}`);
  }

  _onLine(line) {
    const job = this.job;
    if (!job) return;
    if (line.startsWith('info ')) {
      const info = parseInfo(line);
      if (!info) return;
      if (info.bound && job.lines.has(info.multipv)) return; // behold sidste præcise værdi
      job.lines.set(info.multipv, info);
      job.onInfo?.(this._result(job, null));
    } else if (line.startsWith('bestmove')) {
      const best = line.split(/\s+/)[1];
      this._finishJob(null, best && best !== '(none)' ? best : null);
    }
  }

  _result(job, bestmove) {
    const lines = [...job.lines.values()].sort((a, b) => a.multipv - b.multipv).slice(0, job.multipv);
    return { bestmove: bestmove ?? lines[0]?.move ?? null, lines };
  }

  _finishJob(err, bestmove = null) {
    const job = this.job;
    if (!job) return;
    this.job = null;
    clearTimeout(job.safety);
    if (err) job.reject(err);
    else job.resolve(this._result(job, bestmove));
  }

  /**
   * Analyserer en stilling.
   * opts: { moves: [uci], depth, movetime, multipv, onInfo(result), interrupt: true }
   * Med interrupt (standard) afbrydes en igangværende analyse, så den nyeste vinder.
   */
  analyse(fen, opts = {}) {
    const { moves = [], depth = null, movetime = null, multipv = 1, onInfo = null, interrupt = true, skill = 20 } = opts;
    if (interrupt) this.stop();
    const run = async () => {
      await this.init();
      return new Promise((resolve, reject) => {
        this.job = { resolve, reject, onInfo, lines: new Map(), multipv };
        this._setOption('MultiPV', multipv);
        if (this.kind === 'stockfish') this._setOption('Skill Level', skill);
        this._send(`position fen ${fen}${moves.length ? ` moves ${moves.join(' ')}` : ''}`);
        let go = 'go';
        if (depth) go += ` depth ${depth}`;
        if (movetime) go += ` movetime ${movetime}`;
        if (!depth && !movetime) go += ' movetime 1000';
        // Sikkerhedsnet: hvis en motor aldrig svarer, går vi ikke i stå.
        const limit = (movetime || 0) + (depth ? 30000 : 5000);
        this.job.safety = setTimeout(() => {
          this._send('stop');
          setTimeout(() => this._finishJob(null), 1500);
        }, limit);
        this._send(go);
      });
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => {});
    return p;
  }

  /** Afbryd den igangværende analyse (resultatet indtil nu leveres). */
  stop() {
    if (this.job && this.worker) this._send('stop');
  }

  newGame() {
    if (this.worker) this._send('ucinewgame');
  }

  terminate() {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.kind = null;
  }
}

/** Navngivne motorer: "play" til botterne og "analysis" til hjælp, tips og analyse,
 *  så en analyse aldrig afbryder bottens tænkning. */
const shared = new Map();
export function engine(name = 'play') {
  if (!shared.has(name)) shared.set(name, new EngineManager());
  return shared.get(name);
}

/** Score set fra hvid i centibønder (mat = ±10000 minus afstand). */
export function whiteCp(score, turn) {
  if (!score) return 0;
  const v = 'mate' in score ? Math.sign(score.mate || -1) * (10000 - Math.abs(score.mate) * 10) : score.cp;
  return turn === 'w' ? v : -v;
}

/** "+1.3", "-0.4", "M3", "-M2" set fra hvid. */
export function formatScore(score, turn) {
  if (!score) return '0.0';
  if ('mate' in score) {
    const m = turn === 'w' ? score.mate : -score.mate;
    return `${m < 0 ? '-' : ''}M${Math.abs(m) || 0}`;
  }
  const cp = turn === 'w' ? score.cp : -score.cp;
  return `${cp > 0 ? '+' : ''}${(cp / 100).toFixed(1)}`;
}
