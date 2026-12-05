// Tests af regelmotorerne – kører i Node uden browser og uden netværk.
// Kør:  node grejsalley/Bretspil/tests/run-tests.js

import assert from 'node:assert/strict';
import { sequenceRng, cryptoRng } from '../js/shared/rng.js';
import { defaultSettings } from '../js/shared/game-base.js';
import * as ludo from '../js/games/ludo/ludo-rules.js';
import * as gw from '../js/games/hvem-er-hvem/guesswho-rules.js';
import { CHARACTERS, QUESTIONS } from '../js/games/hvem-er-hvem/characters.js';
import * as bg from '../js/games/backgammon/backgammon-rules.js';
import { validateMessage, makeMessage, MSG } from '../js/network/message-protocol.js';
import { normalizeRoomId, isValidRoomId } from '../js/network/peer-manager.js';

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
  } catch (err) {
    failed++;
    console.error(`✗ ${name}\n   ${err.message}`);
  }
}

const P2 = [{ id: 'A', name: 'Anna' }, { id: 'B', name: 'Bo' }];
const P4 = [...P2, { id: 'C', name: 'Cille' }, { id: 'D', name: 'Dan' }];
const must = (res) => {
  assert.ok(res.ok, `forventede ok, fik: ${res.error}`);
  return res.state;
};
const dieRng = (...faces) => sequenceRng(faces.map((f) => f - 1)); // rng(6)+1 = face

/* ============================== LUDO ============================== */

const ludoSettings = { ...defaultSettings(ludo.rules), randomStart: false };

test('Ludo: opstilling og farver', () => {
  const s = ludo.setup(P2, ludoSettings, cryptoRng);
  assert.deepEqual(s.seats.map((x) => x.color), ['red', 'yellow']);
  assert.equal(s.turn, 'A');
  assert.equal(s.rollsLeft, 3);
  assert.deepEqual(s.pieces.A, [-1, -1, -1, -1]);
});

test('Ludo: kun 6 bringer en brik ud, tre forsøg', () => {
  let s = ludo.setup(P2, ludoSettings, cryptoRng);
  s = must(ludo.applyAction(s, 'A', { type: 'roll' }, dieRng(3)));
  assert.equal(s.phase, 'roll');
  assert.equal(s.turn, 'A');
  assert.equal(s.rollsLeft, 2);
  s = must(ludo.applyAction(s, 'A', { type: 'roll' }, dieRng(2)));
  s = must(ludo.applyAction(s, 'A', { type: 'roll' }, dieRng(4)));
  assert.equal(s.turn, 'B', 'turen går videre efter tre mislykkede forsøg');
});

test('Ludo: 6 → ud, ekstra slag, flyt', () => {
  let s = ludo.setup(P2, ludoSettings, cryptoRng);
  s = must(ludo.applyAction(s, 'A', { type: 'roll' }, dieRng(6)));
  assert.equal(s.phase, 'move');
  assert.equal(s.legal.length, 4);
  s = must(ludo.applyAction(s, 'A', { type: 'move', piece: 0 }, cryptoRng));
  assert.equal(s.pieces.A[0], 0);
  assert.equal(s.turn, 'A', 'ekstra slag efter 6');
  s = must(ludo.applyAction(s, 'A', { type: 'roll' }, dieRng(4)));
  assert.equal(s.legal.length, 1);
  s = must(ludo.applyAction(s, 'A', { type: 'move', piece: 0 }, cryptoRng));
  assert.equal(s.pieces.A[0], 4);
  assert.equal(s.turn, 'B');
});

test('Ludo: ulovlige handlinger afvises', () => {
  const s = ludo.setup(P2, ludoSettings, cryptoRng);
  assert.equal(ludo.applyAction(s, 'B', { type: 'roll' }, cryptoRng).ok, false, 'forkert spiller');
  assert.equal(ludo.applyAction(s, 'A', { type: 'move', piece: 0 }, cryptoRng).ok, false, 'flyt før slag');
  assert.equal(ludo.applyAction(s, 'A', { type: 'hack' }, cryptoRng).ok, false, 'ukendt handling');
  const s2 = must(ludo.applyAction(s, 'A', { type: 'roll' }, dieRng(6)));
  assert.equal(ludo.applyAction(s2, 'A', { type: 'move', piece: 9 }, cryptoRng).ok, false, 'ugyldig brik');
  assert.equal(ludo.applyAction(s2, 'A', { type: 'roll' }, cryptoRng).ok, false, 'slå to gange');
});

