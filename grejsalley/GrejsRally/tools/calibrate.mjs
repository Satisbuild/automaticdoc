/* =====================================================================
   GREJSRALLY - tools/calibrate.mjs
   Kør efter ændringer i fysik eller baner (og efter at SIM_VERSION er
   hævet):  node tools/calibrate.mjs
   Beregner autopilotens tider og skriver dem ind som GOLDEN i
   tests/run-tests.js og som medaljetider (MEDALS) i js/core/tracks.js.
   Guld = autopilot * 0.99, sølv * 1.08, bronze * 1.22 (afrundet til 100 ms).
   ===================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTrack } from '../js/core/track.js';
import { TRACKS } from '../js/core/tracks.js';
import { RaceSim, autopilotInput } from '../js/core/race.js';
import { TICK_HZ } from '../js/core/physics.js';
import { SIM_VERSION } from '../js/core/version.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const times = {};
for (const def of TRACKS) {
  const sim = new RaceSim(buildTrack(def), 1);
  while (!sim.finished && sim.tick < TICK_HZ * 300) sim.step(autopilotInput(sim, 1));
  if (!sim.finished || sim.stats.respawns) throw new Error(def.id + ': autopiloten gennemfører ikke');
  times[def.id] = sim.finishMs;
}
const key = (id) => (/^[a-z]+$/.test(id) ? id : `'${id}'`);
const r100 = (v) => Math.round(v / 100) * 100;

const testFile = path.join(root, 'tests/run-tests.js');
let t = fs.readFileSync(testFile, 'utf8');
t = t.replace(/const GOLDEN = \{[\s\S]*?\};/, 'const GOLDEN = {\n' + TRACKS.map((d) => `  ${key(d.id)}: ${times[d.id]},`).join('\n') + '\n};');
t = t.replace(/const GOLDEN_SIM_VERSION = \d+;/, `const GOLDEN_SIM_VERSION = ${SIM_VERSION};`);
fs.writeFileSync(testFile, t);

const trackFile = path.join(root, 'js/core/tracks.js');
let s = fs.readFileSync(trackFile, 'utf8');
s = s.replace(/export const MEDALS = \{[\s\S]*?\n\};/, 'export const MEDALS = {\n' + TRACKS.map((d) => {
  const a = times[d.id];
  return `  ${key(d.id)}: { gold: ${r100(a * 0.99)}, silver: ${r100(a * 1.08)}, bronze: ${r100(a * 1.22)} },`;
}).join('\n') + '\n};');
fs.writeFileSync(trackFile, s);
console.log(times);
