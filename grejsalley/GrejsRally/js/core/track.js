/* =====================================================================
   GREJSRALLY - core/track.js
   Bygger en bane ud fra en liste af segmenter og svarer på "hvor er
   bilen, hvor højt er underlaget, og hvad kører den på?".

   Banerne er ÅBNE rallyveje: der er ingen vægge eller bander. Ved siden
   af vejen ligger en rabat og derefter terræn (græs, grus, sne ...), som
   bilen frit kan køre ud på. Underlaget blandes glidende, så der aldrig
   sker et brat stop ved vejkanten.

   Smutveje (branches) er rigtige, kørbare stier gennem landskabet, som
   forbinder to steder på hovedvejen. Checkpoints er porte på tværs af
   vejen; en smutvej må aldrig springe en port over (kontrolleres her),
   så alle tilladte ruter giver gyldige tider.

   Alt er deterministisk (kun + - * / og sqrt), så server og browser
   beregner præcis samme bane, samme terræn og samme tider.

   Koordinater: y er op. Retning (yaw) 0 peger mod +z; positiv yaw drejer
   mod venstre. Fremad = (sin yaw, cos yaw), højre = (-cos yaw, sin yaw).
   ===================================================================== */
import { dsin, dcos, clamp, smoothstep, DEG, valueNoise, hashString } from './dmath.js';
import { generateScenery } from './scenery.js';
import { OFFROAD } from './offroad.js';

/* Underlag. Værdierne er FÆLLES for alle biler.
   grip = sidegreb, traction = trækkraft, drag = rullemodstand (faktor),
   slow = ekstra fartafhængig modstand (1/s) - får bilen til at miste fart
   gradvist på græs, mudder osv. uden at stoppe brat. */
export const SURFACES = Object.freeze([
  Object.freeze({ id: 0, key: 'asphalt', name: 'Asfalt', grip: 1.0, traction: 1.0, drag: 1.0, slow: 0 }),
  Object.freeze({ id: 1, key: 'gravel', name: 'Grus', grip: 0.76, traction: 0.92, drag: 1.3, slow: 0.025 }),
  Object.freeze({ id: 2, key: 'dirt', name: 'Jord', grip: 0.8, traction: 0.85, drag: 1.5, slow: 0.07 }),
  Object.freeze({ id: 3, key: 'snow', name: 'Sne', grip: 0.62, traction: 0.8, drag: 1.25, slow: 0.04 }),
  Object.freeze({ id: 4, key: 'ice', name: 'Is', grip: 0.47, traction: 0.7, drag: 0.8, slow: 0 }),
  Object.freeze({ id: 5, key: 'grass', name: 'Græs', grip: 0.66, traction: 0.62, drag: 2.0, slow: 0.4 }),
  Object.freeze({ id: 6, key: 'mud', name: 'Mudder', grip: 0.52, traction: 0.5, drag: 3.0, slow: 0.62 }),
  Object.freeze({ id: 7, key: 'sand', name: 'Sand', grip: 0.6, traction: 0.6, drag: 2.2, slow: 0.45 }),
  Object.freeze({ id: 8, key: 'deepsnow', name: 'Dyb sne', grip: 0.5, traction: 0.56, drag: 2.4, slow: 0.5 }),
]);
export const SURFACE_BY_KEY = Object.freeze(Object.fromEntries(SURFACES.map((s) => [s.key, s.id])));

export { OFFROAD };

const STEP = 2; // meter mellem samples
const PRE_START = 12; // vej bag startlinjen
const RUNOFF = 90; // udløbszone efter mål
const SMOOTH = 6; // samples i hver retning ved udglatning af bredde/banking
const GRID = 4; // terrængitter (meter)
const CAND = 8; // celle i opslagstabellen for nærmeste vejstykke

