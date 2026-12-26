/* =====================================================================
   GREJSRALLY - tests/run-tests.js
   Kør: node tests/run-tests.js   (eller npm test i GrejsRally-mappen)
   Tester den delte kerne (fysik, baner, replays, progression).
   ===================================================================== */
import assert from 'node:assert/strict';
import { dsin, dcos, datan2, wrapAngle } from '../js/core/dmath.js';
import { buildTrack, queryTrack, makeQuery } from '../js/core/track.js';
import { TRACKS, MEDALS, medalFor } from '../js/core/tracks.js';
import { PHYSICS, CarSim, IN, TICK_HZ } from '../js/core/physics.js';
import { RaceSim, simulateReplay, autopilotInput } from '../js/core/race.js';
import { encodeInputs, decodeInputs, makeReplay, intToSens } from '../js/core/replay.js';
import { CARS, PAINTS, RIMS, DECALS, AVATARS, sanitizeCosmetics } from '../js/core/cars.js';
import { levelInfo, xpForLevel, newProgress, applyRun, isCarUnlocked, dailyTrackId, ACHIEVEMENTS } from '../js/core/progression.js';
import { SIM_VERSION } from '../js/core/version.js';

let passed = 0, failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ok   ' + name);
  } catch (e) {
    failed++;
    console.log('  FEJL ' + name + '\n       ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n       ') : e));
  }
}

/* Autopilotens tider pr. bane. Ændrer en af dem sig, har fysikken, en
   bane eller race-logikken ændret adfærd: hæv SIM_VERSION i
   js/core/version.js (gamle rekorder er så ikke længere sammenlignelige)
   og opdatér tallene her. */
const GOLDEN = {
  'grejs-ring': 31929,
  grusgraven: 34565,
  skovstien: 31852,
  bjergpasset: 42085,
  snedriven: 37018,
  hoppebakken: 32365,
  kanten: 36247,
};
const GOLDEN_SIM_VERSION = 1;

function autopilotRun(def) {
  const track = buildTrack(def);
  const sim = new RaceSim(track, 1);
  const inputs = [];
  while (!sim.finished && sim.tick < TICK_HZ * 300) {
    const m = autopilotInput(sim, 1);
    inputs.push(m);
    sim.step(m);
  }
  return { track, sim, inputs: Uint8Array.from(inputs) };
}

console.log('dmath');
test('dsin/dcos matcher Math.sin/cos', () => {
  for (let a = -50; a <= 50; a += 0.0137) {
    assert.ok(Math.abs(dsin(a) - Math.sin(a)) < 1e-12, 'sin ' + a);
    assert.ok(Math.abs(dcos(a) - Math.cos(a)) < 1e-12, 'cos ' + a);
  }
});
test('datan2 matcher Math.atan2', () => {
  for (let y = -3; y <= 3; y += 0.173) for (let x = -3; x <= 3; x += 0.191) {
    assert.ok(Math.abs(datan2(y, x) - Math.atan2(y, x)) < 1e-9, `atan2 ${y},${x}`);
  }
});
test('wrapAngle', () => {
  for (let a = -40; a < 40; a += 0.31) {
    const w = wrapAngle(a);
    assert.ok(w >= -Math.PI - 1e-12 && w <= Math.PI + 1e-12);
    assert.ok(Math.abs(Math.sin(w) - Math.sin(a)) < 1e-9);
  }
});

console.log('baner');
for (const def of TRACKS) {
  test(`${def.id}: geometri er gyldig`, () => {
    const t = buildTrack(def);
    assert.ok(t.checkpoints.length >= 4, 'mindst 3 checkpoints + mål');
    assert.ok(t.length > 600, 'banen er for kort');
    assert.ok(MEDALS[def.id], 'medaljetider mangler');
    assert.ok(MEDALS[def.id].gold < MEDALS[def.id].silver && MEDALS[def.id].silver < MEDALS[def.id].bronze);
    for (let i = 0; i < t.n; i++) {
      if (t.curv[i] !== 0) assert.ok(1 / Math.abs(t.curv[i]) >= t.w[i] + 4, `for skarpt sving ved sample ${i}`);
    }
    // Ingen trin opad (bilen ville blive "teleporteret" op).
    for (let i = 1; i < t.n; i++) assert.ok(t.y[i] - t.y[i - 1] < 1.0, `trin opad ved sample ${i}`);
    // Banen må ikke overlappe sig selv (medmindre der er højdeforskel som ved en bro).
    for (let i = 0; i < t.n; i += 2) for (let j = i + 24; j < t.n; j += 2) {
      const d = Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]);
      if (Math.abs(t.y[i] - t.y[j]) < 8) assert.ok(d >= t.w[i] + t.w[j] + 6, `overlap mellem ${i} og ${j}`);
    }
  });
  test(`${def.id}: autopiloten gennemfører banen (golden time)`, () => {
    const { sim } = autopilotRun(def);
    assert.ok(sim.finished, 'ikke gennemført');
    assert.equal(sim.stats.respawns, 0, 'autopiloten faldt i et hul');
    assert.equal(SIM_VERSION, GOLDEN_SIM_VERSION, 'SIM_VERSION ændret - opdatér GOLDEN');
    assert.equal(sim.finishMs, GOLDEN[def.id], 'fysikken har ændret adfærd: hæv SIM_VERSION og opdatér GOLDEN');
  });
}
test('alle bane-id\'er er unikke', () => {
  assert.equal(new Set(TRACKS.map((t) => t.id)).size, TRACKS.length);
});
test('queryTrack giver lateral offset med korrekt fortegn', () => {
  const t = buildTrack(TRACKS[0]);
  const q = makeQuery();
  const i = t.startIndex + 10;
  // højre = (-tz, tx)
  queryTrack(t, t.x[i] - t.tz[i] * 3, t.z[i] + t.tx[i] * 3, i, q);
  assert.ok(Math.abs(q.lat - 3) < 1e-6);
});

