/* =====================================================================
   GREJSRALLY - core/physics.js
   ÉN fælles fysikprofil for ALLE biler.

   Bilerne i garagen er kun forskellige i udseende. Der findes ingen
   per-bil fysikværdier nogen steder i koden: CarSim tager ikke imod en
   bil-id, og PHYSICS er frosset. Testene (tests/run-tests.js) og serveren
   kontrollerer, at en replay giver nøjagtig samme tid uanset valgt bil.

   Simulationen kører med fast tidsskridt (TICK_HZ) og er deterministisk,
   så serveren kan genberegne et løb ud fra de optagede input.
   ===================================================================== */
import { dsin, dcos, clamp, sign, wrapAngle } from './dmath.js';
import { SURFACES, makeQuery, queryTrack } from './track.js';

export const TICK_HZ = 120;
export const DT = 1 / TICK_HZ;

/* Input-bits (én byte pr. tick i replays). */
export const IN = Object.freeze({
  THROTTLE: 1,
  BRAKE: 2,
  LEFT: 4,
  RIGHT: 8,
  HANDBRAKE: 16,
  RESPAWN: 32, // genstart fra sidste checkpoint (tiden løber videre)
});
export const INPUT_MASK = 63;

/** Den fælles fysikprofil. Ændres en værdi, skal SIM_VERSION i version.js hæves. */
export const PHYSICS = Object.freeze({
  gravity: 24, // m/s² - lidt mere end virkeligheden giver snappy hop
  topSpeed: 52, // m/s (~187 km/t)
  engineAccel: 19, // m/s² ved stilstand
  reverseTop: 14,
  reverseAccel: 11,
  brakeDecel: 34,
  handbrakeDecel: 5,
  coastDrag: 1.6, // motorbremse uden gas
  rollingDrag: 0.5,
  airDrag: 0.0009, // * v²
  overspeedDrag: 0.04, // * (v - topSpeed)², kun ned ad bakke

  wheelbase: 2.6,
  steerLow: 0.6, // maks. hjulvinkel (rad) ved lav fart
  steerHigh: 0.15, // maks. hjulvinkel ved steerFadeSpeed
  steerFadeSpeed: 46,
  steerRate: 6.5, // hvor hurtigt rattet drejes (pr. sekund)
  steerReturn: 10, // hvor hurtigt rattet retter op
  maxYawRate: 3.0, // rad/s

  gripLat: 34, // maks. sideværts acceleration (m/s²) på asfalt
  yawResponse: 13,
  // Drift / håndbremse
  handbrakeGrip: 0.3,
  driftGrip: 0.52,
  driftYawBoost: 1.45,
  driftYawResponse: 6,
  driftKick: 0.9, // ekstra rotation når håndbremsen trækkes
  driftRetain: 0.62, // andel af tabt sidefart, der bliver til fremadfart
  driftExitSlip: 0.1, // slipvinkel (tan), hvor driften slutter
  driftMinSpeed: 9,

  airSteer: 1.2, // lidt kontrol i luften
  airYawDamp: 2.0,
  launchEps: 0.04, // m - hvor meget vejen skal falde væk, før bilen letter
  hardLanding: 13, // m/s lodret fart, hvor en landing koster fart

  carHalfWidth: 1.0,
  wallRestitution: 0.18,
  wallFriction: 0.22,
});

/** Simulerer én bil på én bane. Har bevidst ingen bil-id/udseende-parametre. */
export class CarSim {
  constructor(track, steerSens = 1) {
    this.track = track;
    this.sens = clamp(steerSens, 0.5, 1.5);
    this.q = makeQuery();
    this.reset(track.startIndex);
  }

  /** Placerer bilen stillestående på midterlinjen ved sample i. */
  reset(i) {
    const t = this.track;
    this.x = t.x[i];
    this.z = t.z[i];
    this.y = t.y[i];
    this.yaw = t.yaw[i];
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.yawRate = 0;
    this.steer = 0;
    this.ground = true;
    this.drift = false;
    this.driftTicks = 0;
    this.idx = Math.max(0, Math.min(i, t.n - 2));
    this.airTicks = 0;
    this.impact = 0; // styrke af seneste vægkollision (m/s), til lyd/effekter
    this.landing = 0; // lodret fart ved seneste landing
    this.slip = 0;
    this.latAccel = 0;
    this.lonAccel = 0;
    this.vF = 0;
    queryTrack(t, this.x, this.z, this.idx, this.q);
    this.idx = this.q.idx;
    this.s = this.q.s;
    this.surf = this.q.surf;
  }

