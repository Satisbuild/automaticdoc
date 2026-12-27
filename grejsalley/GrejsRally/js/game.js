/* =====================================================================
   GREJSRALLY - game.js
   Et løb fra start til mål.

   Fysikken kører med fast tidsskridt (120 Hz) i den delte kerne. Hvert
   ticks input-maske optages; ved målstregen bliver de til en replay, som
   sendes til serveren og genberegnes dér. Grafikken interpolerer mellem
   de to seneste simulationstilstande, så bevægelsen er glat ved enhver
   skærmopdatering.
   ===================================================================== */
import * as THREE from 'three';
import { RaceSim, simulateReplay } from './core/race.js';
import { DT, TICK_HZ, IN } from './core/physics.js';
import { SURFACES } from './core/track.js';
import { decodeInputs, intToSens, makeReplay } from './core/replay.js';
import { getWorld, carVisual } from './world.js';
import { createCar } from './render/carModel.js';
import { CameraRig } from './render/cameraRig.js';
import { Particles, SkidMarks, Snowfall } from './render/effects.js';
import { getQuality, onResize, setDynamicScale, getDynamicScale } from './render/renderer.js';
import { inputMask, pollActions, clearInput } from './input.js';
import { sfx, startEngine, updateEngine, stopEngine, startMusic, stopMusic } from './audio.js';
import { createHud } from './ui/hud.js';
import { wantsTouch, createTouchControls } from './ui/touch.js';
import { account } from './account.js';

const COUNT_STEP = 0.7; // sekunder pr. tal i nedtællingen

const SMOKE = {
  asphalt: '#d9d9dc', gravel: '#c9b08a', dirt: '#8a6a4a', snow: '#f4f7fb', ice: '#e6f4fb',
  grass: '#9bb06a', mud: '#5e4834', sand: '#dcae7e', deepsnow: '#f4f7fb',
};
const SKID = {
  asphalt: '#0c0c0e', gravel: '#5e4a30', dirt: '#3a2a1a', snow: '#8d9aab', ice: '#9fb8c8',
  grass: '#3f5a26', mud: '#2e2014', sand: '#9a6a40', deepsnow: '#b9c6d6',
};

/** Simulerer en ghost-replay helt igennem og gemmer en frame pr. tick. */
function buildGhost(track, data) {
  if (!data || !data.replay) return null;
  try {
    const inputs = decodeInputs(data.replay.data);
    const F = 10;
    const frames = new Float32Array((inputs.length + 1) * F);
    let n = 0;
    const put = (car) => {
      const v = carVisual(car);
      frames.set([v.x, v.y, v.z, v.yaw, v.steer, v.vF, v.ground ? 1 : 0, v.gradF, v.gradR, v.vy], n * F);
      n++;
    };
    const res = simulateReplay(track, inputs, intToSens(data.replay.sens), (sim) => put(sim.car));
    if (!res.finished) return null;
    return { frames, count: n, F, splits: res.splits, timeMs: res.timeMs, username: data.username, carId: data.carId, cosmetics: data.cosmetics };
  } catch (e) {
    console.warn('Ghost kunne ikke indlæses', e);
    return null;
  }
}

export class RaceSession {
  /**
   * opts: { trackId, carId, cosmetics, settings, ghostData, ghostLabel, compareSplits, onResults(run, session), onExit() }
   */
  constructor(opts) {
    this.opts = opts;
    this.settings = opts.settings;
    const w = getWorld(opts.trackId);
    this.w = w;
    this.track = w.track;
    this.def = w.def;
    this.scene = w.scene;
    const q = getQuality();

    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 6000);
    this.offResize = onResize((W, H) => { this.camera.aspect = W / H; this.camera.updateProjectionMatrix(); this.particles.setScale(H); });
    this.rig = new CameraRig(this.camera);
    this.rig.setMode(this.settings.cameraMode || 0);
    this.rig.distance = this.settings.cameraDistance || 1;

    this.car = createCar(opts.carId, opts.cosmetics, { headlights: !!w.env.headlights });
    this.scene.add(this.car.group);

