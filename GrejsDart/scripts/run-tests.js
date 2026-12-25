#!/usr/bin/env node
// Tester Grejs Darts spillogik (pile, checkout, X01, Cricket, Around the Clock, kampforløb,
// fortryd/ret og statistik). Kør: node GrejsDart/scripts/run-tests.js
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const FILES = ['js/util.js', 'js/darts.js', 'js/checkout.js', 'js/games/registry.js', 'js/games/x01.js',
  'js/games/cricket.js', 'js/games/around-clock.js', 'js/match.js', 'js/statistics.js', 'js/storage.js'];

const mem = new Map();
const sandbox = {
  console,
  localStorage: { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) },
  navigator: {},
};
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const f of FILES) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
const { Darts: D, Checkout, Match, Statistics, Store } = sandbox.GD;

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (e) { failed++; console.log('✗ ' + name + '\n    ' + e.message); }
}
function eq(a, b, msg) {
  const A = JSON.stringify(a), B = JSON.stringify(b);
  if (A !== B) throw new Error((msg ? msg + ': ' : '') + 'forventede ' + B + ', fik ' + A);
}
const d = (s) => {
  if (s === 'M') return D.MISS;
  if (s === 'B') return D.BULL;
  if (s === 'BE') return D.BULLSEYE;
  const m = s[0] === 'D' ? 2 : s[0] === 'T' ? 3 : 1;
  return D.make(Number(m > 1 ? s.slice(1) : s), m);
};
const darts = (str) => ({ type: 'darts', darts: str.split(' ').map(d) });
const total = (t, extra) => Object.assign({ type: 'total', total: t }, extra || {});
const P = (n) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'Spiller ' + (i + 1) }));

// ---------- Pile ----------
test('pileværdier', () => {
  eq(D.value(d('T20')), 60); eq(D.value(d('D20')), 40); eq(D.value(d('19')), 19);
  eq(D.value(d('T19')), 57); eq(D.value(d('D19')), 38);
  eq(D.value(D.BULL), 25); eq(D.value(D.BULLSEYE), 50); eq(D.value(D.MISS), 0);
});
test('ugyldige pile', () => {
  eq(D.make(21, 1), null); eq(D.make(25, 3), null); eq(D.make(0, 2), null); eq(D.make(-1, 1), null);
  eq(D.fromPoints(50), { n: 25, m: 2 }); eq(D.fromPoints(30), null);
});
test('umulige totaler', () => {
  eq(D.validTotal(180), true); eq(D.validTotal(179), false); eq(D.validTotal(181), false); eq(D.validTotal(0), true);
});
test('kombinerede metoder: T20 + 15 + D10 = 95', () => eq(D.sum(darts('T20 15 D10').darts), 95));

// ---------- Checkout ----------
test('checkout-forslag double out', () => {
  eq(Checkout.format(Checkout.suggest(40, 'double')), 'D20');
  eq(Checkout.format(Checkout.suggest(32, 'double')), 'D16');
  eq(Checkout.format(Checkout.suggest(170, 'double')), 'T20 · T20 · Bullseye');
  eq(Checkout.format(Checkout.suggest(100, 'double')), 'T20 · D20');
  eq(Checkout.format(Checkout.suggest(50, 'double')), 'Bullseye');
});
test('ingen checkout for bogey-tal', () => {
  for (const s of [169, 168, 166, 165, 163, 162, 159]) eq(Checkout.suggest(s, 'double'), null, String(s));
  eq(Checkout.suggest(1, 'double'), null);
  eq(Checkout.suggest(171, 'double'), null);
});
test('alle forslag er gyldige', () => {
  for (const rule of ['double', 'straight', 'master']) {
    for (let s = 2; s <= 170; s++) {
      const r = Checkout.suggest(s, rule);
      if (!r) continue;
      eq(D.sum(r), s, rule + ' ' + s);
      if (!Checkout.finishes(r[r.length - 1], rule)) throw new Error('ugyldig afslutning ' + rule + ' ' + s);
    }
  }
});
test('straight og master out', () => {
  eq(Checkout.format(Checkout.suggest(1, 'straight')), '1');
  eq(Checkout.format(Checkout.suggest(57, 'master')), 'T19');
  eq(Checkout.format(Checkout.suggest(180, 'straight')), 'T20 · T20 · T20');
  eq(Checkout.minDarts(99, 'double'), 3);
});
test('checkout med færre pile tilbage', () => {
  eq(Checkout.suggest(100, 'double', 1), null);
  eq(Checkout.format(Checkout.suggest(36, 'double', 1)), 'D18');
});

