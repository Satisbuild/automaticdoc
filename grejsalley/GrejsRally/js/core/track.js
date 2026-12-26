/* =====================================================================
   GREJSRALLY - core/track.js
   Bygger en bane ud fra en liste af segmenter (lige stykker, sving,
   stigninger, ramper, huller) og svarer på "hvor på banen er bilen?".

   Banen samples hver ~2 m langs midterlinjen. Hver sample har position,
   højde, retning, halv bredde, hældning på tværs (banking), underlag og
   om der er et hul (ingen vej) her. Alt er deterministisk (dmath), så
   server og browser bygger præcis samme bane.

   Koordinater: y er op. Retning (yaw) 0 peger mod +z; positiv yaw drejer
   mod venstre. Fremad = (sin yaw, cos yaw), højre = (-cos yaw, sin yaw).
   ===================================================================== */
import { dsin, dcos, clamp, smoothstep, DEG } from './dmath.js';

export const SURFACES = Object.freeze([
  // id er indeks i listen. grip/traction er fælles for ALLE biler.
  Object.freeze({ id: 0, key: 'asphalt', name: 'Asfalt', grip: 1.0, traction: 1.0, drag: 1.0 }),
  Object.freeze({ id: 1, key: 'gravel', name: 'Grus', grip: 0.8, traction: 0.9, drag: 1.35 }),
  Object.freeze({ id: 2, key: 'dirt', name: 'Jord', grip: 0.86, traction: 0.93, drag: 1.2 }),
  Object.freeze({ id: 3, key: 'snow', name: 'Sne', grip: 0.66, traction: 0.82, drag: 1.25 }),
  Object.freeze({ id: 4, key: 'ice', name: 'Is', grip: 0.5, traction: 0.72, drag: 0.8 }),
]);
export const SURFACE_BY_KEY = Object.freeze(Object.fromEntries(SURFACES.map((s) => [s.key, s.id])));

const STEP = 2; // meter mellem samples
const PRE_START = 12; // vej bag startlinjen
const RUNOFF = 90; // udløbszone efter mål
const SMOOTH = 6; // samples i hver retning ved udglatning af bredde/banking

/**
 * Bygger en bane-geometri ud fra en banedefinition.
 * @returns {Track}
 */
export function buildTrack(def) {
  const xs = [], zs = [], ys = [], yaws = [], ws = [], banks = [], surfs = [], gaps = [], curvs = [], cpFlags = [], segIds = [];

  let x = def.start ? def.start.x || 0 : 0;
  let z = def.start ? def.start.z || 0 : 0;
  let y = def.start ? def.start.y || 0 : 0;
  let yaw = (def.start ? def.start.heading || 0 : 0) * DEG;
  const baseW = (def.width || 12) / 2;
  const baseSurf = SURFACE_BY_KEY[def.surface || 'asphalt'];

  const push = (curv, w, bank, surf, gap, segId) => {
    xs.push(x); zs.push(z); ys.push(y); yaws.push(yaw);
    ws.push(w); banks.push(bank); surfs.push(surf); gaps.push(gap ? 1 : 0); curvs.push(curv);
    cpFlags.push(0); segIds.push(segId);
  };

  // Vej bag startlinjen: bygges baglæns, så startlinjen ligger præcis i def.start.
  const fx0 = dsin(yaw), fz0 = dcos(yaw);
  const preN = Math.round(PRE_START / STEP);
  for (let i = preN; i > 0; i--) {
    xs.push(x - fx0 * STEP * i); zs.push(z - fz0 * STEP * i); ys.push(y); yaws.push(yaw);
    ws.push(baseW); banks.push(0); surfs.push(baseSurf); gaps.push(0); curvs.push(0); cpFlags.push(0); segIds.push(-1);
  }
  const startIndex = xs.length;
  push(0, baseW, 0, baseSurf, false, 0);

  const segs = def.segments.concat([{ type: 'straight', len: RUNOFF, runoff: true }]);
  let finishIndex = -1;
  segs.forEach((seg, si) => {
    const isTurn = seg.type === 'turn';
    const ang = isTurn ? (seg.angle || 0) * DEG : 0; // + = venstre
    const len = isTurn ? Math.abs(ang) * seg.radius : seg.len;
    const n = Math.max(1, Math.round(len / STEP));
    const ds = len / n;
    const curv = isTurn ? ang / len : 0;
    const y0 = y, dy = seg.dy || 0;
    const linear = seg.profile === 'linear';
    const w = (seg.width || def.width || 12) / 2;
    const surf = seg.surface ? SURFACE_BY_KEY[seg.surface] : baseSurf;
    // Positiv bank-værdi i definitionen = yderkanten hæves. Venstresving -> højre side op.
    const bank = isTurn ? (seg.bank || 0) * (ang > 0 ? 1 : -1) : seg.bank || 0;
    const dTheta = ang / n;
    for (let i = 1; i <= n; i++) {
      if (isTurn) {
        const chord = 2 * seg.radius * dsin(Math.abs(dTheta) / 2);
        const mid = yaw + dTheta / 2;
        x += dsin(mid) * chord;
        z += dcos(mid) * chord;
        yaw += dTheta;
      } else {
        x += dsin(yaw) * ds;
        z += dcos(yaw) * ds;
      }
      const t = i / n;
      y = y0 + dy * (linear ? t : smoothstep(t));
      push(curv, w, bank, surf, !!seg.gap, si + 1);
    }
    if (seg.drop) y -= seg.drop; // brat fald efter segmentet (afsats/hop)
    if (seg.cp) cpFlags[cpFlags.length - 1] = 1;
    if (si === segs.length - 2) finishIndex = xs.length - 1; // sidste rigtige segment slutter i mål
  });

  const n = xs.length;
  const smoothArr = (arr, keepGaps) => {
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let sum = 0, cnt = 0;
      for (let k = -SMOOTH; k <= SMOOTH; k++) {
        const j = clamp(i + k, 0, n - 1);
        sum += arr[j]; cnt++;
      }
      out[i] = keepGaps && gaps[i] ? arr[i] : sum / cnt;
    }
    return out;
  };

  const track = {
    id: def.id,
    def,
    n,
    x: Float64Array.from(xs),
    z: Float64Array.from(zs),
    y: Float64Array.from(ys),
    yaw: Float64Array.from(yaws),
    w: smoothArr(ws, false),
    bank: smoothArr(banks, false),
    curv: Float64Array.from(curvs),
    surf: Uint8Array.from(surfs),
    gap: Uint8Array.from(gaps),
    segId: Int16Array.from(segIds),
    tx: new Float64Array(n),
    tz: new Float64Array(n),
    len: new Float64Array(n), // længde af segmentet i -> i+1 (vandret)
    s: new Float64Array(n), // kumuleret distance
    slope: new Float64Array(n), // dy/ds for segmentet i -> i+1
    startIndex,
    finishIndex,
    checkpoints: [], // sample-indekser, inkl. mål til sidst
    cpS: [],
  };

  for (let i = 0; i < n - 1; i++) {
    const dx = track.x[i + 1] - track.x[i];
    const dz = track.z[i + 1] - track.z[i];
    const l = Math.sqrt(dx * dx + dz * dz) || 1e-6;
    track.len[i] = l;
    track.tx[i] = dx / l;
    track.tz[i] = dz / l;
    track.slope[i] = (track.y[i + 1] - track.y[i]) / l;
    track.s[i + 1] = track.s[i] + l;
  }
  track.tx[n - 1] = track.tx[n - 2];
  track.tz[n - 1] = track.tz[n - 2];
  track.len[n - 1] = track.len[n - 2];
  track.slope[n - 1] = 0;

  for (let i = 0; i < n; i++) if (cpFlags[i] && i < finishIndex) track.checkpoints.push(i);
  track.checkpoints.push(finishIndex);
  track.cpS = track.checkpoints.map((i) => track.s[i]);
  track.startS = track.s[startIndex];
  track.length = track.s[finishIndex] - track.startS;
  return track;
}