console.log('race og replays');
test('replay -> samme tid ved genberegning (determinisme)', () => {
  const { track, sim, inputs } = autopilotRun(TRACKS[1]);
  const str = encodeInputs(inputs);
  const decoded = decodeInputs(str);
  assert.deepEqual(Array.from(decoded), Array.from(inputs));
  const r1 = simulateReplay(track, decoded, 1);
  const r2 = simulateReplay(buildTrack(TRACKS[1]), decodeInputs(str), 1);
  assert.ok(r1.finished && r2.finished);
  assert.equal(r1.timeMs, sim.finishMs);
  assert.equal(r2.timeMs, sim.finishMs);
  assert.deepEqual(r1.splits, sim.splits);
});
test('replay-format afviser ugyldige data', () => {
  for (const bad of ['x', '0', '!5', '0-1', 'aA', '0a,', 'Z' + 'z'.repeat(10), null, 42]) {
    assert.throws(() => decodeInputs(bad), String(bad));
  }
  assert.throws(() => decodeInputs('1' + (120 * 60 * 16).toString(36)), /replay_too_long/);
  const r = makeReplay('grejs-ring', [1, 1, 5], 1.3);
  assert.equal(r.v, SIM_VERSION);
  assert.equal(intToSens(r.sens), 1.3);
});
test('stillestående bil gennemfører ikke', () => {
  const r = simulateReplay(buildTrack(TRACKS[0]), new Uint8Array(TICK_HZ * 20), 1);
  assert.equal(r.finished, false);
});
test('baglæns kørsel passerer ingen checkpoints', () => {
  const t = buildTrack(TRACKS[0]);
  const sim = new RaceSim(t, 1);
  for (let i = 0; i < TICK_HZ * 20; i++) sim.step(IN.BRAKE);
  assert.equal(sim.nextCp, 0);
  assert.equal(sim.finished, false);
});
test('respawn-tasten sætter bilen tilbage til sidste checkpoint', () => {
  const t = buildTrack(TRACKS[0]);
  const sim = new RaceSim(t, 1);
  for (let i = 0; i < 200; i++) sim.step(IN.THROTTLE);
  assert.ok(sim.car.speed > 10);
  sim.step(IN.RESPAWN);
  assert.equal(sim.stats.respawns, 1);
  assert.ok(sim.car.speed < 1);
  assert.ok(Math.abs(sim.car.x - t.x[t.startIndex]) < 1);
});
test('fald i hul giver automatisk respawn', () => {
  const def = TRACKS.find((d) => d.id === 'hoppebakken');
  const t = buildTrack(def);
  const sim = new RaceSim(t, 1);
  // Kør langsomt ud over den første rampe (gas i korte stød).
  for (let i = 0; i < TICK_HZ * 40 && sim.stats.respawns === 0; i++) sim.step(i % 6 === 0 ? IN.THROTTLE : 0);
  assert.equal(sim.stats.respawns, 1);
});
test('væggene holder bilen på banen', () => {
  const t = buildTrack(TRACKS[0]);
  const sim = new RaceSim(t, 1);
  for (let i = 0; i < TICK_HZ * 15; i++) {
    sim.step(IN.THROTTLE | IN.LEFT);
    assert.ok(Math.abs(sim.car.q.lat) <= sim.car.q.w - PHYSICS.carHalfWidth + 0.05);
  }
});
test('drift: håndbremse giver sidelæns glid', () => {
  const t = buildTrack(TRACKS[0]);
  const car = new CarSim(t, 1);
  for (let i = 0; i < 240; i++) car.step(IN.THROTTLE);
  let maxSlip = 0;
  for (let i = 0; i < 60; i++) {
    car.step(IN.THROTTLE | IN.LEFT | IN.HANDBRAKE);
    maxSlip = Math.max(maxSlip, Math.abs(car.slip));
  }
  assert.ok(car.drift, 'driftet ikke');
  assert.ok(maxSlip > 0.15, 'for lidt glid: ' + maxSlip);
});

