// Web Worker, der kører GrejsEngine og taler et UCI-subsæt (samme beskeder som Stockfish),
// så resten af GrejsChess kan bruge begge motorer på samme måde.
//
// Understøtter: uci, isready, ucinewgame, setoption name MultiPV value N,
// position startpos|fen <fen> [moves ...], go [depth N] [movetime N] [nodes N]
// [wtime N btime N winc N binc N], stop, quit.

import { GrejsEngine } from './grejs-engine.js';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const engine = new GrejsEngine();
let multipv = 1;
let pending = null;

const send = (line) => postMessage(line);

function formatInfo(l) {
  const score = 'mate' in l.score ? `mate ${l.score.mate}` : `cp ${l.score.cp}`;
  return `info depth ${l.depth} multipv ${l.multipv} score ${score} nodes ${l.nodes} time ${l.time} pv ${l.pv.join(' ')}`;
}

function setPosition(args) {
  let fen = START;
  let rest = args;
  if (args[0] === 'startpos') rest = args.slice(1);
  else if (args[0] === 'fen') {
    const mi = args.indexOf('moves');
    fen = args.slice(1, mi < 0 ? undefined : mi).join(' ');
    rest = mi < 0 ? [] : args.slice(mi);
  }
  engine.setFEN(fen);
  if (rest[0] === 'moves') engine.playUci(rest.slice(1));
}

function go(args) {
  const get = (k) => {
    const i = args.indexOf(k);
    return i >= 0 ? Number(args[i + 1]) : null;
  };
  let movetime = get('movetime');
  const depth = get('depth');
  const nodes = get('nodes');
  if (movetime == null) {
    const time = engine.side === 0 ? get('wtime') : get('btime');
    const inc = (engine.side === 0 ? get('winc') : get('binc')) || 0;
    if (time != null) movetime = Math.max(50, Math.min(time / 30 + inc * 0.8, time / 3));
    else movetime = depth ? 60000 : 1000;
  }
  // Kør asynkront, så en "stop"-besked der allerede ligger i køen bliver læst først.
  pending = setTimeout(() => {
    pending = null;
    const res = engine.go({ depth: depth || 64, movetime, nodes: nodes || 0, multipv, onInfo: (l) => send(formatInfo(l)) });
    for (const l of res.lines) send(formatInfo(l));
    send(`bestmove ${res.bestmove || '(none)'}${res.lines[0]?.pv[1] ? ` ponder ${res.lines[0].pv[1]}` : ''}`);
  }, 0);
}

self.onmessage = (e) => {
  const line = String(e.data || '').trim();
  const [cmd, ...args] = line.split(/\s+/);
  try {
    switch (cmd) {
      case 'uci':
        send('id name GrejsEngine 1.0');
        send('id author GrejsChess');
        send('option name MultiPV type spin default 1 min 1 max 50');
        send('uciok');
        break;
      case 'isready':
        send('readyok');
        break;
      case 'ucinewgame':
        engine.clearTT();
        break;
      case 'setoption': {
        const name = args.slice(1, args.indexOf('value')).join(' ').toLowerCase();
        const value = args[args.indexOf('value') + 1];
        if (name === 'multipv') multipv = Math.max(1, Math.min(50, Number(value) || 1));
        break;
      }
      case 'position':
        setPosition(args);
        break;
      case 'go':
        go(args);
        break;
      case 'stop':
        if (pending) {
          // Søgningen er ikke gået i gang endnu: svar straks med et hurtigt træk.
          clearTimeout(pending);
          pending = null;
          const res = engine.go({ depth: 1, movetime: 50, multipv: 1 });
          send(`bestmove ${res.bestmove || '(none)'}`);
        }
        break;
      default:
        break;
    }
  } catch (err) {
    send(`info string fejl: ${err.message}`);
  }
};
