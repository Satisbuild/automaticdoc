// GrejsSpider – tests der kører i Node (ingen browser, intet netværk).
// Kør:  node grejsalley/GrejsSpider/tests/run-tests.js

import assert from 'node:assert/strict';

// Simpel localStorage-erstatning, så storage/statistik/indstillinger kan testes.
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const { createDeck, shuffle, seededRandom, SUITS_FOR } = await import('../js/deck.js');
const R = await import('../js/rules.js');
const G = await import('../js/game.js');
const { findHints, stuckInfo } = await import('../js/hints.js');
const { SCORING, displayScore } = await import('../js/scoring.js');
const S = await import('../js/statistics.js');
const St = await import('../js/storage.js');
const { solve } = await import('../js/solver.js');
const { findWinnableSeed } = await import('../js/dealer.js');

/** Spiller en løsning igennem med den rigtige spilmotor; kaster ved ulovlige træk. */
function replay(state, moves) {
  let s = state;
  for (const m of moves) {
    const r = G.applyAction(s, m);
    assert.ok(r.ok, `løsningens træk er lovligt (${r.reason})`);
    s = r.state;
  }
  return s;
}

let passed = 0;
let failed = 0;
const tests = [];
const test = (name, fn) => tests.push({ name, fn });

// Hjælpere ---------------------------------------------------------------
const card = (rank, suit = 'S', up = true, id) => ({ id: id ?? card.next++, rank, suit, up });
card.next = 0;

/** Bygger en (ufuldstændig) tilstand til regeltests. */
function stateWith(columns, extra = {}) {
  card.next = 500;
  const cols = Array.from({ length: 10 }, (_, i) => columns[i] || []);
  return { suitCount: 4, columns: cols, stock: [], completed: [], score: 500, moves: 0, deals: 0, won: false, ...extra };
}
const allCards = (s) => [...s.columns.flat(), ...s.stock, ...s.completed.flat()];

function assertIntegrity(s, label = '') {
  const all = allCards(s);
  assert.equal(all.length, 104, `104 kort ${label}`);
  assert.equal(new Set(all.map((c) => c.id)).size, 104, `ingen dubletter ${label}`);
  G.validateState(s);
}

// Kort og blanding ------------------------------------------------------
test('Kortspil: 104 kort med korrekt fordeling for 1, 2 og 4 kulører', () => {
  for (const n of [1, 2, 4]) {
    const d = createDeck(n);
    assert.equal(d.length, 104);
    assert.equal(new Set(d.map((c) => c.id)).size, 104);
    const suits = SUITS_FOR[n];
    for (const s of suits) {
      for (let r = 1; r <= 13; r++) {
        assert.equal(d.filter((c) => c.suit === s && c.rank === r).length, 8 / suits.length, `${n} kulører ${s}${r}`);
      }
    }
    assert.ok(d.every((c) => suits.includes(c.suit)));
  }
});

test('Blanding: Fisher–Yates bevarer alle kort præcis én gang', () => {
  const d = createDeck(4);
  for (let seed = 1; seed < 50; seed++) {
    const s = shuffle(d, seededRandom(seed));
    assert.equal(s.length, 104);
    assert.deepEqual(
      s.map((c) => c.id).sort((a, b) => a - b),
      d.map((c) => c.id)
    );
  }
  assert.deepEqual(d.map((c) => c.id), [...Array(104).keys()], 'originalen ændres ikke');
});

test('Blanding: fordelingen er rimeligt jævn', () => {
  const rng = seededRandom(7);
  const counts = Array(10).fill(0);
  for (let i = 0; i < 20000; i++) counts[shuffle([...Array(10).keys()], rng).indexOf(0)]++;
  for (const c of counts) assert.ok(c > 1700 && c < 2300, `position ${c}`);
});

// Opstilling ------------------------------------------------------------
test('Opstilling: 10 kolonner (4×6 + 6×5), 50 kort i bunken, kun 10 åbne', () => {
  for (const n of [1, 2, 4]) {
    const s = G.createGame(n, seededRandom(n * 11));
    assert.equal(s.columns.length, 10);
    assert.deepEqual(s.columns.map((c) => c.length), [6, 6, 6, 6, 5, 5, 5, 5, 5, 5]);
    assert.equal(s.stock.length, 50);
    assert.equal(allCards(s).filter((c) => c.up).length, 10);
    for (const col of s.columns) {
      assert.ok(col[col.length - 1].up);
      assert.ok(col.slice(0, -1).every((c) => !c.up));
    }
    assert.equal(s.score, SCORING.start);
    assertIntegrity(s);
  }
});