  get speed() {
    return Math.sqrt(this.vx * this.vx + this.vz * this.vz);
  }

  step(mask) {
    const P = PHYSICS;
    const dt = DT;
    const thr = (mask & IN.THROTTLE) !== 0;
    const brk = (mask & IN.BRAKE) !== 0;
    const hb = (mask & IN.HANDBRAKE) !== 0;
    const target = ((mask & IN.LEFT) ? 1 : 0) - ((mask & IN.RIGHT) ? 1 : 0);

    // Rat: drejes med fast hastighed mod målet (tastatur er digitalt).
    const turningIn = target !== 0 && (this.steer === 0 || sign(target) === sign(this.steer));
    const rate = (turningIn ? P.steerRate * this.sens : P.steerReturn) * dt;
    if (this.steer < target) this.steer = Math.min(target, this.steer + rate);
    else if (this.steer > target) this.steer = Math.max(target, this.steer - rate);

    const fx = dsin(this.yaw), fz = dcos(this.yaw);
    const rx = -fz, rz = fx;
    let vF = this.vx * fx + this.vz * fz;
    let vR = this.vx * rx + this.vz * rz;
    const q = this.q;
    this.impact = 0;
    this.landing = 0;

    if (this.ground) {
      const S = SURFACES[this.surf];
      const mu = S.grip;
      // Vejens hældning projiceret på bilens akser (gravitation ned ad bakke).
      const ttx = q.tx, ttz = q.tz, trx = -q.tz, trz = q.tx;
      const gradF = q.slope * (fx * ttx + fz * ttz) + q.bank * (fx * trx + fz * trz);
      const gradR = q.slope * (rx * ttx + rz * ttz) + q.bank * (rx * trx + rz * trz);

      // ---- Langs bilen ----
      let drive = 0; // motor (kan skifte fortegn)
      let resist = 0; // modstand (bremser mod 0, krydser aldrig 0)
      if (thr) {
        if (vF >= -0.5) {
          const r = vF / P.topSpeed;
          drive += P.engineAccel * S.traction * Math.max(0, 1 - r * r);
        } else resist += P.brakeDecel * mu;
      }
      if (brk) {
        if (vF > 0.5) resist += P.brakeDecel * (0.55 + 0.45 * mu);
        else if (!thr) {
          const r = -vF / P.reverseTop;
          drive -= P.reverseAccel * S.traction * Math.max(0, 1 - r * r);
        }
      }
      if (hb) resist += P.handbrakeDecel;
      if (!thr && !brk) resist += P.coastDrag;
      resist += P.rollingDrag * S.drag + P.airDrag * vF * vF;
      const sp = Math.abs(vF);
      if (sp > P.topSpeed) resist += P.overspeedDrag * (sp - P.topSpeed) * (sp - P.topSpeed);

      const vBefore = vF;
      vF += (drive - P.gravity * gradF) * dt;
      const dr = resist * dt;
      if (Math.abs(vF) <= dr) vF = 0;
      else vF -= sign(vF) * dr;
      this.lonAccel = (vF - vBefore) / dt;

      // ---- Styring og rotation ----
      const steerMax = P.steerLow + (P.steerHigh - P.steerLow) * clamp(sp / P.steerFadeSpeed, 0, 1);
      const wheel = this.steer * steerMax;
      let targetYaw = (wheel * vF) / P.wheelbase;

      if (hb && sp > P.driftMinSpeed && !this.drift) {
        this.drift = true;
        this.driftTicks = 0;
      }
      const slip = vR / Math.max(sp, 1);
      this.slip = slip;
      if (this.drift) {
        this.driftTicks++;
        targetYaw = targetYaw * P.driftYawBoost + (hb ? this.steer * P.driftKick * sign(vF) : 0);
        if ((!hb && this.driftTicks > 18 && Math.abs(slip) < P.driftExitSlip) || sp < P.driftMinSpeed * 0.6) this.drift = false;
      }
      targetYaw = clamp(targetYaw, -P.maxYawRate, P.maxYawRate);
      const k = (this.drift ? P.driftYawResponse : P.yawResponse) * (0.5 + 0.5 * mu);
      this.yawRate += (targetYaw - this.yawRate) * clamp(k * dt, 0, 1);

      // ---- Sidegreb ----
      const gripMul = hb ? P.handbrakeGrip : this.drift ? P.driftGrip : 1;
      const gripMax = P.gripLat * mu * gripMul;
      const speedBefore = Math.sqrt(vF * vF + vR * vR);
      const dv = Math.min(Math.abs(vR), gripMax * dt);
      vR -= sign(vR) * dv;
      this.latAccel = (sign(vR) * -dv) / dt;
      if (this.drift && vF > 0) {
        // Under drift omsættes en del af sidefarten til fremadfart, så en
        // god drift ikke slår farten ihjel. Farten kan aldrig stige herved.
        vF += dv * P.driftRetain;
        const sNow = Math.sqrt(vF * vF + vR * vR);
        if (sNow > speedBefore && sNow > 0) {
          const f = speedBefore / sNow;
          vF *= f; vR *= f;
        }
      }
      vR -= P.gravity * gradR * dt; // banking hjælper i svingene

      this.vx = fx * vF + rx * vR;
      this.vz = fz * vF + rz * vR;
      this.yaw = wrapAngle(this.yaw + this.yawRate * dt);
    } else {
      // ---- I luften ----
      this.yawRate += (this.steer * P.airSteer - this.yawRate) * clamp(P.airYawDamp * dt, 0, 1);
      this.yaw = wrapAngle(this.yaw + this.yawRate * dt);
      const sp = Math.sqrt(this.vx * this.vx + this.vz * this.vz);
      const d = 1 - P.airDrag * sp * dt;
      this.vx *= d; this.vz *= d;
      this.lonAccel = 0; this.latAccel = 0;
      this.slip = 0;
    }
    this.vF = vF;

    // ---- Position ----
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    queryTrack(this.track, this.x, this.z, this.idx, q);
    const groundY = q.gap ? -1e9 : q.y;

    if (this.ground) {
      const yBall = this.y + this.vy * dt - 0.5 * P.gravity * dt * dt;
      if (groundY < yBall - P.launchEps) {
        this.ground = false;
        this.airTicks = 0;
        this.drift = false;
        this.y = yBall;
        this.vy -= P.gravity * dt;
      } else {
        this.vy = (groundY - this.y) / dt;
        if (this.vy > 30) this.vy = 30;
        this.y = groundY;
      }
    } else {
      this.airTicks++;
      this.vy -= P.gravity * dt;
      this.y += this.vy * dt;
      if (this.y <= groundY) {
        const impactV = -this.vy;
        this.landing = impactV;
        this.y = groundY;
        this.vy = 0;
        this.ground = true;
        if (impactV > P.hardLanding) {
          const loss = Math.min(0.3, (impactV - P.hardLanding) * 0.012);
          this.vx *= 1 - loss; this.vz *= 1 - loss;
        }
      }
    }

    // ---- Banegrænser (vægge langs hele banen) ----
    const limit = q.w - P.carHalfWidth;
    if (q.lat > limit || q.lat < -limit) {
      const side = q.lat > 0 ? 1 : -1;
      const pen = (q.lat > 0 ? q.lat : -q.lat) - limit;
      const nx = -q.tz * side, nz = q.tx * side; // udad
      this.x -= nx * pen;
      this.z -= nz * pen;
      const vn = this.vx * nx + this.vz * nz;
      if (vn > 0) {
        this.vx -= (1 + P.wallRestitution) * vn * nx;
        this.vz -= (1 + P.wallRestitution) * vn * nz;
        const keep = 1 - P.wallFriction * clamp(vn / 12, 0, 1);
        this.vx *= keep; this.vz *= keep;
        this.yawRate *= 0.5;
        this.impact = vn;
        if (vn > 6) this.drift = false;
      }
      queryTrack(this.track, this.x, this.z, q.idx, q);
    }

    this.idx = q.idx;
    this.s = q.s;
    this.surf = q.surf;
  }
}
