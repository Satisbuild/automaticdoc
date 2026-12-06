// Små lyde genereret med Web Audio – ingen lydfiler, der skal hentes.

let ctx = null;
let enabled = true;
let volume = 0.6;

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, when = 0, to = null } = {}) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + when;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain * volume, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.1, when = 0, freq = 1800 } = {}) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime + when;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.value = gain * volume;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t0);
}

const SOUNDS = {
  dice() {
    for (let i = 0; i < 5; i++) noise(0.05, { when: i * 0.06 + Math.random() * 0.02, gain: 0.25, freq: 1400 + Math.random() * 1200 });
  },
  move: () => tone(520, 0.09, { type: 'triangle', to: 700 }),
  capture() {
    tone(500, 0.12, { type: 'square', gain: 0.06, to: 180 });
    noise(0.08, { gain: 0.15, freq: 700 });
  },
  goal() {
    tone(660, 0.1, { type: 'triangle' });
    tone(990, 0.16, { type: 'triangle', when: 0.09 });
  },
  card: () => noise(0.09, { gain: 0.18, freq: 3000 }),
  flip: () => noise(0.06, { gain: 0.14, freq: 2400 }),
  turn() {
    tone(587, 0.1, { type: 'sine', gain: 0.1 });
    tone(880, 0.14, { type: 'sine', gain: 0.1, when: 0.1 });
  },
  notify: () => tone(880, 0.08, { type: 'sine', gain: 0.07 }),
  yes: () => tone(700, 0.12, { type: 'triangle', to: 900 }),
  no: () => tone(400, 0.14, { type: 'triangle', to: 300 }),
  error: () => tone(220, 0.16, { type: 'sawtooth', gain: 0.05 }),
  click: () => tone(1200, 0.03, { type: 'square', gain: 0.03 }),
  // Træbrik sættes på et træbræt: dump bank + lidt "klik" i toppen.
  place() {
    tone(190, 0.07, { type: 'sine', gain: 0.22, to: 110 });
    noise(0.035, { gain: 0.22, freq: 900 });
  },
  check() {
    tone(740, 0.08, { type: 'triangle', gain: 0.1 });
    tone(1110, 0.12, { type: 'triangle', gain: 0.1, when: 0.08 });
  },
  // Plastikramme der lander på brættet (Hvem er hvem).
  clack() {
    noise(0.03, { gain: 0.2, freq: 2600 });
    tone(520, 0.05, { type: 'triangle', gain: 0.08, to: 320 });
  },
  // Ramme der vippes op.
  lift: () => tone(380, 0.12, { type: 'sine', gain: 0.06, to: 760 }),
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', when: i * 0.11 }));
  },
  lose() {
    [392, 349, 311].forEach((f, i) => tone(f, 0.25, { type: 'sine', when: i * 0.15 }));
  },
};

export const audio = {
  configure({ sound, volume: v }) {
    enabled = sound !== false;
    if (typeof v === 'number') volume = Math.min(1, Math.max(0, v));
  },
  get enabled() {
    return enabled;
  },
  play(name) {
    if (!enabled || !SOUNDS[name]) return;
    try {
      SOUNDS[name]();
    } catch {
      /* lyd er ikke kritisk */
    }
  },
};
