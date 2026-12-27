/* =====================================================================
   GREJSRALLY - core/scenery.js
   Træer, sten og gårde i den del af landskabet, som bilen kan nå.

   Placeringen er deterministisk (samme frø som banen), fordi bilen kan
   køre ind i dem, når den kører ud over vejkanten - serveren skal derfor
   kende dem præcis som browseren. Pynt længere ude, som bilen aldrig kan
   nå, laves af grafikken alene (render/trackMesh.js).

   Ingen forhindringer står på vejen, på smutvejene eller ved portene.
   ===================================================================== */
import { rng, dsin, dcos, valueNoise, TAU } from './dmath.js';
import { queryTrack, makeQuery } from './track.js';
import { OFFROAD } from './offroad.js';

export const KIND = Object.freeze({ TREE: 0, ROCK: 1, HOUSE: 2, BARN: 3, SILO: 4 });
export const CAR_RADIUS = 1.05;
export const SCENERY_REACH = OFFROAD.outOfBounds + 10; // længere ude kan bilen ikke komme
const CELL = 10;
const key = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);

/**
 * Genererer forhindringer for en bane. Konfiguration i banedefinitionen:
 * scenery: { trees, forest, conifer, rocks, farms, clear }
 *   trees   træer pr. 100 m vej pr. side (i skovområder)
 *   forest  andel af landskabet, der er skov (0..1)
 *   conifer andel nåletræer (0..1)
 *   rocks   sten pr. 100 m pr. side
 *   farms   antal gårde (hus + lade + silo)
 *   clear   fri zone fra vejkanten (meter)
 */
export function generateScenery(track) {
  const cfg = { trees: 8, forest: 0.4, conifer: 0.3, rocks: 1.2, farms: 1, clear: 4, ...(track.def.scenery || {}) };
  const r = rng((track.seed ^ 0x5bd1e995) >>> 0);
  const list = [];
  const grid = new Map();
  const q = makeQuery();
  const maxR = { v: 0 };

  const add = (o) => {
    list.push(o);
    const k = key(Math.floor(o.x / CELL), Math.floor(o.z / CELL));
    let cellList = grid.get(k);
    if (!cellList) { cellList = []; grid.set(k, cellList); }
    cellList.push(list.length - 1);
    if (o.br > maxR.v) maxR.v = o.br;
  };
  const free = (x, z, rad) => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const cl = grid.get(key(cx + dx, cz + dz));
      if (!cl) continue;
      for (const idx of cl) {
        const o = list[idx];
        const ex = o.x - x, ez = o.z - z;
        const m = o.br + rad;
        if (ex * ex + ez * ez < m * m) return false;
      }
    }
    return true;
  };
  const nearGate = (x, z, rad) => {
    for (const g of track.gates) {
      const ex = g.x - x, ez = g.z - z;
      if (ex * ex + ez * ez < (g.hw + 6 + rad) * (g.hw + 6 + rad)) return true;
    }
    const ex = track.x[track.startIndex] - x, ez = track.z[track.startIndex] - z;
    return ex * ex + ez * ez < (track.w[track.startIndex] + 14 + rad) * (track.w[track.startIndex] + 14 + rad);
  };
  const site = (x, z, clearance, rad) => {
    queryTrack(track, x, z, q);
    if (q.gap || q.hole || q.oob) return false;
    if (q.edge < clearance + rad || q.edge > SCENERY_REACH) return false;
    if (q.branchEdge < clearance * 0.6 + 1.5 + rad) return false;
    if (nearGate(x, z, rad)) return false;
    return true;
  };
  const forestAt = (x, z) => valueNoise(x / 115, z / 115, track.seed + 31) > 1 - cfg.forest;
  const n = track.n;

  /* ---- Gårde først (de fylder mest) ---- */
  for (let f = 0; f < cfg.farms; f++) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const i = track.startIndex + 20 + Math.floor(r() * Math.max(1, track.finishIndex - track.startIndex - 40));
      const side = r() < 0.5 ? -1 : 1;
      const rx = -dcos(track.yaw[i]) * side, rz = dsin(track.yaw[i]) * side;
      const fx = dsin(track.yaw[i]), fz = dcos(track.yaw[i]);
      const e = 18 + r() * (OFFROAD.outOfBounds - 26);
      const hx = track.x[i] + rx * (track.w[i] + e), hz = track.z[i] + rz * (track.w[i] + e);
      // Huset vender gavlen mod vejen.
      const rot = track.yaw[i] + (r() - 0.5) * 0.3;
      const along = (r() < 0.5 ? -1 : 1) * (14 + r() * 4);
      const bx = hx + fx * along + rx * 6, bz = hz + fz * along + rz * 6;
      const sx = bx + fx * 9 * Math.sign(along) + rx * 2, sz = bz + fz * 9 * Math.sign(along) + rz * 2;
      const parts = [
        { k: KIND.HOUSE, x: hx, z: hz, hx: 3.2, hz: 4.4, rot },
        { k: KIND.BARN, x: bx, z: bz, hx: 4.6, hz: 6.4, rot: rot + 1.5707963267948966 },
        { k: KIND.SILO, x: sx, z: sz, r: 2.0 },
      ];
      let ok = true;
      for (const p of parts) {
        p.br = p.r != null ? p.r : Math.sqrt(p.hx * p.hx + p.hz * p.hz);
        if (!site(p.x, p.z, 6, p.br) || !free(p.x, p.z, p.br + 2)) { ok = false; break; }
      }
      if (!ok) continue;
      for (const p of parts) {
        if (p.rot != null) { p.ux = dcos(p.rot); p.uz = -dsin(p.rot); p.vx = dsin(p.rot); p.vz = dcos(p.rot); }
        p.v = Math.floor(r() * 4);
        add(p);
      }
      break;
    }
  }

  /* ---- Træer ---- */
  const reachSpan = SCENERY_REACH - cfg.clear;
  const treeRate = cfg.trees * 0.02 * 1.7;
  for (let i = 0; i < n; i++) {
    for (const side of [-1, 1]) {
      if (r() >= treeRate) continue;
      const u = r();
      const e = cfg.clear + u * Math.sqrt(Math.sqrt(u)) * reachSpan; // u^1.25 (Math.pow er ikke deterministisk)
      const jitter = (r() - 0.5) * 3;
      const rx = -dcos(track.yaw[i]) * side, rz = dsin(track.yaw[i]) * side;
      const x = track.x[i] + rx * (track.w[i] + e) + dsin(track.yaw[i]) * jitter;
      const z = track.z[i] + rz * (track.w[i] + e) + dcos(track.yaw[i]) * jitter;
      const inForest = forestAt(x, z);
      const keepP = inForest ? 1 : 0.07;
      const s = 0.75 + r() * 0.75;
      const conifer = r() < cfg.conifer;
      const sv = Math.floor(r() * 4);
      const rot = r() * TAU;
      if (r() >= keepP) continue;
      const rad = conifer ? 0.85 * s : 0.45 * s;
      if (!site(x, z, cfg.clear, rad)) continue;
      if (!free(x, z, conifer ? 1.6 : 2.2)) continue;
      add({ k: KIND.TREE, x, z, r: rad, br: rad, s, v: conifer ? 1 : 0, sv, rot });
    }
  }

  /* ---- Sten ---- */
  const rockRate = cfg.rocks * 0.02;
  for (let i = 0; i < n; i++) {
    for (const side of [-1, 1]) {
      if (r() >= rockRate) continue;
      const u = r();
      const e = 2.5 + u * Math.sqrt(u) * (SCENERY_REACH - 2.5);
      const rx = -dcos(track.yaw[i]) * side, rz = dsin(track.yaw[i]) * side;
      const x = track.x[i] + rx * (track.w[i] + e), z = track.z[i] + rz * (track.w[i] + e);
      const size = 0.45 + r() * r() * 2.2;
      const rot = r() * TAU;
      const sv = Math.floor(r() * 4);
      const rad = size * 0.8;
      if (!site(x, z, Math.max(2.5, cfg.clear * 0.5), rad)) continue;
      if (!free(x, z, rad + 0.5)) continue;
      add({ k: KIND.ROCK, x, z, r: rad, br: rad, s: size, sv, rot });
    }
  }

  return { list, grid, cell: CELL, maxR: maxR.v };
}