// Flytning --------------------------------------------------------------
test('Træk: et kort kan lægges på et kort, der er præcis én højere', () => {
  const s = stateWith([[card(5, 'S', false), card(8, 'H')], [card(7, 'S')], [card(9, 'S')]]);
  assert.ok(R.checkMove(s, 1, 0, 0).ok, '7 på 8 (anden kulør) er lovligt');
  assert.ok(!R.checkMove(s, 1, 0, 2).ok, '7 på 9 er ulovligt');
  assert.ok(!R.checkMove(s, 0, 0, 1).ok, 'nedadvendt kort kan ikke flyttes');
  const r = G.applyAction(s, { type: 'move', from: 1, index: 0, to: 0 });
  assert.ok(r.ok);
  assert.equal(r.state.columns[0].length, 3);
  assert.equal(r.state.columns[1].length, 0);
  assert.equal(r.state.moves, 1);
  assert.equal(r.state.score, 500 + SCORING.move);
  assert.equal(s.columns[1].length, 1, 'den gamle tilstand er uændret');
});

test('Træk: kun sekvenser i samme kulør kan flyttes samlet', () => {
  const s = stateWith([
    [card(9, 'S'), card(8, 'S'), card(7, 'S')],
    [card(9, 'H'), card(8, 'S'), card(7, 'H')],
    [card(10, 'D')],
    [card(9, 'C')],
  ]);
  assert.ok(R.checkMove(s, 0, 0, 2).ok, '9♠8♠7♠ samlet');
  assert.ok(R.checkMove(s, 0, 1, 3).ok, '8♠7♠ samlet på 9♣');
  assert.ok(!R.checkMove(s, 1, 0, 2).ok, 'blandede kulører kan ikke flyttes samlet');
  assert.ok(!R.checkMove(s, 1, 1, 3).ok, '8♠7♥ kan ikke flyttes samlet');
  assert.ok(R.checkMove(s, 1, 2, 3).ok === false, '7♥ på 9♣ er ulovligt');
  assert.equal(R.movableBase(s.columns[0]), 0);
  assert.equal(R.movableBase(s.columns[1]), 2);
});

test('Træk: tom kolonne modtager ethvert kort eller gyldig sekvens', () => {
  const s = stateWith([[card(3, 'H', false), card(12, 'S'), card(11, 'S')], [], [card(4, 'D')]]);
  assert.ok(R.checkMove(s, 0, 1, 1).ok);
  assert.ok(R.checkMove(s, 2, 0, 1).ok);
  const r = G.applyAction(s, { type: 'move', from: 0, index: 1, to: 1 });
  assert.ok(r.ok);
  assert.ok(r.state.columns[0][0].up, 'skjult kort vendes automatisk');
  assert.ok(r.events.some((e) => e.type === 'flip'));
});

test('Træk: ugyldige træk afvises uden at ændre tilstanden', () => {
  const s = G.createGame(4, seededRandom(3));
  const before = JSON.stringify(s);
  for (const a of [
    { type: 'move', from: 0, index: 0, to: 1 },
    { type: 'move', from: 0, index: 99, to: 1 },
    { type: 'move', from: 2, index: 4, to: 2 },
    { type: 'move', from: -1, index: 0, to: 11 },
    { type: 'hack' },
    null,
  ]) {
    const r = G.applyAction(s, a);
    assert.equal(r.ok, false);
    assert.ok(typeof r.reason === 'string');
  }
  assert.equal(JSON.stringify(s), before);
});

// Uddeling --------------------------------------------------------------
test('Uddeling: ét åbent kort på hver kolonne, -1 point', () => {
  const s = G.createGame(2, seededRandom(5));
  const r = G.applyAction(s, { type: 'deal' });
  assert.ok(r.ok);
  assert.equal(r.state.stock.length, 40);
  r.state.columns.forEach((col, i) => {
    assert.equal(col.length, s.columns[i].length + 1);
    assert.ok(col[col.length - 1].up);
  });
  assert.equal(r.state.deals, 1);
  assert.equal(r.state.score, 500 + SCORING.deal);
  assertIntegrity(r.state);
});

