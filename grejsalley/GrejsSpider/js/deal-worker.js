// GrejsSpider – baggrundsarbejder til løseren, så brugerfladen aldrig fryser.

import { findWinnableSeed } from './dealer.js';
import { solve } from './solver.js';

self.onmessage = (e) => {
  const { id, type } = e.data;
  try {
    if (type === 'deal') {
      self.postMessage({ id, ok: true, ...findWinnableSeed(e.data.suits, { timeMs: e.data.timeMs }) });
    } else if (type === 'solve') {
      const r = solve(e.data.state, { maxNodes: e.data.maxNodes });
      self.postMessage({ id, ok: true, solved: r.solved, move: r.solved ? r.moves[0] : null, length: r.solved ? r.moves.length : null });
    }
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.message) });
  }
};
