/* =====================================================================
   GREJSRALLY - render/props.js
   Low-poly 3D-modeller til landskabet: træer i flere arter (med en
   detaljeret og en simpel LOD-udgave), buske, sten, planter, huse,
   lader, siloer og skilte. Alle modeller har farverne indbygget som
   vertex-farver, så hver art kan tegnes med ÉN instanced draw call.

   aTint (0/1) styrer, hvilke dele der farvetones pr. instans (fx kronen
   på et træ - ikke stammen).
   ===================================================================== */
import * as THREE from 'three';
import { rng } from '../core/dmath.js';

const tmpC = new THREE.Color();

/** Del af en model: geometri + farve + om delen må farvetones. */
function part(geo, color, tint = 0, { pos = [0, 0, 0], scale = [1, 1, 1], rotY = 0, rotX = 0, rotZ = 0, jitter = 0, seed = 1, colorFn = null } = {}) {
  let g = geo;
  if (jitter > 0) {
    // Forskyd hjørnerne (organisk form) - før toNonIndexed, så fladerne hænger sammen.
    const r = rng(seed);
    const p = g.attributes.position;
    const map = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
      if (!map.has(k)) map.set(k, [(r() - 0.5) * jitter, (r() - 0.5) * jitter, (r() - 0.5) * jitter]);
      const d = map.get(k);
      p.setXYZ(i, p.getX(i) + d[0], p.getY(i) + d[1], p.getZ(i) + d[2]);
    }
  }
  if (g.index) { const ng = g.toNonIndexed(); g.dispose(); g = ng; }
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ, 'YXZ')),
    new THREE.Vector3(...scale),
  );
  g.applyMatrix4(m);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const base = new THREE.Color(color);
  for (let i = 0; i < n; i++) {
    tmpC.copy(base);
    if (colorFn) colorFn(tmpC, g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i));
    col[i * 3] = tmpC.r; col[i * 3 + 1] = tmpC.g; col[i * 3 + 2] = tmpC.b;
  }
  return { pos: g.attributes.position.array, col, tint, n, dispose: () => g.dispose() };
}

/** Slår dele sammen til én geometri (flade normaler = low-poly look). */
function merge(parts) {
  let n = 0;
  for (const p of parts) n += p.n;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), tint = new Float32Array(n);
  let o = 0;
  for (const p of parts) {
    pos.set(p.pos, o * 3);
    col.set(p.col, o * 3);
    tint.fill(p.tint, o, o + p.n);
    o += p.n;
    p.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aTint', new THREE.BufferAttribute(tint, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

/** Materiale til alle landskabsmodeller: vertex-farver, instans-farve kun på aTint-dele. */
export function propMaterial(opts = {}) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...opts });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aTint;\n' + sh.vertexShader.replace(
      '#include <color_vertex>',
      `#include <color_vertex>
#ifdef USE_INSTANCING_COLOR
  vColor.xyz = color.xyz * mix(vec3(1.0), instanceColor.xyz, aTint);
#endif`,
    );
  };
  mat.customProgramCacheKey = () => 'grejsprop';
  return mat;
}

const BARK = '#6b4a32', BARK_DARK = '#4e3524', BIRCH = '#e9e6dc';
const FOL = '#ffffff'; // kronen farvetones pr. instans (aTint = 1)

/* ---------------- Træer ---------------- */
const lighter = (amt) => (c, x, y) => c.multiplyScalar(0.82 + Math.min(1, Math.max(0, y / amt)) * 0.3);