test('Ludo: slå modstander hjem', () => {
  let s = ludo.setup(P2, { ...ludoSettings, blockades: false }, cryptoRng);
  // Rød på relativ 10 (abs 10). Gul (offset 26) på relativ 38 → abs 12.
  s.pieces.A = [10, -1, -1, -1];
  s.pieces.B = [38, -1, -1, -1];
  s.rollsLeft = 1;
  s = must(ludo.applyAction(s, 'A', { type: 'roll' }, dieRng(2)));
  s = must(ludo.applyAction(s, 'A', { type: 'move', piece: 0 }, cryptoRng));
  assert.equal(s.pieces.A[0], 12);
  assert.equal(s.pieces.B[0], -1, 'gul blev slået hjem');
});

test('Ludo: startfelter er fredede', () => {
  let s = ludo.setup(P2, ludoSettings, cryptoRng);
  // Gul står på sit eget startfelt (abs 26 = rød relativ 26)
  s.pieces.A = [22, -1, -1, -1];
  s.pieces.B = [0, -1, -1, -1];
  s.rollsLeft = 1;
  s = must(ludo.applyAction(s, 'A', { type: 'roll' }, dieRng(4)));
  s = must(ludo.applyAction(s, 'A', { type: 'move', piece: 0 }, cryptoRng));
  assert.equal(s.pieces.B[0], 0, 'gul står stadig');
});

test('Ludo: blokade kan ikke passeres', () => {
  let s = ludo.setup(P2, ludoSettings, cryptoRng);
  // Gul har to brikker på abs 12 (gul relativ 38)
  s.pieces.A = [10, -1, -1, -1];
  s.pieces.B = [38, 38, -1, -1];
  s.rollsLeft = 1;
  s = must(ludo.applyAction(s, 'A', { type: 'roll' }, dieRng(4)));
  assert.equal(s.turn, 'B', 'intet lovligt træk forbi blokaden');
});

test('Ludo: præcist slag i mål og sejr', () => {
  let s = ludo.setup(P2, ludoSettings, cryptoRng);
  s.pieces.A = [56, 56, 56, 53];
  s.rollsLeft = 1;
  let r = must(ludo.applyAction(s, 'A', { type: 'roll' }, dieRng(5)));
  assert.equal(r.turn, 'B', '5 er for meget fra 53');
  r = must(ludo.applyAction(s, 'A', { type: 'roll' }, dieRng(3)));
  r = must(ludo.applyAction(r, 'A', { type: 'move', piece: 3 }, cryptoRng));
  assert.equal(r.phase, 'over');
  assert.deepEqual(ludo.getResult(r).winners, ['A']);
});

test('Ludo: tæl tilbage fra mål', () => {
  let s = ludo.setup(P2, { ...ludoSettings, goalRule: 'bounce' }, cryptoRng);
  s.pieces.A = [53, -1, -1, -1];
  s.rollsLeft = 1;
  s = must(ludo.applyAction(s, 'A', { type: 'roll' }, dieRng(5)));
  s = must(ludo.applyAction(s, 'A', { type: 'move', piece: 0 }, cryptoRng));
  assert.equal(s.pieces.A[0], 54); // 53+5 = 58 → 56-2 = 54
});

test('Ludo: fire spillere, turrækkefølge', () => {
  const s = ludo.setup(P4, ludoSettings, cryptoRng);
  assert.deepEqual(s.seats.map((x) => x.color), ['red', 'green', 'yellow', 'blue']);
});

test('Ludo: tilfældigt spil til ende uden fejl', () => {
  for (let game = 0; game < 30; game++) {
    let s = ludo.setup(P4, { ...ludoSettings, randomStart: true }, cryptoRng);
    let steps = 0;
    while (s.phase !== 'over' && steps < 20000) {
      const act = s.phase === 'roll' ? { type: 'roll' } : { type: 'move', piece: s.legal[cryptoRng(s.legal.length)].piece };
      s = must(ludo.applyAction(s, s.turn, act, cryptoRng));
      steps++;
    }
    assert.equal(s.phase, 'over', 'spillet sluttede');
  }
});

