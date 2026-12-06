// Lyde genereret med Web Audio – ingen lydfiler.

import { settings } from '../storage.js';

let ctx = null;
function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

let vol = 0.7;
function tone(freq, dur, { type = 'sine', gain = 0.12, when = 0, to = null } = {}) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + when;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * vol), t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function knock(when = 0, { freq = 1100, gain = 0.35, dur = 0.05 } = {}) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + when;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 1.2;
  const g = a.createGain();
  g.gain.value = gain * vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t0);
}

const SOUNDS = {
  move() {
    knock(0, { freq: 900 });
    tone(220, 0.05, { gain: 0.08, to: 160 });
  },
  capture() {
    knock(0, { freq: 1500, gain: 0.45 });
    knock(0.035, { freq: 700, gain: 0.3 });
  },
  castle() {
    knock(0, { freq: 900 });
    knock(0.11, { freq: 1000 });
  },
  check() {
    knock(0, { freq: 1200 });
    tone(880, 0.09, { type: 'triangle', gain: 0.08, when: 0.03 });
  },
  promote() {
    knock(0);
    tone(660, 0.1, { type: 'triangle', gain: 0.08, when: 0.04 });
    tone(990, 0.16, { type: 'triangle', gain: 0.08, when: 0.12 });
  },
  start() {
    tone(523, 0.1, { type: 'triangle', gain: 0.09 });
    tone(784, 0.16, { type: 'triangle', gain: 0.09, when: 0.1 });
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', gain: 0.1, when: i * 0.1 }));
  },
  lose() {
    [392, 330, 262].forEach((f, i) => tone(f, 0.26, { gain: 0.1, when: i * 0.14 }));
  },
  draw() {
    tone(523, 0.18, { gain: 0.09 });
    tone(523, 0.22, { gain: 0.09, when: 0.18 });
  },
  correct() {
    tone(784, 0.1, { type: 'triangle', gain: 0.1 });
    tone(1175, 0.16, { type: 'triangle', gain: 0.1, when: 0.08 });
  },
  wrong() {
    tone(300, 0.18, { type: 'square', gain: 0.04, to: 200 });
  },
  notify: () => tone(880, 0.09, { gain: 0.07 }),
  tick: () => tone(1500, 0.03, { type: 'square', gain: 0.02 }),
  illegal: () => tone(200, 0.08, { type: 'sawtooth', gain: 0.03 }),
  badge() {
    [659, 880, 1319].forEach((f, i) => tone(f, 0.2, { type: 'sine', gain: 0.09, when: i * 0.09 }));
  },
};

export function play(name) {
  const st = settings.get();
  if (!st.sound || !SOUNDS[name]) return;
  vol = st.volume ?? 0.7;
  try {
    SOUNDS[name]();
  } catch {
    /* lyd er ikke kritisk */
  }
}

/** Den rigtige lyd for et træk (SAN + træk-objekt). */
export function playMove(m, san) {
  if (!m) return;
  if (san?.includes('+') || san?.includes('#')) play('check');
  else if (m.promo) play('promote');
  else if (m.castle) play('castle');
  else if (m.captured) play('capture');
  else play('move');
}