const TREES = {
  round(seed) {
    const hi = merge([
      part(new THREE.CylinderGeometry(0.16, 0.26, 2.4, 6), BARK, 0, { pos: [0, 1.2, 0] }),
      part(new THREE.IcosahedronGeometry(1.5, 1), FOL, 1, { pos: [0, 3.4, 0], scale: [1, 0.9, 1], jitter: 0.35, seed, colorFn: lighter(5) }),
      part(new THREE.IcosahedronGeometry(1.05, 1), FOL, 1, { pos: [0.85, 2.9, 0.3], jitter: 0.3, seed: seed + 1, colorFn: lighter(5) }),
      part(new THREE.IcosahedronGeometry(1.0, 1), FOL, 1, { pos: [-0.7, 3.0, -0.45], jitter: 0.3, seed: seed + 2, colorFn: lighter(5) }),
      part(new THREE.IcosahedronGeometry(0.9, 0), FOL, 1, { pos: [0.1, 4.4, 0.1], jitter: 0.25, seed: seed + 3, colorFn: lighter(5) }),
    ]);
    const lo = merge([
      part(new THREE.CylinderGeometry(0.2, 0.26, 2.4, 4), BARK, 0, { pos: [0, 1.2, 0] }),
      part(new THREE.IcosahedronGeometry(1.8, 0), FOL, 1, { pos: [0, 3.4, 0], scale: [1.05, 1, 1.05], colorFn: lighter(5) }),
    ]);
    return { hi, lo };
  },
  birch(seed) {
    const hi = merge([
      part(new THREE.CylinderGeometry(0.1, 0.17, 4.2, 6), BIRCH, 0, { pos: [0, 2.1, 0], colorFn: (c, x, y) => { if (Math.sin(y * 7.3) > 0.75) c.set('#2b2b2b'); } }),
      part(new THREE.IcosahedronGeometry(0.95, 1), FOL, 1, { pos: [0, 4.1, 0], scale: [0.85, 1.25, 0.85], jitter: 0.25, seed, colorFn: lighter(6) }),
      part(new THREE.IcosahedronGeometry(0.75, 0), FOL, 1, { pos: [0.45, 3.3, 0.15], jitter: 0.2, seed: seed + 1, colorFn: lighter(6) }),
      part(new THREE.IcosahedronGeometry(0.7, 0), FOL, 1, { pos: [-0.4, 3.6, -0.2], jitter: 0.2, seed: seed + 2, colorFn: lighter(6) }),
    ]);
    const lo = merge([
      part(new THREE.CylinderGeometry(0.12, 0.17, 4.2, 4), BIRCH, 0, { pos: [0, 2.1, 0] }),
      part(new THREE.OctahedronGeometry(1.1, 0), FOL, 1, { pos: [0, 3.9, 0], scale: [0.9, 1.4, 0.9], colorFn: lighter(6) }),
    ]);
    return { hi, lo };
  },
  poplar(seed) {
    const hi = merge([
      part(new THREE.CylinderGeometry(0.14, 0.22, 2, 6), BARK, 0, { pos: [0, 1, 0] }),
      part(new THREE.IcosahedronGeometry(1, 1), FOL, 1, { pos: [0, 4.4, 0], scale: [1, 3.2, 1], jitter: 0.2, seed, colorFn: lighter(8) }),
    ]);
    const lo = merge([
      part(new THREE.CylinderGeometry(0.16, 0.22, 2, 4), BARK, 0, { pos: [0, 1, 0] }),
      part(new THREE.OctahedronGeometry(1, 0), FOL, 1, { pos: [0, 4.4, 0], scale: [1, 3.3, 1], colorFn: lighter(8) }),
    ]);
    return { hi, lo };
  },
  acacia(seed) {
    const hi = merge([
      part(new THREE.CylinderGeometry(0.12, 0.24, 3.2, 5), BARK_DARK, 0, { pos: [0, 1.6, 0], rotZ: 0.12 }),
      part(new THREE.CylinderGeometry(0.06, 0.1, 1.6, 4), BARK_DARK, 0, { pos: [0.45, 3.2, 0], rotZ: -0.6 }),
      part(new THREE.IcosahedronGeometry(1.4, 1), FOL, 1, { pos: [0.25, 3.7, 0], scale: [1.7, 0.42, 1.5], jitter: 0.25, seed, colorFn: lighter(4) }),
      part(new THREE.IcosahedronGeometry(1, 0), FOL, 1, { pos: [-0.6, 3.4, 0.4], scale: [1.3, 0.4, 1.1], jitter: 0.2, seed: seed + 1, colorFn: lighter(4) }),
    ]);
    const lo = merge([
      part(new THREE.CylinderGeometry(0.15, 0.24, 3.2, 4), BARK_DARK, 0, { pos: [0, 1.6, 0] }),
      part(new THREE.CylinderGeometry(2.1, 1.6, 0.8, 6), FOL, 1, { pos: [0, 3.7, 0] }),
    ]);
    return { hi, lo };
  },
  spruce(seed, snowy = false) {
    const tip = snowy ? (c, x, y, z) => { if (y > 0 && Math.abs(x) + Math.abs(z) < 0.35 + (y % 1.6) * 0.2) c.lerp(new THREE.Color('#ffffff'), 0.85); } : null;
    const layer = (r, h, y, s) => part(new THREE.ConeGeometry(r, h, 7), FOL, snowy ? 0.6 : 1, { pos: [0, y, 0], rotY: s, jitter: 0.12, seed: seed + y * 10, colorFn: (c, x, yy, z) => { c.multiplyScalar(0.8 + Math.min(1, yy / 9) * 0.35); if (tip) tip(c, x, yy - y, z); if (snowy && yy > y + h * 0.05) c.lerp(new THREE.Color('#f4f8fb'), 0.5); } });
    const hi = merge([
      part(new THREE.CylinderGeometry(0.13, 0.22, 1.6, 5), BARK_DARK, 0, { pos: [0, 0.8, 0] }),
      layer(1.9, 2.6, 2.2, 0),
      layer(1.5, 2.3, 3.6, 0.5),
      layer(1.1, 2.0, 4.9, 1),
      layer(0.65, 1.6, 6.0, 1.5),
    ]);
    const lo = merge([
      part(new THREE.CylinderGeometry(0.15, 0.22, 1.6, 4), BARK_DARK, 0, { pos: [0, 0.8, 0] }),
      part(new THREE.ConeGeometry(1.9, 6.4, 5), FOL, snowy ? 0.6 : 1, { pos: [0, 4.0, 0], colorFn: snowy ? (c, x, y) => { if (y > 5) c.lerp(new THREE.Color('#ffffff'), 0.6); else c.lerp(new THREE.Color('#e8eef4'), 0.25); } : lighter(9) }),
    ]);
    return { hi, lo };
  },
  pine(seed, snowy = false) {
    const fol = (c, x, y) => { c.multiplyScalar(0.85 + Math.min(1, (y - 4) / 4) * 0.3); if (snowy && y > 5.2) c.lerp(new THREE.Color('#ffffff'), 0.6); };
    const hi = merge([
      part(new THREE.CylinderGeometry(0.11, 0.2, 5.2, 5), '#7a4e30', 0, { pos: [0, 2.6, 0] }),
      part(new THREE.IcosahedronGeometry(1.2, 0), FOL, 1, { pos: [0, 5.6, 0], scale: [1.2, 0.75, 1.2], jitter: 0.25, seed, colorFn: fol }),
      part(new THREE.IcosahedronGeometry(0.9, 0), FOL, 1, { pos: [0.6, 5.0, 0.2], scale: [1.1, 0.7, 1.1], jitter: 0.2, seed: seed + 1, colorFn: fol }),
      part(new THREE.IcosahedronGeometry(0.85, 0), FOL, 1, { pos: [-0.5, 6.4, -0.2], scale: [1.1, 0.7, 1.1], jitter: 0.2, seed: seed + 2, colorFn: fol }),
    ]);
    const lo = merge([
      part(new THREE.CylinderGeometry(0.14, 0.2, 5.2, 4), '#7a4e30', 0, { pos: [0, 2.6, 0] }),
      part(new THREE.OctahedronGeometry(1.4, 0), FOL, 1, { pos: [0, 5.8, 0], scale: [1.2, 0.9, 1.2], colorFn: fol }),
    ]);
    return { hi, lo };
  },
  deadtree(seed) {
    const hi = merge([
      part(new THREE.CylinderGeometry(0.1, 0.25, 3.4, 5), '#8a6a50', 0, { pos: [0, 1.7, 0] }),
      part(new THREE.CylinderGeometry(0.04, 0.09, 1.6, 4), '#8a6a50', 0, { pos: [0.5, 3.1, 0], rotZ: -0.8 }),
      part(new THREE.CylinderGeometry(0.04, 0.08, 1.3, 4), '#8a6a50', 0, { pos: [-0.4, 2.7, 0.2], rotZ: 0.9, rotX: 0.3 }),
      part(new THREE.IcosahedronGeometry(0.5, 0), FOL, 1, { pos: [0.95, 3.6, 0], jitter: 0.15, seed }),
    ]);
    const lo = merge([part(new THREE.CylinderGeometry(0.12, 0.25, 3.4, 4), '#8a6a50', 0, { pos: [0, 1.7, 0] })]);
    return { hi, lo };
  },
  cactus() {
    const G = '#5e8a3a';
    const hi = merge([
      part(new THREE.CylinderGeometry(0.3, 0.34, 3.6, 7), G, 0, { pos: [0, 1.8, 0] }),
      part(new THREE.SphereGeometry(0.3, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2), G, 0, { pos: [0, 3.6, 0] }),
      part(new THREE.CylinderGeometry(0.2, 0.2, 1.2, 6), G, 0, { pos: [0.55, 2.2, 0] }),
      part(new THREE.CylinderGeometry(0.2, 0.2, 0.6, 6), G, 0, { pos: [0.3, 1.7, 0], rotZ: Math.PI / 2 }),
      part(new THREE.CylinderGeometry(0.18, 0.18, 0.9, 6), G, 0, { pos: [-0.5, 2.6, 0] }),
      part(new THREE.CylinderGeometry(0.18, 0.18, 0.5, 6), G, 0, { pos: [-0.28, 2.2, 0], rotZ: Math.PI / 2 }),
    ]);
    const lo = merge([part(new THREE.CylinderGeometry(0.32, 0.34, 3.6, 5), G, 0, { pos: [0, 1.8, 0] })]);
    return { hi, lo };
  },
};