/** Opretter et genbrugeligt svar-objekt til queryTrack. */
export function makeQuery() {
  return { idx: 0, t: 0, s: 0, lat: 0, y: 0, refY: 0, w: 6, surf: 0, gap: false, slope: 0, bank: 0, tx: 0, tz: 1 };
}

/**
 * Finder nærmeste punkt på banen for (x, z), søgt lokalt omkring `hint`.
 * Lokal søgning gør, at banen gerne må krydse sig selv (broer) - bilen
 * "følger" altid det stykke vej, den er på.
 */
export function queryTrack(track, x, z, hint, out) {
  const n1 = track.n - 1;
  const lo = clamp(hint - 4, 0, n1 - 1);
  const hi = clamp(hint + 6, 0, n1 - 1);
  let best = -1, bestD = Infinity, bestT = 0;
  for (let i = lo; i <= hi; i++) {
    const ax = track.x[i], az = track.z[i];
    const tx = track.tx[i], tz = track.tz[i], l = track.len[i];
    let t = ((x - ax) * tx + (z - az) * tz) / l;
    if (t < 0) t = i === 0 ? t : 0;
    else if (t > 1) t = i === n1 - 1 ? t : 1;
    const px = ax + tx * l * t, pz = az + tz * l * t;
    const d = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d < bestD) { bestD = d; best = i; bestT = t; }
  }
  const i = best;
  const t = bestT;
  const tc = clamp(t, 0, 1);
  // Tangent og bredde interpoleres mellem samples, så væggene er glatte.
  const j = i + 1;
  let tx = track.tx[i] + (track.tx[j] - track.tx[i]) * tc;
  let tz = track.tz[i] + (track.tz[j] - track.tz[i]) * tc;
  const tl = Math.sqrt(tx * tx + tz * tz) || 1;
  tx /= tl; tz /= tl;
  const cx = track.x[i] + track.tx[i] * track.len[i] * t;
  const cz = track.z[i] + track.tz[i] * track.len[i] * t;
  // højre = (-tz, tx)
  const lat = (x - cx) * -tz + (z - cz) * tx;
  const yc = track.y[i] + (track.y[j] - track.y[i]) * tc;
  const bank = track.bank[i] + (track.bank[j] - track.bank[i]) * tc;
  out.idx = i;
  out.t = t;
  out.s = track.s[i] + track.len[i] * t;
  out.lat = lat;
  out.refY = yc;
  out.gap = track.gap[tc < 0.5 ? i : j] === 1;
  out.y = yc + lat * bank;
  out.w = track.w[i] + (track.w[j] - track.w[i]) * tc;
  out.surf = track.surf[tc < 0.5 ? i : j];
  out.slope = track.slope[i];
  out.bank = bank;
  out.tx = tx;
  out.tz = tz;
  return out;
}

/** Position og retning på midterlinjen ved sample-indeks i (bruges ved start/respawn). */
export function poseAt(track, i) {
  return { x: track.x[i], y: track.y[i], z: track.z[i], yaw: track.yaw[i] };
}
