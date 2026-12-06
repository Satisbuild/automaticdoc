// Genererer GrejsChess' egne opgaver (ingen kopierede databaser).
//
// Fremgangsmåde: GrejsEngine spiller mange partier mod sig selv med tilfældighed og
// lejlighedsvise fejl. I hver stilling søges efter
//   · tvungen mat i 1–3 (unikt første træk ved mat i 2 og 3), og
//   · taktik, hvor ét træk er mindst 2 bønder bedre end alle andre.
// Løsningslinjen tages fra motoren og forlænges kun, mens spillerens træk er entydige.
// Resultatet skrives til js/data/puzzles.js og valideres i tests/data-tests.js.
//
// Kør:  node grejsalley/GrejsChess/tools/gen-puzzles.js [antal] [seed]

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as C from '../js/chess/chess-core.js';
import { GrejsEngine } from '../js/engine/grejs-engine.js';
import { OPENINGS } from '../js/data/openings.js';

const TARGET = Number(process.argv[2]) || 260;
let seed = Number(process.argv[3]) || 20261206;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const pick = (a) => a[Math.floor(rand() * a.length)];

const eng = new GrejsEngine();
function analyse(fen, opts) {
  eng.setFEN(fen);
  return eng.go({ movetime: 100000, ...opts });
}
const val = (score) => ('mate' in score ? (score.mate > 0 ? 100000 - score.mate : -100000 - score.mate) : score.cp);

function material(board, color) {
  let m = 0;
  for (const p of board) if (p && C.colorOf(p) === color) m += C.VALUE[C.typeOf(p)];
  return m;
}

// ------------------------------------------------------------------ temaer
function attackedValuable(pos, sq, color) {
  // Hvilke modstanderbrikker angriber brikken på sq efter trækket?
  const board = pos.board;
  const p = board[sq];
  const out = [];
  const opp = C.other(color);
  const test = C.legalMoves({ ...pos, turn: color, ep: -1 }, color).filter((m) => m.from === sq && m.captured);
  for (const m of test) {
    const t = C.typeOf(m.captured);
    if (t === 'k' || C.VALUE[t] > C.VALUE[C.typeOf(p)] || C.VALUE[t] >= 3) out.push(t);
  }
  return opp && out;
}

function themesFor(pz, startPos) {
  const th = new Set();
  const me = startPos.turn;
  let pos = startPos;
  const first = C.moveFromUci(pos, pz.moves[0]);
  if (pz.mate) th.add(`mateIn${pz.mate}`);
  else th.add(pz.gain > 0 ? 'material' : 'defense');
  if (first.captured) {
    const after = C.makeMove(pos, first);
    if (!C.isAttacked(after.board, first.to, C.other(me))) th.add('hanging');
  }
  const afterFirst = C.makeMove(pos, first);
  if (C.inCheck(afterFirst)) th.add('check');
  if (!first.captured && !C.inCheck(afterFirst) && !first.promo) th.add('quiet');
  // Offer: brikken står angrebet og er mere værd end det, den slog.
  if (C.isAttacked(afterFirst.board, first.to, C.other(me)) && C.typeOf(first.piece) !== 'k') {
    const gain = first.captured ? C.VALUE[C.typeOf(first.captured)] : 0;
    if (C.VALUE[C.typeOf(first.piece)] - gain >= 2) th.add('sacrifice');
  }
  for (let i = 0; i < pz.moves.length; i++) {
    const m = C.moveFromUci(pos, pz.moves[i]);
    if (m.promo) th.add('promotion');
    const next = C.makeMove(pos, m);
    if (i % 2 === 0 && C.typeOf(m.piece) !== 'k') {
      const targets = attackedValuable(next, m.to, me);
      if (targets.length >= 2 && !C.isAttacked(next.board, m.to, C.other(me))) th.add('fork');
      else if (targets.length >= 2 && targets.includes('k')) th.add('fork');
    }
    pos = next;
  }
  if (pz.mate) {
    const k = C.findKing(pos.board, pos.turn);
    const backRank = pos.turn === 'w' ? 0 : 7;
    if (C.rankOf(k) === backRank) {
      const last = C.moveFromUci(C.parseFEN(pz.fenBeforeLast || pz.fen), pz.moves.at(-1));
      if (last && ['r', 'q'].includes(C.typeOf(last.piece)) && C.rankOf(last.to) === backRank) th.add('backRank');
    }
  }
  const pieces = startPos.board.filter((p) => p && C.typeOf(p) !== 'k' && C.typeOf(p) !== 'p').length;
  if (pieces <= 4) th.add('endgame');
  else if (startPos.fullmove <= 12) th.add('opening');
  else th.add('middlegame');
  return [...th];
}

