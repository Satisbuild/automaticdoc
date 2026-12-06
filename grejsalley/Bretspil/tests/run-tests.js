// Tests af regelmotorerne – kører i Node uden browser og uden netværk.
// Kør:  node grejsalley/Bretspil/tests/run-tests.js

import assert from 'node:assert/strict';
import { sequenceRng, cryptoRng } from '../js/shared/rng.js';
import { defaultSettings } from '../js/shared/game-base.js';
import * as ludo from '../js/games/ludo/ludo-rules.js';
import * as gw from '../js/games/hvem-er-hvem/guesswho-rules.js';
import { CHARACTERS, QUESTIONS } from '../js/games/hvem-er-hvem/characters.js';
import * as bg from '../js/games/backgammon/backgammon-rules.js';
import * as skat from '../js/games/skat/skat-rules.js';
import * as skak from '../js/games/skak/skak-rules.js';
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
  assert.deepEqual(gw.getPublicState(s).boards, { A: [5], B: [] }, 'modstanderen ser hvilke rammer der er vendt ned');
  assert.equal(JSON.stringify(gw.getPublicState(s)).includes('secrets'), false, 'hemmeligheder er ikke offentlige under runden');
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

/* ============================== SKAT ============================== */

const P3 = [...P2, { id: 'C', name: 'Cille' }];
const skatSettings = { ...defaultSettings(skat.rules), randomStart: false };
// dealer = index 0 (A) → forhånd B, mellemhånd C, baghånd A

test('Skat: uddeling 10/10/10 + 2 i skat, 32 forskellige kort', () => {
  const s = skat.setup(P3, skatSettings, cryptoRng);
  const all = [...s.hands.A, ...s.hands.B, ...s.hands.C, ...s.skat];
  assert.equal(all.length, 32);
  assert.equal(new Set(all).size, 32);
  assert.deepEqual(skat.positions(s), { forehand: 'B', middlehand: 'C', rearhand: 'A' });
  assert.equal(s.turn, 'C', 'mellemhånd byder først');
});

test('Skat: kortenes rang og stik', () => {
  assert.equal(skat.trickWinnerIndex(['HA', 'H10', 'DJ'], 'C'), 2, 'bonde er trumf');
  assert.equal(skat.trickWinnerIndex(['DJ', 'CJ', 'CA'], 'C'), 1, 'klør bonde højest');
  assert.equal(skat.trickWinnerIndex(['H7', 'HA', 'SA'], 'grand'), 1, 'grand: kun bonder trumf');
  assert.equal(skat.trickWinnerIndex(['H10', 'HJ', 'HK'], 'null'), 2, 'null: 10 < B < D < K');
  assert.equal(skat.trickWinnerIndex(['C7', 'S7', 'H7'], 'C'), 0, 'kulørtrumf');
  assert.equal(skat.trickWinnerIndex(['H9', 'C7', 'H8'], 'C'), 1, 'trumf stikker');
});

test('Skat: bekendelsespligt – bonde hører til trumf', () => {
  // Hjerter spilles ud i klør: HJ er trumf og må ikke bruges til at bekende hjerter.
  assert.deepEqual(skat.legalCards(['HJ', 'S7', 'CA'], ['H7'], 'C').sort(), ['CA', 'HJ', 'S7'].sort());
  assert.deepEqual(skat.legalCards(['HJ', 'H8', 'CA'], ['H7'], 'C'), ['H8']);
  assert.deepEqual(skat.legalCards(['HJ', 'H8', 'CA'], ['C7'], 'C').sort(), ['CA', 'HJ'].sort());
  assert.deepEqual(skat.legalCards(['HJ', 'H8', 'CA'], ['H7'], 'null').sort(), ['H8', 'HJ'].sort());
});

test('Skat: matadorer med og uden', () => {
  assert.deepEqual(skat.matadors(['CJ', 'SJ', 'HJ', 'CA', 'C10'], 'C'), { with: true, count: 3 });
  assert.deepEqual(skat.matadors(['HJ', 'DJ', 'CA'], 'C'), { with: false, count: 2 });
  assert.deepEqual(skat.matadors(['CJ', 'SJ', 'HJ', 'DJ', 'CA', 'C10', 'CK'], 'C'), { with: true, count: 7 });
  assert.deepEqual(skat.matadors(['CJ', 'SJ', 'HJ', 'DJ'], 'grand'), { with: true, count: 4 });
});

