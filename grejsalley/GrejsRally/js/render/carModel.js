/* =====================================================================
   GREJSRALLY - render/carModel.js
   Procedurale 3D-rallybiler. Karrosseriet bygges som en glat "loft" af
   tværsnit langs bilen (motorhjelm, ruder, tag, bagklap, hjulkasser),
   og får derefter kofangere, grill, lygter, nummerplader, sidespejle,
   spoilere, mudderflapper og rallydekorationer.

   KUN GRAFIK: Intet her påvirker kørslen. Form, hjulstørrelse og højde er
   rent visuelt - fysikken (core/physics.js) er fælles for alle biler.
   ===================================================================== */
import * as THREE from 'three';
import { CAR_BY_ID, PAINT_BY_ID, DEFAULT_COSMETICS } from '../core/cars.js';
import { decalTexture } from './textures.js';
import { getQuality } from './renderer.js';

/* Tværsnit fra bagende (-z) til front (+z):
   [z, halv bredde, bund, bæltelinje/motorhjelm, tag, tagbredde (andel)].
   Hvor tag ≈ bæltelinje er der ingen kabine (motorhjelm/bagagerum). */
const STYLES = {
  hatch: {
    rows: [[-1.96, 0.8, 0.36, 0.84, 0.85, 0.8], [-1.9, 0.86, 0.3, 0.97, 1.0, 0.8], [-1.82, 0.87, 0.3, 0.99, 1.3, 0.8], [-1.6, 0.87, 0.3, 0.99, 1.44, 0.78],
      [0.1, 0.87, 0.3, 0.95, 1.46, 0.78], [0.8, 0.87, 0.3, 0.92, 0.96, 0.82], [1.75, 0.85, 0.3, 0.82, 0.84, 0.85], [1.92, 0.82, 0.32, 0.7, 0.71, 0.85], [1.98, 0.76, 0.38, 0.58, 0.59, 0.85]],
    wheel: { r: 0.33, z: [1.28, -1.28], w: 0.24 }, flare: 0.03,
    extras: ['roofBox', 'mudflaps', 'fogLights', 'roofSpoiler'],
  },
  coupe: {
    rows: [[-2.15, 0.82, 0.34, 0.8, 0.81, 0.8], [-2.08, 0.9, 0.28, 0.9, 0.92, 0.8], [-1.6, 0.92, 0.28, 0.92, 0.95, 0.78], [-1.2, 0.92, 0.28, 0.92, 1.1, 0.76],
      [-0.3, 0.92, 0.28, 0.9, 1.27, 0.74], [0.15, 0.92, 0.28, 0.88, 1.27, 0.74], [0.85, 0.92, 0.28, 0.84, 0.86, 0.8], [1.95, 0.9, 0.28, 0.74, 0.75, 0.85],
      [2.15, 0.84, 0.32, 0.56, 0.57, 0.85], [2.2, 0.78, 0.38, 0.46, 0.47, 0.85]],
    wheel: { r: 0.34, z: [1.38, -1.35], w: 0.27 }, flare: 0.02,
    extras: ['ducktail', 'skirts', 'splitter'],
  },
  boxy: {
    rows: [[-2.02, 0.86, 0.32, 0.98, 1.0, 0.82], [-1.96, 0.92, 0.3, 1.02, 1.04, 0.82], [-1.5, 0.92, 0.3, 1.02, 1.06, 0.82], [-1.3, 0.92, 0.3, 1.0, 1.46, 0.8],
      [0.4, 0.92, 0.3, 0.98, 1.48, 0.8], [0.95, 0.92, 0.3, 0.96, 1.0, 0.84], [1.95, 0.92, 0.3, 0.94, 0.96, 0.88], [2.04, 0.88, 0.32, 0.8, 0.81, 0.88]],
    wheel: { r: 0.35, z: [1.3, -1.3], w: 0.3 }, flare: 0.08,
    extras: ['lightPod', 'roofWing', 'mudflaps', 'boxFlares'],
  },
  roadster: {
    rows: [[-2.02, 0.82, 0.34, 0.78, 0.79, 0.8], [-1.95, 0.88, 0.28, 0.84, 0.85, 0.8], [0.6, 0.9, 0.28, 0.8, 0.81, 0.8], [1.95, 0.88, 0.28, 0.7, 0.71, 0.85], [2.12, 0.8, 0.34, 0.5, 0.51, 0.85]],
    wheel: { r: 0.34, z: [1.36, -1.3], w: 0.27 }, flare: 0.03, open: true,
    extras: ['windscreen', 'rollHoop', 'driver', 'sideExhaust', 'cockpit'],
  },
  wrc: {
    rows: [[-2.1, 0.86, 0.34, 0.86, 0.87, 0.8], [-2.04, 0.93, 0.27, 0.97, 1.0, 0.8], [-1.92, 0.94, 0.27, 0.99, 1.32, 0.78], [-1.65, 0.94, 0.27, 0.99, 1.43, 0.76],
      [0.15, 0.94, 0.27, 0.95, 1.45, 0.76], [0.85, 0.94, 0.27, 0.9, 0.92, 0.82], [1.95, 0.92, 0.27, 0.78, 0.79, 0.86], [2.12, 0.86, 0.3, 0.58, 0.59, 0.86], [2.18, 0.8, 0.33, 0.44, 0.45, 0.86]],
    wheel: { r: 0.36, z: [1.32, -1.32], w: 0.3 }, flare: 0.09,
    extras: ['bigWing', 'splitter', 'roofScoop', 'hoodVents', 'mudflaps', 'boxFlares'],
  },
  wedge: {
    rows: [[-2.12, 0.88, 0.34, 0.88, 0.89, 0.8], [-2.05, 0.95, 0.26, 0.94, 0.95, 0.8], [-1.5, 0.95, 0.26, 0.94, 0.97, 0.78], [-1.2, 0.95, 0.26, 0.92, 1.1, 0.7],
      [-0.4, 0.95, 0.26, 0.86, 1.14, 0.66], [0.4, 0.95, 0.26, 0.74, 0.8, 0.8], [2.1, 0.92, 0.26, 0.44, 0.45, 0.85], [2.26, 0.84, 0.28, 0.34, 0.35, 0.85]],
    wheel: { r: 0.35, z: [1.4, -1.36], w: 0.3 }, flare: 0.04,
    extras: ['neon', 'fins', 'lightBar'],
  },
  monster: {
    rows: [[-2.15, 0.95, 1.05, 1.48, 1.49, 0.8], [-0.7, 0.95, 1.05, 1.48, 1.49, 0.8], [-0.62, 0.95, 1.05, 1.48, 2.1, 0.8], [0.55, 0.95, 1.05, 1.46, 2.12, 0.8],
      [1.0, 0.95, 1.05, 1.44, 1.47, 0.85], [2.05, 0.95, 1.05, 1.4, 1.41, 0.88], [2.15, 0.9, 1.08, 1.25, 1.26, 0.88]],
    wheel: { r: 0.72, z: [1.35, -1.38], w: 0.55, x: 1.22 }, flare: 0, noArches: true,
    extras: ['chassis', 'bedBar', 'roofLights'],
  },
};

