// GrejsSpider – find et vindbart spil.
//
// Et spil beskrives af et 32-bit frø: createGame(suits, seededRandom(frø)).
// Vi trækker tilfældige frø og lader løseren spille dem igennem, indtil et spil
// kan vindes. Selve blandingen er stadig Fisher–Yates; vi vælger blot kun blandt
// de blandinger, der beviseligt kan vindes.

import { createGame } from './game.js';
import { seededRandom, secureRandom } from './deck.js';
import { solve } from './solver.js';

export const NODE_BUDGET = { 1: 60000, 2: 60000, 4: 80000 };

export function randomSeed(rng = secureRandom) {
  return Math.floor(rng() * 4294967296) >>> 0;
}

/**
 * Leder efter et vindbart frø inden for tidsgrænsen.
 * @returns {{ seed: number, solved: boolean, tries: number, solutionLength: number|null }}
 */
export function findWinnableSeed(suits, { timeMs = 10000, rng = secureRandom, now = () => Date.now() } = {}) {
  const t0 = now();
  let tries = 0;
  let seed = randomSeed(rng);
  do {
    seed = randomSeed(rng);
    tries++;
    const r = solve(createGame(suits, seededRandom(seed)), { maxNodes: NODE_BUDGET[suits] });
    if (r.solved) return { seed, solved: true, tries, solutionLength: r.moves.length };
  } while (now() - t0 < timeMs);
  return { seed, solved: false, tries, solutionLength: null };
}
