/* =====================================================================
   GREJSRALLY - core/replay.js
   En replay er input-masken for hvert tick, run-length-kodet til en kort
   streng: "<maskeTegn><antal i base36>,..."  fx "0a,1k3,5z".
   Ud fra replayen kan løbet genberegnes præcist (deterministisk fysik).
   ===================================================================== */
import { SIM_VERSION } from './version.js';
import { INPUT_MASK } from './physics.js';
import { MAX_RACE_TICKS } from './race.js';

const ALPHA = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_';
const MAX_RUNS = 60000;
export const MAX_REPLAY_CHARS = 400000;

/** Uint8Array/array af masker -> kompakt streng. */
export function encodeInputs(inputs) {
  const parts = [];
  let i = 0;
  while (i < inputs.length) {
    const m = inputs[i] & INPUT_MASK;
    let c = 1;
    while (i + c < inputs.length && (inputs[i + c] & INPUT_MASK) === m) c++;
    parts.push(ALPHA[m] + c.toString(36));
    i += c;
  }
  return parts.join(',');
}

/** Streng -> Uint8Array. Kaster en fejl ved ugyldigt indhold. */
export function decodeInputs(str) {
  if (typeof str !== 'string' || str.length > MAX_REPLAY_CHARS) throw new Error('replay_invalid');
  if (str === '') return new Uint8Array(0);
  const parts = str.split(',');
  if (parts.length > MAX_RUNS) throw new Error('replay_invalid');
  let total = 0;
  const runs = [];
  for (const p of parts) {
    if (p.length < 2 || p.length > 7) throw new Error('replay_invalid');
    const m = ALPHA.indexOf(p[0]);
    if (m < 0 || m > INPUT_MASK) throw new Error('replay_invalid');
    const cs = p.slice(1);
    if (!/^[0-9a-z]+$/.test(cs)) throw new Error('replay_invalid');
    const c = parseInt(cs, 36);
    if (!(c >= 1)) throw new Error('replay_invalid');
    total += c;
    if (total > MAX_RACE_TICKS) throw new Error('replay_too_long');
    runs.push(m, c);
  }
  const out = new Uint8Array(total);
  let k = 0;
  for (let r = 0; r < runs.length; r += 2) {
    out.fill(runs[r], k, k + runs[r + 1]);
    k += runs[r + 1];
  }
  return out;
}

/** Styringsfølsomhed gemmes som heltal 5..15 (= 0.5..1.5), så den er eksakt. */
export const sensToInt = (s) => Math.max(5, Math.min(15, Math.round(s * 10)));
export const intToSens = (i) => Math.max(5, Math.min(15, i | 0)) / 10;

export function makeReplay(trackId, inputs, sens) {
  return { v: SIM_VERSION, track: trackId, sens: sensToInt(sens), data: encodeInputs(inputs) };
}