    this.ghost = buildGhost(this.track, opts.ghostData);
    this.ghostCar = null;
    if (this.ghost && this.settings.ghost) {
      this.ghostCar = createCar(this.ghost.carId || 'starter', this.ghost.cosmetics, { ghost: true });
      this.scene.add(this.ghostCar.group);
    }
    // Sammenligningstider ved checkpoints: ghostens, ellers personlig rekord.
    this.compare = this.ghost ? this.ghost.splits : opts.compareSplits || null;

    this.particles = new Particles(Math.floor(1600 * q.particles));
    this.particles.setScale(window.innerHeight);
    this.skids = new SkidMarks(Math.floor(1400 * q.particles));
    this.scene.add(this.particles.points, this.skids.mesh);
    this.snow = w.env.snowfall ? new Snowfall(Math.floor(1600 * q.particles)) : null;
    if (this.snow) this.scene.add(this.snow.points);

    this.hud = createHud(this.def, {
      onPause: () => this.togglePause(),
      onRestart: () => { if (!this.paused && !this.resultsShown) this.restart(); },
      pbMs: account.personalBest(opts.trackId),
      ghostLabel: this.ghost && this.settings.ghost ? opts.ghostLabel || this.ghost.username : null,
      minimap: this.settings.minimap,
      showFps: this.settings.showFps,
    });

    // Touch-styring (mobil/tablet) - vises automatisk på touch-skærme.
    this.touch = wantsTouch(this.settings.touchControls) ? createTouchControls({ opacity: this.settings.touchOpacity || 0.55 }) : null;