test('Skat: reizning – mellemhånd mod forhånd, så baghånd', () => {
  let s = skat.setup(P3, skatSettings, cryptoRng);
  assert.equal(skat.applyAction(s, 'B', { type: 'bid', value: 18 }).ok, false, 'forhånd byder ikke først');
  s = must(skat.applyAction(s, 'C', { type: 'bid', value: 18 }));
  assert.equal(s.turn, 'B');
  s = must(skat.applyAction(s, 'B', { type: 'hold' }));
  assert.equal(skat.applyAction(s, 'C', { type: 'bid', value: 18 }).ok, false, 'skal byde højere');
  s = must(skat.applyAction(s, 'C', { type: 'bid', value: 20 }));
  s = must(skat.applyAction(s, 'B', { type: 'pass' }));
  // Baghånd (A) byder nu mod C, som står på 20.
  assert.equal(s.turn, 'A');
  s = must(skat.applyAction(s, 'A', { type: 'bid', value: 22 }));
  s = must(skat.applyAction(s, 'C', { type: 'pass' }));
  assert.equal(s.phase, 'skat');
  assert.equal(s.declarer, 'A');
  assert.equal(s.bidValue, 22);
});

test('Skat: alle passer → ingen point; forhånd kan spille for 18', () => {
  let s = skat.setup(P3, skatSettings, cryptoRng);
  s = must(skat.applyAction(s, 'C', { type: 'pass' }));
  s = must(skat.applyAction(s, 'A', { type: 'pass' }));
  assert.equal(s.turn, 'B');
  const played = must(skat.applyAction(s, 'B', { type: 'bid', value: 18 }));
  assert.equal(played.declarer, 'B');
  s = must(skat.applyAction(s, 'B', { type: 'pass' }));
  assert.equal(s.phase, 'roundOver');
  assert.equal(s.roundResult.passed, true);
  assert.deepEqual(Object.values(s.scores), [0, 0, 0]);
});

/** Sætter en kendt uddeling op, hvor A er spilfører. */
function skatFixed(hands, skatCards, bid = 18) {
  const s = skat.setup(P3, skatSettings, cryptoRng);
  s.hands = { A: hands.A.slice(), B: hands.B.slice(), C: hands.C.slice() };
  s.skat = skatCards.slice();
  s.phase = 'skat';
  s.declarer = 'A';
  s.bidValue = bid;
  s.turn = 'A';
  return s;
}

const FIXED = {
  A: ['CJ', 'SJ', 'HJ', 'DJ', 'CA', 'C10', 'CK', 'CQ', 'C9', 'C8'],
  B: ['SA', 'S10', 'SK', 'SQ', 'S9', 'S8', 'S7', 'HA', 'H10', 'HK'],
  C: ['DA', 'D10', 'DK', 'DQ', 'D9', 'D8', 'D7', 'HQ', 'H9', 'H8'],
};

test('Skat: tag skat, læg to, meld – hemmeligheder sendes ikke', () => {
  let s = skatFixed(FIXED, ['C7', 'H7']);
  assert.equal(skat.getPrivateState(s, 'B').hand.length, 10);
  assert.ok(!JSON.stringify(skat.getPublicState(s)).includes('"hands"'), 'ingen hænder i offentlig tilstand');
  s = must(skat.applyAction(s, 'A', { type: 'pickup' }));
  assert.equal(s.hands.A.length, 12);
  assert.equal(skat.applyAction(s, 'A', { type: 'discard', cards: ['CJ'] }).ok, false);
  s = must(skat.applyAction(s, 'A', { type: 'discard', cards: ['H7', 'C8'] }));
  assert.deepEqual(skat.getPrivateState(s, 'A').ownSkat, ['H7', 'C8']);
  assert.equal(skat.getPrivateState(s, 'B').ownSkat, null);
  assert.equal(skat.applyAction(s, 'A', { type: 'declare', game: 'C', schneider: true }).ok, false, 'ansagt kræver håndspil');
  s = must(skat.applyAction(s, 'A', { type: 'declare', game: 'C' }));
  assert.equal(s.phase, 'play');
  assert.equal(s.turn, 'B', 'forhånd spiller ud');
});

/** Spil resten af runden med første lovlige kort. */
function playOut(s) {
  while (s.phase === 'play') {
    const hand = s.hands[s.turn];
    const card = skat.legalCards(hand, s.trick.map((t) => t.card), s.game)[0];
    s = must(skat.applyAction(s, s.turn, { type: 'play', card }));
  }
  return s;
}

