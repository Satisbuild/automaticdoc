// Botternes trækvalg. Motoren leverer flere kandidattræk (MultiPV) med værdier;
// her vælges et af dem ud fra bottens styrke (tolerance, tilfældighed, bevidste fejl)
// og stil (bonusser for skak, slag, rokade, ofre …). Valget er en ren funktion, så
// det kan testes uden motor.

import {
  legalMoves, makeMove, inCheck, moveToUci, moveFromUci, moveFromSAN, moveToSAN, typeOf, colorOf, other,
  fileOf, rankOf, findKing, isAttacked, VALUE, toFEN, START_FEN,
} from '../chess/chess-core.js';
import { styleOf, paramsForRating } from './bot-profiles.js';
import { engine, whiteCp } from './stockfish-manager.js';

/** Værdi af en motorlinje i centibønder fra den trækkendes side (mat = meget). */
export function lineValue(score) {
  if (!score) return 0;
  if ('mate' in score) return score.mate > 0 ? 20000 - score.mate * 50 : -20000 - score.mate * 50;
  return score.cp;
}

/** Egenskaber ved et træk, som stilene giver bonus for. */
export function moveFeatures(pos, m, ply) {
  const next = makeMove(pos, m);
  const me = colorOf(m.piece);
  const type = typeOf(m.piece);
  const f = {
    capture: m.captured ? VALUE[typeOf(m.captured)] : 0,
    check: inCheck(next) ? 1 : 0,
    castle: m.castle ? 1 : 0,
    advance: 0,
    develop: 0,
    kingHunt: 0,
    sacrifice: 0,
    trade: 0,
    queenOut: 0,
  };
  if (type === 'p') {
    const rel = me === 'w' ? rankOf(m.to) : 7 - rankOf(m.to);
    f.advance = rel >= 5 ? 2 : 1;
  }
  const backRank = me === 'w' ? 0 : 7;
  if ((type === 'n' || type === 'b') && rankOf(m.from) === backRank && ply < 20) f.develop = 1;
  if (type === 'q' && ply < 12) f.queenOut = 1;
  const ek = findKing(pos.board, other(me));
  if (ek >= 0) {
    const dist = (a) => Math.max(Math.abs(fileOf(a) - fileOf(ek)), Math.abs(rankOf(a) - rankOf(ek)));
    f.kingHunt = Math.max(0, dist(m.from) - dist(m.to));
  }
  const moved = VALUE[typeOf(m.promo || m.piece)];
  if (m.captured && VALUE[typeOf(m.captured)] === moved && moved > 0) f.trade = 1;
  // "Offer": brikken står bagefter angrebet og er mere værd end det, der blev slået.
  if (type !== 'k' && isAttacked(next.board, m.to, other(me)) && moved > (m.captured ? VALUE[typeOf(m.captured)] : 0)) {
    const defended = isAttacked(defenderBoard(next.board, m.to), m.to, me);
    f.sacrifice = defended && moved <= 1 ? 0.5 : defended ? 0 : Math.min(3, moved) / 3;
  }
  return f;
}

/** Brættet med feltet tomt, så vi kan se om egne brikker dækker det. */
function defenderBoard(board, sq) {
  const b = board.slice();
  b[sq] = '';
  return b;
}

function styleBonus(style, f) {
  return f.capture * style.capture / 3 + f.check * style.check + f.castle * style.castle + f.advance * style.advance
    + f.develop * style.develop + f.kingHunt * style.kingHunt + f.sacrifice * style.sacrifice + f.trade * style.trade
    + f.queenOut * style.queenOut;
}

/**
 * Vælg bottens træk.
 * pos: stillingen · lines: motorens kandidater (bedste først) · bot · params (paramsForRating)
 * rng(): tal i [0,1) · ply: halvtræk spillet indtil nu.
 * Returnerer { move (træk-objekt), reason: 'book'|'random'|'blunder'|'engine' }.
 */