// ------------------------------------------------------------------ søgning efter opgaver
const winPct = (cp) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Math.max(-2000, Math.min(2000, cp)))) - 1);
const wp = (score) => ('mate' in score ? (score.mate > 0 ? 100 : 0) : winPct(score.cp));

function findMate(fen) {
  const pre = analyse(fen, { depth: 6, multipv: 1 });
  const s0 = pre.lines[0]?.score;
  if (!s0 || !('mate' in s0) || s0.mate <= 0 || s0.mate > 3) return null;
  const r = analyse(fen, { depth: 8, multipv: 2 });
  const [a, b] = r.lines;
  if (!a || !('mate' in a.score) || a.score.mate <= 0 || a.score.mate > 3) return null;
  const n = a.score.mate;
  if (n >= 2 && b && 'mate' in b.score && b.score.mate > 0 && b.score.mate <= n + 1) return null; // ikke entydigt
  const moves = a.pv.slice(0, 2 * n - 1);
  if (moves.length !== 2 * n - 1) return null;
  // Tjek linjen: sidste træk skal give mat, og hvert forsvar skal være motorens bedste.
  let pos = C.parseFEN(fen);
  for (let i = 0; i < moves.length; i++) {
    const m = C.moveFromUci(pos, moves[i]);
    if (!m) return null;
    pos = C.makeMove(pos, m);
  }
  if (C.legalMoves(pos).length || !C.inCheck(pos)) return null;
  // Mat i 2/3: også spillerens senere træk skal være entydige (ellers er flere løsninger rigtige).
  if (n >= 2) {
    let p2 = C.parseFEN(fen);
    for (let i = 0; i < moves.length; i++) {
      if (i > 0 && i % 2 === 0) {
        const fenNow = C.toFEN(p2);
        const rr = analyse(fenNow, { depth: 5, multipv: 2 });
        const second = rr.lines[1];
        const mateLeft = (moves.length - i + 1) / 2;
        if (second && 'mate' in second.score && second.score.mate > 0 && second.score.mate <= mateLeft && mateLeft > 1) return null;
      }
      p2 = C.makeMove(p2, C.moveFromUci(p2, moves[i]));
    }
  }
  return { moves, mate: n };
}

function findTactic(fen, lastMove) {
  const quick = analyse(fen, { depth: 4, multipv: 2 });
  if (quick.lines.length < 2) return null;
  if (wp(quick.lines[0].score) - wp(quick.lines[1].score) < 18) return null;
  const r = analyse(fen, { depth: 8, multipv: 2 });
  const [a, b] = r.lines;
  if (!a || !b || 'mate' in a.score) return null;
  const va = val(a.score);
  const vb = val(b.score);
  if (wp(a.score) < 70 || wp(b.score) > 60 || wp(a.score) - wp(b.score) < 25 || va > 2000) return null;
  // Spring over trivielle tilbageslag på samme felt.
  const pos = C.parseFEN(fen);
  const first = C.moveFromUci(pos, a.move);
  if (lastMove && lastMove.captured && first.to === lastMove.to && first.captured) {
    if (C.VALUE[C.typeOf(first.captured)] <= C.VALUE[C.typeOf(lastMove.captured)]) return null;
  }
  // Forlæng linjen, mens spillerens træk er entydige (højst 3 spillertræk).
  const moves = [a.pv[0]];
  let cur = C.makeMove(pos, first);
  for (let k = 1; k < Math.min(a.pv.length, 5); k += 2) {
    const reply = a.pv[k];
    const mine = a.pv[k + 1];
    if (!reply || !mine) break;
    const rm = C.moveFromUci(cur, reply);
    if (!rm) break;
    const afterReply = C.makeMove(cur, rm);
    const rr = analyse(C.toFEN(afterReply), { depth: 7, multipv: 2 });
    if (rr.lines.length < 2 || rr.lines[0].move !== mine) break;
    if (!('mate' in rr.lines[0].score) && wp(rr.lines[0].score) - wp(rr.lines[1].score) < 20) break;
    if ('mate' in rr.lines[0].score && 'mate' in rr.lines[1].score) break;
    const mm = C.moveFromUci(afterReply, mine);
    moves.push(reply, mine);
    cur = C.makeMove(afterReply, mm);
  }
  // Slutstillingen skal være klart bedre for spilleren (og helst materielt).
  const me = pos.turn;
  const matGain = material(cur.board, me) - material(cur.board, C.other(me)) - (material(pos.board, me) - material(pos.board, C.other(me)));
  const fin = analyse(C.toFEN(cur), { depth: 6 });
  const finVal = -val(fin.lines[0]?.score || { cp: 0 });
  if (finVal < 180) return null;
  return { moves, mate: 0, gain: matGain, value: va };
}