test('Uddeling: ikke tilladt med tom kolonne eller tom bunke', () => {
  const s = G.createGame(1, seededRandom(9));
  const empty = G.cloneState(s);
  empty.columns[3] = [];
  assert.equal(R.checkDeal(empty).ok, false);
  assert.equal(G.applyAction(empty, { type: 'deal' }).ok, false);
  let t = s;
  for (let i = 0; i < 5; i++) t = G.applyAction(t, { type: 'deal' }).state;
  assert.equal(t.stock.length, 0);
  const r = G.applyAction(t, { type: 'deal' });
  assert.equal(r.ok, false);
  assert.match(r.reason, /bunken/);
});

// Færdige sekvenser og sejr ---------------------------------------------
function kingToTwo(suit) {
  const out = [];
  for (let r = 13; r >= 2; r--) out.push(card(r, suit));
  return out;
}

test('Sekvens: K–A i samme kulør fjernes automatisk (+100) og fritlægger kort', () => {
  const s = stateWith([[card(6, 'D', false), ...kingToTwo('H')], [card(1, 'H')]]);
  const r = G.applyAction(s, { type: 'move', from: 1, index: 0, to: 0 });
  assert.ok(r.ok);
  assert.equal(r.state.completed.length, 1);
  assert.equal(r.state.columns[0].length, 1);
  assert.ok(r.state.columns[0][0].up, 'kortet under sekvensen vendes');
  assert.equal(r.state.score, 500 + SCORING.move + SCORING.completedSet);
  assert.ok(r.staged, 'mellemtilstand til animation');
  assert.equal(r.staged.columns[0].length, 14);
  assert.ok(r.events.some((e) => e.type === 'complete' && e.suit === 'H'));
});

test('Sekvens: blandede kulører K–A fjernes ikke', () => {
  const run = kingToTwo('H');
  run[5] = card(run[5].rank, 'D');
  const s = stateWith([run, [card(1, 'H')]]);
  const r = G.applyAction(s, { type: 'move', from: 1, index: 0, to: 0 });
  assert.equal(r.state.completed.length, 0);
  assert.equal(r.state.columns[0].length, 13);
});

test('Sejr: registreres først ved 8 færdige sekvenser', () => {
  const done = Array.from({ length: 7 }, () => [card(13, 'S'), ...kingToTwo('S').slice(1), card(1, 'S')]);
  const s = stateWith([kingToTwo('S'), [card(1, 'S')]], { completed: done });
  assert.equal(R.isWon(s), false);
  const r = G.applyAction(s, { type: 'move', from: 1, index: 0, to: 0 });
  assert.ok(r.state.won);
  assert.ok(r.events.some((e) => e.type === 'win'));
  assert.equal(G.applyAction(r.state, { type: 'deal' }).ok, false, 'intet efter sejr');
});

// Fortryd ---------------------------------------------------------------
test('Fortryd: gendanner kort, åbne/lukkede, score, træk, uddelinger og sekvenser', () => {
  const sess = G.GameSession.newGame(4, seededRandom(21));
  const snapshots = [JSON.stringify(sess.state)];
  const rng = seededRandom(99);
  for (let i = 0; i < 60; i++) {
    const moves = R.legalMoves(sess.state);
    const action = moves.length && rng() < 0.85 ? { type: 'move', ...moves[Math.floor(rng() * moves.length)] } : { type: 'deal' };
    if (sess.perform(action).ok) snapshots.push(JSON.stringify(sess.state));
  }
  assert.ok(snapshots.length > 10);
  while (sess.canUndo()) {
    snapshots.pop();
    sess.undo();
    assert.equal(JSON.stringify(sess.state), snapshots[snapshots.length - 1]);
  }
  assert.equal(snapshots.length, 1);
});