/* ========================= HVEM ER HVEM ========================= */

const gwSettings = { ...defaultSettings(gw.rules), randomStart: false };

test('HvemErHvem: figursæt og spørgsmål', () => {
  assert.equal(CHARACTERS.length, 24);
  assert.equal(new Set(CHARACTERS.map((c) => c.name)).size, 24);
  for (const q of QUESTIONS) {
    const yes = CHARACTERS.filter(q.test).length;
    assert.ok(yes > 0 && yes < 24, `${q.id} skal dele figurerne (${yes})`);
  }
});

test('HvemErHvem: hemmeligheder sendes ikke til modstanderen', () => {
  let s = gw.setup(P2, gwSettings, cryptoRng);
  s = must(gw.applyAction(s, 'A', { type: 'choose', charId: 3 }));
  s = must(gw.applyAction(s, 'B', { type: 'choose', charId: 7 }));
  const pubJson = JSON.stringify(gw.getPublicState(s));
  assert.ok(!pubJson.includes('"secrets"'), 'offentlig tilstand indeholder ikke hemmeligheder');
  assert.equal(gw.getPrivateState(s, 'A').secret, 3);
  assert.equal(gw.getPrivateState(s, 'B').secret, 7);
  assert.equal(gw.getPrivateState(s, 'X'), null);
});

test('HvemErHvem: automatisk svar, tur skifter, fritekst og gæt', () => {
  let s = gw.setup(P2, gwSettings, cryptoRng);
  s = must(gw.applyAction(s, 'A', { type: 'choose', charId: 0 })); // Anders: briller
  s = must(gw.applyAction(s, 'B', { type: 'choose', charId: 1 })); // Bente: ingen briller
  assert.equal(s.phase, 'play');
  assert.equal(s.turn, 'A');
  assert.equal(gw.applyAction(s, 'B', { type: 'ask', questionId: 'glasses' }).ok, false, 'ikke Bs tur');
  s = must(gw.applyAction(s, 'A', { type: 'ask', questionId: 'glasses' }));
  assert.equal(s.log.at(-1).answer, false, 'Bente har ikke briller');
  assert.equal(s.turn, 'B');
  s = must(gw.applyAction(s, 'B', { type: 'ask', text: 'Er din person glad?' }));
  assert.ok(s.pending);
  assert.equal(gw.applyAction(s, 'B', { type: 'answer', yes: true }).ok, false, 'kan ikke svare selv');
  s = must(gw.applyAction(s, 'A', { type: 'answer', yes: true }));
  assert.equal(s.turn, 'A');
  s = must(gw.applyAction(s, 'A', { type: 'toggle', charId: 5 }));
  assert.deepEqual(gw.getPrivateState(s, 'A').eliminated, [5]);
  assert.equal(gw.getPublicState(s).remaining.A, 23);
  s = must(gw.applyAction(s, 'A', { type: 'guess', charId: 1 }));
  assert.equal(s.phase, 'roundOver');
  assert.equal(s.scores.A, 1);
  assert.equal(gw.getResult(s), null, 'bedst af 3 – ikke slut endnu');
  s = must(gw.applyAction(s, 'B', { type: 'nextRound' }));
  assert.equal(s.phase, 'choose');
  assert.equal(s.starter, 'B', 'skiftes til at starte');
});

test('HvemErHvem: forkert gæt taber (eller mister tur)', () => {
  let s = gw.setup(P2, { ...gwSettings, target: '1' }, cryptoRng);
  s = must(gw.applyAction(s, 'A', { type: 'choose', charId: 0 }));
  s = must(gw.applyAction(s, 'B', { type: 'choose', charId: 1 }));
  const lose = must(gw.applyAction(s, 'A', { type: 'guess', charId: 2 }));
  assert.deepEqual(gw.getResult(lose).winners, ['B']);
  s.settings.wrongGuess = 'skip';
  const skip = must(gw.applyAction(s, 'A', { type: 'guess', charId: 2 }));
  assert.equal(skip.phase, 'play');
  assert.equal(skip.turn, 'B');
});

/* ========================== BACKGAMMON ========================== */

