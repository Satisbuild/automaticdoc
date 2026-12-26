/* =====================================================================
   GREJSRALLY - audio.js
   Al lyd syntetiseres med Web Audio (ingen lydfiler): motor, dækhvin,
   vind, kollisioner, checkpoints, nedtælling, målfanfare, menuklik og
   en lille generativ musik-loop. Lyden er rent kosmetisk.
   ===================================================================== */

let ctx = null;
let master, sfxBus, musicBus, noiseBuf;
let vol = { master: 0.8, sfx: 0.9, music: 0.45, musicOn: true };
let engine = null;
let music = null;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  comp.connect(ctx.destination);
  master = ctx.createGain();
  master.connect(comp);
  sfxBus = ctx.createGain();
  sfxBus.connect(master);
  musicBus = ctx.createGain();
  musicBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  applyVolumes();
  return ctx;
}

function applyVolumes() {
  if (!ctx) return;
  master.gain.value = vol.master;
  sfxBus.gain.value = vol.sfx;
  musicBus.gain.setTargetAtTime(vol.musicOn ? vol.music * 0.5 : 0, ctx.currentTime, 0.3);
}

/** Skal kaldes fra en brugerhandling (klik/tast), så browseren tillader lyd. */
export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
}

export function setVolumes(v) {
  vol = { ...vol, ...v };
  applyVolumes();
}

function noise() {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  s.loopStart = Math.random();
  return s;
}

function env(gainNode, t, a, peak, d) {
  gainNode.gain.setValueAtTime(0.0001, t);
  gainNode.gain.exponentialRampToValueAtTime(peak, t + a);
  gainNode.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}

function tone(freq, dur, { type = 'sine', gain = 0.2, at = 0, attack = 0.005, dest } = {}) {
  if (!ensure()) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  env(g, t, attack, gain, dur);
  o.connect(g).connect(dest || sfxBus);
  o.start(t);
  o.stop(t + attack + dur + 0.05);
}

export const sfx = {
  click() { tone(1400, 0.04, { type: 'triangle', gain: 0.08 }); },
  hover() { tone(900, 0.025, { type: 'sine', gain: 0.03 }); },
  back() { tone(700, 0.05, { type: 'triangle', gain: 0.07 }); },
  countdown(go) {
    if (go) { tone(1046, 0.5, { type: 'square', gain: 0.12 }); tone(1568, 0.5, { type: 'sine', gain: 0.08 }); }
    else tone(523, 0.18, { type: 'square', gain: 0.1 });
  },
  checkpoint(ahead) {
    const base = ahead === false ? 660 : 880;
    tone(base, 0.12, { type: 'sine', gain: 0.16 });
    tone(base * 1.5, 0.22, { type: 'sine', gain: 0.14, at: 0.08 });
  },
  finish(pb) {
    const notes = pb ? [523, 659, 784, 1046, 1318] : [523, 659, 784, 1046];
    notes.forEach((f, i) => tone(f, 0.28, { type: 'square', gain: 0.07, at: i * 0.11 }));
    [523, 659, 784].forEach((f) => tone(f, 1.2, { type: 'sawtooth', gain: 0.035, at: notes.length * 0.11, attack: 0.02 }));
  },
  unlock() { [784, 988, 1318].forEach((f, i) => tone(f, 0.3, { type: 'triangle', gain: 0.09, at: i * 0.09 })); },
  impact(strength) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const s = noise();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 600 + strength * 80;
    const g = ctx.createGain();
    env(g, t, 0.003, Math.min(0.5, 0.06 + strength * 0.025), 0.25);
    s.connect(f).connect(g).connect(sfxBus);
    s.start(t);
    s.stop(t + 0.35);
    tone(70, 0.2, { type: 'sine', gain: Math.min(0.4, strength * 0.03) });
  },
  landing(strength) {
    if (!ensure()) return;
    tone(55, 0.25, { type: 'sine', gain: Math.min(0.5, 0.08 + strength * 0.02) });
    const t = ctx.currentTime;
    const s = noise();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 400;
    const g = ctx.createGain();
    env(g, t, 0.005, Math.min(0.3, strength * 0.02), 0.2);
    s.connect(f).connect(g).connect(sfxBus);
    s.start(t);
    s.stop(t + 0.3);
  },
  respawn() { tone(400, 0.1, { type: 'triangle', gain: 0.08 }); tone(800, 0.14, { type: 'triangle', gain: 0.08, at: 0.07 }); },
};

