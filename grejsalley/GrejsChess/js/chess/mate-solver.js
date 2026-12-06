// Lille, udtømmende matsøger til korte matopgaver (n ≤ 3) i lektioner og tests.

import { legalMoves, makeMove, inCheck } from './chess-core.js';

const isMate = (pos) => inCheck(pos) && legalMoves(pos).length === 0;

/** Kan siden i trækket tvinge mat inden for n træk? */
export function mateIn(pos, n) {
  if (n <= 0) return false;
  for (const m of legalMoves(pos)) {
    const next = makeMove(pos, m);
    if (isMate(next)) return true;
    if (n > 1 && forcedAfter(next, n - 1)) return true;
  }
  return false;
}

/** Efter vores træk: fører ALLE forsvar til mat inden for n træk? */
function forcedAfter(pos, n) {
  const replies = legalMoves(pos);
  if (!replies.length) return false; // pat eller mat (mat håndteres før)
  return replies.every((r) => mateIn(makeMove(pos, r), n));
}

/** Er trækket m en del af en tvungen mat inden for n træk? */
export function moveKeepsMate(pos, m, n) {
  const next = makeMove(pos, m);
  if (isMate(next)) return true;
  return n > 1 && forcedAfter(next, n - 1);
}

/** Det forsvar, der holder længst (eller undgår mat), efter vores træk. */
export function bestDefense(pos, n) {
  const replies = legalMoves(pos);
  let best = null;
  let bestLen = -1;
  for (const r of replies) {
    const next = makeMove(pos, r);
    let len = n + 1; // undgår mat helt
    for (let k = 1; k <= n; k++) {
      if (mateIn(next, k)) {
        len = k;
        break;
      }
    }
    if (len > bestLen) {
      bestLen = len;
      best = r;
    }
  }
  return best;
}

export { isMate };