// ---------- X01 ----------
const x01 = (start, out, players, extra) => Match.create(Object.assign({ game: 'x01', start, out }, extra || {}), P(players || 2));

test('501: T20 20 D20 = 120 → 381 og næste spiller', () => {
  const m = x01(501, 'double');
  const st = Match.addTurn(m, darts('T20 20 D20'));
  eq(st.leg.state.remaining, [381, 501]); eq(st.current, 1);
});
test('samlet score 45', () => {
  const m = x01(501, 'double');
  const st = Match.addTurn(m, total(45));
  eq(st.leg.state.remaining[0], 456);
});
test('bust under 0', () => {
  const m = x01(40, 'double');
  const st = Match.addTurn(m, darts('T20'));
  eq(st.leg.state.remaining[0], 40); eq(st.leg.turns[0].bust, true); eq(st.current, 1);
});
test('bust ved 1 tilbage (double out)', () => {
  const m = x01(41, 'double');
  const st = Match.addTurn(m, darts('20 20'));
  eq(st.leg.state.remaining[0], 41); eq(st.leg.turns[0].bust, true);
});
test('bust ved 0 uden double', () => {
  const m = x01(40, 'double');
  const st = Match.addTurn(m, darts('20 20'));
  eq(st.leg.turns[0].bust, true); eq(st.finished, false);
});
test('bust med total: finish=false', () => {
  const m = x01(40, 'double');
  const st = Match.addTurn(m, total(40, { finish: false }));
  eq(st.leg.turns[0].bust, true); eq(st.leg.state.remaining[0], 40);
});
test('checkout på double vinder', () => {
  const m = x01(40, 'double');
  const st = Match.addTurn(m, darts('D20'));
  eq(st.finished, true); eq(st.winner, 0); eq(st.stats[0].highCheckout, 40); eq(st.stats[0].darts, 1);
});
test('bullseye tæller som double', () => {
  const m = x01(50, 'double');
  eq(Match.addTurn(m, darts('BE')).finished, true);
});
test('straight out: 1 tilbage er ok, slut på single', () => {
  const m = x01(41, 'straight');
  let st = Match.addTurn(m, darts('20 20'));
  eq(st.leg.state.remaining[0], 1);
  Match.addTurn(m, total(0));
  st = Match.addTurn(m, darts('1'));
  eq(st.finished, true);
});
test('master out: triple afslutter', () => {
  const m = x01(57, 'master');
  eq(Match.addTurn(m, darts('T19')).finished, true);
  const m2 = x01(19, 'master');
  eq(Match.addTurn(m2, darts('19')).leg.turns[0].bust, true);
});
test('pile efter checkout ignoreres', () => {
  const m = x01(40, 'double');
  const st = Match.addTurn(m, darts('D20 T20 T20'));
  eq(st.finished, true); eq(st.legs[0].turns[0].darts.length, 1);
});
test('legs og sets, starter skifter', () => {
  const m = x01(40, 'double', 2, { legsToWin: 2, setsToWin: 2 });
  let st = Match.addTurn(m, darts('D20'));            // leg 1: p0 vinder
  eq(st.legsWon, [1, 0]); eq(st.current, 1);           // leg 2 startes af p1
  st = Match.addTurn(m, darts('D20'));                 // p1 vinder leg 2
  eq(st.legsWon, [1, 1]); eq(st.current, 0);
  st = Match.addTurn(m, darts('D20'));                 // p0 vinder leg 3 → set
  eq(st.setsWon, [1, 0]); eq(st.legsWon, [0, 0]); eq(st.setNo, 2);
  st = Match.addTurn(m, darts('M'));                   // leg 4 startes af p1, miss
  st = Match.addTurn(m, darts('D20'));                 // p0
  st = Match.addTurn(m, darts('D20'));                 // leg 5 startes af p0
  eq(st.finished, true); eq(st.winner, 0); eq(st.setsWon, [2, 0]);
  eq(Match.resultText(m, st), '2–0 i sets');
  eq(Match.resultText(x01(40, 'double'), Match.replay(x01(40, 'double'))), '');
});
test('statistik: 180, 140+, 100+, gennemsnit', () => {
  const m = x01(501, 'double');
  Match.addTurn(m, darts('T20 T20 T20'));
  Match.addTurn(m, total(140));
  Match.addTurn(m, total(100));
  const st = Match.addTurn(m, total(26));
  eq(st.stats[0].s180, 1); eq(st.stats[1].s140, 1); eq(st.stats[0].s100, 1);
  eq(st.stats[0].high, 180); eq(sandbox.GD.Games.get('x01').average(st.stats[0]), 140);
});
test('bust tæller 0 point og 3 pile', () => {
  const m = x01(40, 'double');
  const st = Match.addTurn(m, darts('T20'));
  eq(st.stats[0].points, 0); eq(st.stats[0].darts, 3); eq(st.stats[0].busts, 1);
});
test('flere spillere end 8', () => {
  const m = x01(301, 'double', 10);
  let st;
  for (let i = 0; i < 10; i++) st = Match.addTurn(m, total(60));
  eq(st.current, 0); eq(st.round, 2); eq(st.leg.state.remaining[9], 241);
});
test('hvem fører', () => {
  const m = x01(501, 'double', 3);
  let st = Match.replay(m);
  eq(st.leader, null);
  st = Match.addTurn(m, total(60));
  eq(st.leader, 0);
});