function interp(rows, z) {
  if (z <= rows[0][0]) return rows[0];
  for (let i = 0; i < rows.length - 1; i++) {
    const a = rows[i], b = rows[i + 1];
    if (z <= b[0]) {
      const t = (z - a[0]) / (b[0] - a[0]);
      return a.map((v, k) => v + (b[k] - v) * t);
    }
  }
  return rows[rows.length - 1];
}

/**
 * Bygger karrosseriet. Returnerer geometri med material-grupper:
 * 0 = lak, 1 = glas, 2 = mørk plast (underside/liste).
 */
function buildBody(st) {
  const rows = st.rows;
  const zr = rows[0][0], zf = rows[rows.length - 1][0];
  const wr = st.wheel.r;
  const archR = wr + 0.09;
  const zs = [];
  for (let z = zr; z < zf - 0.001; z += 0.06) zs.push(z);
  zs.push(zf);
  const RING = 9; // punkter pr. halvside (P0..P8)
  const ringPts = [];
  const info = [];
  for (const z of zs) {
    let [, hw, bot, belt, roof, rhw] = interp(rows, z);
    // Hjulkasser: bunden løftes i en halvcirkel over hjulene, og skærmene bliver lidt bredere.
    if (!st.noArches) {
      for (const wz of st.wheel.z) {
        const d = Math.abs(z - wz);
        if (d < archR) {
          const archTop = wr + Math.sqrt(archR * archR - d * d) * 0.98;
          bot = Math.max(bot, archTop);
        }
        if (d < archR + 0.25) hw += st.flare * Math.cos((d / (archR + 0.25)) * Math.PI / 2);
      }
    }
    const cabin = roof - belt > 0.12;
    const roofEdge = belt + (roof - belt) * 0.9;
    const mid = bot + Math.max(0.05, (belt - bot) * 0.5);
    const crown = cabin ? 0.025 : 0.02;
    const half = [
      [0, bot], [hw * 0.9, bot], [hw, Math.min(bot + 0.1, mid - 0.02)], [hw * 1.01, mid], [hw * 0.98, belt - 0.04], [hw * 0.92, belt],
      [hw * rhw, cabin ? roofEdge : belt + 0.004], [hw * rhw * 0.86, cabin ? roof : belt + 0.012], [0, (cabin ? roof : belt + 0.012) + crown],
    ];
    const ring = [];
    for (let k = 0; k < RING; k++) ring.push([half[k][0], half[k][1]]);
    for (let k = RING - 2; k >= 1; k--) ring.push([-half[k][0], half[k][1]]);
    ringPts.push(ring);
    info.push({ z, cabin, roof, belt });
  }
  const R = ringPts[0].length; // 16
  const pos = [];
  for (let i = 0; i < zs.length; i++) for (const [x, y] of ringPts[i]) pos.push(x, y, zs[i]);
  const groups = [[], [], []];
  // band k (fra punkt k til k+1) -> materiale
  const bandMat = (k, i) => {
    const a = info[i], b = info[i + 1];
    const kk = k < RING - 1 ? k : R - 1 - k; // spejl venstre side til tilsvarende højre band
    if (kk === 0) return 2;
    if (kk === 1) return 2;
    if (kk <= 4) return 0;
    const cabin = a.cabin || b.cabin;
    if (!cabin || st.open) return 0;
    const steep = Math.abs(b.roof - a.roof) / (b.z - a.z) > 0.35;
    if (kk === 5) return 1; // sideruder
    if (steep) return 1; // forrude/bagrude
    return 0;
  };
  for (let i = 0; i < zs.length - 1; i++) {
    for (let k = 0; k < R; k++) {
      const k2 = (k + 1) % R;
      const a = i * R + k, b = i * R + k2, c = (i + 1) * R + k, d = (i + 1) * R + k2;
      // Bandet for venstre side indekseres fra den anden ende.
      const band = k;
      const m = bandMat(band < RING - 1 ? band : band, i);
      groups[m].push(a, b, c, b, d, c);
    }
  }
  // Endeflader (vifte fra midten)
  const capIdx = (ri, flip) => {
    const ring = ringPts[ri];
    let cx = 0, cy = 0;
    for (const [x, y] of ring) { cx += x; cy += y; }
    const c = pos.length / 3;
    pos.push(cx / ring.length, cy / ring.length, zs[ri]);
    for (let k = 0; k < R; k++) {
      const a = ri * R + k, b = ri * R + ((k + 1) % R);
      if (flip) groups[0].push(c, b, a); else groups[0].push(c, a, b);
    }
  };
  capIdx(0, false);
  capIdx(zs.length - 1, true);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const all = [];
  let start = 0;
  groups.forEach((g, m) => { geo.addGroup(start, g.length, m); all.push(...g); start += g.length; });
  geo.setIndex(all);
  geo.computeVertexNormals();
  return { geo, zs, info, ringPts, zr, zf };
}