/**
 * Skubber bilen ud af forhindringer og giver et stød i farten.
 * Returnerer stødets styrke (m/s ind i forhindringen), 0 hvis ingen.
 */
export function collideScenery(track, car, restitution, friction) {
  const S = track.terrain.scenery;
  if (!S.list.length) return 0;
  const cx = Math.floor(car.x / CELL), cz = Math.floor(car.z / CELL);
  let impact = 0;
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const cl = S.grid.get(key(cx + dx, cz + dz));
    if (!cl) continue;
    for (let p = 0; p < cl.length; p++) {
      const o = S.list[cl[p]];
      const ex = car.x - o.x, ez = car.z - o.z;
      const reach = o.br + CAR_RADIUS;
      if (ex * ex + ez * ez > reach * reach) continue;
      let nx, nz, pen;
      if (o.r != null) {
        const d = Math.sqrt(ex * ex + ez * ez);
        const m = o.r + CAR_RADIUS;
        if (d >= m) continue;
        if (d > 1e-6) { nx = ex / d; nz = ez / d; } else { nx = 1; nz = 0; }
        pen = m - d;
      } else {
        const lx = ex * o.ux + ez * o.uz, lz = ex * o.vx + ez * o.vz;
        const clx = lx < -o.hx ? -o.hx : lx > o.hx ? o.hx : lx;
        const clz = lz < -o.hz ? -o.hz : lz > o.hz ? o.hz : lz;
        const ddx = lx - clx, ddz = lz - clz;
        const d = Math.sqrt(ddx * ddx + ddz * ddz);
        let nlx, nlz;
        if (d > 1e-6) {
          if (d >= CAR_RADIUS) continue;
          nlx = ddx / d; nlz = ddz / d; pen = CAR_RADIUS - d;
        } else {
          const px = o.hx - (lx < 0 ? -lx : lx), pz = o.hz - (lz < 0 ? -lz : lz);
          if (px < pz) { nlx = lx < 0 ? -1 : 1; nlz = 0; pen = px + CAR_RADIUS; } else { nlx = 0; nlz = lz < 0 ? -1 : 1; pen = pz + CAR_RADIUS; }
        }
        nx = nlx * o.ux + nlz * o.vx;
        nz = nlx * o.uz + nlz * o.vz;
      }
      car.x += nx * pen;
      car.z += nz * pen;
      const vn = car.vx * nx + car.vz * nz;
      if (vn < 0) {
        car.vx -= (1 + restitution) * vn * nx;
        car.vz -= (1 + restitution) * vn * nz;
        const f = -vn / 12;
        const keep = 1 - friction * (f > 1 ? 1 : f);
        car.vx *= keep; car.vz *= keep;
        if (-vn > impact) impact = -vn;
      }
    }
  }
  return impact;
}