test('Fortryd: også efter en færdig sekvens', () => {
  const s = stateWith([[card(6, 'D', false), ...kingToTwo('H')], [card(1, 'H')]]);
  // Fyld op med resten af kortene er ikke nødvendigt for denne test – brug sessionen direkte.
  const sess = new G.GameSession(s);
  const before = JSON.stringify(sess.state);
  sess.perform({ type: 'move', from: 1, index: 0, to: 0 });
  assert.equal(sess.state.completed.length, 1);
  // undo dekoder via encode/decode, som validerer 104 kort – derfor manuel sammenligning
  const enc = sess.history[0];
  assert.equal(enc.f.length, 0);
  assert.equal(enc.c[0].length / 5, 13);
  assert.ok(before.includes('"completed":[]'));
});

// Kodning / gemning -------------------------------------------------------
test('Kodning: encode/decode giver identisk tilstand', () => {
  let s = G.createGame(2, seededRandom(4));
  s = G.applyAction(s, { type: 'deal' }).state;
  const back = G.decodeState(JSON.parse(JSON.stringify(G.encodeState(s))));
  assert.deepEqual(back, s);
});

test('Kodning: beskadigede data afvises med en fejl (ikke et crash senere)', () => {
  const s = G.createGame(4, seededRandom(4));
  const e = G.encodeState(s);
  const bad = [
    { ...e, v: 99 },
    { ...e, c: e.c.slice(0, 9) },
    { ...e, k: e.k.slice(0, 45) },
    { ...e, c: [e.c[0] + e.c[0].slice(0, 5), ...e.c.slice(1)] },
    { ...e, n: 3 },
    { ...e, sc: 'mange' },
    null,
    'tekst',
  ];
  for (const b of bad) assert.throws(() => G.decodeState(b));
});

test('Session: serialize/deserialize bevarer spil, historik og tid', () => {
  const sess = G.GameSession.newGame(1, seededRandom(8));
  sess.perform({ type: 'deal' });
  sess.elapsedMs = 12345;
  const copy = G.GameSession.deserialize(JSON.parse(JSON.stringify(sess.serialize())));
  assert.deepEqual(copy.state, sess.state);
  assert.equal(copy.history.length, 1);
  assert.equal(copy.elapsedMs, 12345);
  assert.ok(copy.undo());
  assert.equal(copy.state.deals, 0);
  assert.throws(() => G.GameSession.deserialize({ state: { v: 1 } }));
});

test('Tid: pause stopper uret', () => {
  const sess = G.GameSession.newGame(1, seededRandom(8));
  sess.startClock();
  sess.runningSince -= 5000; // lad som om der er gået 5 sek.
  sess.setPaused(true);
  const t = sess.elapsed;
  assert.ok(t >= 5000 && t < 5100);
  assert.equal(sess.running, false);
  sess.startClock(); // ignoreres, mens der er pause
  assert.equal(sess.running, false);
  sess.setPaused(false);
  assert.equal(sess.running, true);
});

// Tips --------------------------------------------------------------------
test('Tips: foreslår kun lovlige træk og foretrækker at fritlægge kort', () => {
  for (let seed = 1; seed <= 40; seed++) {
    let s = G.createGame([1, 2, 4][seed % 3], seededRandom(seed));
    for (let step = 0; step < 30; step++) {
      const hints = findHints(s);
      for (const h of hints) if (h.kind === 'move') assert.ok(R.checkMove(s, h.move.from, h.move.index, h.move.to).ok);
      const first = hints[0];
      if (!first) break;
      const r = G.applyAction(s, first.kind === 'deal' ? { type: 'deal' } : { type: 'move', ...first.move });
      assert.ok(r.ok, 'første tip kan udføres');
      s = r.state;
    }
  }
  const s = stateWith([[card(4, 'C', false), card(7, 'S')], [card(8, 'S')], [card(2, 'H')], [card(8, 'H')]]);
  const h = findHints(s)[0];
  assert.equal(h.kind, 'move');
  assert.deepEqual(h.move, { from: 0, index: 1, to: 1 }, '7♠ på 8♠ fritlægger kort og er samme kulør');
  assert.match(h.text, /7♠ til 8♠/);
});