/* ---------------- Motor + dæk + vind ---------------- */
const GEARS = [0, 13, 22, 31, 40, 48, 60];

export function startEngine() {
  if (!ensure() || engine) return;
  const t = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.value = 0;
  out.connect(sfxBus);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900;
  lp.Q.value = 2;
  lp.connect(out);
  const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
  const o2 = ctx.createOscillator(); o2.type = 'square';
  const o3 = ctx.createOscillator(); o3.type = 'sine';
  const g1 = ctx.createGain(); g1.gain.value = 0.32;
  const g2 = ctx.createGain(); g2.gain.value = 0.16;
  const g3 = ctx.createGain(); g3.gain.value = 0.5;
  o1.connect(g1).connect(lp); o2.connect(g2).connect(lp); o3.connect(g3).connect(lp);
  [o1, o2, o3].forEach((o) => o.start(t));

  const skid = noise();
  const skidF = ctx.createBiquadFilter();
  skidF.type = 'bandpass';
  skidF.frequency.value = 1500;
  skidF.Q.value = 1.2;
  const skidG = ctx.createGain();
  skidG.gain.value = 0;
  skid.connect(skidF).connect(skidG).connect(sfxBus);
  skid.start(t);

  const gravel = noise();
  const gravelF = ctx.createBiquadFilter();
  gravelF.type = 'lowpass';
  gravelF.frequency.value = 700;
  const gravelG = ctx.createGain();
  gravelG.gain.value = 0;
  gravel.connect(gravelF).connect(gravelG).connect(sfxBus);
  gravel.start(t);

  const wind = noise();
  const windF = ctx.createBiquadFilter();
  windF.type = 'lowpass';
  windF.frequency.value = 500;
  const windG = ctx.createGain();
  windG.gain.value = 0;
  wind.connect(windF).connect(windG).connect(sfxBus);
  wind.start(t);

  engine = { out, lp, o1, o2, o3, skidG, skidF, gravelG, windG, nodes: [o1, o2, o3, skid, gravel, wind], gear: 1, rpm: 900 };
  out.gain.setTargetAtTime(0.22, t, 0.2);
}

/** Opdaterer motorlyden. speed i m/s, throttle 0/1, slip 0..1, surface-nøgle, i luften? */
export function updateEngine(speed, throttle, slip, surfaceKey, airborne, paused) {
  if (!engine || !ctx) return;
  const t = ctx.currentTime;
  if (paused) {
    engine.out.gain.setTargetAtTime(0, t, 0.05);
    engine.skidG.gain.setTargetAtTime(0, t, 0.05);
    engine.gravelG.gain.setTargetAtTime(0, t, 0.05);
    engine.windG.gain.setTargetAtTime(0, t, 0.05);
    return;
  }
  const v = Math.abs(speed);
  let g = 0;
  while (g < GEARS.length - 2 && v > GEARS[g + 1]) g++;
  const lo = GEARS[g], hi = GEARS[g + 1];
  let r = Math.max(0, (v - lo) / (hi - lo));
  if (airborne && throttle) r = Math.min(1.15, r + 0.4);
  const rpm = 1100 + Math.max(0, Math.min(1.15, r)) * 6200;
  engine.rpm += (rpm - engine.rpm) * 0.25;
  const f = engine.rpm / 60;
  engine.o1.frequency.setTargetAtTime(f, t, 0.03);
  engine.o2.frequency.setTargetAtTime(f * 0.5, t, 0.03);
  engine.o3.frequency.setTargetAtTime(f * 0.25, t, 0.03);
  engine.lp.frequency.setTargetAtTime(500 + (throttle ? 2200 : 700) * (0.4 + r * 0.6), t, 0.05);
  engine.out.gain.setTargetAtTime(throttle ? 0.24 : 0.15, t, 0.08);

  const loose = surfaceKey === 'gravel' || surfaceKey === 'dirt' || surfaceKey === 'snow';
  const skidAmt = airborne ? 0 : Math.max(0, Math.min(1, slip));
  engine.skidF.frequency.setTargetAtTime(surfaceKey === 'asphalt' ? 1600 : surfaceKey === 'ice' ? 2400 : 900, t, 0.1);
  engine.skidG.gain.setTargetAtTime((loose ? 0.12 : 0.22) * skidAmt * Math.min(1, v / 8), t, 0.04);
  engine.gravelG.gain.setTargetAtTime(airborne ? 0 : loose ? Math.min(0.2, v * 0.005) + skidAmt * 0.15 : 0, t, 0.08);
  engine.windG.gain.setTargetAtTime(Math.min(0.18, v * v * 0.00007), t, 0.2);
}

