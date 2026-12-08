// GrejsSpider – tips til næste træk.
// Alle forslag bygger på rules.legalMoves, så der aldrig foreslås ulovlige træk.

import { legalMoves, checkDeal, topCard, movableBase } from './rules.js';
import { cardText } from './deck.js';

/**
 * Vurderer et lovligt træk. Returnerer en prioritet (> 0 = nyttigt træk)
 * eller 0, hvis trækket ikke bringer spillet videre (fx frem og tilbage).
 */
export function rateMove(state, move) {
  const src = state.columns[move.from];
  const dst = state.columns[move.to];
  const card = src[move.index];
  const below = src[move.index - 1];
  const len = src.length - move.index;
  const reveals = !!below && !below.up;
  const empties = move.index === 0;
  const belowBuilds = !!below && below.up && below.rank === card.rank + 1;
  const belowSameSuit = belowBuilds && below.suit === card.suit;

  if (!dst.length) {
    // Til en tom kolonne: kun nyttigt, hvis hele den flytbare del flyttes og et skjult kort fritlægges.
    if (move.index !== movableBase(src)) return 0;
    return reveals ? 30 + len : 0;
  }

  const dstTop = topCard(dst);
  const sameSuit = dstTop.suit === card.suit;
  if (belowSameSuit) return 0; // ville bryde en række i samme kulør
  if (belowBuilds && !sameSuit) return 0; // sidelæns træk uden gevinst

  let p = 10;
  if (sameSuit) p += 25;
  if (reveals) p += 50;
  if (empties) p += 40;
  // En række, der bliver længere i samme kulør, er ekstra god.
  if (sameSuit) p += Math.min(len, 12);
  return p;
}

/**
 * Bedste træk til en tom kolonne, når den skal fyldes før uddeling:
 * helst et kort, der ikke ligger på sin naturlige plads, ellers det
 * korteste stykke fra den højeste kolonne (så færrest rækker brydes).
 */
function fillEmptyMove(state, candidates) {
  let best = null;
  let bestScore = -Infinity;
  for (const m of candidates) {
    if (state.columns[m.to].length) continue;
    const src = state.columns[m.from];
    if (src.length - m.index === src.length) continue; // flyt ikke en hel kolonne til en anden tom
    const card = src[m.index];
    const below = src[m.index - 1];
    const builds = below && below.up && below.rank === card.rank + 1;
    const sameSuit = builds && below.suit === card.suit;
    const len = src.length - m.index;
    let score = src.length - len * 2;
    if (!builds) score += 100;
    else if (!sameSuit) score += 50;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

export function describeMove(state, move) {
  const src = state.columns[move.from];
  const dst = state.columns[move.to];
  const first = src[move.index];
  const last = src[src.length - 1];
  const what = first === last ? cardText(first) : `${cardText(first)}–${cardText(last)}`;
  const where = dst.length ? cardText(topCard(dst)) : `den tomme kolonne ${move.to + 1}`;
  return `Du kan flytte ${what} til ${where}.`;
}

/**
 * Liste af tips i den rækkefølge, de skal vises:
 * gode træk først, derefter uddeling, og til sidst øvrige lovlige træk.
 * Hvert tip: { kind: 'move'|'deal'|'none', move?, text, useful }
 */
export function findHints(state) {
  if (state.won) return [];
  const rated = legalMoves(state)
    .map((m) => ({ m, p: rateMove(state, m) }))
    .sort((a, b) => b.p - a.p);
  const useful = rated.filter((r) => r.p > 0);
  const other = rated.filter((r) => r.p === 0);
  const hints = useful.map((r) => ({ kind: 'move', move: r.m, useful: true, text: describeMove(state, r.m) }));

  const deal = checkDeal(state);
  if (deal.ok) {
    hints.push({
      kind: 'deal',
      useful: true,
      text: useful.length ? 'Du kan også dele nye kort ud fra bunken.' : 'Ingen gode træk lige nu – del nye kort ud fra bunken.',
    });
  } else if (!useful.length && state.stock.length) {
    // Uddeling er blokeret af tomme kolonner: foreslå at fylde dem.
    const fill = fillEmptyMove(state, other.map((r) => r.m));
    if (fill) {
      hints.push({
        kind: 'move',
        move: fill,
        useful: true,
        text: `${describeMove(state, fill)} Så er alle kolonner fyldt, og du kan dele nye kort ud.`,
      });
    }
  }
  if (!hints.length) {
    // Lovlige, men ikke fremadrettede træk – vises hellere end ingenting.
    for (const r of other) {
      hints.push({ kind: 'move', move: r.m, useful: false, text: `${describeMove(state, r.m)} Det bringer dog ikke spillet meget videre.` });
    }
  }
  return hints;
}

/**
 * Status til "er spilleren gået i stå?"-beskeden.
 * Returnerer null, hvis der er nyttige træk, ellers { stuck, canDeal, text }.
 */
export function stuckInfo(state) {
  if (state.won) return null;
  const moves = legalMoves(state);
  if (moves.some((m) => rateMove(state, m) > 0)) return null;
  const deal = checkDeal(state);
  if (deal.ok) return { stuck: false, canDeal: true, text: 'Ingen gode træk tilbage – prøv at dele nye kort ud.' };
  if (state.stock.length) {
    return { stuck: false, canDeal: false, text: 'Fyld de tomme kolonner, så du kan dele nye kort ud.' };
  }
  return {
    stuck: true,
    canDeal: false,
    text: moves.length
      ? 'Der ser ikke ud til at være flere træk, der hjælper. Fortryd nogle træk, eller start et nyt spil.'
      : 'Der er ikke flere mulige træk. Fortryd nogle træk, eller start et nyt spil.',
  };
}