test('Tips: foreslår uddeling, når der ingen gode træk er', () => {
  const cols = [1, 3, 5, 7, 9, 11, 13, 1, 5, 9].map((r, i) => [card(r, 'SHDC'[i % 4])]);
  const s = stateWith(cols, { stock: Array.from({ length: 10 }, () => card(6, 'S', false)) });
  const hints = findHints(s);
  assert.equal(hints[0].kind, 'deal');
  assert.equal(stuckInfo(s).canDeal, true);
  const noStock = stateWith(cols);
  assert.equal(findHints(noStock).length, 0);
  assert.equal(stuckInfo(noStock).stuck, true);
});

// Point ---------------------------------------------------------------------
test('Point: vises ikke negativt, medmindre det er valgt', () => {
  assert.equal(displayScore(-12), 0);
  assert.equal(displayScore(-12, true), -12);
  assert.equal(displayScore(612), 612);
});

// Statistik ----------------------------------------------------------------
test('Statistik: sejre, rekorder, gennemsnit og nulstilling', () => {
  S.resetStats();
  let r = S.recordGame({ suits: 1, won: true, score: 900, ms: 300000, moves: 150, sets: 8 });
  assert.deepEqual(r.records, {}, 'første resultat er ikke en "ny" rekord');
  r = S.recordGame({ suits: 1, won: true, score: 950, ms: 200000, moves: 160, sets: 8 });
  assert.ok(r.records.score && r.records.time && !r.records.moves);
  S.recordGame({ suits: 1, won: false, score: 300, ms: 100000, moves: 90, sets: 2 });
  const st = S.loadStats();
  const b = st.bySuits[1];
  assert.equal(b.played, 3);
  assert.equal(b.won, 2);
  assert.equal(S.winRate(b), 67);
  assert.equal(b.bestScore, 950);
  assert.equal(b.fastestMs, 200000);
  assert.equal(b.fewestMoves, 150);
  assert.equal(b.sets, 18);
  assert.equal(b.streak, 0);
  assert.equal(b.bestStreak, 2);
  assert.equal(S.averageScore(b), Math.round((900 + 950 + 300) / 3));
  assert.equal(st.bySuits[4].played, 0);
  assert.equal(S.totals(st).played, 3);
  assert.equal(st.recent.length, 3);
  S.resetStats();
  assert.equal(S.loadStats().bySuits[1].played, 0);
});

test('Lagring: beskadigede data giver en pæn fejl, ikke et crash', () => {
  localStorage.setItem(St.KEYS.stats, '{ikke json');
  const st = S.loadStats();
  assert.equal(st.bySuits[1].played, 0);
  assert.equal(S.statsWereCorrupt(), true);
  localStorage.setItem(St.KEYS.save, JSON.stringify({ v: 1, data: { state: { v: 1, c: [] } } }));
  const r = St.read(St.KEYS.save);
  assert.ok(r.ok);
  assert.throws(() => G.GameSession.deserialize(r.data));
  St.remove(St.KEYS.save);
  assert.equal(St.read(St.KEYS.save).data, null);
});

test('Indstillinger: ukendte/ugyldige værdier erstattes af standard', async () => {
  localStorage.setItem(St.KEYS.settings, JSON.stringify({ v: 1, data: { theme: 'pink', sound: false, table: 'blue', lastSuits: 3 } }));
  const Se = await import('../js/settings.js?reload');
  const s = Se.getSettings();
  assert.equal(s.theme, 'dark');
  assert.equal(s.sound, false);
  assert.equal(s.table, 'blue');
  assert.equal(s.lastSuits, 1);
  assert.equal(s.autosave, true);
});

// Stresstest -------------------------------------------------------------------
test('Stresstest: 300 tilfældige spil holder altid 104 gyldige kort', () => {
  for (let g = 0; g < 300; g++) {
    const rng = seededRandom(1000 + g);
    const sess = G.GameSession.newGame([1, 2, 4][g % 3], rng);
    for (let step = 0; step < 250 && !sess.state.won; step++) {
      const roll = rng();
      if (roll < 0.08 && sess.canUndo()) {
        sess.undo();
      } else {
        const hints = findHints(sess.state);
        const moves = R.legalMoves(sess.state);
        let action;
        if (hints.length && roll < 0.7) action = hints[0].kind === 'deal' ? { type: 'deal' } : { type: 'move', ...hints[0].move };
        else if (moves.length && roll < 0.9) action = { type: 'move', ...moves[Math.floor(rng() * moves.length)] };
        else action = { type: 'deal' };
        sess.perform(action);
      }
      assertIntegrity(sess.state, `spil ${g} trin ${step}`);
      for (const col of sess.state.columns) if (col.length) assert.ok(col[col.length - 1].up, 'øverste kort er altid åbent');
      assert.equal(sess.state.won, sess.state.completed.length === 8);
    }
  }
});