    this.runToken = null;
    this.fetchToken();
    this.paused = false;
    this.pauseEl = null;
    this.ended = false;
    this.fpsAcc = 0; this.fpsN = 0;
    startEngine();
    if (this.settings.music && this.settings.musicInRace) startMusic(); else stopMusic();
    this.restart();
  }

  async fetchToken() {
    if (this.runToken) return;
    this.runToken = await account.startRun(this.opts.trackId);
  }

  restart() {
    this.sim = new RaceSim(this.track, this.settings.steerSens);
    this.inputs = [];
    this.acc = 0;
    this.state = 'countdown';
    this.countT = 0;
    this.lastCount = -1;
    this.prev = carVisual(this.sim.car);
    this.cur = this.prev;
    this.driftMeters = 0;
    this.finishedAt = 0;
    this.resultsShown = false;
    this.skids.clear();
    this.particles.clear();
    this.rig.reset();
    this.hud.setCp(0, this.sim.checkpointCount);
    this.hud.setTime(0);
    this.hud.countdown(null);
    this.w.visual.gates.forEach((g, k) => this.w.visual.setGateState(k, k === 0 ? 'next' : 'idle'));
    if (this.resultsEl) { this.resultsEl.remove(); this.resultsEl = null; }
    this.hud.hide(false);
    if (this.touch) this.touch.setVisible(true);
    clearInput();
    if (!this.runToken) this.fetchToken();
  }

  togglePause(force) {
    if (this.ended || this.state === 'finished') return;
    this.paused = force !== undefined ? force : !this.paused;
    if (this.touch) this.touch.setVisible(!this.paused);
    if (this.paused) {
      this.pauseEl = this.opts.onPause ? this.opts.onPause(this) : null;
    } else if (this.pauseEl) {
      this.pauseEl.remove();
      this.pauseEl = null;
      clearInput();
    }
  }

  cycleCamera() {
    this.rig.setMode(this.rig.mode + 1);
    this.settings.cameraMode = this.rig.mode;
    this.opts.onCameraChange && this.opts.onCameraChange(this.rig.mode);
  }

  /** Kaldes hver frame af hovedløkken. */
  frame(dt) {
    const acts = pollActions();
    if (acts.has('pause') && !this.resultsShown) this.togglePause();
    if (!this.paused) {
      if (acts.has('restart')) this.restart();
      if (acts.has('camera')) this.cycleCamera();
      this.tick(dt);
    }
    updateEngine(this.sim.car.speed, (this.lastMask & IN.THROTTLE) !== 0 && this.state === 'racing', this.slipAmount || 0,
      SURFACES[this.sim.car.surf].key, !this.sim.car.ground, this.paused);
    this.updateVisuals(dt);
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 1) {
      const fps = this.fpsN / this.fpsAcc;
      if (this.settings.showFps) this.hud.fps(Math.round(fps));
      // Dynamisk opløsning: stabil billedrate foretrækkes frem for skarphed.
      if (this.settings.dynamicRes !== false && !this.paused && document.visibilityState === 'visible') {
        const cur = getDynamicScale();
        if (fps < 45) setDynamicScale(cur * (fps < 30 ? 0.85 : 0.92));
        else if (fps > 57 && cur < 1) setDynamicScale(cur + 0.04);
      }
      this.fpsAcc = 0; this.fpsN = 0;
    }
  }

  tick(dt) {
    if (this.state === 'countdown') {
      this.countT += dt;
      const n = Math.floor(this.countT / COUNT_STEP);
      if (n !== this.lastCount && n < 3) {
        this.lastCount = n;
        this.hud.countdown(String(3 - n));
        sfx.countdown(false);
      }
      this.lastMask = 0;
      if (this.countT >= COUNT_STEP * 3) {
        this.state = 'racing';
        this.hud.countdown('GO!');
        sfx.countdown(true);
        setTimeout(() => { if (this.state === 'racing' && this.sim.tick > 30) this.hud.countdown(null); }, 700);
        this.acc = 0;
      }
      return;
    }

    this.acc += Math.min(dt, 0.1);
    while (this.acc >= DT) {
      this.acc -= DT;
      this.prev = this.cur;
      if (this.state === 'racing') {
        const mask = inputMask();
        this.lastMask = mask;
        this.inputs.push(mask);
        this.sim.step(mask);
        this.onSimEvents();
        if (this.sim.finished) this.finish();
      } else {
        // Efter mål ruller bilen videre og bremser ned (kun grafik).
        this.sim.car.step(IN.BRAKE);
        this.lastMask = 0;
      }
      this.cur = carVisual(this.sim.car);
      if (this.state === 'racing' && this.sim.tick === 90) this.hud.countdown(null);
    }
    if (this.state === 'racing') account.addPlaytime(dt);
  }

  onSimEvents() {
    const sim = this.sim, car = sim.car;
    if (sim.cpPassed >= 0) {
      const k = sim.cpPassed;
      const total = sim.checkpointCount;
      if (k < total) {
        this.hud.setCp(k + 1, total);
        this.w.visual.setGateState(k, 'passed');
        this.w.visual.setGateState(k + 1, 'next');
        const mine = sim.splits[k];
        const ref = this.compare && this.compare[k];
        this.hud.showDelta(ref != null ? mine - ref : null, `CP ${k + 1}`);
        sfx.checkpoint(ref == null || mine <= ref);
      }
    }
    if (sim.respawned) {
      sfx.respawn();
      this.skids.lift(0); this.skids.lift(1);
      this.rig.reset();
      this.hud.hint(sim.oob ? 'Uden for banen - tilbage til sidste checkpoint' : 'Respawn ved sidste checkpoint', 1800);
    }
    if (car.impact > 4) {
      sfx.impact(car.impact);
      this.emitImpact(car);
    }
    if (car.landing > 6) {
      sfx.landing(car.landing);
      this.emitBurst(car, 14, 1.4);
    }
    if (car.drift && car.ground) this.driftMeters += car.speed * DT;
    else if (!car.drift) this.driftMeters = 0;
  }

  finish() {
    this.state = 'finished';
    this.finishedAt = performance.now();
    const sim = this.sim;
    const pb = account.personalBest(this.opts.trackId);
    const isPB = pb == null || sim.finishMs < pb;
    sfx.finish(isPB);
    const ref = this.compare && this.compare[this.compare.length - 1];
    this.hud.setTime(sim.finishMs);
    this.hud.setCp(sim.checkpointCount, sim.checkpointCount);
    if (ref != null) this.hud.showDelta(sim.finishMs - ref);
    this.hud.flash('MÅL', isPB ? '#3ea6ff' : null);
    const run = {
      trackId: this.opts.trackId,
      timeMs: sim.finishMs,
      splits: sim.splits.slice(),
      stats: { ...sim.stats, maxAirMs: Math.round((sim.stats.maxAir * 1000) / TICK_HZ) },
      replay: makeReplay(this.opts.trackId, this.inputs, this.settings.steerSens),
      runToken: this.runToken,
      carId: this.opts.carId,
      cosmetics: this.opts.cosmetics,
    };
    setTimeout(() => {
      if (this.ended || this.sim.finishMs !== run.timeMs || this.state !== 'finished') return;
      this.resultsShown = true;
      this.hud.hide(true);
      if (this.touch) this.touch.setVisible(false);
      this.opts.onResults && this.opts.onResults(run, this);
    }, 1500);
  }

  /* ---------------- Grafik ---------------- */
  updateVisuals(dt) {
    const a = this.state === 'countdown' ? 0 : Math.min(1, this.acc / DT);
    const p = this.prev, c = this.cur;
    const L = (x, y) => x + (y - x) * a;
    let dy = c.yaw - p.yaw;
    if (dy > Math.PI) dy -= Math.PI * 2; else if (dy < -Math.PI) dy += Math.PI * 2;
    const v = {
      ...c,
      x: L(p.x, c.x), y: L(p.y, c.y), z: L(p.z, c.z), yaw: p.yaw + dy * a,
    };
    this.car.update(this.paused ? 0 : dt, v);

    // Ghost følger samme tick som spilleren.
    let gv = null;
    if (this.ghost && this.ghostCar) {
      const G = this.ghost, F = G.F;
      const t = this.state === 'countdown' ? 0 : this.state === 'finished' ? Math.min(G.count - 1, this.sim.tick) : this.sim.tick;
      const i0 = Math.min(G.count - 1, Math.max(0, t - 1)), i1 = Math.min(G.count - 1, t);
      const f0 = i0 * F, f1 = i1 * F, fr = G.frames;
      const ga = this.state === 'countdown' ? 0 : a;
      let gdy = fr[f1 + 3] - fr[f0 + 3];
      if (gdy > Math.PI) gdy -= Math.PI * 2; else if (gdy < -Math.PI) gdy += Math.PI * 2;
      const atStart = this.state === 'countdown' || this.sim.tick === 0;
      gv = atStart
        ? { x: this.track.x[this.track.startIndex], y: this.track.y[this.track.startIndex], z: this.track.z[this.track.startIndex], yaw: this.track.yaw[this.track.startIndex], steer: 0, vF: 0, ground: true, gradF: 0, gradR: 0, vy: 0, speed: 0 }
        : {
          x: fr[f0] + (fr[f1] - fr[f0]) * ga, y: fr[f0 + 1] + (fr[f1 + 1] - fr[f0 + 1]) * ga, z: fr[f0 + 2] + (fr[f1 + 2] - fr[f0 + 2]) * ga,
          yaw: fr[f0 + 3] + gdy * ga, steer: fr[f1 + 4], vF: fr[f1 + 5], ground: fr[f1 + 6] > 0.5, gradF: fr[f1 + 7], gradR: fr[f1 + 8], vy: fr[f1 + 9], speed: Math.abs(fr[f1 + 5]),
        };
      // Skjul ghosten, når den holder lige oven i spilleren (start), så den ikke flimrer.
      const dx = gv.x - v.x, dz = gv.z - v.z;
      this.ghostCar.setVisible(dx * dx + dz * dz > 4);
      this.ghostCar.update(this.paused ? 0 : dt, gv);
    }

    // Effekter
    if (!this.paused) {
      this.emitWheelFx(dt, v);
      this.particles.update(dt);
      if (this.snow) this.snow.update(dt, this.camera);
    }

    const floor = this.w.visual.terrainHeight(this.camera.position.x, this.camera.position.z);
    this.rig.update(this.paused ? 0.0001 : dt, v, Math.max(floor, v.y - 2));
    this.w.world.update(this.car.group.position);
    this.w.visual.update(this.camera.position);

    // HUD
    if (this.state === 'racing') this.hud.setTime(this.sim.timeMs + Math.round(a * DT * 1000));
    this.hud.setSpeed(this.sim.car.speed);
    const car = this.sim.car;
    const driftAmt = car.drift ? Math.min(1, Math.abs(car.slip) / 0.6) : 0;
    this.hud.setDrift(car.drift && car.ground && car.speed > 8, driftAmt, this.driftMeters);
    this.hud.minimap(v, gv && this.ghostCar && this.ghostCar.group.visible ? gv : null);
  }

  emitWheelFx(dt, v) {
    const car = this.sim.car;
    const surf = SURFACES[car.surf].key;
    const slip = Math.abs(car.slip);
    const braking = (this.lastMask & IN.BRAKE) && car.vF > 10;
    const hb = (this.lastMask & IN.HANDBRAKE) && car.speed > 6;
    let skid = 0;
    if (car.ground && this.state !== 'countdown') {
      skid = Math.max(0, (slip - 0.08) * 2.2);
      if (car.drift) skid = Math.max(skid, 0.5);
      if (braking) skid = Math.max(skid, 0.45);
      if (hb) skid = Math.max(skid, 0.6);
      if (this.state === 'racing' && (this.lastMask & IN.THROTTLE) && car.speed < 8 && car.speed > 0.5) skid = Math.max(skid, 0.4);
    }
    this.slipAmount = Math.min(1, skid);
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), rx = -fz, rz = fx;
    const loose = surf !== 'asphalt';
    const smokeCol = this.smokeCol || (this.smokeCol = new THREE.Color());
    smokeCol.set(SMOKE[surf]);
    const q = getQuality();
    for (const s of [-1, 1]) {
      const wx = v.x - fx * 1.3 + rx * 0.85 * s, wz = v.z - fz * 1.3 + rz * 0.85 * s;
      const k = s < 0 ? 0 : 1;
      if (skid > 0.25) this.skids.add(k, wx, v.y, wz, rx, rz, skid * (loose ? 0.6 : 1), new THREE.Color(SKID[surf]));
      else this.skids.lift(k);
      if (!car.ground) continue;
      const rate = (skid > 0.25 ? skid * 60 : 0) + (loose ? Math.min(30, car.speed * 0.8) : 0);
      const nEmit = rate * dt * q.particles;
      const count = Math.floor(nEmit) + (Math.random() < nEmit % 1 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const spread = 1.2;
        this.particles.emit(
          wx + (Math.random() - 0.5) * 0.3, v.y + 0.2, wz + (Math.random() - 0.5) * 0.3,
          -car.vx * 0.15 + (Math.random() - 0.5) * spread, 0.6 + Math.random() * (loose ? 2.2 : 1), -car.vz * 0.15 + (Math.random() - 0.5) * spread,
          { color: smokeCol, size: loose ? 0.9 : 0.7, life: loose ? 1.1 : 1.6, grow: loose ? 2.2 : 3, alpha: skid > 0.25 ? 0.55 : 0.28, drag: 1.4, gravity: loose ? 1.5 : -0.3 }
        );
      }
    }
  }

  emitBurst(car, n, speed) {
    const col = new THREE.Color(SMOKE[SURFACES[car.surf].key]);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      this.particles.emit(car.x + Math.cos(a), car.y + 0.2, car.z + Math.sin(a), Math.cos(a) * 3 * speed, 1 + Math.random() * 2, Math.sin(a) * 3 * speed,
        { color: col, size: 1.2, life: 1.2, grow: 3, alpha: 0.45, drag: 2 });
    }
  }

  emitImpact(car) {
    const col = new THREE.Color('#ffb347');
    const n = Math.min(30, Math.floor(car.impact * 2));
    const sp = Math.max(1, car.speed);
    const ex = car.x - (car.vx / sp) * 1.0, ez = car.z - (car.vz / sp) * 1.0;
    for (let i = 0; i < n; i++) {
      this.particles.emit(ex, car.y + 0.5, ez, car.vx * 0.3 + (Math.random() - 0.5) * 8, 2 + Math.random() * 5, car.vz * 0.3 + (Math.random() - 0.5) * 8,
        { color: col, size: 0.25, life: 0.5, grow: 0, alpha: 1, drag: 0.5, gravity: 18 });
    }
  }

  /** Afslutter sessionen og rydder op (banen bliver i cachen). */
  destroy() {
    this.ended = true;
    stopEngine();
    this.offResize();
    this.hud.destroy();
    if (this.touch) this.touch.destroy();
    if (this.pauseEl) this.pauseEl.remove();
    if (this.resultsEl) this.resultsEl.remove();
    this.scene.remove(this.car.group, this.particles.points, this.skids.mesh);
    this.car.dispose();
    if (this.ghostCar) { this.scene.remove(this.ghostCar.group); this.ghostCar.dispose(); }
    if (this.snow) { this.scene.remove(this.snow.points); this.snow.dispose(); }
    this.particles.dispose();
    this.skids.dispose();
    this.w.visual.gates.forEach((g, k) => this.w.visual.setGateState(k, 'idle'));
  }
}