function colorOf(paintId, fallback) {
  const p = PAINT_BY_ID[paintId];
  return p && p.hex ? p.hex : fallback;
}

/**
 * Bygger en bil. opts.ghost = gennemsigtig ghost-udgave.
 * Returnerer { group, update(dt, vis), setVisible, dispose() }.
 */
export function createCar(carId, cosmetics, opts = {}) {
  const car = CAR_BY_ID[carId] || CAR_BY_ID.starter;
  const st = STYLES[car.style] || STYLES.hatch;
  const cos = { ...DEFAULT_COSMETICS, ...(cosmetics || {}) };
  const bodyHex = colorOf(cos.paint, car.colors.body);
  const accentHex = colorOf(cos.accent, car.colors.accent);
  const metal = (PAINT_BY_ID[cos.paint] && PAINT_BY_ID[cos.paint].metal) || false;
  const lowQ = getQuality().label === 'Lav';
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };

  const paint = keep(lowQ
    ? new THREE.MeshStandardMaterial({ color: bodyHex, roughness: metal ? 0.25 : 0.35, metalness: metal ? 0.9 : 0.15 })
    : new THREE.MeshPhysicalMaterial({ color: bodyHex, roughness: metal ? 0.22 : 0.3, metalness: metal ? 0.95 : 0.2, clearcoat: 1, clearcoatRoughness: 0.1 }));
  const accent = keep(new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.4, metalness: 0.15, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const glass = keep(new THREE.MeshStandardMaterial({ color: '#16202b', roughness: 0.06, metalness: 0.55, envMapIntensity: 1.6 }));
  const plastic = keep(new THREE.MeshStandardMaterial({ color: '#1b1c20', roughness: 0.75, metalness: 0.1 }));
  const chrome = keep(new THREE.MeshStandardMaterial({ color: '#d9dde3', roughness: 0.15, metalness: 1 }));
  const headMat = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff4d6', emissiveIntensity: 1.4, roughness: 0.2 }));
  const tailMat = keep(new THREE.MeshStandardMaterial({ color: '#7a0b0b', emissive: '#ff2020', emissiveIntensity: 0.8, roughness: 0.3 }));
  const plateMat = keep(new THREE.MeshStandardMaterial({ map: plateTexture(), roughness: 0.5 }));
  const neonMat = keep(new THREE.MeshBasicMaterial({ color: accentHex }));

  const root = new THREE.Group(); // position + yaw
  const tilt = new THREE.Group(); // underlagets hældning
  tilt.rotation.order = 'YXZ';
  const body = new THREE.Group(); // affjedring (krængning/nik)
  root.add(tilt);
  tilt.add(body);

  const add = (geo, mat, parent = body, shadow = true) => {
    const m = new THREE.Mesh(keep(geo), mat);
    m.castShadow = shadow;
    parent.add(m);
    return m;
  };
  const box = (w, h, d, x, y, z, mat, parent) => {
    const m = add(new THREE.BoxGeometry(w, h, d), mat, parent);
    m.position.set(x, y, z);
    return m;
  };

  /* ---------- Karrosseri ---------- */
  const B = buildBody(st);
  const bodyMesh = add(B.geo, [paint, glass, plastic]);
  bodyMesh.receiveShadow = false;
  const at = (z) => interp(st.rows, z); // [z, hw, bot, belt, roof, rhw]
  const front = B.zf, rear = B.zr;
  const fr = at(front - 0.12), rr = at(rear + 0.1);

  /* ---------- Front: kofanger, grill, lygter, nummerplade ---------- */
  const fBot = fr[2], fBelt = fr[3];
  box(fr[1] * 2 + 0.04, 0.2, 0.22, 0, fBot + 0.08, front - 0.06, plastic); // kofanger
  box(fr[1] * 1.1, Math.max(0.08, (fBelt - fBot) * 0.32), 0.05, 0, fBot + (fBelt - fBot) * 0.52, front - 0.02, plastic); // grill
  box(fr[1] * 1.14, 0.025, 0.06, 0, fBot + (fBelt - fBot) * 0.7, front - 0.01, chrome);
  for (const s of [-1, 1]) {
    const hl = box(0.3, 0.1, 0.08, s * fr[1] * 0.66, fBot + (fBelt - fBot) * 0.66, front - 0.03, headMat);
    hl.rotation.y = s * 0.15;
    box(0.34, 0.13, 0.06, s * fr[1] * 0.66, fBot + (fBelt - fBot) * 0.66, front - 0.06, plastic);
  }
  const fplate = add(new THREE.PlaneGeometry(0.42, 0.11), plateMat, body, false);
  fplate.position.set(0, fBot + 0.1, front + 0.06);

  /* ---------- Bag: kofanger, baglygter, nummerplade, udstødning ---------- */
  const rBot = rr[2], rBelt = rr[3];
  box(rr[1] * 2 + 0.04, 0.2, 0.2, 0, rBot + 0.08, rear + 0.05, plastic);
  for (const s of [-1, 1]) {
    box(0.36, 0.13, 0.05, s * rr[1] * 0.72, rBot + (rBelt - rBot) * 0.68, rear - 0.01, tailMat);
    box(0.1, 0.13, 0.05, s * rr[1] * 0.42, rBot + (rBelt - rBot) * 0.68, rear - 0.01, keep(new THREE.MeshStandardMaterial({ color: '#dddddd', emissive: '#333333', roughness: 0.3 })));
  }
  const rplate = add(new THREE.PlaneGeometry(0.42, 0.11), plateMat, body, false);
  rplate.position.set(0, rBot + (rBelt - rBot) * 0.38, rear - 0.035);
  rplate.rotation.y = Math.PI;
  const exh = add(new THREE.CylinderGeometry(0.045, 0.05, 0.25, 10), chrome);
  exh.rotation.x = Math.PI / 2;
  exh.position.set(rr[1] * 0.55, rBot + 0.02, rear - 0.02);

  /* ---------- Sidespejle ---------- */
  const ws = B.info.find((i) => i.cabin) ? st.rows.find((rw) => rw[4] - rw[3] > 0.12 && rw[0] > 0) : null;
  if (ws && !st.open) {
    const zM = ws[0] + 0.05;
    const r0 = at(zM);
    for (const s of [-1, 1]) {
      const arm = box(0.12, 0.04, 0.05, s * (r0[1] + 0.04), r0[3] + 0.04, zM, plastic);
      void arm;
      box(0.06, 0.1, 0.16, s * (r0[1] + 0.12), r0[3] + 0.08, zM, paint);
      const mg = box(0.01, 0.08, 0.13, s * (r0[1] + 0.155), r0[3] + 0.08, zM - 0.005, glass);
      void mg;
    }
  }

  /* ---------- Ekstra detaljer pr. stil ---------- */
  const ex = new Set(st.extras);
  const roofRow = st.rows.reduce((a, b) => (b[4] > a[4] ? b : a));
  const roofTop = roofRow[4] + 0.03, roofZ = roofRow[0];
  const wr = st.wheel;
  const wx = wr.x || (at(wr.z[0])[1] - 0.06);
  if (ex.has('roofBox')) {
    for (const s of [-1, 1]) box(0.04, 0.05, 1.3, s * 0.55, roofTop + 0.03, -0.75, chrome);
    const bx = box(0.95, 0.2, 1.05, 0, roofTop + 0.15, -0.8, plastic);
    bx.scale.set(1, 1, 1);
  }
  if (ex.has('roofSpoiler')) box(1.3, 0.05, 0.28, 0, roofTop - 0.02, rear + 0.32, paint).rotation.x = 0.2;
  if (ex.has('mudflaps')) {
    for (const s of [-1, 1]) for (const z of wr.z) box(0.3, 0.26, 0.02, s * (wx + 0.02), 0.2, z - wr.r - 0.12, accent);
  }
  if (ex.has('fogLights')) for (const s of [-1, 1]) {
    const m = add(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 14), headMat);
    m.rotation.x = Math.PI / 2;
    m.position.set(s * fr[1] * 0.5, fBot + 0.12, front + 0.06);
  }
  if (ex.has('ducktail')) box(1.5, 0.05, 0.3, 0, rr[3] + 0.03, rear + 0.25, accent).rotation.x = -0.28;
  if (ex.has('skirts')) for (const s of [-1, 1]) box(0.05, 0.08, 2.0, s * (at(0)[1] + 0.01), at(0)[2] + 0.04, 0, accent);
  if (ex.has('boxFlares')) for (const s of [-1, 1]) for (const z of wr.z) {
    const fl = add(new THREE.TorusGeometry(wr.r + 0.1, 0.07, 6, 14, Math.PI), plastic);
    fl.rotation.y = Math.PI / 2;
    fl.position.set(s * (wx + 0.12), wr.r, z);
  }
  if (ex.has('lightPod')) {
    for (let k = 0; k < 4; k++) {
      const m = add(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 14), headMat);
      m.rotation.x = Math.PI / 2;
      m.position.set(-0.48 + k * 0.32, fBelt + 0.12, front - 0.15);
    }
    box(1.4, 0.24, 0.05, 0, fBelt + 0.12, front - 0.2, plastic);
  }
  if (ex.has('roofWing')) box(1.6, 0.06, 0.4, 0, roofTop + 0.02, rear + 0.55, accent);
  if (ex.has('windscreen')) {
    const w = box(1.3, 0.36, 0.03, 0, 1.0, 0.45, glass);
    w.rotation.x = -0.55;
  }
  if (ex.has('cockpit')) box(1.3, 0.06, 1.3, 0, 0.84, -0.45, plastic);
  if (ex.has('rollHoop')) {
    const hoop = add(new THREE.TorusGeometry(0.4, 0.05, 8, 16, Math.PI), chrome);
    hoop.position.set(0, 0.84, -0.95);
  }
  if (ex.has('driver')) {
    const helmet = add(new THREE.SphereGeometry(0.17, 14, 10), accent);
    helmet.position.set(0.32, 1.12, -0.35);
    box(0.25, 0.07, 0.05, 0.32, 1.12, -0.19, glass);
  }
  if (ex.has('sideExhaust')) for (const s of [-1, 1]) {
    const m = add(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 10), chrome);
    m.rotation.x = Math.PI / 2;
    m.position.set(s * (at(-0.2)[1] + 0.05), 0.36, -0.2);
  }
  if (ex.has('bigWing')) {
    for (const s of [-1, 1]) box(0.04, 0.38, 0.38, s * 0.72, roofTop - 0.12, rear + 0.32, plastic);
    box(1.82, 0.05, 0.5, 0, roofTop + 0.08, rear + 0.3, accent);
    for (const s of [-1, 1]) box(0.03, 0.18, 0.55, s * 0.92, roofTop + 0.1, rear + 0.3, plastic);
  }
  if (ex.has('splitter')) box(fr[1] * 2 + 0.12, 0.04, 0.28, 0, fBot - 0.04, front + 0.02, plastic);
  if (ex.has('roofScoop')) box(0.36, 0.12, 0.5, 0, roofTop + 0.04, roofZ + 0.3, paint);
  if (ex.has('hoodVents')) for (const s of [-1, 1]) box(0.32, 0.03, 0.42, s * 0.38, at(1.4)[3] + 0.01, 1.4, plastic).rotation.x = -0.1;
  if (ex.has('neon')) {
    for (const s of [-1, 1]) box(0.03, 0.04, 3.5, s * (at(0)[1] + 0.02), at(0)[2] + 0.05, 0, neonMat);
    box(1.5, 0.04, 0.03, 0, rr[3] - 0.08, rear - 0.03, neonMat);
  }
  if (ex.has('fins')) for (const s of [-1, 1]) box(0.04, 0.3, 0.7, s * 0.68, rr[3] + 0.15, rear + 0.4, accent).rotation.x = 0.35;
  if (ex.has('lightBar')) box(1.1, 0.04, 0.04, 0, fBelt + 0.02, front - 0.02, headMat);
  if (ex.has('chassis')) {
    for (const s of [-1, 1]) box(0.14, 0.18, 4.0, s * 0.6, 0.8, 0, plastic);
    for (const z of wr.z) box(2.3, 0.12, 0.14, 0, 0.8, z, plastic);
    for (const s of [-1, 1]) for (const z of wr.z) {
      const sh = add(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 8), accent);
      sh.position.set(s * 0.85, 1.0, z + 0.25);
      sh.rotation.z = s * 0.55;
    }
  }
  if (ex.has('bedBar')) {
    const bar = add(new THREE.TorusGeometry(0.75, 0.05, 8, 16, Math.PI), chrome);
    bar.rotation.y = Math.PI / 2;
    bar.position.set(0, 1.48, -1.1);
  }
  if (ex.has('roofLights')) {
    box(1.1, 0.1, 0.18, 0, roofTop + 0.05, roofZ + 0.2, plastic);
    for (let k = 0; k < 4; k++) box(0.18, 0.08, 0.04, -0.4 + k * 0.27, roofTop + 0.05, roofZ + 0.3, headMat);
  }

  /* ---------- Rallydekorationer ---------- */
  const mid = at(-0.15);
  const doorY = mid[2] + (mid[3] - mid[2]) * 0.55;
  if (cos.decal === 'stripes') {
    // To striber over motorhjelm, tag og bagklap (følger profilen).
    for (const s of [-1, 1]) {
      const pts = [];
      for (let i = 0; i < B.zs.length; i++) {
        const ring = B.ringPts[i];
        pts.push([B.zs[i], ring[8][1] + 0.006]);
      }
      const shape = [];
      const geo = new THREE.BufferGeometry();
      const p = [];
      const idx = [];
      pts.forEach(([z, y], i) => {
        p.push(s * 0.12, y, z, s * 0.3, y - 0.01, z);
        if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      });
      void shape;
      geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const m = add(geo, accent, body, false);
      m.material = keep(accent.clone());
      m.material.side = THREE.DoubleSide;
    }
  } else if (cos.decal === 'side') {
    for (const s of [-1, 1]) box(0.012, 0.1, (front - rear) * 0.82, s * (mid[1] + 0.012), doorY - 0.08, (front + rear) / 2, accent);
  } else if (cos.decal === 'number' || cos.decal === 'checker' || cos.decal === 'flames') {
    const num = 1 + (Math.abs(hashCode(carId)) % 98);
    const t = decalTexture(cos.decal, accentHex, num);
    const mat = keep(new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    const isNum = cos.decal === 'number';
    const w = isNum ? 0.46 : (front - rear) * 0.62, hh = isNum ? 0.46 : w / 4;
    for (const s of [-1, 1]) {
      const p = add(new THREE.PlaneGeometry(w, hh), mat, body, false);
      p.position.set(s * (mid[1] + 0.02), isNum ? doorY : doorY - 0.05, isNum ? -0.15 : (front + rear) / 2 + 0.1);
      p.rotation.y = s * Math.PI / 2;
      if (s < 0 && !isNum) p.scale.x = -1;
    }
    if (isNum) {
      const p = add(new THREE.PlaneGeometry(0.5, 0.5), mat, body, false);
      p.rotation.x = -Math.PI / 2 + 0.12;
      p.position.set(0, at(1.4)[3] + 0.02, 1.35);
    }
  }
  // Sponsorstribe på forruden (GREJSRALLY)
  if (!st.open && ws) {
    const bandTex = plateTexture('GREJSRALLY', '#ff5a1f', '#111');
    const r0 = at(ws[0] - 0.2);
    const sun = add(new THREE.PlaneGeometry(r0[1] * r0[5] * 1.9, 0.11), keep(new THREE.MeshBasicMaterial({ map: bandTex, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })), body, false);
    const roofZw = st.rows.find((rw) => rw[0] > 0 && rw[4] - rw[3] > 0.12);
    const prev = st.rows[st.rows.indexOf(roofZw) - 1];
    const slope = Math.atan2(roofZw[4] - roofZw[3] - 0.05, (ws[0] - prev[0]) * 0.9);
    sun.position.set(0, prev[4] - 0.06, prev[0] + 0.1 + (roofZw[0] - prev[0]) * 0.1);
    sun.rotation.x = -Math.PI / 2 + slope * 0.9;
  }

  /* ---------- Hjul ---------- */
  const wheels = [];
  const { r, w: ww } = wr;
  // Afrundet dæk (lathe-profil)
  const prof = [];
  const steps = 8;
  for (let k = 0; k <= steps; k++) {
    const a = -Math.PI / 2 + (k / steps) * Math.PI;
    prof.push(new THREE.Vector2(r - 0.05 + Math.cos(a) * 0.05 * 1.0, (Math.sin(a) * ww) / 2));
  }
  prof.unshift(new THREE.Vector2(r * 0.62, -ww / 2));
  prof.push(new THREE.Vector2(r * 0.62, ww / 2));
  const tireGeo = keep(new THREE.LatheGeometry(prof, 24));
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = keep(new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.92 }));
  const rimMat = cos.rim === 'gold' ? keep(new THREE.MeshStandardMaterial({ color: '#d4a017', roughness: 0.25, metalness: 1 }))
    : cos.rim === 'steel' ? keep(new THREE.MeshStandardMaterial({ color: '#c9ccd2', roughness: 0.4, metalness: 0.7 })) : chrome;
  const discMat = keep(new THREE.MeshStandardMaterial({ color: '#555960', roughness: 0.5, metalness: 0.8 }));
  const calMat = keep(new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.4 }));
  const buildRim = (parent, side) => {
    const rr2 = r * 0.64;
    const face = side * (ww / 2 - 0.02);
    const disc = new THREE.Mesh(keep(new THREE.CylinderGeometry(rr2 * 0.95, rr2 * 0.95, 0.03, 20)), cos.rim === 'turbo' ? rimMat : plastic);
    disc.rotation.z = Math.PI / 2;
    disc.position.x = face - side * 0.06;
    parent.add(disc);
    if (cos.rim === 'steel') {
      const hub = new THREE.Mesh(keep(new THREE.CylinderGeometry(rr2, rr2 * 0.9, 0.05, 18)), rimMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.x = face;
      parent.add(hub);
      for (let k = 0; k < 6; k++) {
        const hole = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 8)), plastic);
        hole.rotation.z = Math.PI / 2;
        const a = (k / 6) * Math.PI * 2;
        hole.position.set(face + side * 0.005, Math.cos(a) * rr2 * 0.6, Math.sin(a) * rr2 * 0.6);
        parent.add(hole);
      }
    } else {
      const spokes = cos.rim === 'turbo' ? 10 : 5;
      for (let k = 0; k < spokes; k++) {
        const sp = new THREE.Mesh(keep(new THREE.BoxGeometry(0.035, rr2 * 1.9, cos.rim === 'turbo' ? 0.07 : 0.1)), cos.rim === 'turbo' ? plastic : rimMat);
        sp.position.x = face;
        sp.rotation.x = (k / spokes) * Math.PI;
        parent.add(sp);
      }
      const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(rr2, 0.028, 6, 24)), rimMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = face;
      parent.add(ring);
    }
    const cap = new THREE.Mesh(keep(new THREE.CylinderGeometry(rr2 * 0.2, rr2 * 0.2, 0.06, 10)), accent);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = face + side * 0.01;
    parent.add(cap);
  };
  for (const z of wr.z) for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * wx, r, z);
    // Bremseskive og kaliber (drejer med styretøjet, ikke med hjulet)
    const bd = new THREE.Mesh(keep(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.03, 16)), discMat);
    bd.rotation.z = Math.PI / 2;
    bd.position.x = s * (ww / 2 - 0.1);
    pivot.add(bd);
    const cal = new THREE.Mesh(keep(new THREE.BoxGeometry(0.06, 0.16, 0.12)), calMat);
    cal.position.set(s * (ww / 2 - 0.08), r * 0.3, -r * 0.3);
    pivot.add(cal);
    const spin = new THREE.Group();
    pivot.add(spin);
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.castShadow = true;
    spin.add(tire);
    buildRim(spin, s);
    tilt.add(pivot); // hjulene følger underlaget, ikke karrosseriets krængning
    wheels.push({ pivot, spin, front: z > 0, r });
  }

  /* ---------- Ghost ---------- */
  if (opts.ghost) {
    const gm = keep(new THREE.MeshBasicMaterial({ color: opts.ghostColor || '#8fe6ff', transparent: true, opacity: 0.3, depthWrite: false }));
    root.traverse((o) => {
      if (o.isMesh) {
        o.material = gm;
        o.castShadow = false;
        o.renderOrder = 2;
      }
    });
  }

  /* ---------- Forlygter i mørke miljøer ---------- */
  let spot = null;
  if (opts.headlights && !opts.ghost) {
    spot = new THREE.SpotLight('#fff3d6', 40, 70, 0.5, 0.5, 1.4);
    spot.position.set(0, 0.8, 2.0);
    spot.target.position.set(0, 0, 14);
    body.add(spot, spot.target);
  }

  /* ---------- Opdatering pr. frame ---------- */
  const susp = { pitch: 0, roll: 0, y: 0, vy: 0, tiltX: 0, tiltZ: 0, steer: 0 };
  function update(dt, v) {
    root.position.set(v.x, v.y, v.z);
    root.rotation.y = v.yaw;
    // Underlagets hældning (eller næsen efter farten i luften)
    let tx, tz;
    if (v.ground) {
      tx = -Math.atan(v.gradF || 0);
      tz = -Math.atan(v.gradR || 0);
    } else {
      tx = -Math.atan2(v.vy || 0, Math.max(8, v.speed)) * 0.5;
      tz = susp.tiltZ * 0.98;
    }
    const k = 1 - Math.exp(-dt * (v.ground ? 14 : 3));
    susp.tiltX += (tx - susp.tiltX) * k;
    susp.tiltZ += (tz - susp.tiltZ) * k;
    tilt.rotation.x = susp.tiltX;
    tilt.rotation.z = susp.tiltZ;
    // Affjedring: nik ved acceleration/bremsning, krængning i sving og drift, fjedring ved landing
    const tp = v.ground ? Math.max(-0.075, Math.min(0.075, -(v.lonAccel || 0) * 0.003)) : 0;
    const tr = v.ground ? Math.max(-0.09, Math.min(0.09, (v.latAccel || 0) * 0.0028)) : 0;
    const ks = 1 - Math.exp(-dt * 7);
    susp.pitch += (tp - susp.pitch) * ks;
    susp.roll += (tr - susp.roll) * ks;
    if (v.landing > 2) susp.vy -= Math.min(3, v.landing * 0.12);
    susp.vy += (-susp.y * 170 - susp.vy * 13) * dt;
    susp.y += susp.vy * dt;
    // lidt ujævnhed på løst underlag
    const rough = v.ground && v.surf != null && v.surf !== 0 && v.surf !== 4 ? Math.min(1, (v.speed || 0) / 25) * 0.012 : 0;
    body.rotation.x = susp.pitch + (rough ? Math.sin(performance.now() * 0.031) * rough : 0);
    body.rotation.z = susp.roll + (rough ? Math.sin(performance.now() * 0.027 + 1) * rough : 0);
    body.position.y = susp.y * 0.6;
    // Hjul: rotation efter farten, forhjulene drejer glidende med rattet
    const spinD = ((v.vF || 0) * dt) / r;
    susp.steer += ((v.steer || 0) * 0.5 - susp.steer) * (1 - Math.exp(-dt * 18));
    for (const w of wheels) {
      w.spin.rotation.x += spinD;
      if (w.front) w.pivot.rotation.y = susp.steer;
    }
  }

  return {
    group: root,
    update,
    setVisible(b) { root.visible = b; },
    dispose() {
      disposables.forEach((d) => d.dispose && d.dispose());
      if (spot) spot.dispose();
    },
  };
}

/** Nummerplade / rudestribe som tekstur. */
const plateCache = new Map();
function plateTexture(text = 'GR 2026', bg = '#f4f4f0', fg = '#111111') {
  const key = text + bg + fg;
  if (plateCache.has(key)) return plateCache.get(key);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 256, 64);
  if (bg === '#f4f4f0') { g.fillStyle = '#1d4fb8'; g.fillRect(0, 0, 26, 64); g.strokeStyle = '#222'; g.lineWidth = 4; g.strokeRect(2, 2, 252, 60); }
  g.fillStyle = fg;
  g.font = '700 44px Rajdhani, "Segoe UI", sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, bg === '#f4f4f0' ? 140 : 128, 35);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  plateCache.set(key, t);
  return t;
}

function hashCode(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}
