import * as G from '../js/game.js';
import { seededRandom } from '../js/deck.js';
import { solve } from '../js/solver.js';
const suits = +process.argv[2], N = +process.argv[3] || 10, budget = +process.argv[4] || 60000;
const variants = JSON.parse(process.argv[5]);
for (const v of variants) {
  let solved = 0; const t0 = Date.now();
  for (let g = 0; g < N; g++) {
    const st = G.createGame(suits, seededRandom(9000 + g));
    if (solve(st, { maxNodes: budget, depthPenalty: v.dp ?? 0.6, weights: v }).solved) solved++;
  }
  console.log(`${JSON.stringify(v)} → ${solved}/${N}  (${((Date.now()-t0)/N).toFixed(0)} ms/spil)`);
}