// ---------- Fortryd og ret ----------
test('fortryd sætter score og spiller tilbage', () => {
  const m = x01(501, 'double');
  Match.addTurn(m, total(60));
  Match.addTurn(m, total(180));
  const { state } = Match.undo(m);
  eq(state.leg.state.remaining, [441, 501]); eq(state.current, 1); eq(m.turns.length, 1);
});
test('fortryd på tværs af legs', () => {
  const m = x01(40, 'double', 2, { legsToWin: 3 });
  Match.addTurn(m, darts('D20'));
  let st = Match.undo(m).state;
  eq(st.legsWon, [0, 0]); eq(st.current, 0); eq(st.legs.length, 1);
});
test('ret en tidligere tur genberegner resten', () => {
  const m = x01(501, 'double');
  Match.addTurn(m, total(180)); // skulle have været 18
  Match.addTurn(m, total(60));
  Match.addTurn(m, total(60));
  const { state } = Match.editTurn(m, 0, total(18));
  eq(state.leg.state.remaining, [423, 441]); eq(state.stats[0].s180, 0);
});
test('rettelse der afgør kampen tidligere fjerner senere ture', () => {
  const m = x01(100, 'double');
  Match.addTurn(m, total(60));  // p0: 40
  Match.addTurn(m, total(20));  // p1: 80
  Match.addTurn(m, total(20));  // p0: 20
  Match.addTurn(m, total(20));  // p1: 60
  const { state, dropped } = Match.editTurn(m, 2, darts('D20'));
  eq(state.finished, true); eq(state.winner, 0); eq(dropped.length, 1); eq(m.turns.length, 3);
});

