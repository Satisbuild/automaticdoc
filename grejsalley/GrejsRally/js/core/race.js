/* =====================================================================
   GREJSRALLY - core/race.js
   Et løb: bil + bane + checkpoints + mål + respawn + statistik.
   Samme kode afgør resultatet i browseren og på serveren.

   Tick 0 er det første skridt efter nedtællingen ("GO"). Tiden for et
   checkpoint interpoleres inden for det tick, hvor linjen krydses, så
   tider får millisekund-opløsning uafhængigt af tick-raten.
   ===================================================================== */
import { CarSim, IN, TICK_HZ, PHYSICS } from './physics.js';
import { dsin, dcos } from './dmath.js';
import { SURFACES } from './track.js';

export const MAX_RACE_TICKS = TICK_HZ * 60 * 15; // et løb må højst vare 15 min
const FALL_DEPTH = 14; // meter under vejen -> automatisk respawn

export class RaceSim {
  constructor(track, steerSens = 1) {
    this.track = track;
    this.car = new CarSim(track, steerSens);
    this.tick = 0;
    this.nextCp = 0;
    this.lastCpIndex = track.startIndex; // hvor man respawner
    this.splits = []; // ms for hvert checkpoint (sidste = måltid)
    this.splitTicks = []; // fraktionelle ticks
    this.finished = false;
    this.finishMs = 0;
    this.prevMask = 0;
    this.respawned = false; // sat i det tick, hvor en respawn skete
    this.cpPassed = -1; // sat til cp-indeks i det tick, hvor et checkpoint passeres
    this.stats = { driftDist: 0, maxAir: 0, wallHits: 0, respawns: 0, topSpeed: 0 };
  }

  get checkpointCount() {
    return this.track.checkpoints.length - 1; // uden mål
  }

  respawn() {
    this.car.reset(this.lastCpIndex);
    this.stats.respawns++;
    this.respawned = true;
  }

  /** Ét tick med input-masken `mask`. */
  step(mask) {
    this.respawned = false;
    this.cpPassed = -1;
    if (this.finished || this.tick >= MAX_RACE_TICKS) return;
    const car = this.car;
    if ((mask & IN.RESPAWN) && !(this.prevMask & IN.RESPAWN)) this.respawn();
    this.prevMask = mask;

    const prevS = car.s;
    const prevX = car.x, prevZ = car.z;
    const wasAir = car.ground ? 0 : car.airTicks;
    car.step(mask);

    // Statistik (bruges til achievements - genberegnes på serveren)
    const st = this.stats;
    const sp = car.speed;
    if (sp > st.topSpeed) st.topSpeed = sp;
    if (car.drift && car.ground) {
      const dx = car.x - prevX, dz = car.z - prevZ;
      st.driftDist += Math.sqrt(dx * dx + dz * dz);
    }
    if (car.ground && wasAir > st.maxAir) st.maxAir = wasAir;
    if (car.impact > 4) st.wallHits++;

    // Checkpoints skal passeres i rækkefølge - s er distancen langs banen.
    const cpS = this.track.cpS;
    const s = car.s;
    if (this.nextCp < cpS.length && prevS < cpS[this.nextCp] && s >= cpS[this.nextCp] && s - prevS < 20) {
      const frac = (cpS[this.nextCp] - prevS) / (s - prevS);
      const ft = this.tick + frac;
      this.splitTicks.push(ft);
      this.splits.push(Math.round((ft * 1000) / TICK_HZ));
      this.cpPassed = this.nextCp;
      this.lastCpIndex = this.track.checkpoints[this.nextCp];
      this.nextCp++;
      if (this.nextCp === cpS.length) {
        this.finished = true;
        this.finishMs = this.splits[this.splits.length - 1];
      }
    }

    if (!car.ground && car.y < car.q.refY - FALL_DEPTH) this.respawn();
    this.tick++;
  }

  /** Aktuel løbstid i ms (til HUD). */
  get timeMs() {
    return this.finished ? this.finishMs : Math.round((this.tick * 1000) / TICK_HZ);
  }
}

/**
 * Kører en hel replay og returnerer resultatet. Bruges af serveren til
 * at validere indsendte tider og af klienten til ghosts.
 * `onTick(sim)` kaldes efter hvert tick (valgfri).
 */
export function simulateReplay(track, inputs, steerSens = 1, onTick) {
  const sim = new RaceSim(track, steerSens);
  for (let i = 0; i < inputs.length && !sim.finished; i++) {
    sim.step(inputs[i]);
    if (onTick) onTick(sim);
  }
  return {
    finished: sim.finished,
    timeMs: sim.finished ? sim.finishMs : null,
    ticks: sim.tick,
    splits: sim.splits.slice(),
    stats: { ...sim.stats, maxAirMs: Math.round((sim.stats.maxAir * 1000) / TICK_HZ) },
    sim,
  };
}

/* ---------------------------------------------------------------------
   Autopilot: kører banen med almindelige (digitale) input. Bruges af
   testene til at bevise, at alle baner kan gennemføres, til at sætte
   medaljetider, og som "demo-kører" i hovedmenuen.
   --------------------------------------------------------------------- */
export function autopilotInput(sim, skill = 1) {
  const car = sim.car;
  const t = sim.track;
  const sp = car.speed;
  const look = Math.min(t.n - 1, car.idx + 3 + Math.floor(sp * 0.22));
  // Mål: et punkt foran bilen, lidt mod indersiden af svinget.
  const dx = t.x[look] - car.x, dz = t.z[look] - car.z;
  const hx = dsin(car.yaw), hz = dcos(car.yaw);
  const rightX = -hz, rightZ = hx;
  const side = dx * rightX + dz * rightZ; // >0 = målet ligger til højre
  const ahead = dx * hx + dz * hz;

  // Største krumning de næste ~N meter bestemmer målfarten.
  let maxCurv = 0;
  const horizon = Math.min(t.n - 1, car.idx + 6 + Math.floor(sp * 0.9));
  let gapAhead = false;
  for (let i = car.idx; i <= horizon; i++) {
    const c = Math.abs(t.curv[i]);
    if (c > maxCurv) maxCurv = c;
    if (t.gap[i]) gapAhead = true;
  }
  const grip = 0.82 * PHYSICS.gripLat * SURFACES[car.surf].grip;
  let vMax = maxCurv > 1e-4 ? Math.sqrt(grip / maxCurv) * skill : 99;
  if (gapAhead) vMax = 99; // fuld gas mod hop
  let mask = 0;
  if (sp < vMax) mask |= IN.THROTTLE;
  else if (sp > vMax + 3) mask |= IN.BRAKE;
  const deadband = 0.35 + ahead * 0.01;
  if (side > deadband) mask |= IN.RIGHT;
  else if (side < -deadband) mask |= IN.LEFT;
  return mask;
}