/**
 * Bygger en bane-geometri ud fra en banedefinition. Selve terrænet og
 * forhindringerne bygges først, når de skal bruges (prepareTrack), så
 * fx menuens bane-miniaturer er hurtige.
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
  const smoothArr = (arr) => {
    const out = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let sum = 0, cnt = 0;
      for (let k = -SMOOTH; k <= SMOOTH; k++) {
        const j = clamp(i + k, 0, n - 1);
        sum += arr[j]; cnt++;
      }
      out[i] = sum / cnt;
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
    w: smoothArr(ws),
    bank: smoothArr(banks),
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
    gates: [],
    branches: [],
    seed: hashString(def.id),
    offroadSurf: SURFACE_BY_KEY[def.offroad || 'grass'],
    shoulderSurf: SURFACE_BY_KEY[def.shoulder || (def.surface === 'asphalt' || !def.surface ? 'gravel' : def.surface)],
    shoulderW: def.shoulderWidth != null ? def.shoulderWidth : 2.2,
    bumps: def.bumps != null ? def.bumps : 0.7,
    terrain: null, // bygges af prepareTrack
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
  track.gates = track.checkpoints.map((i) => ({
    i, x: track.x[i], z: track.z[i], tx: track.tx[i], tz: track.tz[i], hw: track.w[i] + OFFROAD.gateExtra,
  }));

  (def.branches || []).forEach((b, k) => track.branches.push(buildBranch(track, b, k)));
  return track;
}

/** Sample-indeks for et punkt angivet som [segment, brøkdel] i banedefinitionen. */
function sampleOf(track, [seg, frac]) {
  let first = -1, last = -1;
  for (let i = 0; i < track.n; i++) {
    if (track.segId[i] === seg + 1) { if (first < 0) first = i; last = i; }
  }
  if (first < 0) throw new Error(`${track.id}: ukendt segment ${seg}`);
  return first + Math.round((last - first) * clamp(frac, 0, 1));
}

/**
 * En smutvej: en blød kurve (Hermite) fra et sted på hovedvejen til et
 * senere sted, resamplet hver 2 m. { from:[seg,frac], to:[seg,frac],
 * surface, width, bend, name }
 */
function buildBranch(track, b, k) {
  const a = sampleOf(track, b.from), c = sampleOf(track, b.to);
  if (c <= a + 4) throw new Error(`${track.id}: smutvej ${k} går baglæns`);
  for (const ci of track.checkpoints) {
    if (ci > a && ci < c) throw new Error(`${track.id}: smutvej ${k} springer et checkpoint over`);
  }
  const x0 = track.x[a], z0 = track.z[a], x1 = track.x[c], z1 = track.z[c];
  const dx = x1 - x0, dz = z1 - z0;
  const D = Math.sqrt(dx * dx + dz * dz);
  const L = D * (b.bend != null ? b.bend : 0.7);
  const t0x = dsin(track.yaw[a]) * L, t0z = dcos(track.yaw[a]) * L;
  const t1x = dsin(track.yaw[c]) * L, t1z = dcos(track.yaw[c]) * L;
  // Fin kurve, derefter resampling med ens afstand.
  const fine = [];
  const N = 400;
  for (let i = 0; i <= N; i++) {
    const t = i / N, t2 = t * t, t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
    fine.push([h00 * x0 + h10 * t0x + h01 * x1 + h11 * t1x, h00 * z0 + h10 * t0z + h01 * z1 + h11 * t1z]);
  }
  const bx = [fine[0][0]], bz = [fine[0][1]];
  let acc = 0;
  for (let i = 1; i <= N; i++) {
    const ex = fine[i][0] - fine[i - 1][0], ez = fine[i][1] - fine[i - 1][1];
    acc += Math.sqrt(ex * ex + ez * ez);
    if (acc >= STEP || i === N) { bx.push(fine[i][0]); bz.push(fine[i][1]); acc = 0; }
  }
  const n = bx.length;
  const br = {
    k, name: b.name || 'Smutvej', from: a, to: c, n,
    x: Float64Array.from(bx), z: Float64Array.from(bz),
    tx: new Float64Array(n), tz: new Float64Array(n), len: new Float64Array(n),
    w: (b.width || 6) / 2,
    surf: SURFACE_BY_KEY[b.surface || 'gravel'],
    length: 0,
  };
  for (let i = 0; i < n - 1; i++) {
    const ex = br.x[i + 1] - br.x[i], ez = br.z[i + 1] - br.z[i];
    const l = Math.sqrt(ex * ex + ez * ez) || 1e-6;
    br.len[i] = l; br.tx[i] = ex / l; br.tz[i] = ez / l;
    br.length += l;
  }
  br.tx[n - 1] = br.tx[n - 2]; br.tz[n - 1] = br.tz[n - 2]; br.len[n - 1] = br.len[n - 2];
  br.mainLength = track.s[c] - track.s[a];
  return br;
}

/* ---------------------------------------------------------------------
   Terræn og opslagstabeller
   --------------------------------------------------------------------- */

/** Afstand² fra (px,pz) til linjestykket a->b. */
function segDist2(px, pz, ax, az, bx, bz) {
  const ex = bx - ax, ez = bz - az;
  const l2 = ex * ex + ez * ez;
  let t = l2 > 0 ? ((px - ax) * ex + (pz - az) * ez) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + ex * t - px, qz = az + ez * t - pz;
  return qx * qx + qz * qz;
}

