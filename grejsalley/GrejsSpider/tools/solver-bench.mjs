import * as G from '../js/game.js';
import { seededRandom } from '../js/deck.js';
import { solve } from '../js/solver.js';
const N = +(process.argv[2] || 30), budget = +(process.argv[3] || 60000);
for (const suits of [1, 2, 4]) {
  let solved = 0, t0 = Date.now(), maxMs = 0, len = 0;
  for (let g = 0; g < N; g++) {
    const st = G.createGame(suits, seededRandom(4242 + g));
    const t = Date.now();
    const r = solve(st, { maxNodes: budget });
    maxMs = Math.max(maxMs, Date.now() - t);
    if (r.solved) {
      let s = st;
      for (const m of r.moves) { const res = G.applyAction(s, m); if (!res.ok) throw new Error('ulovligt træk i løsning: ' + res.reason); s = res.state; }
      if (!s.won) throw new Error('løsning vinder ikke');
      solved++; len += r.moves.length;
    }
  }
  console.log(`${suits} kulør(er): løst ${solved}/${N}, gns. ${((Date.now()-t0)/N).toFixed(0)} ms, max ${maxMs} ms, gns. løsning ${solved ? (len/solved).toFixed(0) : '-'} træk`);
}