/** Træ-art -> { hi, lo } geometri. Kendte arter: se TREES (+ snowspruce/snowpine). */
export function treeGeometry(kind, seed = 7) {
  if (kind === 'snowspruce') return TREES.spruce(seed, true);
  if (kind === 'snowpine') return TREES.pine(seed, true);
  return (TREES[kind] || TREES.round)(seed);
}

/* ---------------- Buske, sten, planter ---------------- */
export function bushGeometry(seed = 3) {
  const hi = merge([
    part(new THREE.IcosahedronGeometry(0.8, 1), FOL, 1, { pos: [0, 0.5, 0], scale: [1.2, 0.8, 1.1], jitter: 0.25, seed, colorFn: lighter(1.4) }),
    part(new THREE.IcosahedronGeometry(0.6, 0), FOL, 1, { pos: [0.65, 0.4, 0.2], jitter: 0.2, seed: seed + 1, colorFn: lighter(1.4) }),
    part(new THREE.IcosahedronGeometry(0.55, 0), FOL, 1, { pos: [-0.55, 0.38, -0.25], jitter: 0.2, seed: seed + 2, colorFn: lighter(1.4) }),
  ]);
  const lo = merge([part(new THREE.IcosahedronGeometry(0.95, 0), FOL, 1, { pos: [0, 0.5, 0], scale: [1.3, 0.75, 1.2] })]);
  return { hi, lo };
}