/**
 * Opslagstabel: for hver celle de linjestykker, der kan være nærmest for
 * et punkt i cellen. segs = [{ax,az,bx,bz,id}]; maxR = ignorér stykker
 * længere væk end dette (Infinity = altid mindst ét).
 */
function buildCandidates(T, segs, maxR) {
  const { cx0, cz0, cnx, cnz } = T;
  const hd2 = CAND * 1.4143;
  const offs = new Int32Array(cnx * cnz + 1);
  const list = [];
  for (let iz = 0; iz < cnz; iz++) {
    for (let ix = 0; ix < cnx; ix++) {
      const px = cx0 + (ix + 0.5) * CAND, pz = cz0 + (iz + 0.5) * CAND;
      let dmin = Infinity;
      const d = new Float64Array(segs.length);
      for (let k = 0; k < segs.length; k++) {
        const s = segs[k];
        d[k] = Math.sqrt(segDist2(px, pz, s.ax, s.az, s.bx, s.bz));
        if (d[k] < dmin) dmin = d[k];
      }
      offs[iz * cnx + ix] = list.length;
      if (dmin - hd2 <= maxR) {
        const lim = dmin + hd2;
        for (let k = 0; k < segs.length; k++) if (d[k] <= lim) list.push(segs[k].id);
      }
    }
  }
  offs[cnx * cnz] = list.length;
  return { offs, list: Int32Array.from(list) };
}

/** Bygger terrængitter, opslagstabeller og forhindringer (én gang pr. bane). */
export function prepareTrack(track) {
  if (track.terrain) return track;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, wMax = 0;
  for (let i = 0; i < track.n; i++) {
    if (track.x[i] < minX) minX = track.x[i];
    if (track.x[i] > maxX) maxX = track.x[i];
    if (track.z[i] < minZ) minZ = track.z[i];
    if (track.z[i] > maxZ) maxZ = track.z[i];
    if (track.w[i] > wMax) wMax = track.w[i];
  }
  for (const b of track.branches) for (let i = 0; i < b.n; i++) {
    if (b.x[i] < minX) minX = b.x[i];
    if (b.x[i] > maxX) maxX = b.x[i];
    if (b.z[i] < minZ) minZ = b.z[i];
    if (b.z[i] > maxZ) maxZ = b.z[i];
  }
  const M = OFFROAD.outOfBounds + wMax + 40;
  const T = {};
  T.minX = minX; T.maxX = maxX; T.minZ = minZ; T.maxZ = maxZ; T.margin = M;
  // Terrængitter
  T.gx0 = Math.floor((minX - M) / GRID) * GRID;
  T.gz0 = Math.floor((minZ - M) / GRID) * GRID;
  T.gnx = Math.ceil((maxX + M - T.gx0) / GRID) + 1;
  T.gnz = Math.ceil((maxZ + M - T.gz0) / GRID) + 1;
  // Grundhøjde: vejens højde vægtet efter afstand (glat landskab, der følger banen).
  const sub = [];
  for (let i = 0; i < track.n; i += 3) if (!track.gap[i]) sub.push(i);
  const h = new Float64Array(T.gnx * T.gnz);
  for (let iz = 0; iz < T.gnz; iz++) {
    const pz = T.gz0 + iz * GRID;
    for (let ix = 0; ix < T.gnx; ix++) {
      const px = T.gx0 + ix * GRID;
      let sw = 0, sy = 0;
      for (let k = 0; k < sub.length; k++) {
        const i = sub[k];
        const dx = track.x[i] - px, dz = track.z[i] - pz;
        const q = dx * dx + dz * dz + 36;
        const w = 1 / (q * q);
        sw += w; sy += w * track.y[i];
      }
      h[iz * T.gnx + ix] = sy / sw;
    }
  }
  T.h = h;
  // Opslagstabeller
  T.cx0 = Math.floor((minX - M) / CAND) * CAND;
  T.cz0 = Math.floor((minZ - M) / CAND) * CAND;
  T.cnx = Math.ceil((maxX + M - T.cx0) / CAND);
  T.cnz = Math.ceil((maxZ + M - T.cz0) / CAND);
  const mainSegs = [];
  for (let i = 0; i < track.n - 1; i++) mainSegs.push({ ax: track.x[i], az: track.z[i], bx: track.x[i + 1], bz: track.z[i + 1], id: i });
  T.main = buildCandidates(T, mainSegs, Infinity);
  const brSegs = [];
  track.branches.forEach((b, k) => {
    for (let i = 0; i < b.n - 1; i++) brSegs.push({ ax: b.x[i], az: b.z[i], bx: b.x[i + 1], bz: b.z[i + 1], id: k * 65536 + i });
  });
  T.branch = brSegs.length ? buildCandidates(T, brSegs, OFFROAD.branchBounds + 12) : null;
  track.terrain = T;
  T.scenery = generateScenery(track);
  return track;
}