test('Skat: hele runde – klør med 11, korrekt spilværdi', () => {
  let s = skatFixed(FIXED, ['C7', 'H7']);
  s = must(skat.applyAction(s, 'A', { type: 'hand' }));
  s = must(skat.applyAction(s, 'A', { type: 'declare', game: 'C' }));
  s = playOut(s);
  const r = s.roundResult;
  assert.equal(r.matadors.count, 11, 'alle 11 matadorer (C7 i skat tæller med)');
  assert.ok(r.won);
  // A tager ikke nødvendigvis alle stik med "første lovlige kort"; tjek at værdien passer til resultatet.
  const schneider = r.declarerPoints >= 90 || r.declarerPoints <= 30;
  const schwarz = r.declarerTricks === 10 || r.declarerTricks === 0;
  const expected = 12 * (11 + 1 + 1 + (schneider ? 1 : 0) + (schwarz ? 1 : 0));
  assert.equal(r.value, expected);
  assert.equal(s.scores.A, expected);
  assert.equal(r.declarerPoints + [...s.won.B, ...s.won.C].reduce((a, c) => a + skat.cardPoints(c), 0), 120, '120 point i alt');
});

test('Skat: overbudt spil er tabt med dobbelt værdi', () => {
  let s = skatFixed(FIXED, ['C7', 'H7'], 264);
  s = must(skat.applyAction(s, 'A', { type: 'hand' }));
  s = must(skat.applyAction(s, 'A', { type: 'declare', game: 'D' })); // ruder: uden … lav værdi
  s = playOut(s);
  assert.equal(s.roundResult.overbid, true);
  assert.equal(s.roundResult.won, false);
  assert.equal(s.roundResult.value, 9 * Math.ceil(264 / 9));
  assert.equal(s.scores.A, -2 * s.roundResult.value);
});

test('Skat: null tabes ved første stik til spilføreren, og null skal dække buddet', () => {
  let s = skatFixed(FIXED, ['C7', 'H7'], 30);
  s = must(skat.applyAction(s, 'A', { type: 'pickup' }));
  s = must(skat.applyAction(s, 'A', { type: 'discard', cards: ['C7', 'H7'] }));
  assert.equal(skat.applyAction(s, 'A', { type: 'declare', game: 'null' }).ok, false, 'null (23) < bud 30');
  s = must(skat.applyAction(s, 'A', { type: 'declare', game: 'null', ouvert: true }));
  assert.ok(skat.getPublicState(s).openHand, 'ouvert: hånden er synlig');
  s = playOut(s);
  assert.equal(s.phase, 'roundOver');
  assert.equal(s.roundResult.won, s.roundResult.declarerTricks === 0);
  assert.equal(s.roundResult.value, 46);
});

test('Skat: tilfældige kampe spilles til ende', () => {
  for (let g = 0; g < 20; g++) {
    let s = skat.setup(P3, { ...skatSettings, rounds: '3', scoring: g % 2 ? 'seeger' : 'standard' }, cryptoRng);
    let guard = 0;
    while (!s.matchOver && guard++ < 2000) {
      const p = s.turn;
      let act;
      if (s.phase === 'bidding') {
        const b = s.bid;
        if (b.stage === 3) act = cryptoRng(2) ? { type: 'bid', value: 18 } : { type: 'pass' };
        else if (b.awaiting === 'answer') act = cryptoRng(2) ? { type: 'hold' } : { type: 'pass' };
        else {
          const next = skat.BID_VALUES.find((v) => v > b.value);
          act = cryptoRng(3) ? { type: 'bid', value: next } : { type: 'pass' };
        }
      } else if (s.phase === 'skat') act = { type: cryptoRng(2) ? 'pickup' : 'hand' };
      else if (s.phase === 'discard') act = { type: 'discard', cards: s.hands[p].slice(0, 2) };
      else if (s.phase === 'declare') {
        const games = ['C', 'S', 'H', 'D', 'grand', 'null'];
        let res;
        do res = skat.applyAction(s, p, { type: 'declare', game: games[cryptoRng(6)], ouvert: !!cryptoRng(2) && s.handGame });
        while (!res.ok && (res = skat.applyAction(s, p, { type: 'declare', game: 'grand' })) && !res.ok);
        s = res.state;
        continue;
      } else if (s.phase === 'play') {
        const legal = skat.legalCards(s.hands[p], s.trick.map((t) => t.card), s.game);
        act = { type: 'play', card: legal[cryptoRng(legal.length)] };
      } else if (s.phase === 'roundOver') act = { type: 'nextRound' };
      s = must(skat.applyAction(s, s.phase === 'roundOver' ? 'A' : p, act, cryptoRng));
    }
    assert.ok(s.matchOver, 'kampen sluttede');
    assert.ok(skat.getResult(s).winners.length >= 1);
  }
});

