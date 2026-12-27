/* =====================================================================
   GREJSRALLY - tests/run-tests.js
   Kør: node tests/run-tests.js   (eller npm test i GrejsRally-mappen)
   Tester den delte kerne (fysik, baner, replays, progression).
   ===================================================================== */
import assert from 'node:assert/strict';
import { dsin, dcos, datan2, wrapAngle } from '../js/core/dmath.js';
import { buildTrack, prepareTrack, queryTrack, makeQuery, SURFACES, SURFACE_BY_KEY, OFFROAD } from '../js/core/track.js';
import { KIND, CAR_RADIUS } from '../js/core/scenery.js';
import { TRACKS, MEDALS, medalFor } from '../js/core/tracks.js';
import { PHYSICS, CarSim, IN, TICK_HZ } from '../js/core/physics.js';
import { RaceSim, simulateReplay, autopilotInput, branchRoute } from '../js/core/race.js';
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
  'grejs-ring': 32021,
  grusgraven: 35464,
  skovstien: 33398,
  bjergpasset: 44116,
  snedriven: 38241,
  hoppebakken: 35555,
  kanten: 36324,
};
const GOLDEN_SIM_VERSION = 2;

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
  const t = prepareTrack(buildTrack(TRACKS[0]));
  const q = makeQuery();
  const i = t.startIndex + 10;
  // højre = (-tz, tx)
  queryTrack(t, t.x[i] - t.tz[i] * 3, t.z[i] + t.tx[i] * 3, q);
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
  // Kør for langsomt (ca. 30 km/t) ud over den første rampe.
  for (let i = 0; i < TICK_HZ * 40 && sim.stats.respawns === 0; i++) sim.step(sim.car.speed < 8.5 ? IN.THROTTLE : 0);
  assert.equal(sim.stats.respawns, 1);
});
/* Hjælper: sæt bilen på underlaget (efter at testen har flyttet den). */
function placeOnGround(t, car) {
  const q = makeQuery();
  queryTrack(t, car.x, car.z, q);
  car.y = q.y; car.vy = 0; car.ground = true;
}

/* Hjælper: bil på et lige stykke, flyttet `lat` meter til siden, med fart `v` fremad. */
function carAt(t, lat, v) {
  const car = new CarSim(t, 1);
  // Find et langt lige stykke midt på banen.
  let i = t.startIndex + 20;
  for (let k = t.startIndex + 20; k < t.finishIndex - 30; k++) {
    let ok = true;
    for (let j = k - 15; j <= k + 30; j++) if (t.curv[j] !== 0 || t.gap[j]) { ok = false; break; }
    if (ok) { i = k; break; }
  }
  car.reset(i);
  car.x += -t.tz[i] * lat;
  car.z += t.tx[i] * lat;
  car.vx = t.tx[i] * v;
  car.vz = t.tz[i] * v;
  placeOnGround(t, car);
  car.step(0);
  return car;
}

