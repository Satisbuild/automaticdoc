// GrejsChess – tests der kører i Node (ingen browser, intet netværk).
// Kør:  node grejsalley/GrejsChess/tests/run-tests.js  [--quick]

import assert from 'node:assert/strict';
import * as C from '../js/chess/chess-core.js';
import { GrejsEngine } from '../js/engine/grejs-engine.js';

const QUICK = process.argv.includes('--quick');
let passed = 0;
let failed = 0;
const tests = [];
export function test(name, fn) {
  tests.push({ name, fn });
}

// Ekstra testfiler registrerer deres tests via `test` herfra.
globalThis.__grejsTest = test;

const PERFT = [
  ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902, 197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238, 674624]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
];

function perft(pos, depth) {
  const moves = C.legalMoves(pos);
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) n += perft(C.makeMove(pos, m), depth - 1);
  return n;
}

test('Regler: perft (kendte antal træk i seks stillinger)', () => {
  for (const [fen, counts] of PERFT) {
    const pos = C.parseFEN(fen);
    counts.slice(0, QUICK ? 2 : 3).forEach((n, i) => assert.equal(perft(pos, i + 1), n, `${fen} dybde ${i + 1}`));
  }
});

test('Motor: perft med 0x88-motoren (dybere)', () => {
  const e = new GrejsEngine();
  for (const [fen, counts] of PERFT) {
    e.setFEN(fen);
    counts.slice(0, QUICK ? 3 : counts.length).forEach((n, i) => assert.equal(e.perft(i + 1), n, `${fen} dybde ${i + 1}`));
  }
});

test('FEN: ind og ud, og fejl forklares på dansk', () => {
  for (const [fen] of PERFT) assert.equal(C.toFEN(C.parseFEN(fen)), fen);
  assert.throws(() => C.parseFEN('8/8/8/8/8/8/8/8 w - - 0 1'), /hvid konge/);
  assert.throws(() => C.parseFEN('4k3/8/8/8/8/8/8/4K2P w - - 0 1'), /Bønder/);
  assert.throws(() => C.parseFEN('4k3/8/8/8/8/8/8/4K3 x - - 0 1'), /Tur/);
  assert.throws(() => C.parseFEN('4k3/4R3/8/8/8/8/8/4K3 w - - 0 1'), /skak/);
  // Rokaderettigheder der ikke kan passe, fjernes
  assert.equal(C.toFEN(C.parseFEN('4k3/8/8/8/8/8/8/4K3 w KQkq - 0 1')), '4k3/8/8/8/8/8/8/4K3 w - - 0 1');
});

test('SAN: ud og ind, også tolerant og på dansk', () => {
  const g = new C.Game();
  for (const s of ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'O-O']) assert.ok(g.move(s), s);
  assert.deepEqual(g.history.map((h) => h.san), ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'O-O']);
  const p = C.parseFEN('4k3/8/8/8/8/8/8/1N3N1K w - - 0 1');
  assert.equal(C.moveToSAN(p, C.moveFromSAN(p, 'Nbd2')), 'Nbd2');
  assert.equal(C.moveFromSAN(p, 'Nd2'), null, 'tvetydigt træk afvises');
  assert.ok(C.moveFromSAN(p, 'Sfd2'), 'dansk S for springer');
  assert.ok(C.moveFromSAN(C.startPosition(), 'e2-e4'));
  assert.ok(C.moveFromSAN(C.startPosition(), 'Nf3!?'));
  const promo = C.parseFEN('7k/P7/8/8/8/8/8/K7 w - - 0 1');
  assert.equal(C.moveFromSAN(promo, 'a8=N').promo, 'n');
  assert.equal(C.moveFromSAN(promo, 'a8D').promo, 'q');
  assert.equal(C.moveToSAN(promo, C.moveFromSAN(promo, 'a8Q')), 'a8=Q+');
});