export function stopEngine() {
  if (!engine || !ctx) return;
  const e = engine;
  engine = null;
  const t = ctx.currentTime;
  e.out.gain.setTargetAtTime(0, t, 0.1);
  e.skidG.gain.setTargetAtTime(0, t, 0.1);
  e.gravelG.gain.setTargetAtTime(0, t, 0.1);
  e.windG.gain.setTargetAtTime(0, t, 0.1);
  setTimeout(() => e.nodes.forEach((n) => { try { n.stop(); } catch (err) { /* allerede stoppet */ } }), 600);
}

/* ---------------- Musik ---------------- */
// Lille synthwave-loop i A-mol: kick, hihat, bas og pads. Planlægges lidt frem i tiden.
const BPM = 112;
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G (MIDI)
const BASS = [45, 45, 57, 45, 41, 41, 53, 41, 36, 36, 48, 36, 43, 43, 55, 43];
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

export function startMusic() {
  if (!ensure() || music) return;
  music = { step: 0, next: ctx.currentTime + 0.1, timer: null };
  const stepDur = 60 / BPM / 4;
  const schedule = () => {
    if (!music) return;
    while (music.next < ctx.currentTime + 0.25) {
      const s = music.step % 64;
      const t = music.next;
      if (s % 4 === 0) kick(t);
      if (s % 4 === 2) hat(t, 0.05);
      if (s % 2 === 1) hat(t, 0.02);
      if (s % 4 === 0 || s % 4 === 3) bass(midi(BASS[(s >> 2) % 16]), t, stepDur * 0.9);
      if (s % 16 === 0) pad(CHORDS[(s >> 4) % 4], t, stepDur * 16);
      music.next += stepDur;
      music.step++;
    }
    music.timer = setTimeout(schedule, 60);
  };
  schedule();
}

export function stopMusic() {
  if (!music) return;
  clearTimeout(music.timer);
  music = null;
}

function kick(t) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(40, t + 0.15);
  env(g, t, 0.002, 0.5, 0.22);
  o.connect(g).connect(musicBus);
  o.start(t);
  o.stop(t + 0.3);
}
function hat(t, gain) {
  const s = noise();
  const f = ctx.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 7000;
  const g = ctx.createGain();
  env(g, t, 0.001, gain, 0.05);
  s.connect(f).connect(g).connect(musicBus);
  s.start(t);
  s.stop(t + 0.08);
}
function bass(freq, t, dur) {
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = freq;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(900, t);
  f.frequency.exponentialRampToValueAtTime(200, t + dur);
  const g = ctx.createGain();
  env(g, t, 0.005, 0.18, dur);
  o.connect(f).connect(g).connect(musicBus);
  o.start(t);
  o.stop(t + dur + 0.05);
}
function pad(notes, t, dur) {
  for (const n of notes) {
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midi(n);
      o.detune.value = det;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1100;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.025, t + dur * 0.3);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(f).connect(g).connect(musicBus);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }
}