console.log('ens biler');
test('PHYSICS er frosset', () => {
  assert.ok(Object.isFrozen(PHYSICS));
  assert.throws(() => { 'use strict'; PHYSICS.topSpeed = 999; });
});
test('bilkataloget indeholder ingen ydeevne-værdier', () => {
  const forbidden = /speed|accel|brake|grip|mass|weight|power|torque|handling|steer|drift|drag|traction|physics|turn|boost|hp|kw/i;
  const scan = (obj, path) => {
    for (const [k, v] of Object.entries(obj)) {
      assert.ok(!forbidden.test(k), `ulovligt felt ${path}.${k}`);
      if (v && typeof v === 'object') scan(v, path + '.' + k);
    }
  };
  for (const c of CARS) scan(c, c.id);
  for (const list of [PAINTS, RIMS, DECALS, AVATARS]) for (const x of list) scan(x, x.id);
});
test('simulationen tager ikke imod bil-id', () => {
  // CarSim(track, steerSens) og RaceSim(track, steerSens) - ingen bilparameter.
  assert.equal(CarSim.length <= 2, true);
  assert.equal(RaceSim.length <= 2, true);
  const { track, inputs } = autopilotRun(TRACKS[0]);
  const times = CARS.map(() => simulateReplay(track, inputs, 1).timeMs);
  assert.equal(new Set(times).size, 1);
});

console.log('progression');
test('levels', () => {
  assert.equal(levelInfo(0).level, 1);
  assert.equal(levelInfo(xpForLevel(3)).level, 3);
  assert.equal(levelInfo(xpForLevel(3) - 1).level, 2);
  assert.ok(levelInfo(xpForLevel(4) - 10).progress > 0.9);
});
test('applyRun: første gang, PB, medaljer, achievements', () => {
  let p = newProgress();
  const st = { driftDist: 10, maxAirMs: 0, wallHits: 2, respawns: 0, topSpeed: 30 };
  let r = applyRun(p, { trackId: 'grejs-ring', timeMs: 50000, stats: st, day: '2000-01-01' });
  assert.ok(r.isPB && r.firstTime);
  assert.ok(r.newAchievements.includes('first_finish'));
  assert.ok(r.xpGained >= 40 + 15 + 100 + 50);
  p = r.progress;
  r = applyRun(p, { trackId: 'grejs-ring', timeMs: 51000, stats: st, day: '2000-01-01' });
  assert.equal(r.isPB, false);
  assert.equal(r.progress.bests['grejs-ring'], 50000);
  r = applyRun(r.progress, { trackId: 'grejs-ring', timeMs: MEDALS['grejs-ring'].gold, stats: st, day: '2000-01-01' });
  assert.ok(r.isPB);
  assert.equal(r.medal, 'gold');
  assert.ok(r.breakdown.some((b) => /sølv/.test(b.label)) && r.breakdown.some((b) => /guld/.test(b.label)));
  assert.ok(r.newAchievements.includes('first_gold'));
  assert.equal(medalFor('grejs-ring', MEDALS['grejs-ring'].bronze + 1), null);
});
test('daglig udfordring giver kun XP én gang pr. dag', () => {
  const day = '2026-12-26';
  const tid = dailyTrackId(day);
  let r = applyRun(newProgress(), { trackId: tid, timeMs: 99999, stats: {}, day });
  assert.ok(r.daily);
  r = applyRun(r.progress, { trackId: tid, timeMs: 99999, stats: {}, day });
  assert.ok(!r.daily);
});
test('oplåsning af biler er kun kosmetisk og følger kravene', () => {
  const p = newProgress();
  assert.ok(isCarUnlocked(CARS[0], p));
  assert.ok(!isCarUnlocked(CARS.find((c) => c.id === 'gt'), p));
  p.xp = xpForLevel(3);
  assert.ok(isCarUnlocked(CARS.find((c) => c.id === 'gt'), p));
  p.medals.hoppebakken = 'gold';
  assert.ok(isCarUnlocked(CARS.find((c) => c.id === 'monster'), p));
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, ACHIEVEMENTS.length);
});
test('sanitizeCosmetics afviser låste og ukendte værdier', () => {
  assert.deepEqual(sanitizeCosmetics({ paint: 'chrome', rim: 'nope', decal: 'stripes', accent: 'red' }, 2),
    { paint: 'factory', accent: 'red', rim: 'steel', decal: 'stripes' });
  assert.equal(sanitizeCosmetics({ paint: 'chrome' }, 20).paint, 'chrome');
});

console.log(`\n${passed} ok, ${failed} fejl`);
process.exit(failed ? 1 : 0);