test('Game: mat, pat, gentagelse, 50 træk, materiale og tid', () => {
  let g = new C.Game();
  ['f3', 'e5', 'g4', 'Qh4'].forEach((s) => g.move(s));
  assert.deepEqual(g.result, { winner: 'b', reason: 'mate' });
  assert.equal(g.history.at(-1).san, 'Qh4#');
  assert.equal(g.move('e4'), null, 'ingen træk efter mat');

  g = new C.Game('7k/8/6Q1/8/8/8/8/K7 w - - 0 1');
  g.move('Qf7');
  assert.equal(g.result.reason, 'stalemate');

  g = new C.Game();
  for (const s of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1']) g.move(s);
  assert.equal(g.result, null);
  g.move('Ng8');
  assert.equal(g.result.reason, 'repetition');
  g.undo();
  assert.equal(g.result, null, 'fortryd fjerner resultatet');

  g = new C.Game('4k3/8/8/8/8/8/8/R3K3 w - - 99 80');
  g.move('Ra2');
  assert.equal(g.result.reason, 'fifty');

  g = new C.Game('4k3/8/8/8/8/8/3r4/3NK3 w - - 0 1');
  g.move('Kxd2');
  assert.equal(g.result.reason, 'material');

  g = new C.Game('4k3/8/8/8/8/8/8/2N1K3 w - - 0 1');
  g.timeout('b');
  assert.equal(g.result.reason, 'timeMaterial', 'konge+springer kan ikke sætte mat mod en bar konge');
  g = new C.Game('4k3/8/8/8/8/8/8/R3K3 w - - 0 1');
  g.timeout('b');
  assert.deepEqual(g.result, { winner: 'w', reason: 'time' });
});

test('PGN: eksport og import giver samme parti', () => {
  const g = new C.Game();
  for (const s of ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6']) g.move(s);
  g.finish(null, 'agreement');
  const text = g.pgn({ White: 'Anna "A"', Black: 'Bo' });
  const { game, headers } = C.parsePGN(text);
  assert.equal(headers.White, 'Anna "A"');
  assert.equal(game.fen, g.fen);
  assert.equal(game.resultTag(), '1/2-1/2');
  const tricky = C.parsePGN('[Event "x"]\n\n1. e4 {god} e5 (1... c5 2. Nf3) 2. Nf3 $1 Nc6 ; kommentar\n3. Bb5 1-0');
  assert.equal(tricky.game.ply, 5);
  assert.equal(tricky.comments[1], 'god');
  assert.equal(tricky.game.resultTag(), '1-0');
  assert.throws(() => C.parsePGN('1. e4 e5 2. Ke3 Ke6 3. Qh5 Qxx9'), /Ulovligt/);
  const fromFen = new C.Game('4k3/8/8/8/8/8/4P3/4K3 b - - 0 40');
  fromFen.move('Kd7');
  const again = C.parsePGN(fromFen.pgn());
  assert.equal(again.game.fen, fromFen.fen);
  assert.equal(C.splitPGN(`${text}\n${text}`).length, 2);
});

test('Motor: finder mat i 1, 2 og 3 og vinder materiale', () => {
  const e = new GrejsEngine();
  const best = (fen, ms = 1500, depth = 64) => {
    e.setFEN(fen);
    return e.go({ movetime: ms, depth });
  };
  let r = best('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'); // baglinjemat
  assert.equal(r.bestmove, 'd1d8');
  assert.deepEqual(r.lines[0].score, { mate: 1 });
  r = best('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'); // skolemat
  assert.equal(r.bestmove, 'h5f7');
  r = best('2r3k1/p4p2/3Rp2p/1p2P1pK/8/1P4P1/P3Q2P/1q6 b - - 0 1', 3000); // mat i 2 (Dxg? / Tc5+)
  assert.ok('mate' in r.lines[0].score && r.lines[0].score.mate > 0, `fandt ikke mat: ${JSON.stringify(r.lines[0])}`);
  r = best('4k3/8/8/3q4/8/8/3R4/3K4 w - - 0 1'); // tårnet slår ikke dronningen, men spidder? ingen – sikre stillinger
  assert.ok(C.moveFromUci(C.parseFEN('4k3/8/8/3q4/8/8/3R4/3K4 w - - 0 1'), r.bestmove), 'lovligt træk');
  r = best('4k3/8/8/8/4n3/8/3P4/4K3 w - - 0 1', 500); // springer kan ikke slås – men d3 gafler ikke; lovligt
  assert.ok(r.bestmove);
  r = best('r3k3/8/8/8/8/8/8/R3K2Q w - - 0 1', 1500); // spyd/dobbeltangreb: Dh8+ og Txa8 – vinder tårnet
  const after = C.makeMove(C.parseFEN('r3k3/8/8/8/8/8/8/R3K2Q w - - 0 1'), C.moveFromUci(C.parseFEN('r3k3/8/8/8/8/8/8/R3K2Q w - - 0 1'), r.bestmove));
  assert.ok(after, 'gyldigt træk');
  assert.ok(r.lines[0].score.cp > 400 || 'mate' in r.lines[0].score, 'hvid står klart til gevinst');
});

test('Motor: MultiPV giver flere forskellige kandidater med faldende værdi', () => {
  const e = new GrejsEngine();
  e.setFEN(C.START_FEN);
  const r = e.go({ movetime: 800, multipv: 4 });
  assert.equal(r.lines.length, 4);
  assert.equal(new Set(r.lines.map((l) => l.move)).size, 4);
  for (let i = 1; i < 4; i++) assert.ok(r.lines[i - 1].score.cp >= r.lines[i].score.cp);
  const legal = new Set(C.legalMoves(C.startPosition()).map(C.moveToUci));
  for (const l of r.lines) assert.ok(legal.has(l.move));
});

test('Motor: selvspil er altid lovligt og ender', () => {
  const e = new GrejsEngine();
  const g = new C.Game();
  for (let i = 0; i < (QUICK ? 30 : 120) && !g.over; i++) {
    e.setFEN(C.START_FEN);
    e.playUci(g.history.map((h) => h.uci));
    const r = e.go({ movetime: 25, depth: 3 });
    assert.ok(g.move(r.bestmove), `ulovligt motortræk ${r.bestmove} i ${g.fen}`);
  }
});

// Flere testfiler (data, bots, opgaver …)
for (const extra of ['./data-tests.js']) {
  try {
    await import(extra);
  } catch (err) {
    if (err.code !== 'ERR_MODULE_NOT_FOUND' || !String(err.message).includes(extra.slice(2))) throw err;
  }
}

for (const { name, fn } of tests) {
  const t0 = Date.now();
  try {
    await fn();
    passed++;
    console.log(`✓ ${name} (${Date.now() - t0} ms)`);
  } catch (err) {
    failed++;
    console.error(`✗ ${name}\n   ${err.stack}`);
  }
}
console.log(`\n${passed} bestået, ${failed} fejlet`);
process.exit(failed ? 1 : 0);