/** Glat grundhøjde (bilineær i terrængitteret). */
export function terrainBase(track, x, z) {
  const T = track.terrain;
  let fx = (x - T.gx0) / GRID, fz = (z - T.gz0) / GRID;
  fx = fx < 0 ? 0 : fx > T.gnx - 1.001 ? T.gnx - 1.001 : fx;
  fz = fz < 0 ? 0 : fz > T.gnz - 1.001 ? T.gnz - 1.001 : fz;
  const ix = Math.floor(fx), iz = Math.floor(fz);
  const u = fx - ix, v = fz - iz;
  const k = iz * T.gnx + ix;
  const a = T.h[k], b = T.h[k + 1], c = T.h[k + T.gnx], d = T.h[k + T.gnx + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Små bump i terrænet (meter, ca. ±0.5 * amp). */
export function bumpNoise(track, x, z) {
  return valueNoise(x * 0.045, z * 0.045, track.seed) * 0.7 + valueNoise(x * 0.13, z * 0.13, track.seed + 7) * 0.3 - 0.5;
}

/** Opretter et genbrugeligt svar-objekt til queryTrack. */
export function makeQuery() {
  return {
    idx: 0, t: 0, s: 0, lat: 0, edge: 0, y: 0, refY: 0, w: 6, bank: 0, slope: 0, tx: 0, tz: 1,
    gx: 0, gz: 0, gap: false, hole: false, oob: false,
    surf: 0, grip: 1, traction: 1, drag: 1, slow: 0,
    branch: -1, branchEdge: Infinity, onRoad: true,
  };
}

const NO_HOLE = -1e9;

/**
 * Finder nærmeste punkt på hovedvejen (og evt. en smutvej) for (x, z) og
 * beregner underlagets højde, hældning (gx, gz = dh/dx, dh/dz) og
 * blandede køreegenskaber. Kræver prepareTrack(track).
 */
export function queryTrack(track, x, z, out) {
  const T = track.terrain;
  let cix = Math.floor((x - T.cx0) / CAND), ciz = Math.floor((z - T.cz0) / CAND);
  cix = cix < 0 ? 0 : cix >= T.cnx ? T.cnx - 1 : cix;
  ciz = ciz < 0 ? 0 : ciz >= T.cnz ? T.cnz - 1 : ciz;
  const cell = ciz * T.cnx + cix;

  /* ---- Hovedvejen ---- */
  let best = 0, bestD = Infinity, bestT = 0;
  const M = T.main;
  for (let p = M.offs[cell], pe = M.offs[cell + 1]; p < pe; p++) {
    const i = M.list[p];
    const ax = track.x[i], az = track.z[i];
    const tx = track.tx[i], tz = track.tz[i], l = track.len[i];
    let t = ((x - ax) * tx + (z - az) * tz) / l;
    t = t < 0 ? 0 : t > 1 ? 1 : t; // vejen slutter ved enderne - ingen forlængelse
    const px = ax + tx * l * t, pz = az + tz * l * t;
    const d = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d < bestD || (d === bestD && i < best)) { bestD = d; best = i; bestT = t; }
  }
  const i = best, t = bestT;
  const tc = clamp(t, 0, 1);
  const j = i + 1;
  let tx = track.tx[i] + (track.tx[j] - track.tx[i]) * tc;
  let tz = track.tz[i] + (track.tz[j] - track.tz[i]) * tc;
  const tl = Math.sqrt(tx * tx + tz * tz) || 1;
  tx /= tl; tz /= tl;
  const cx = track.x[i] + track.tx[i] * track.len[i] * t;
  const cz = track.z[i] + track.tz[i] * track.len[i] * t;
  // Sidelæns afstand: fortegn fra højre-vektoren (-tz, tx), størrelse = sand afstand til vejen.
  const side = (x - cx) * -tz + (z - cz) * tx < 0 ? -1 : 1;
  const alat = Math.sqrt(bestD);
  const lat = side * alat;
  const yc = track.y[i] + (track.y[j] - track.y[i]) * tc;
  const bank = track.bank[i] + (track.bank[j] - track.bank[i]) * tc;
  const w = track.w[i] + (track.w[j] - track.w[i]) * tc;
  const slope = track.slope[i];
  const gap = track.gap[tc < 0.5 ? i : j] === 1;
  const roadSurf = track.surf[tc < 0.5 ? i : j];
  const e = alat - w; // afstand fra vejkanten (negativ = på vejen)

  out.idx = i; out.t = t; out.s = track.s[i] + track.len[i] * t;
  out.lat = lat; out.edge = e; out.refY = yc; out.w = w; out.bank = bank; out.slope = slope;
  out.tx = tx; out.tz = tz; out.gap = gap;

  /* ---- Smutveje ---- */
  let be = Infinity, bk = -1;
  if (T.branch) {
    const B = T.branch;
    for (let p = B.offs[cell], pe = B.offs[cell + 1]; p < pe; p++) {
      const id = B.list[p];
      const k = (id / 65536) | 0, m = id - k * 65536;
      const br = track.branches[k];
      const d = Math.sqrt(segDist2(x, z, br.x[m], br.z[m], br.x[m + 1], br.z[m + 1])) - br.w;
      if (d < be) { be = d; bk = k; }
    }
  }
  out.branch = bk; out.branchEdge = be;

  /* ---- Underlag (glidende blanding) ---- */
  const S = SURFACES;
  const road = S[roadSurf], sh = S[track.shoulderSurf], off = S[track.offroadSurf];
  const kRoad = 1 - smoothstep((e + 0.6) / 1.4);
  const kOff = smoothstep((e - track.shoulderW) / 1.5);
  const kBr = bk >= 0 ? (1 - smoothstep((be + 0.6) / 1.4)) * (1 - kRoad) : 0;
  const mix = (f) => {
    let v = sh[f] + (off[f] - sh[f]) * kOff;
    if (kBr > 0) v += (S[track.branches[bk].surf][f] - v) * kBr;
    return v + (road[f] - v) * kRoad;
  };
  out.grip = mix('grip');
  out.traction = mix('traction');
  out.drag = mix('drag');
  out.slow = mix('slow');
  out.surf = kRoad >= 0.5 ? roadSurf : kBr >= 0.5 ? track.branches[bk].surf : kOff >= 0.5 ? track.offroadSurf : track.shoulderSurf;
  out.onRoad = kRoad >= 0.5;

  /* ---- Højde og hældning ---- */
  const hole = gap && !(kBr >= 0.5) && e < OFFROAD.outOfBounds;
  out.hole = hole;
  if (hole) {
    out.y = NO_HOLE; out.gx = 0; out.gz = 0;
  } else if (e <= 0) {
    out.y = yc + lat * bank;
    out.gx = slope * tx + bank * -tz;
    out.gz = slope * tz + bank * tx;
  } else {
    let amp = track.bumps * smoothstep((e - 3) / 22);
    if (bk >= 0) amp *= 0.25 + 0.75 * smoothstep(be / 6);
    const H = terrainBase(track, x, z) + amp * 2 * bumpNoise(track, x, z);
    const hh = 0.5;
    const gHx = (terrainBase(track, x + hh, z) - terrainBase(track, x - hh, z) + amp * 2 * (bumpNoise(track, x + hh, z) - bumpNoise(track, x - hh, z))) / (2 * hh);
    const gHz = (terrainBase(track, x, z + hh) - terrainBase(track, x, z - hh) + amp * 2 * (bumpNoise(track, x, z + hh) - bumpNoise(track, x, z - hh))) / (2 * hh);
    const edgeY = yc + side * w * bank;
    const B = OFFROAD.heightBlend;
    const u = e / B;
    const k = smoothstep(u);
    const dk = u < 1 ? (6 * u * (1 - u)) / B : 0;
    out.y = edgeY + (H - edgeY) * k;
    const rX = -tz * side, rZ = tx * side; // udad fra vejen
    out.gx = slope * tx * (1 - k) + gHx * k + (H - edgeY) * dk * rX;
    out.gz = slope * tz * (1 - k) + gHz * k + (H - edgeY) * dk * rZ;
  }
  out.oob = e > OFFROAD.outOfBounds && !(be < OFFROAD.branchBounds);
  return out;
}

/** Underlagets højde i (x, z) - til grafikken. Huller giver null. */
export function groundHeight(track, x, z, q = makeQuery()) {
  queryTrack(track, x, z, q);
  return q.hole ? null : q.y;
}

/** Position og retning på midterlinjen ved sample-indeks i (bruges ved start/respawn). */
export function poseAt(track, i) {
  return { x: track.x[i], y: track.y[i], z: track.z[i], yaw: track.yaw[i] };
}
