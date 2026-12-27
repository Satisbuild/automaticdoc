/* =====================================================================
   GREJSRALLY - core/race.js
   Et løb: bil + bane + checkpoints + mål + respawn + statistik.
   Samme kode afgør resultatet i browseren og på serveren.

   Tick 0 er det første skridt efter nedtællingen ("GO"). Tiden for et
   checkpoint interpoleres inden for det tick, hvor porten krydses, så
   tider får millisekund-opløsning uafhængigt af tick-raten.

   Checkpoints er porte på tværs af vejen, som skal passeres i rækkefølge
   og i kørselsretningen. Man må gerne køre ud i terrænet og tage
   smutveje imellem portene - men aldrig uden om en port.
   ===================================================================== */
import { CarSim, IN, TICK_HZ, PHYSICS } from './physics.js';
import { dsin, dcos, wrapAngle } from './dmath.js';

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
    this.oob = false; // sat i det tick, hvor bilen kom uden for banen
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
    this.oob = false;
    if (this.finished || this.tick >= MAX_RACE_TICKS) return;
    const car = this.car;
    if ((mask & IN.RESPAWN) && !(this.prevMask & IN.RESPAWN)) this.respawn();
    this.prevMask = mask;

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

    // Checkpoints: porten skal krydses forfra og inden for portens bredde.
    if (this.nextCp < this.track.gates.length) {
      const g = this.track.gates[this.nextCp];
      const s0 = (prevX - g.x) * g.tx + (prevZ - g.z) * g.tz;
      const s1 = (car.x - g.x) * g.tx + (car.z - g.z) * g.tz;
      if (s0 < 0 && s1 >= 0 && !this.respawned) {
        const frac = -s0 / (s1 - s0);
        const px = prevX + (car.x - prevX) * frac, pz = prevZ + (car.z - prevZ) * frac;
        const lat = (px - g.x) * -g.tz + (pz - g.z) * g.tx;
        if (lat <= g.hw && lat >= -g.hw) {
          const ft = this.tick + frac;
          this.splitTicks.push(ft);
          this.splits.push(Math.round((ft * 1000) / TICK_HZ));
          this.cpPassed = this.nextCp;
          this.lastCpIndex = g.i;
          this.nextCp++;
          if (this.nextCp === this.track.gates.length) {
            this.finished = true;
            this.finishMs = this.splits[this.splits.length - 1];
          }
        }
      }
    }

    if (!this.finished) {
      // Faldet i en kløft / et hul -> tilbage til sidste checkpoint.
      if (!car.ground && car.q.hole && car.y < car.q.refY - FALL_DEPTH) this.respawn();
      // Kørt for langt ud i landskabet -> tilbage til sidste checkpoint.
      else if (car.q.oob) { this.oob = true; this.respawn(); }
    }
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
export function autopilotInput(sim, skill = 1, path = null) {
  const car = sim.car;
  const P = path || sim.track;
  let idx = car.idx;
  if (path) {
    // Fremdrift langs en sammensat rute (fx med smutvej): lokal søgning.
    const i0 = sim.apIdx || 0;
    let bd = Infinity;
    idx = i0;
    for (let i = Math.max(0, i0 - 3); i <= Math.min(P.n - 1, i0 + 14); i++) {
      const ex = P.x[i] - car.x, ez = P.z[i] - car.z;
      const d = ex * ex + ez * ez;
      if (d < bd) { bd = d; idx = i; }
    }
    sim.apIdx = idx;
  }
  const sp = car.speed;
  const look = Math.min(P.n - 1, idx + 3 + Math.floor(sp * 0.22));
  // Mål: et punkt foran bilen.
  const dx = P.x[look] - car.x, dz = P.z[look] - car.z;
  const hx = dsin(car.yaw), hz = dcos(car.yaw);
  const rightX = -hz, rightZ = hx;
  const side = dx * rightX + dz * rightZ; // >0 = målet ligger til højre
  const ahead = dx * hx + dz * hz;

  // Største krumning de næste ~N meter bestemmer målfarten.
  let maxCurv = 0;
  const horizon = Math.min(P.n - 1, idx + 6 + Math.floor(sp * 0.9));
  let gapAhead = false;
  for (let i = idx; i <= horizon; i++) {
    const c = Math.abs(P.curv[i]);
    if (c > maxCurv) maxCurv = c;
    if (P.gap && P.gap[i]) gapAhead = true;
  }
  const grip = 0.82 * PHYSICS.gripLat * car.q.grip;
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

/**
 * Sammensat rute: hovedvejen frem til smutvej k, smutvejen, og resten af
 * hovedvejen. Bruges af testene til at bevise, at smutvejene kan køres
 * og giver gyldige tider (og af autopiloten i menuen).
 */
export function branchRoute(track, k) {
  const b = track.branches[k];
  const xs = [], zs = [];
  for (let i = 0; i <= b.from; i++) { xs.push(track.x[i]); zs.push(track.z[i]); }
  for (let i = 1; i < b.n - 1; i++) { xs.push(b.x[i]); zs.push(b.z[i]); }
  for (let i = b.to; i < track.n; i++) { xs.push(track.x[i]); zs.push(track.z[i]); }
  const n = xs.length;
  const curv = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) {
    const a1 = Math.atan2(xs[i] - xs[i - 1], zs[i] - zs[i - 1]);
    const a2 = Math.atan2(xs[i + 1] - xs[i], zs[i + 1] - zs[i]);
    const l = Math.hypot(xs[i + 1] - xs[i - 1], zs[i + 1] - zs[i - 1]) / 2 || 1;
    curv[i] = wrapAngle(a2 - a1) / l;
  }
  // Udglat krumningen lidt (resampling-støj).
  const sm = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0, c = 0;
    for (let k2 = -3; k2 <= 3; k2++) { const j = i + k2; if (j >= 0 && j < n) { s += curv[j]; c++; } }
    sm[i] = s / c;
  }
  return { n, x: Float64Array.from(xs), z: Float64Array.from(zs), curv: sm, gap: null };
}
