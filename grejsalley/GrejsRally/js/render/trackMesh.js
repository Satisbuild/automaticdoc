/* =====================================================================
   GREJSRALLY - render/trackMesh.js
   Bygger den visuelle bane ud fra kernens banegeometri: vej, kantsten,
   barrierer, terræn der flettes ind i vejen, kløfter ved hop, træer,
   sten, bjerge i horisonten og porte (start, checkpoints, mål).
   Kun grafik - kollision og højder i spillet kommer fra core/track.js.
   ===================================================================== */
import * as THREE from 'three';
import { SURFACES } from '../core/track.js';
import { rng, hashString, smoothstep, clamp } from '../core/dmath.js';
import { roadTexture, barrierTexture, curbTexture, bannerTexture } from './textures.js';
import { getQuality } from './renderer.js';

/* ---------- Støj (kun grafik) ---------- */
function makeNoise(seed) {
  const r = rng(seed);
  const perm = new Uint8Array(512);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const val = new Float32Array(256).map(() => r());
  const fade = (t) => t * t * (3 - 2 * t);
  const v2 = (x, z) => {
    const xi = Math.floor(x), zi = Math.floor(z);
    const xf = x - xi, zf = z - zi;
    const a = val[perm[(xi & 255) + perm[zi & 255]]], b = val[perm[((xi + 1) & 255) + perm[zi & 255]]];
    const c = val[perm[(xi & 255) + perm[(zi + 1) & 255]]], d = val[perm[((xi + 1) & 255) + perm[(zi + 1) & 255]]];
    const u = fade(xf), w = fade(zf);
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  };
  return (x, z, oct = 4) => {
    let s = 0, amp = 0.5, f = 1;
    for (let i = 0; i < oct; i++) { s += amp * v2(x * f, z * f); amp *= 0.5; f *= 2.03; }
    return s; // 0..~1
  };
}

/* ---------- Rumlig opslagstabel over bane-samples ---------- */
function sampleGrid(track, cell = 24) {
  const map = new Map();
  const key = (cx, cz) => cx * 73856093 ^ cz * 19349663;
  for (let i = 0; i < track.n; i++) {
    const k = key(Math.floor(track.x[i] / cell), Math.floor(track.z[i] / cell));
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(i);
  }
  return {
    nearest(x, z, maxR) {
      const r = Math.ceil(maxR / cell);
      const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
      let best = -1, bd = maxR * maxR;
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) {
        const list = map.get(key(cx + dx, cz + dz));
        if (!list) continue;
        for (const i of list) {
          const ex = track.x[i] - x, ez = track.z[i] - z;
          const d = ex * ex + ez * ez;
          if (d < bd) { bd = d; best = i; }
        }
      }
      return best < 0 ? null : { i: best, d: Math.sqrt(bd) };
    },
  };
}

/** Højre-vektor ved sample i (vandret). */
const rightAt = (t, i) => [-Math.cos(t.yaw[i]), Math.sin(t.yaw[i])];