/* ============================== SKAK ============================== */

function perft(pos, color, depth) {
  const moves = skak.legalMoves(pos, color);
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) n += perft(skak.makeMove(pos, m), skak.other(color), depth - 1);
  return n;
}

test('Skak: perft – trækgeneratoren rammer de kendte tal', () => {
  const cases = [
    ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', [20, 400, 8902]],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ];
  for (const [fen, counts] of cases) {
    const pos = skak.fromFEN(fen);
    counts.forEach((n, i) => assert.equal(perft(pos, pos.turn, i + 1), n, `${fen} dybde ${i + 1}`));
  }
});

const sq = (name) => (Number(name[1]) - 1) * 8 + 'abcdefgh'.indexOf(name[0]);
const skakSettings = { colors: 'host' };
function skakPlay(s, ...moves) {
  for (const mv of moves) {
    const [from, to, promo] = [mv.slice(0, 2), mv.slice(2, 4), mv[4]];
    const pid = s.players[s.turn === 'w' ? 0 : 1];
    s = must(skak.applyAction(s, pid, { type: 'move', from: sq(from), to: sq(to), ...(promo ? { promo } : {}) }));
  }
  return s;
}
/** Starter et parti fra en vilkårlig stilling. */
function skakFrom(fen) {
  const s = skak.setup(P2, skakSettings, cryptoRng);
  Object.assign(s, skak.fromFEN(fen));
  s.positions = {};
  return s;
}

test('Skak: farver, tur og ulovlige træk', () => {
  let s = skak.setup(P2, skakSettings, cryptoRng);
  assert.deepEqual(s.players, ['A', 'B'], 'værten spiller hvid');
  assert.deepEqual(skak.setup(P2, { colors: 'guest' }, cryptoRng).players, ['B', 'A']);
  assert.equal(skak.applyAction(s, 'B', { type: 'move', from: sq('e7'), to: sq('e5') }).ok, false, 'sort må ikke starte');
  assert.equal(skak.applyAction(s, 'A', { type: 'move', from: sq('e2'), to: sq('e5') }).ok, false);
  assert.equal(skak.applyAction(s, 'A', { type: 'move', from: sq('e7'), to: sq('e5') }).ok, false, 'ikke modstanderens brik');
  assert.equal(skak.applyAction(s, 'A', { type: 'move', from: 64, to: 3 }).ok, false);
  s = skakPlay(s, 'e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5');
  assert.deepEqual(s.history.map((h) => h.san), ['e4', 'e5', 'Sf3', 'Sc6', 'Lb5']);
  assert.equal(skak.getPrivateState(s, 'A'), null);
  assert.equal('positions' in skak.getPublicState(s), false);
});

test('Skak: skakmat (narremat) og resultat', () => {
  const s = skakPlay(skak.setup(P2, skakSettings, cryptoRng), 'f2f3', 'e7e5', 'g2g4', 'd8h4');
  assert.equal(s.status, 'over');
  assert.deepEqual(s.result, { winner: 'b', reason: 'mate' });
  assert.equal(s.history.at(-1).san, 'Dh4#');
  const r = skak.getResult(s);
  assert.deepEqual(r.winners, ['B']);
  assert.match(r.text, /Skakmat! Sort vinder/);
  assert.equal(skak.applyAction(s, 'A', { type: 'resign' }).ok, false, 'slut er slut');
});

test('Skak: rokade, en passant, forvandling og notation', () => {
  let s = skakFrom('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  s = skakPlay(s, 'e1g1');
  assert.equal(s.board[sq('f1')], 'R');
  assert.equal(s.board[sq('g1')], 'K');
  assert.equal(s.history[0].san, 'O-O');
  s = skakPlay(s, 'e8c8');
  assert.equal(s.board[sq('d8')], 'r');
  assert.equal(s.history[1].san, 'O-O-O');

  // Rokade gennem skak er ulovlig
  s = skakFrom('4k3/8/8/8/8/8/5r2/R3K2R w KQ - 0 1');
  assert.equal(skak.applyAction(s, 'A', { type: 'move', from: sq('e1'), to: sq('g1') }).ok, false);

  // En passant
  s = skakFrom('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
  s = skakPlay(s, 'd7d5', 'e5d6');
  assert.equal(s.board[sq('d5')], '', 'bonden blev slået en passant');
  assert.equal(s.history.at(-1).san, 'exd6');
  assert.equal(s.history.at(-1).x, 'p');

  // Forvandling kræver valg
  s = skakFrom('7k/P7/8/8/8/8/8/K7 w - - 0 1');
  assert.equal(skak.applyAction(s, 'A', { type: 'move', from: sq('a7'), to: sq('a8') }).ok, false);
  s = skakPlay(s, 'a7a8q');
  assert.equal(s.board[sq('a8')], 'Q');
  assert.equal(s.history.at(-1).san, 'a8=D+');

  // Entydiggørelse: to springere kan nå d2
  s = skakFrom('4k3/8/8/8/8/8/8/1N3N1K w - - 0 1');
  s = skakPlay(s, 'b1d2');
  assert.equal(s.history.at(-1).san, 'Sbd2');
});

test('Skak: pat, materiale, gentagelse og 50 træk', () => {
  let s = skakFrom('7k/8/6Q1/8/8/8/8/K7 w - - 0 1');
  s = skakPlay(s, 'g6f7');
  assert.deepEqual(s.result, { winner: null, reason: 'stalemate' });
  assert.deepEqual(skak.getResult(s).winners, []);
  assert.equal(skak.getResult(s).draw, true);

  s = skakPlay(skakFrom('4k3/8/8/8/8/8/3r4/3NK3 w - - 0 1'), 'e1d2');
  assert.equal(s.result.reason, 'material', 'K+S mod K kan ikke sætte mat');

  s = skak.setup(P2, skakSettings, cryptoRng);
  s = skakPlay(s, 'g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1');
  assert.equal(s.status, 'play');
  s = skakPlay(s, 'f6g8');
  assert.equal(s.result.reason, 'repetition');

  s = skakFrom('4k3/8/8/8/8/8/8/R3K3 w - - 99 80');
  s = skakPlay(s, 'a1a2');
  assert.equal(s.result.reason, 'fifty');
});

test('Skak: remistilbud og opgivelse', () => {
  let s = skak.setup(P2, skakSettings, cryptoRng);
  s = must(skak.applyAction(s, 'A', { type: 'offerDraw' }));
  assert.equal(skak.applyAction(s, 'A', { type: 'acceptDraw' }).ok, false, 'kan ikke tage imod sit eget tilbud');
  s = must(skak.applyAction(s, 'B', { type: 'declineDraw' }));
  assert.equal(skak.applyAction(s, 'A', { type: 'offerDraw' }).ok, false, 'ikke igen med det samme');
  s = skakPlay(s, 'e2e4');
  s = must(skak.applyAction(s, 'A', { type: 'offerDraw' }));
  s = skakPlay(s, 'e7e5');
  assert.equal(s.drawOffer, null, 'et træk afslår tilbuddet');
  s = must(skak.applyAction(s, 'B', { type: 'offerDraw' }));
  s = must(skak.applyAction(s, 'A', { type: 'acceptDraw' }));
  assert.equal(s.result.reason, 'agreement');

  s = must(skak.applyAction(skak.setup(P2, skakSettings, cryptoRng), 'B', { type: 'resign' }));
  assert.deepEqual(skak.getResult(s).winners, ['A']);
});

test('Skak: tilfældige partier spilles lovligt til ende', () => {
  for (let g = 0; g < 15; g++) {
    let s = skak.setup(P2, { colors: 'random' }, cryptoRng);
    for (let i = 0; i < 600 && s.status === 'play'; i++) {
      const moves = skak.legalMoves(s, s.turn);
      const m = moves[cryptoRng(moves.length)];
      const pid = s.players[s.turn === 'w' ? 0 : 1];
      s = must(skak.applyAction(s, pid, { type: 'move', from: m.from, to: m.to, ...(m.promo ? { promo: m.promo } : {}) }));
      assert.equal(s.board.filter((p) => p === 'K').length, 1);
      assert.equal(s.board.filter((p) => p === 'k').length, 1);
    }
    assert.ok(JSON.stringify(skak.getPublicState(s)).length < 40000, 'tilstanden holder sig under beskedgrænsen');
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
