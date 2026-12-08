// GrejsSpider – kommunikation med løser-arbejderen (med reserve uden Worker).

import { findWinnableSeed } from './dealer.js';
import { solve } from './solver.js';

let worker = null;
let workerFailed = false;
let nextId = 1;
const pending = new Map();

function getWorker() {
  if (worker || workerFailed) return worker;
  try {
    worker = new Worker(new URL('./deal-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.ok) p.resolve(e.data);
      else p.reject(new Error(e.data.error));
    };
    worker.onerror = () => {
      // Fx en browser uden modul-workers: fald tilbage til hovedtråden.
      workerFailed = true;
      worker = null;
      for (const p of pending.values()) p.fallback();
      pending.clear();
    };
  } catch {
    workerFailed = true;
    worker = null;
  }
  return worker;
}

function request(msg, fallback) {
  const w = getWorker();
  if (!w) return Promise.resolve().then(fallback);
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, {
      resolve,
      reject,
      fallback: () => Promise.resolve().then(fallback).then(resolve, reject),
    });
    w.postMessage({ ...msg, id });
  });
}

/** Finder et vindbart spil. Resolver med { seed, solved, tries }. */
export function requestWinnableDeal(suits, timeMs) {
  // Uden worker søges kortere, så siden ikke hænger for længe.
  return request({ type: 'deal', suits, timeMs }, () => findWinnableSeed(suits, { timeMs: Math.min(timeMs, 2500) }));
}

/** Bedste næste træk fra stillingen (eller null). */
export function requestBestMove(state, maxNodes = 40000) {
  return request({ type: 'solve', state, maxNodes }, () => {
    const r = solve(state, { maxNodes: Math.min(maxNodes, 15000) });
    return { solved: r.solved, move: r.solved ? r.moves[0] : null, length: r.solved ? r.moves.length : null };
  });
}

/** Stopper igangværende søgninger (fx når spilleren springer ventetiden over). */
export function cancelSolverWork() {
  if (worker) {
    worker.terminate();
    worker = null;
  }
  for (const p of pending.values()) p.resolve(null);
  pending.clear();
}