// ---------- Cricket ----------
test('cricket: lukning og point', () => {
  const m = Match.create({ game: 'cricket' }, P(2));
  let st = Match.addTurn(m, darts('T20 20 20'));
  eq(st.leg.state.marks[0][20], 3); eq(st.leg.state.points[0], 40);
  st = Match.addTurn(m, darts('T20 M M'));       // p1 lukker 20
  st = Match.addTurn(m, darts('T20'));           // ingen point: lukket hos alle
  eq(st.leg.state.points[0], 40);
});
test('cricket: sejr kræver alle lukket og flest point', () => {
  const m = Match.create({ game: 'cricket' }, P(2));
  const seq = ['T20 T19 T18', 'M', 'T17 T16 T15', 'M'];
  seq.forEach((s) => Match.addTurn(m, darts(s)));
  let st = Match.addTurn(m, darts('BE B'));
  eq(st.finished, true); eq(st.winner, 0); eq(st.stats[0].marks, 21);
});
test('cricket: ikke sejr hvis bagud på point', () => {
  const m = Match.create({ game: 'cricket' }, P(2));
  Match.addTurn(m, darts('M'));
  Match.addTurn(m, darts('T20 T20 T20'));         // p1: 120 point
  ['T20 T19 T18', 'M', 'T17 T16 T15', 'M'].forEach((s) => Match.addTurn(m, darts(s)));
  const st = Match.addTurn(m, darts('BE B'));
  eq(st.finished, false);
});

// ---------- Around the Clock ----------
test('around the clock: rækkefølge og sejr', () => {
  const m = Match.create({ game: 'clock', clockBull: false }, P(1));
  let st = Match.addTurn(m, darts('1 2 5'));
  eq(st.leg.state.pos[0], 2);
  for (let n = 3; n <= 20; n++) st = Match.addTurn(m, darts(String(n)));
  eq(st.finished, true);
});
test('around the clock: double springer frem', () => {
  const m = Match.create({ game: 'clock', clockMulti: true }, P(1));
  const st = Match.addTurn(m, darts('T1 D4'));
  eq(st.leg.state.pos[0], 5);
});

// ---------- Statistik og lagring ----------
test('spillerstatistik på tværs af kampe', () => {
  const ms = [];
  for (let k = 0; k < 3; k++) {
    const m = x01(40, 'double');
    if (k === 2) Match.addTurn(m, darts('M'));
    const st = Match.addTurn(m, darts('D20'));
    m.finished = Date.now() + k; m.winner = m.players[st.winner].id;
    ms.push(m);
  }
  const s = Statistics.forPlayer('p0', ms);
  eq([s.played, s.won, s.lost, Math.round(s.winPct)], [3, 2, 1, 67]);
  eq(s.highCheckout, 40);
  eq(Statistics.headToHead('p0', 'p1', ms), { played: 3, aWins: 2, bWins: 1, other: 0 });
});
test('backup: eksport og import', () => {
  Store.load();
  const a = Store.addPlayer({ name: 'Andreas' });
  Store.addPlayer({ name: 'Martin' });
  const m = Match.create({ game: 'x01', start: 40, out: 'double' }, Store.players());
  Store.setCurrent(m);
  const st = Match.addTurn(m, darts('D20'));
  Store.finishCurrent(st);
  const json = Store.exportJSON();
  Store.reset();
  eq(Store.players().length, 0);
  const parsed = Store.parseBackup(json);
  eq([parsed.players, parsed.matches], [2, 1]);
  Store.importBackup(parsed.data);
  eq(Store.player(a.id).name, 'Andreas');
  Store.load();
  eq(Store.matches().length, 1);
});
test('backup: afviser forkert fil', () => {
  let threw = false;
  try { Store.parseBackup('{"foo":1}'); } catch (e) { threw = true; }
  eq(threw, true);
});
test('genåbn afsluttet kamp og fortryd sidste kast', () => {
  Store.reset();
  const m = Match.create({ game: 'x01', start: 40, out: 'double' }, P(2));
  Store.setCurrent(m);
  Store.finishCurrent(Match.addTurn(m, darts('D20')));
  const re = Store.reopen(m.id);
  eq(!!re, true); eq(Store.matches().length, 0);
  eq(Match.undo(re).state.finished, false);
});

console.log((failed ? '✗ ' : '✓ ') + passed + ' bestået, ' + failed + ' fejlet');
process.exit(failed ? 1 : 0);
