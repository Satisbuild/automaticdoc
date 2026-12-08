// GrejsSpider – korte, diskrete lydeffekter syntetiseret med Web Audio.
// Ingen lydfiler og ingen netværk. Lyd startes først efter brugerens første
// interaktion, så browserens autoplay-regler overholdes.

import { getSettings } from './settings.js';

let ctx = null;
let unlocked = false;

function audio() {
  if (!unlocked) return null;
  if (!ctx) {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** Kaldes ved første klik/tast. */
export function unlockAudio() {
  unlocked = true;
}

function tone(a, { freq, type = 'sine', at = 0, dur = 0.12, vol = 0.12, slide = 0 }) {
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(a, { at = 0, dur = 0.06, vol = 0.08, freq = 2400 }) {
  const t = a.currentTime + at;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.9;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}

const SOUNDS = {
  move: (a) => noise(a, { dur: 0.07, vol: 0.12, freq: 1800 }),
  flip: (a) => {
    noise(a, { dur: 0.05, vol: 0.08, freq: 3200 });
    tone(a, { freq: 880, dur: 0.06, vol: 0.025, type: 'triangle' });
  },
  deal: (a) => {
    for (let i = 0; i < 10; i++) noise(a, { at: i * 0.045, dur: 0.045, vol: 0.07, freq: 2000 + i * 60 });
  },
  complete: (a) => {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(a, { freq: f, at: i * 0.07, dur: 0.28, vol: 0.06, type: 'triangle' }));
  },
  win: (a) => {
    const seq = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5];
    seq.forEach((f, i) => tone(a, { freq: f, at: i * 0.11, dur: 0.4, vol: 0.06, type: 'triangle' }));
    [261.63, 329.63, 392].forEach((f) => tone(a, { freq: f, at: 0.8, dur: 1.2, vol: 0.035 }));
  },
  error: (a) => tone(a, { freq: 220, dur: 0.12, vol: 0.05, type: 'sine', slide: -60 }),
  hint: (a) => tone(a, { freq: 990, dur: 0.12, vol: 0.035, type: 'sine' }),
};

export function play(name) {
  if (!getSettings().sound) return;
  const a = audio();
  if (!a || !SOUNDS[name]) return;
  try {
    SOUNDS[name](a);
  } catch {
    /* lyd må aldrig stoppe spillet */
  }
}