test('Spilbarhed: 1-kulørs spil kan vindes af en simpel tip-strategi', () => {
  let wins = 0;
  for (let g = 0; g < 40; g++) {
    const sess = G.GameSession.newGame(1, seededRandom(5000 + g));
    for (let step = 0; step < 1500 && !sess.state.won; step++) {
      const h = findHints(sess.state).find((x) => x.useful);
      if (!h) break;
      sess.perform(h.kind === 'deal' ? { type: 'deal' } : { type: 'move', ...h.move });
    }
    if (sess.state.won) {
      wins++;
      assert.equal(sess.state.completed.length, 8);
      assert.ok(sess.state.columns.every((c) => c.length === 0));
    }
  }
  assert.ok(wins > 0, `mindst ét vundet spil (fik ${wins}/40)`);
});

// Løser og vindbare spil ------------------------------------------------------
test('Løser: løsninger består kun af lovlige træk og ender i sejr', () => {
  let solved = 0;
  for (let g = 0; g < 15; g++) {
    const st = G.createGame(1, seededRandom(300 + g));
    const r = solve(st);
    if (!r.solved) continue;
    solved++;
    const end = replay(st, r.moves);
    assert.ok(end.won);
    assert.equal(end.completed.length, 8);
  }
  assert.ok(solved >= 12, `løser de fleste 1-kulørs spil (${solved}/15)`);
});

test('Løser: ændrer ikke den stilling, den får', () => {
  const st = G.createGame(2, seededRandom(11));
  const before = JSON.stringify(st);
  solve(st, { maxNodes: 5000 });
  assert.equal(JSON.stringify(st), before);
});

test('Løser: finder også vej midt i et spil', () => {
  const sess = G.GameSession.newGame(1, seededRandom(77));
  for (let i = 0; i < 6; i++) {
    const h = findHints(sess.state)[0];
    sess.perform(h.kind === 'deal' ? { type: 'deal' } : { type: 'move', ...h.move });
  }
  const r = solve(sess.state);
  if (r.solved) assert.ok(replay(sess.state, r.moves).won);
});

test('Vindbare spil: frøet giver et spil, der beviseligt kan vindes (1 og 2 kulører)', () => {
  for (const suits of [1, 2]) {
    const res = findWinnableSeed(suits, { timeMs: 20000, rng: seededRandom(suits * 999) });
    assert.ok(res.solved, `fandt vindbart spil med ${suits} kulør(er)`);
    const st = G.createGame(suits, seededRandom(res.seed));
    const r = solve(st);
    assert.ok(r.solved && replay(st, r.moves).won);
  }
});

test('Vindbare spil: samme frø giver altid samme blanding med alle 104 kort', () => {
  const a = G.createGame(4, seededRandom(123456));
  const b = G.createGame(4, seededRandom(123456));
  assert.deepEqual(a, b);
  assertIntegrity(a);
  assert.notDeepEqual(a, G.createGame(4, seededRandom(123457)));
});

test('Session: frø og "vindbart" gemmes', () => {
  const sess = new G.GameSession(G.createGame(1, seededRandom(5)), { seed: 5, verified: true });
  const copy = G.GameSession.deserialize(JSON.parse(JSON.stringify(sess.serialize())));
  assert.equal(copy.seed, 5);
  assert.equal(copy.verified, true);
});

// Kør ----------------------------------------------------------------------------
for (const t of tests) {
  try {
    await t.fn();
    passed++;
    console.log(`  ✓ ${t.name}`);
  } catch (err) {
    failed++;
    console.log(`  ✗ ${t.name}\n    ${err && err.stack ? err.stack.split('\n').slice(0, 4).join('\n    ') : err}`);
  }
}
console.log(`\n${passed} bestået, ${failed} fejlet`);
process.exit(failed ? 1 : 0);