test('ingen vægge: bilen kan køre ud over vejkanten og ud på græsset', () => {
  const t = buildTrack(TRACKS[0]);
  const sim = new RaceSim(t, 1);
  let maxEdge = -99, offRoadSpeed = 0;
  for (let i = 0; i < TICK_HZ * 6; i++) {
    sim.step(i < 120 ? IN.THROTTLE : IN.THROTTLE | IN.LEFT);
    maxEdge = Math.max(maxEdge, sim.car.q.edge);
    if (sim.car.q.edge > 4) offRoadSpeed = Math.max(offRoadSpeed, sim.car.speed);
  }
  assert.ok(maxEdge > 8, 'bilen kom ikke ud over kanten: ' + maxEdge);
  assert.ok(offRoadSpeed > 10, 'bilen blev stoppet ved kanten');
});
test('græs: bilen mister fart gradvist - ikke et brat stop', () => {
  const t = prepareTrack(buildTrack(TRACKS[0]));
  const clearAhead = (c) => t.terrain.scenery.list.every((o) => {
    const ex = o.x - c.x, ez = o.z - c.z;
    const along = ex * Math.sin(c.yaw) + ez * Math.cos(c.yaw);
    const side = Math.abs(ex * Math.cos(c.yaw) - ez * Math.sin(c.yaw));
    return along < -2 || along > 70 || side > o.br + 3;
  });
  let lat = 0;
  for (const L of [16, -16, 19, -19, 22, -22, 25, -25, 28, -28]) {
    const c = carAt(t, L, 0);
    if (c.q.surf === SURFACE_BY_KEY.grass && !c.q.oob && clearAhead(c)) { lat = L; break; }
  }
  assert.ok(lat !== 0, 'fandt ikke fri græsflade ved siden af vejen');
  const car = carAt(t, lat, 45);
  const road = carAt(t, 0, 45);
  const sp = [];
  for (let i = 0; i < TICK_HZ * 1.5; i++) { car.step(IN.THROTTLE); road.step(IN.THROTTLE); sp.push(car.speed); }
  assert.ok(sp[Math.round(TICK_HZ * 0.25)] > 38, 'for brat opbremsning: ' + sp[Math.round(TICK_HZ * 0.25)]);
  assert.ok(sp[sp.length - 1] < 34, 'bilen bliver ikke langsommere på græs: ' + sp[sp.length - 1]);
  for (let i = 1; i < sp.length; i++) assert.ok(sp[i - 1] - sp[i] < 0.35, 'pludseligt fartfald ved tick ' + i);
  assert.ok(road.speed > 44, 'samme bil på asfalt holder farten: ' + road.speed);
  // Man kan altid køre tilbage på vejen: også på græs accelererer bilen fra stilstand.
  const slow = carAt(t, lat, 0);
  for (let i = 0; i < TICK_HZ * 2; i++) slow.step(IN.THROTTLE);
  assert.ok(slow.speed > 12, 'bilen kan ikke komme op i fart på græs');
});
test('underlaget blandes glidende fra vej til rabat til terræn', () => {
  const t = prepareTrack(buildTrack(TRACKS[0]));
  const q = makeQuery();
  const i = t.startIndex + 30;
  let prev = null;
  for (let lat = 0; lat < t.w[i] + 12; lat += 0.05) {
    queryTrack(t, t.x[i] - t.tz[i] * lat, t.z[i] + t.tx[i] * lat, q);
    if (prev) {
      assert.ok(Math.abs(q.grip - prev.grip) < 0.02, 'greb springer ved ' + lat.toFixed(2));
      assert.ok(Math.abs(q.slow - prev.slow) < 0.02, 'modstand springer ved ' + lat.toFixed(2));
      assert.ok(Math.abs(q.y - prev.y) < 0.12, 'højden springer ved ' + lat.toFixed(2));
    }
    prev = { grip: q.grip, slow: q.slow, y: q.y };
  }
});
test('alle underlag har fælles værdier (ingen bil-specifikke)', () => {
  for (const s of SURFACES) {
    assert.ok(Object.isFrozen(s));
    for (const k of ['grip', 'traction', 'drag', 'slow']) assert.equal(typeof s[k], 'number');
  }
  assert.ok(SURFACES[SURFACE_BY_KEY.grass].slow > SURFACES[SURFACE_BY_KEY.gravel].slow);
  assert.ok(SURFACES[SURFACE_BY_KEY.gravel].grip < SURFACES[SURFACE_BY_KEY.asphalt].grip);
  assert.ok(SURFACES[SURFACE_BY_KEY.mud].slow > SURFACES[SURFACE_BY_KEY.grass].slow);
});
test('for langt ude i landskabet -> respawn ved sidste checkpoint', () => {
  const t = prepareTrack(buildTrack(TRACKS[0]));
  const sim = new RaceSim(t, 1);
  for (let i = 0; i < 60; i++) sim.step(IN.THROTTLE);
  const c = sim.car, i = c.idx;
  c.x = t.x[i] - t.tz[i] * (t.w[i] + OFFROAD.outOfBounds + 6);
  c.z = t.z[i] + t.tx[i] * (t.w[i] + OFFROAD.outOfBounds + 6);
  sim.step(0);
  assert.equal(sim.stats.respawns, 1);
  assert.ok(Math.abs(sim.car.x - t.x[t.startIndex]) < 1);
});
test('forhindringer: bilen kan ikke køre igennem træer, sten og huse', () => {
  for (const def of TRACKS) {
    const t = prepareTrack(buildTrack(def));
    const list = t.terrain.scenery.list;
    assert.ok(list.length > 20, def.id + ': for få forhindringer');
    const pick = [list.find((o) => o.k === KIND.TREE), list.find((o) => o.k === KIND.ROCK), list.find((o) => o.k === KIND.HOUSE)].filter(Boolean);
    for (const o of pick) {
      const car = new CarSim(t, 1);
      car.x = o.x - (o.br + 8); car.z = o.z;
      placeOnGround(t, car);
      car.vx = 25; car.vz = 0; car.yaw = Math.PI / 2;
      let hit = 0;
      for (let k = 0; k < TICK_HZ; k++) {
        car.step(0);
        hit = Math.max(hit, car.impact);
        if (o.r != null) assert.ok(Math.hypot(car.x - o.x, car.z - o.z) >= o.r + CAR_RADIUS - 0.05, def.id + ': kørte ind i forhindring');
      }
      assert.ok(hit > 5, def.id + ': ingen kollision med ' + o.k);
      assert.ok(car.x < o.x, def.id + ': kørte igennem ' + o.k);
    }
  }
});
test('ingen forhindringer på vejen, smutvejene eller ved portene', () => {
  for (const def of TRACKS) {
    const t = prepareTrack(buildTrack(def));
    const q = makeQuery();
    for (const o of t.terrain.scenery.list) {
      queryTrack(t, o.x, o.z, q);
      assert.ok(q.edge > o.br + 1, `${def.id}: forhindring for tæt på vejen`);
      assert.ok(q.branchEdge > o.br + 1, `${def.id}: forhindring på en smutvej`);
    }
  }
});
test('porte: kørsel uden om en port tæller ikke', () => {
  const t = prepareTrack(buildTrack(TRACKS[0]));
  const g = t.gates[0];
  const sim = new RaceSim(t, 1);
  const c = sim.car;
  const off = g.hw + 4;
  c.reset(g.i - 10);
  c.x = t.x[g.i - 10] - g.tz * off; c.z = t.z[g.i - 10] + g.tx * off;
  c.vx = g.tx * 30; c.vz = g.tz * 30; c.yaw = Math.atan2(g.tx, g.tz);
  for (let k = 0; k < TICK_HZ * 2; k++) sim.step(IN.THROTTLE);
  assert.equal(sim.nextCp, 0, 'porten blev talt med, selvom bilen kørte udenom');
});
test('en smutvej, der springer en port over, afvises', () => {
  const def = { ...TRACKS[0], branches: [{ from: [0, 0.2], to: [5, 0.5], surface: 'gravel' }] };
  assert.throws(() => buildTrack(def), /checkpoint/);
});
for (const def of TRACKS) {
  test(`${def.id}: alle smutveje kan køres og giver gyldige tider`, () => {
    const t = prepareTrack(buildTrack(def));
    assert.ok(t.branches.length >= 1, 'banen har ingen smutvej');
    const q = makeQuery();
    t.branches.forEach((b, k) => {
      for (let i = 0; i < b.n; i++) {
        queryTrack(t, b.x[i], b.z[i], q);
        assert.ok(!q.oob && !q.hole, `${b.name}: uden for banen ved ${i}`);
      }
      const sim = new RaceSim(t, 1);
      const path = branchRoute(t, k);
      const inputs = [];
      let onBranch = 0;
      while (!sim.finished && sim.tick < TICK_HZ * 300) {
        const m = autopilotInput(sim, 1, path);
        inputs.push(m);
        sim.step(m);
        if (sim.car.q.branch === k && sim.car.q.branchEdge < 0 && !sim.car.q.onRoad) onBranch++;
      }
      assert.ok(sim.finished, `${b.name}: ikke gennemført`);
      assert.equal(sim.stats.respawns, 0, `${b.name}: respawn`);
      assert.ok(onBranch > TICK_HZ, `${b.name}: kørte ikke på smutvejen`);
      // Tiden genberegnes præcis som på serveren.
      assert.equal(simulateReplay(buildTrack(def), Uint8Array.from(inputs), 1).timeMs, sim.finishMs);
    });
  });
}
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