export function buildTrackScene(track, env) {
  const q = getQuality();
  const group = new THREE.Group();
  const disposables = [];
  const keep = (o) => { disposables.push(o); return o; };
  const seed = hashString(track.id);
  const noise = makeNoise(seed);
  const grid = sampleGrid(track);
  const n = track.n;

  /* ================= Vej ================= */
  const roadGroups = new Map(); // surface -> arrays
  const getRG = (s) => {
    if (!roadGroups.has(s)) roadGroups.set(s, { pos: [], uv: [], idx: [] });
    return roadGroups.get(s);
  };
  const skipQuad = (i) => track.gap[i] || track.gap[i + 1] || track.y[i] - track.y[i + 1] > 0.9;
  const edge = (i, side, extra = 0) => {
    const [rx, rz] = rightAt(track, i);
    const w = (track.w[i] + extra) * side;
    return [track.x[i] + rx * w, track.y[i] + w * track.bank[i], track.z[i] + rz * w];
  };
  for (let i = 0; i < n - 1; i++) {
    if (skipQuad(i)) continue;
    const s = track.surf[i];
    const g = getRG(s);
    const base = g.pos.length / 3;
    for (const k of [i, i + 1]) {
      const L = edge(k, -1), R = edge(k, 1);
      g.pos.push(L[0], L[1] + 0.03, L[2], R[0], R[1] + 0.03, R[2]);
      const v = track.s[k] / 14;
      g.uv.push(0, v, 1, v);
    }
    g.idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }
  for (const [s, g] of roadGroups) {
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
    geo.setIndex(g.idx);
    geo.computeVertexNormals();
    const key = SURFACES[s].key;
    const mat = keep(new THREE.MeshStandardMaterial({
      map: roadTexture(key),
      roughness: key === 'ice' ? 0.15 : key === 'asphalt' ? 0.85 : 0.95,
      metalness: 0,
      envMapIntensity: key === 'ice' ? 1.2 : 0.3,
    }));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  /* ---------- Skørter under vejkanten (skjuler huller ved ramper) ---------- */
  {
    const pos = [], idx = [];
    for (let i = 0; i < n - 1; i++) {
      if (skipQuad(i)) continue;
      for (const side of [-1, 1]) {
        const a = edge(i, side), b = edge(i + 1, side);
        const base = pos.length / 3;
        pos.push(a[0], a[1], a[2], b[0], b[1], b[2], a[0], a[1] - 6, a[2], b[0], b[1] - 6, b[2]);
        idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
      // Front ved afsats/hul
      if (skipQuad(i + 1) && i + 1 < n - 1) {
        const L = edge(i + 1, -1), R = edge(i + 1, 1);
        const base = pos.length / 3;
        pos.push(L[0], L[1], L[2], R[0], R[1], R[2], L[0], L[1] - 8, L[2], R[0], R[1] - 8, R[2]);
        idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mat = keep(new THREE.MeshLambertMaterial({ color: new THREE.Color(env.verge).multiplyScalar(0.7), side: THREE.DoubleSide }));
    group.add(new THREE.Mesh(geo, mat));
  }

  /* ---------- Kantsten i sving (asfalt) ---------- */
  if (env.curbs) {
    const pos = [], uv = [], idx = [];
    for (let i = 0; i < n - 1; i++) {
      if (skipQuad(i) || SURFACES[track.surf[i]].key !== 'asphalt') continue;
      if (Math.abs(track.curv[i]) < 0.012 && Math.abs(track.curv[i + 1]) < 0.012) continue;
      for (const side of [-1, 1]) {
        const base = pos.length / 3;
        for (const k of [i, i + 1]) {
          const o = edge(k, side), m = edge(k, side, -1.0);
          pos.push(m[0], m[1] + 0.05, m[2], o[0], o[1] + 0.05, o[2]);
          const v = track.s[k] / 4;
          uv.push(0, v, 1, v);
        }
        idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }
    if (pos.length) {
      const geo = keep(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mat = keep(new THREE.MeshStandardMaterial({ map: curbTexture(), roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
  }

  /* ---------- Barrierer ---------- */
  {
    const h = env.barrierHeight;
    const pos = [], uv = [], idx = [];
    const thick = env.barrier === 'snow' ? 1.2 : env.barrier === 'rock' ? 1.6 : 0.35;
    for (let i = 0; i < n - 1; i++) {
      if (skipQuad(i)) continue;
      for (const side of [-1, 1]) {
        const a0 = edge(i, side, 0.05), b0 = edge(i + 1, side, 0.05);
        const a1 = edge(i, side, 0.05 + thick), b1 = edge(i + 1, side, 0.05 + thick);
        const va = track.s[i] / (h * 4), vb = track.s[i + 1] / (h * 4);
        const topIn = env.barrier === 'snow' ? h * 0.6 : h;
        // indre flade
        let base = pos.length / 3;
        pos.push(a0[0], a0[1] - 0.3, a0[2], b0[0], b0[1] - 0.3, b0[2], a0[0], a0[1] + topIn, a0[2], b0[0], b0[1] + topIn, b0[2]);
        uv.push(va, 0, vb, 0, va, 1, vb, 1);
        idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        // top
        base = pos.length / 3;
        pos.push(a0[0], a0[1] + topIn, a0[2], b0[0], b0[1] + topIn, b0[2], a1[0], a1[1] + h, a1[2], b1[0], b1[1] + h, b1[2]);
        uv.push(va, 1, vb, 1, va, 0.85, vb, 0.85);
        idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
        // ydre flade
        base = pos.length / 3;
        pos.push(a1[0], a1[1] + h, a1[2], b1[0], b1[1] + h, b1[2], a1[0], a1[1] - 1.5, a1[2], b1[0], b1[1] - 1.5, b1[2]);
        uv.push(va, 1, vb, 1, va, 0, vb, 0);
        idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const neon = env.barrier === 'neon';
    const mat = keep(new THREE.MeshStandardMaterial({
      map: barrierTexture(env.barrier),
      roughness: 0.8,
      side: THREE.DoubleSide,
      emissive: neon ? new THREE.Color('#ffffff') : new THREE.Color('#000000'),
      emissiveMap: neon ? barrierTexture('neon') : null,
      emissiveIntensity: neon ? 0.9 : 0,
    }));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = q.shadows;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  /* ================= Terræn ================= */
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, sumY = 0;
  for (let i = 0; i < n; i++) {
    minX = Math.min(minX, track.x[i]); maxX = Math.max(maxX, track.x[i]);
    minZ = Math.min(minZ, track.z[i]); maxZ = Math.max(maxZ, track.z[i]);
    sumY += track.y[i];
  }
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const size = Math.max(maxX - minX, maxZ - minZ) + 900;
  const avgY = sumY / n;

  // Grov "basishøjde": vejens højde vægtet efter afstand, så landskabet følger banen op og ned.
  const sub = [];
  for (let i = 0; i < n; i += 8) sub.push(i);
  const baseField = (x, z) => {
    let sw = 0, sy = 0;
    for (const i of sub) {
      const dx = track.x[i] - x, dz = track.z[i] - z;
      const w = 1 / (dx * dx + dz * dz + 400);
      sw += w; sy += w * track.y[i];
    }
    return sy / sw;
  };

  // Kløfter på tværs af banen ved huller.
  const gaps = [];
  for (let i = 0; i < n; i++) {
    if (track.gap[i] && !track.gap[i - 1]) {
      let j = i;
      while (j < n - 1 && track.gap[j + 1]) j++;
      const a = Math.max(0, i - 1), b = Math.min(n - 1, j + 1);
      const dx = track.x[b] - track.x[a], dz = track.z[b] - track.z[a];
      const L = Math.hypot(dx, dz);
      gaps.push({ ax: track.x[a], az: track.z[a], tx: dx / L, tz: dz / L, L, y: Math.min(track.y[a], track.y[b]) });
    }
  }
  const canyonDepth = (x, z) => {
    let depth = 0, floor = 0;
    for (const g of gaps) {
      const px = x - g.ax, pz = z - g.az;
      const along = px * g.tx + pz * g.tz;
      const lat = Math.abs(-px * g.tz + pz * g.tx);
      if (lat > 400) continue;
      const out = Math.max(0, -along - 1, along - g.L - 1);
      const k = 1 - smoothstep(out / 7);
      if (k > depth) { depth = k; floor = g.y - 20; }
    }
    return { depth, floor };
  };

  const amp = env.hills;
  const natural = (x, z, d) => {
    let h = noise(x * 0.004, z * 0.004, 5);
    if (env.terraces) h = Math.floor(h * 7) / 7 * 0.7 + h * 0.3;
    const far = smoothstep((d - 30) / 260);
    let y = (h - 0.45) * amp * (0.35 + far * 1.4);
    y += noise(x * 0.03 + 7, z * 0.03 + 3, 2) * 1.5;
    if (env.name === 'Bjerge') y += far * far * 90;
    return y;
  };

  const terrainHeight = (x, z) => {
    const near = grid.nearest(x, z, 140);
    const base = near ? baseField(x, z) : avgY;
    const d = near ? near.d : 140;
    let y = base + natural(x, z, d);
    if (near && !track.gap[near.i]) {
      const i = near.i;
      const roadY = track.y[i] - 0.35 - Math.abs(track.bank[i]) * track.w[i];
      const k = smoothstep((d - track.w[i] - 1.5) / 38);
      y = roadY + (y - roadY) * k;
    }
    const c = canyonDepth(x, z);
    if (c.depth > 0) y = y + (Math.min(y, c.floor) - y) * c.depth;
    return y;
  };

  {
    const res = q.terrain;
    const geo = keep(new THREE.PlaneGeometry(size, size, res, res));
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    const dist = new Float32Array(p.count);
    for (let v = 0; v < p.count; v++) {
      const x = p.getX(v) + cx, z = p.getZ(v) + cz;
      const near = grid.nearest(x, z, 60);
      dist[v] = near ? near.d - track.w[near.i] : 60;
      p.setXYZ(v, x, terrainHeight(x, z), z);
    }
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    const colors = new Float32Array(p.count * 3);
    const cols = env.ground.map((c) => new THREE.Color(c));
    const verge = new THREE.Color(env.verge), rock = new THREE.Color(env.rock), snow = new THREE.Color('#f4f7fa');
    const tmp = new THREE.Color();
    for (let v = 0; v < p.count; v++) {
      const x = p.getX(v), z = p.getZ(v), y = p.getY(v);
      const nv = noise(x * 0.02, z * 0.02, 3);
      tmp.copy(cols[0]).lerp(cols[1], clamp(nv * 1.6 - 0.3, 0, 1)).lerp(cols[2], clamp(noise(x * 0.005 + 9, z * 0.005, 2) * 1.5 - 0.5, 0, 1));
      const slope = 1 - nrm.getY(v);
      tmp.lerp(rock, smoothstep((slope - 0.18) / 0.25));
      if (env.snowLine != null && y > avgY + env.snowLine) tmp.lerp(snow, smoothstep((y - avgY - env.snowLine) / 25));
      tmp.lerp(verge, 1 - smoothstep(dist[v] / 6));
      colors[v * 3] = tmp.r; colors[v * 3 + 1] = tmp.g; colors[v * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = keep(new THREE.MeshLambertMaterial({ vertexColors: true }));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = q.shadows;
    group.add(mesh);
  }

  /* ---------- Bjerge i horisonten ---------- */
  {
    const r = rng(seed ^ 0x55);
    const geo = keep(new THREE.ConeGeometry(1, 1, 7, 1));
    const mat = keep(new THREE.MeshLambertMaterial({ color: env.mountains, flatShading: true }));
    const count = 28;
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2 + r() * 0.2;
      const R = size * 0.55 + r() * 300;
      const hgt = 120 + r() * 260 + (env.name === 'Bjerge' ? 200 : 0);
      ps.set(cx + Math.cos(a) * R, avgY - 20 + hgt / 2, cz + Math.sin(a) * R);
      sc.set(200 + r() * 300, hgt, 200 + r() * 300);
      qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6);
      m.compose(ps, qt, sc);
      inst.setMatrixAt(k, m);
    }
    group.add(inst);
  }

  /* ---------- Træer ---------- */
  const r = rng(seed ^ 0x1234);
  const placeNear = (minD, maxD) => {
    const i = Math.floor(r() * n);
    const [rx, rz] = rightAt(track, i);
    const side = r() < 0.5 ? -1 : 1;
    const off = (track.w[i] + minD + r() * (maxD - minD)) * side;
    const x = track.x[i] + rx * off + (r() - 0.5) * 20, z = track.z[i] + rz * off + (r() - 0.5) * 20;
    const near = grid.nearest(x, z, 40);
    if (near && near.d < track.w[near.i] + minD) return null;
    if (canyonDepth(x, z).depth > 0.05) return null;
    return [x, terrainHeight(x, z), z];
  };
  {
    const t = env.trees;
    const count = Math.floor(t.count * q.trees);
    const trunkGeo = keep(new THREE.CylinderGeometry(0.18, 0.28, 1, 6));
    trunkGeo.translate(0, 0.5, 0);
    let folGeo;
    if (t.kind === 'conifer' || t.kind === 'snowy') {
      const a = new THREE.ConeGeometry(1, 1.6, 8);
      a.translate(0, 1.3, 0);
      const b = new THREE.ConeGeometry(0.75, 1.3, 8);
      b.translate(0, 2.1, 0);
      folGeo = mergeGeos([a, b]);
    } else if (t.kind === 'bush') {
      folGeo = new THREE.IcosahedronGeometry(1, 0);
      folGeo.translate(0, 0.6, 0);
    } else {
      folGeo = new THREE.IcosahedronGeometry(1, 1);
      folGeo.translate(0, 1.6, 0);
    }
    keep(folGeo);
    const trunkMat = keep(new THREE.MeshLambertMaterial({ color: '#5a4030' }));
    const folMat = keep(new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }));
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const fol = new THREE.InstancedMesh(folGeo, folMat, count);
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color();
    const folCols = t.foliage.map((c) => new THREE.Color(c));
    let placed = 0;
    for (let k = 0; k < count * 3 && placed < count; k++) {
      const near = k % 3 !== 2;
      const p = near ? placeNear(5, 70) : placeNear(40, 420);
      if (!p) continue;
      const hgt = t.kind === 'bush' ? 0.8 + r() * 1.2 : 5 + r() * 7;
      const wid = t.kind === 'bush' ? 1 + r() * 1.5 : hgt * (0.28 + r() * 0.1);
      qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28);
      // stamme
      ps.set(p[0], p[1] - 0.2, p[2]);
      sc.set(wid * 0.5, t.kind === 'bush' ? 0.3 : hgt * 0.3, wid * 0.5);
      m.compose(ps, qt, sc);
      trunks.setMatrixAt(placed, m);
      // krone
      if (t.kind === 'mixed' && r() < 0.5) sc.set(wid, hgt * 0.5, wid); else sc.set(wid, hgt / 2.8, wid);
      ps.set(p[0], p[1] + (t.kind === 'bush' ? -0.2 : hgt * 0.12), p[2]);
      m.compose(ps, qt, sc);
      fol.setMatrixAt(placed, m);
      col.copy(folCols[Math.floor(r() * folCols.length)]).multiplyScalar(0.85 + r() * 0.3);
      if (t.kind === 'snowy') col.lerp(new THREE.Color('#ffffff'), 0.35 + r() * 0.25);
      fol.setColorAt(placed, col);
      placed++;
    }
    trunks.count = placed;
    fol.count = placed;
    trunks.castShadow = fol.castShadow = q.shadows;
    group.add(trunks, fol);
  }

  /* ---------- Sten ---------- */
  {
    const count = Math.floor(env.rocks * Math.max(0.5, q.trees));
    const geo = keep(new THREE.IcosahedronGeometry(1, 0));
    const mat = keep(new THREE.MeshLambertMaterial({ color: env.rock, flatShading: true }));
    const inst = new THREE.InstancedMesh(geo, mat, count);
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color();
    let placed = 0;
    for (let k = 0; k < count * 3 && placed < count; k++) {
      const p = placeNear(3, 160);
      if (!p) continue;
      const s = 0.4 + r() * r() * 5;
      ps.set(p[0], p[1] + s * 0.2, p[2]);
      sc.set(s * (0.8 + r() * 0.6), s * (0.5 + r() * 0.5), s * (0.8 + r() * 0.6));
      qt.setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3));
      m.compose(ps, qt, sc);
      inst.setMatrixAt(placed, m);
      inst.setColorAt(placed, col.set(env.rock).multiplyScalar(0.75 + r() * 0.45));
      placed++;
    }
    inst.count = placed;
    inst.castShadow = q.shadows;
    inst.receiveShadow = q.shadows;
    group.add(inst);
  }

  /* ---------- Gadelamper (solnedgang) ---------- */
  if (env.lamps) {
    const poleGeo = keep(new THREE.CylinderGeometry(0.08, 0.12, 6, 6));
    poleGeo.translate(0, 3, 0);
    const headGeo = keep(new THREE.BoxGeometry(0.4, 0.15, 1.2));
    const poleMat = keep(new THREE.MeshLambertMaterial({ color: '#2a2a30' }));
    const headMat = keep(new THREE.MeshBasicMaterial({ color: '#ffe2a8' }));
    const lampIdx = [];
    for (let i = track.startIndex; i < n - 20; i += 22) if (!track.gap[i]) lampIdx.push(i);
    const poles = new THREE.InstancedMesh(poleGeo, poleMat, lampIdx.length);
    const heads = new THREE.InstancedMesh(headGeo, headMat, lampIdx.length);
    const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), ps = new THREE.Vector3();
    lampIdx.forEach((i, k) => {
      const side = k % 2 ? 1 : -1;
      const e = edge(i, side, 1.4);
      qt.setFromAxisAngle(new THREE.Vector3(0, 1, 0), track.yaw[i]);
      m.compose(ps.set(e[0], e[1], e[2]), qt, one);
      poles.setMatrixAt(k, m);
      const h2 = edge(i, side, 0.3);
      m.compose(ps.set(h2[0], h2[1] + 6, h2[2]), qt, one);
      heads.setMatrixAt(k, m);
    });
    group.add(poles, heads);
  }

  /* ================= Porte ================= */
  const gates = [];
  const makeGate = (i, label, opts) => {
    const g = new THREE.Group();
    const w = track.w[i] + 0.9;
    const pillarGeo = keep(new THREE.BoxGeometry(0.7, 6.2, 0.7));
    const pillarMat = keep(new THREE.MeshStandardMaterial({ color: '#1a1c22', roughness: 0.6, metalness: 0.3 }));
    const glowMat = keep(new THREE.MeshBasicMaterial({ color: opts.glow || '#ff5a1f' }));
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(pillarGeo, pillarMat);
      p.position.set(side * w, 3.1 + side * -w * track.bank[i], 0);
      p.castShadow = q.shadows;
      g.add(p);
      const strip = new THREE.Mesh(keep(new THREE.BoxGeometry(0.74, 5.6, 0.12)), glowMat);
      strip.position.set(side * w, 3.1 + side * -w * track.bank[i], 0.33);
      g.add(strip);
      const strip2 = strip.clone();
      strip2.position.z = -0.33;
      g.add(strip2);
    }
    const bannerTex = keep(bannerTexture(label, opts));
    const banner = new THREE.Mesh(keep(new THREE.BoxGeometry(w * 2 + 0.7, 1.3, 0.3)), [
      pillarMat, pillarMat, pillarMat, pillarMat,
      keep(new THREE.MeshBasicMaterial({ map: bannerTex })),
      keep(new THREE.MeshBasicMaterial({ map: bannerTex })),
    ]);
    banner.position.y = 6.2;
    g.add(banner);
    g.position.set(track.x[i], track.y[i], track.z[i]);
    g.rotation.y = track.yaw[i];
    group.add(g);
    return { group: g, glowMat };
  };
  makeGate(track.startIndex, 'GREJSRALLY  ·  START', { glow: '#ffffff' });
  track.checkpoints.forEach((ci, k) => {
    const isFinish = k === track.checkpoints.length - 1;
    const gate = makeGate(ci, isFinish ? 'MÅL' : `CHECKPOINT ${k + 1}`, isFinish ? { checker: true, glow: '#ffffff' } : { glow: '#ff5a1f' });
    gates.push(gate);
  });
  // Startlinje og mållinje malet på vejen
  for (const [i, checker] of [[track.startIndex, false], [track.finishIndex, true]]) {
    const w = track.w[i] * 2;
    const geo = keep(new THREE.PlaneGeometry(w, 1.6));
    const mat = keep(new THREE.MeshStandardMaterial({
      map: checker ? (() => { const t = bannerTexture('', { checker: true }); keep(t); return t; })() : null,
      color: checker ? '#ffffff' : '#f2f2f2',
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetFactor: -3,
    }));
    const line = new THREE.Mesh(geo, mat);
    line.rotation.order = 'YXZ';
    line.rotation.set(-Math.PI / 2, track.yaw[i], 0);
    line.position.set(track.x[i], track.y[i] + 0.05, track.z[i]);
    line.receiveShadow = true;
    group.add(line);
  }

  return {
    group,
    gates,
    terrainHeight,
    bounds: { cx, cz, size, minX, maxX, minZ, maxZ },
    setGateState(k, state) {
      const g = gates[k];
      if (!g) return;
      if (k === gates.length - 1) return; // mål forbliver hvidt
      g.glowMat.color.set(state === 'next' ? '#ff5a1f' : state === 'passed' ? '#36d27a' : '#555a66');
    },
    dispose() {
      disposables.forEach((d) => d.dispose && d.dispose());
    },
  };
}

/** Slår simple geometrier sammen (position + normal + uv). */
function mergeGeos(geos) {
  const pos = [], nrm = [], idx = [];
  let off = 0;
  for (const g of geos) {
    const gi = g.index ? g.index.array : null;
    const p = g.attributes.position.array, nn = g.attributes.normal.array;
    for (let i = 0; i < p.length; i++) { pos.push(p[i]); nrm.push(nn[i]); }
    if (gi) for (let i = 0; i < gi.length; i++) idx.push(gi[i] + off);
    off += p.length / 3;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setIndex(idx);
  return out;
}