export function rockGeometry(seed = 5) {
  const hi = merge([
    part(new THREE.IcosahedronGeometry(1, 1), FOL, 1, { pos: [0, 0.2, 0], scale: [1.2, 0.75, 1], jitter: 0.45, seed, colorFn: (c, x, y) => c.multiplyScalar(0.85 + Math.max(0, y) * 0.2) }),
  ]);
  const lo = merge([part(new THREE.IcosahedronGeometry(1, 0), FOL, 1, { pos: [0, 0.2, 0], scale: [1.2, 0.75, 1], jitter: 0.3, seed })]);
  return { hi, lo };
}

/** Græstot (krydsede blade) og blomst. Kun tæt på kameraet. */
export function plantGeometry(kind = 'tuft') {
  if (kind === 'flower') {
    return merge([
      part(new THREE.CylinderGeometry(0.015, 0.02, 0.45, 3), '#4f8a2f', 0, { pos: [0, 0.22, 0] }),
      part(new THREE.IcosahedronGeometry(0.09, 0), FOL, 1, { pos: [0, 0.47, 0] }),
      part(new THREE.CylinderGeometry(0.015, 0.02, 0.35, 3), '#4f8a2f', 0, { pos: [0.12, 0.17, 0.05] }),
      part(new THREE.IcosahedronGeometry(0.08, 0), FOL, 1, { pos: [0.12, 0.36, 0.05] }),
    ]);
  }
  const blades = [];
  for (let k = 0; k < 5; k++) {
    blades.push(part(new THREE.ConeGeometry(0.07, 0.6 + (k % 2) * 0.25, 3), FOL, 1, {
      pos: [Math.cos(k * 1.3) * 0.12, 0.3, Math.sin(k * 1.3) * 0.12], rotZ: Math.cos(k * 2.1) * 0.35, rotX: Math.sin(k * 1.7) * 0.35,
      colorFn: (c, x, y) => c.multiplyScalar(0.7 + Math.max(0, y) * 0.5),
    }));
  }
  return merge(blades);
}