export function chooseBotMove({ pos, lines, bot, params, rng = Math.random, ply = 0, book = null }) {
  const legal = legalMoves(pos);
  if (!legal.length) return null;

  if (book) {
    const m = moveFromSAN(pos, book);
    if (m) return { move: m, reason: 'book' };
  }

  const style = styleOf(bot);
  const cands = (lines || [])
    .map((l) => ({ move: moveFromUci(pos, l.move), v: lineValue(l.score) }))
    .filter((c) => c.move);
  // En tvungen mat findes altid af de stærke botter.
  if (cands.length && cands[0].v > 15000 && params.tolerance < 60) return { move: cands[0].move, reason: 'engine' };

  if (!cands.length || rng() < params.random) {
    // Tilfældigt træk – men også de svageste botter foretrækker lidt at slå og give skak.
    const weighted = legal.map((m) => {
      const f = moveFeatures(pos, m, ply);
      return { m, w: 1 + f.capture * 0.6 + f.check * 0.8 + (style === styleOf({ style: 'random' }) ? f.queenOut : 0) };
    });
    return { move: weightedPick(weighted.map((x) => [x.m, x.w]), rng), reason: 'random' };
  }

  const best = cands[0].v;
  if (cands.length > 1 && rng() < params.blunder) {
    const worse = cands.filter((c) => c.v < best - params.tolerance && c.v > best - 900 && c.v > -15000);
    if (worse.length) return { move: worse[Math.floor(rng() * worse.length)].move, reason: 'blunder' };
  }

  const pool = cands.filter((c, i) => i === 0 || c.v >= best - params.tolerance);
  if (pool.length === 1) return { move: pool[0].move, reason: 'engine' };
  const scored = pool.map((c) => [c.move, Math.exp((c.v + styleBonus(style, moveFeatures(pos, c.move, ply)) - best) / params.temp)]);
  return { move: weightedPick(scored, rng), reason: 'engine' };
}

function weightedPick(items, rng) {
  const total = items.reduce((s, [, w]) => s + Math.max(0, w), 0);
  let x = rng() * total;
  for (const [m, w] of items) {
    x -= Math.max(0, w);
    if (x <= 0) return m;
  }
  return items.at(-1)[0];
}

/** Næste bogtræk for botten, hvis partiet indtil nu følger bottens egne træk. */
export function bookMove(bot, game) {
  if (!bot.book || game.startFen !== START_FEN) return null;
  const botColor = game.turn;
  const mine = game.history.filter((h, i) => (i % 2 === 0 ? 'w' : 'b') === botColor).length;
  const san = bot.book[mine];
  if (!san || game.ply > 14) return null;
  return san;
}

/**
 * Lad botten finde et træk i partiet `game` (chess-core Game).
 * Returnerer { move, san, lines, value (cp fra bottens side), reason }.
 */
export async function botThink(game, bot, { rating, clockMs = null, rng = Math.random } = {}) {
  const params = paramsForRating(rating);
  const pos = game.position;
  let movetime = params.movetime;
  if (clockMs != null) movetime = Math.max(60, Math.min(movetime, clockMs / 40));
  const multipv = Math.min(params.multipv, legalMoves(pos).length);
  const book = rng() < 0.85 ? bookMove(bot, game) : null;
  let res = { lines: [] };
  if (!book || !moveFromSAN(pos, book)) {
    res = await engine().analyse(game.startFen, {
      moves: game.history.map((h) => h.uci),
      depth: params.depth,
      movetime,
      multipv,
    });
  }
  const pick = chooseBotMove({ pos, lines: res.lines, bot, params, rng, ply: game.ply, book });
  if (!pick) return null;
  const line = res.lines.find((l) => l.move === moveToUci(pick.move));
  return {
    move: pick.move,
    san: moveToSAN(pos, pick.move),
    reason: pick.reason,
    lines: res.lines,
    value: res.lines[0] ? lineValue(res.lines[0].score) : null,
    chosenValue: line ? lineValue(line.score) : null,
    whiteEval: res.lines[0] ? whiteCp(res.lines[0].score, pos.turn) : null,
  };
}

export function pickComment(bot, kind, rng = Math.random) {
  const list = bot.comments?.[kind];
  if (!list || !list.length) return null;
  return list[Math.floor(rng() * list.length)];
}

export { toFEN };