const bgSettings = { ...defaultSettings(bg.rules), randomColors: false };
const board = (points, bar = [0, 0], off = [0, 0]) => {
  const p = new Array(25).fill(0);
  for (const [k, v] of Object.entries(points)) p[k] = v;
  return { points: p, bar, off };
};

test('Backgammon: startopstilling har 15 brikker hver', () => {
  const p = bg.initialPoints();
  assert.equal(p.filter((x) => x > 0).reduce((a, b) => a + b, 0), 15);
  assert.equal(-p.filter((x) => x < 0).reduce((a, b) => a + b, 0), 15);
});

test('Backgammon: åbningsslag – højeste starter med begge tal', () => {
  const s = bg.setup(P2, bgSettings, dieRng(3, 5));
  assert.equal(s.turn, bg.BLACK);
  assert.deepEqual(s.dice, [3, 5]);
  assert.equal(s.phase, 'move');
});

test('Backgammon: kan ikke lande på et lukket point', () => {
  const b = board({ 13: 1, 8: -2 });
  const moves = bg.singleMoves(b, bg.WHITE, 5);
  assert.equal(moves.length, 0);
});

test('Backgammon: blot slås ud på baren', () => {
  const b = board({ 13: 1, 8: -1 });
  const after = bg.applyMove(b, bg.WHITE, { from: 13, to: 8, die: 5 });
  assert.equal(after.points[8], 1);
  assert.equal(after.bar[bg.BLACK], 1);
});

test('Backgammon: brikker på baren skal ind først', () => {
  const b = board({ 13: 3 }, [1, 0]);
  const moves = bg.singleMoves(b, bg.WHITE, 4);
  assert.deepEqual(moves, [{ from: 'bar', to: 21, die: 4 }]);
});

test('Backgammon: skal bruge begge terninger når muligt', () => {
  // Hvid: brik på 10. Med 6-1: 10→4→3 eller 10→9→3. Begge bruger to terninger.
  // Brik på 2 kan kun bruge 1 (2→1). Spærring på 4 (sort 2) gør 10→4 umuligt.
  const b = board({ 10: 1, 2: 1, 4: -2 });
  const legal = bg.legalNextMoves(b, bg.WHITE, [6, 1]);
  // 2→1 med 1'eren efterlader 10 uden lovligt 6-træk (10→4 spærret) – så kun én terning ville blive brugt.
  assert.ok(!legal.some((m) => m.from === 2), 'træk der kun bruger én terning er ulovlige');
  assert.ok(legal.some((m) => m.from === 10 && m.to === 9));
});

test('Backgammon: største terning hvis kun én kan bruges', () => {
  // Hvid brik på 9; 9→3 (6) eller 9→7 (2). Efter én af dem kan den anden ikke bruges pga. spærringer.
  const b = board({ 9: 1, 1: -2, 5: -2, 3: 0, 7: 0 });
  // 9-6=3 ok, 3-2=1 spærret. 9-2=7 ok, 7-6=1 spærret. Kun én terning → den største (6).
  const legal = bg.legalNextMoves(b, bg.WHITE, [6, 2]);
  assert.deepEqual(legal.map((m) => m.die), [6]);
});

test('Backgammon: bear off kræver alle hjemme, overskud kun fra højeste', () => {
  const notHome = board({ 7: 1, 3: 14 });
  assert.ok(!bg.singleMoves(notHome, bg.WHITE, 3).some((m) => m.to === 'off'));
  const home = board({ 5: 1, 3: 14 });
  const six = bg.singleMoves(home, bg.WHITE, 6);
  assert.deepEqual(six.filter((m) => m.to === 'off').map((m) => m.from), [5], 'kun højeste point med 6');
  const three = bg.singleMoves(home, bg.WHITE, 3);
  assert.ok(three.some((m) => m.from === 3 && m.to === 'off'));
});

test('Backgammon: dobbeltslag giver fire træk', () => {
  let s = bg.setup(P2, bgSettings, dieRng(5, 2)); // hvid starter med 5-2
  s.phase = 'roll';
  s.dice = [];
  s = must(bg.applyAction(s, 'A', { type: 'roll' }, dieRng(3, 3)));
  assert.equal(s.dice.length, 4);
});