/* ---------------- Bygninger ---------------- */
const WALLS = ['#f2ead8', '#f5e1a8', '#e8d2c0', '#ffffff'];
const ROOFS = ['#b2402e', '#8a3a2a', '#4a4f5a', '#a0522d'];

function gable(w, d, h, color) {
  // Trekantet tag (prisme) med udhæng.
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 - 0.35, 0); shape.lineTo(w / 2 + 0.35, 0); shape.lineTo(0, h); shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: d + 0.6, bevelEnabled: false });
  g.translate(0, 0, -(d + 0.6) / 2);
  return part(g, color, 0);
}

/** Bondehus. hx/hz = halve mål (fra core/scenery.js). */
export function houseGeometry(hx, hz, v = 0) {
  const w = hx * 2, d = hz * 2, wh = 2.9;
  const wall = WALLS[v % WALLS.length], roof = ROOFS[v % ROOFS.length];
  const parts = [
    part(new THREE.BoxGeometry(w, wh, d), wall, 0, { pos: [0, wh / 2, 0] }),
    { ...gable(w, d, 2.3, roof) },
    part(new THREE.BoxGeometry(0.6, 1.4, 0.6), '#8a5a44', 0, { pos: [w * 0.22, wh + 1.5, -d * 0.2] }),
    part(new THREE.BoxGeometry(0.06, 1.9, 1.0), '#5a3a26', 0, { pos: [w / 2 + 0.03, 0.95, 0] }),
  ];
  // gable part was built at origin - løft den op på væggene
  const gp = parts[1];
  for (let i = 1; i < gp.pos.length; i += 3) gp.pos[i] += wh;
  for (const z of [-d * 0.3, d * 0.3]) {
    for (const s of [-1, 1]) parts.push(part(new THREE.BoxGeometry(0.06, 0.9, 0.8), '#2d3a4a', 0, { pos: [s * (w / 2 + 0.03), 1.6, z] }));
  }
  for (const x of [-w * 0.25, w * 0.25]) for (const s of [-1, 1]) parts.push(part(new THREE.BoxGeometry(0.8, 0.9, 0.06), '#2d3a4a', 0, { pos: [x, 1.6, s * (d / 2 + 0.03)] }));
  return merge(parts);
}

export function barnGeometry(hx, hz) {
  const w = hx * 2, d = hz * 2, wh = 3.8;
  const parts = [
    part(new THREE.BoxGeometry(w, wh, d), '#a8322a', 0, { pos: [0, wh / 2, 0] }),
    gable(w, d, 3.0, '#3f4247'),
    part(new THREE.BoxGeometry(w * 0.5, 2.8, 0.08), '#f2eee6', 0, { pos: [0, 1.4, d / 2 + 0.04] }),
    part(new THREE.BoxGeometry(w * 0.42, 2.6, 0.1), '#7a2620', 0, { pos: [0, 1.35, d / 2 + 0.06] }),
    part(new THREE.BoxGeometry(w + 0.1, 0.18, 0.12), '#f2eee6', 0, { pos: [0, wh, d / 2 + 0.05] }),
  ];
  const gp = parts[1];
  for (let i = 1; i < gp.pos.length; i += 3) gp.pos[i] += wh;
  return merge(parts);
}

export function siloGeometry(r) {
  return merge([
    part(new THREE.CylinderGeometry(r, r, 9, 12), '#c9ccd1', 0, { pos: [0, 4.5, 0], colorFn: (c, x, y) => { if (Math.abs((y % 1.5) - 0.75) < 0.06) c.multiplyScalar(0.8); } }),
    part(new THREE.SphereGeometry(r * 1.02, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), '#9aa0a8', 0, { pos: [0, 9, 0] }),
  ]);
}

/** Hegn (pynt omkring gårde) - et fag på 4 m. */
export function fenceGeometry() {
  return merge([
    part(new THREE.BoxGeometry(0.12, 1.1, 0.12), '#8a6a4a', 0, { pos: [-2, 0.55, 0] }),
    part(new THREE.BoxGeometry(4, 0.1, 0.06), '#9a7a58', 0, { pos: [0, 0.85, 0] }),
    part(new THREE.BoxGeometry(4, 0.1, 0.06), '#9a7a58', 0, { pos: [0, 0.45, 0] }),
  ]);
}