function rate(pz, themes) {
  const players = (pz.moves.length + 1) / 2;
  let r;
  if (pz.mate === 1) r = 500 + rand() * 300;
  else if (pz.mate === 2) r = 1050 + rand() * 350;
  else if (pz.mate === 3) r = 1500 + rand() * 400;
  else r = [0, 750, 1200, 1600][players] + rand() * 300;
  if (themes.includes('quiet')) r += 150;
  if (themes.includes('sacrifice')) r += 120;
  if (themes.includes('hanging') && players === 1) r -= 150;
  if (themes.includes('defense')) r += 100;
  return Math.round(Math.max(400, Math.min(2400, r)) / 10) * 10;
}

// ------------------------------------------------------------------ selvspil
function playGame(collect) {
  const book = pick(OPENINGS).moves.split(' ');
  const game = new C.Game();
  for (const san of book) if (!game.move(san)) break;
  const plies = 4 + Math.floor(rand() * 4);
  while (game.ply < plies && !game.over) game.move(C.moveToUci(pick(game.legalMoves())));
  let checked = 0;
  while (!game.over && game.ply < 140) {
    const fen = game.fen;
    if (game.ply >= 8 && checked < 70) {
      checked++;
      const last = game.lastMove;
      const preFen = game.ply ? game.positionAt(game.ply - 1) : null;
      const found = findMate(fen) || findTactic(fen, last);
      if (found) collect({ ...found, fen, pre: last ? { fen: C.toFEN(preFen), move: C.moveToUci(last) } : null });
    }
    // Næste træk: svagt og lidt tilfældigt, så der opstår fejl.
    let uci;
    if (rand() < 0.12) uci = C.moveToUci(pick(game.legalMoves()));
    else {
      const r = analyse(fen, { depth: 2 + Math.floor(rand() * 2), multipv: 4 });
      const best = val(r.lines[0].score);
      const ok = r.lines.filter((l) => best - val(l.score) <= 120);
      uci = pick(ok).move;
    }
    game.move(uci);
  }
}

const out = [];
const seen = new Set();
const counts = { 1: 0, 2: 0, 3: 0, t: 0 };
const t0 = Date.now();
const QUOTA = { 1: Math.round(TARGET * 0.2), 2: Math.round(TARGET * 0.2), 3: Math.round(TARGET * 0.12) };
QUOTA.t = TARGET - QUOTA[1] - QUOTA[2] - QUOTA[3];
const MAX_MS = (Number(process.argv[4]) || 20) * 60000;
let games = 0;
while (out.length < TARGET && games < 4000 && Date.now() - t0 < MAX_MS) {
  games++;
  playGame((pz) => {
    const key = pz.fen.split(' ').slice(0, 2).join(' ');
    if (seen.has(key)) return;
    const kind = pz.mate || 't';
    if (counts[kind] >= QUOTA[kind]) return;
    seen.add(key);
    counts[kind]++;
    const startPos = C.parseFEN(pz.fen);
    let fenBeforeLast = pz.fen;
    let p = startPos;
    for (let i = 0; i < pz.moves.length - 1; i++) p = C.makeMove(p, C.moveFromUci(p, pz.moves[i]));
    fenBeforeLast = C.toFEN(p);
    const themes = themesFor({ ...pz, fenBeforeLast }, startPos);
    out.push({
      id: `p${String(out.length + 1).padStart(4, '0')}`,
      fen: pz.fen,
      pre: pz.pre,
      moves: pz.moves,
      rating: rate(pz, themes),
      themes,
    });
    if (out.length % 10 === 0) console.log(`${out.length} opgaver (${games} partier, ${Math.round((Date.now() - t0) / 1000)} s)`, counts);
  });
}

out.sort((a, b) => a.rating - b.rating);
out.forEach((p, i) => { p.id = `gp${String(i + 1).padStart(4, '0')}`; });
const header = `// GrejsChess' egne opgaver – genereret af tools/gen-puzzles.js med GrejsEngine
// (selvspil + verifikation). Ingen opgaver er kopieret fra andre sider eller databaser.
// Felter: fen (spilleren er i trækket), pre (modstanderens forrige træk, vises først),
// moves (løsning i UCI: spiller, modstander, spiller …), rating (lokal sværhedsgrad), themes.
// Genereret: ${new Date().toISOString().slice(0, 10)} · ${out.length} opgaver.

export const PUZZLES = `;
const target = fileURLToPath(new URL('../js/data/puzzles.js', import.meta.url));
writeFileSync(target, `${header}${JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n  {').replace(/^\[/, '[\n  ').replace(/\]$/, ',\n]')};\n`);
console.log(`Færdig: ${out.length} opgaver fra ${games} partier på ${Math.round((Date.now() - t0) / 1000)} s →`, target, counts);