test('Backgammon: fortryd og afslut tur', () => {
  let s = bg.setup(P2, bgSettings, dieRng(6, 1)); // hvid: 6-1
  const m = s.legal[0];
  s = must(bg.applyAction(s, 'A', { type: 'move', from: m.from, to: m.to }));
  assert.equal(s.dice.length, 1);
  assert.equal(bg.applyAction(s, 'A', { type: 'endTurn' }).ok, false, 'skal bruge alle terninger');
  s = must(bg.applyAction(s, 'A', { type: 'undo' }));
  assert.equal(s.dice.length, 2);
  while (s.legal.length) s = must(bg.applyAction(s, 'A', { type: 'move', from: s.legal[0].from, to: s.legal[0].to }));
  s = must(bg.applyAction(s, 'A', { type: 'endTurn' }));
  assert.equal(s.turn, bg.BLACK);
  assert.equal(s.phase, 'roll');
});

test('Backgammon: gammon tæller 2 point', () => {
  let s = bg.setup(P2, { ...bgSettings, matchLength: '1' }, dieRng(2, 1));
  s.points = board({ 1: 1, 13: -15 }).points;
  s.bar = [0, 0];
  s.off = [14, 0];
  s.turn = bg.WHITE;
  s.phase = 'move';
  s.dice = [2, 1];
  s.legal = bg.legalNextMoves(s, bg.WHITE, s.dice);
  s = must(bg.applyAction(s, 'A', { type: 'move', from: 1, to: 'off' }));
  assert.equal(s.gameResult.points, 2);
  assert.deepEqual(bg.getResult(s).winners, ['A']);
});

test('Backgammon: tilfældige spil til ende uden fejl', () => {
  for (let g = 0; g < 15; g++) {
    let s = bg.setup(P2, { ...bgSettings, matchLength: '1' }, cryptoRng);
    let steps = 0;
    while (s.matchWinner === null && steps < 5000) {
      const pid = s.players[s.turn];
      let act;
      if (s.phase === 'roll') act = { type: 'roll' };
      else if (s.legal.length) {
        const m = s.legal[cryptoRng(s.legal.length)];
        act = { type: 'move', from: m.from, to: m.to };
      } else act = { type: 'endTurn' };
      s = must(bg.applyAction(s, pid, act, cryptoRng));
      const white = s.points.reduce((a, x) => a + Math.max(0, x), 0) + s.bar[0] + s.off[0];
      const black = s.points.reduce((a, x) => a + Math.max(0, -x), 0) + s.bar[1] + s.off[1];
      assert.equal(white, 15, 'hvid har altid 15 brikker');
      assert.equal(black, 15, 'sort har altid 15 brikker');
      steps++;
    }
    assert.notEqual(s.matchWinner, null, 'kampen sluttede');
  }
});

/* =========================== NETVÆRK =========================== */

test('Protokol: gyldige og ugyldige beskeder', () => {
  const m = makeMessage(MSG.CHAT_MESSAGE, { roomId: 'GREJS-AAAA-BBBB', playerId: 'X', payload: { text: 'hej' } });
  assert.equal(validateMessage(m), null);
  assert.ok(validateMessage({ ...m, type: 'EVIL' }));
  assert.ok(validateMessage({ ...m, payload: 'x' }));
  assert.ok(validateMessage({ ...m, seq: -1 }));
  assert.ok(validateMessage({ ...m, payload: { text: 'x'.repeat(70000) } }), 'for stor besked');
  assert.ok(validateMessage(null));
});

test('Lobbykode: normalisering af kode og link', () => {
  assert.equal(normalizeRoomId(' grejs-k7m2-qx4p '), 'GREJS-K7M2-QX4P');
  assert.equal(normalizeRoomId('GREJSK7M2QX4P'), 'GREJS-K7M2-QX4P');
  assert.equal(normalizeRoomId('https://automatikhelp.com/grejsalley/Bretspil/?room=GREJS-K7M2-QX4P&game=grejsludo'), 'GREJS-K7M2-QX4P');
  assert.ok(isValidRoomId('GREJS-K7M2-QX4P'));
  assert.ok(!isValidRoomId('GREJS-K7M2'));
});

console.log(`\n${passed} bestået, ${failed} fejlet`);
if (failed) process.exit(1);
