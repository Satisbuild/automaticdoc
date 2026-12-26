/* =====================================================================
   GREJSRALLY - render/carModel.js
   Procedurale 3D-bilmodeller. Hver stil har sin egen silhuet (ekstruderet
   sideprofil), egne detaljer, fælge og dekorationer.

   KUN GRAFIK: Intet her påvirker kørslen. Hjulstørrelse, karrosseri og
   højde er rent visuelt - fysikken (core/physics.js) er fælles for alle.
   ===================================================================== */
import * as THREE from 'three';
import { CAR_BY_ID, PAINT_BY_ID, DEFAULT_COSMETICS } from '../core/cars.js';
import { decalTexture } from './textures.js';

/* Sideprofiler: [z, y] fra bagende (-z) til front (+z). Bilen er ~4,2 m lang. */
const STYLES = {
  hatch: {
    width: 1.74,
    body: [[-2.0, 0.3], [1.92, 0.3], [2.02, 0.6], [1.9, 0.84], [0.95, 0.94], [-1.85, 0.98], [-2.02, 0.72]],
    cabin: [[-1.82, 0.94], [0.92, 0.92], [0.28, 1.42], [-1.62, 1.44]],
    wheel: { r: 0.36, z: [1.3, -1.3], x: 0.83, w: 0.26 },
    extras: ['roofRack', 'mudflaps', 'fogLights'],
  },
  coupe: {
    width: 1.84,
    body: [[-2.12, 0.28], [2.12, 0.28], [2.2, 0.48], [2.08, 0.68], [0.55, 0.84], [-1.55, 0.9], [-2.1, 0.8], [-2.16, 0.5]],
    cabin: [[-1.6, 0.88], [0.5, 0.82], [-0.25, 1.24], [-1.1, 1.26]],
    wheel: { r: 0.36, z: [1.38, -1.35], x: 0.86, w: 0.28 },
    extras: ['ducktail', 'skirts'],
  },
  boxy: {
    width: 1.86,
    body: [[-2.0, 0.3], [2.0, 0.3], [2.04, 0.96], [1.0, 1.0], [-2.0, 1.02]],
    cabin: [[-1.45, 0.98], [0.92, 0.98], [0.48, 1.5], [-1.38, 1.52]],
    wheel: { r: 0.37, z: [1.3, -1.32], x: 0.92, w: 0.3 },
    extras: ['flares', 'lightPod', 'roofWing', 'mudflaps'],
  },
  roadster: {
    width: 1.8,
    body: [[-2.0, 0.28], [2.08, 0.28], [2.16, 0.46], [1.95, 0.64], [0.55, 0.76], [-0.55, 0.78], [-1.9, 0.84], [-2.06, 0.58]],
    cabin: null,
    wheel: { r: 0.35, z: [1.36, -1.3], x: 0.86, w: 0.28 },
    extras: ['windscreen', 'rollHoop', 'driver', 'sideExhaust'],
  },
  wrc: {
    width: 1.86,
    body: [[-2.06, 0.27], [2.06, 0.27], [2.16, 0.44], [2.05, 0.78], [0.9, 0.92], [-1.8, 0.96], [-2.08, 0.8], [-2.12, 0.5]],
    cabin: [[-1.62, 0.92], [0.85, 0.9], [0.15, 1.4], [-1.45, 1.42]],
    wheel: { r: 0.37, z: [1.32, -1.32], x: 0.92, w: 0.3 },
    extras: ['bigWing', 'flares', 'splitter', 'roofScoop', 'hoodVents', 'mudflaps'],
  },
  wedge: {
    width: 1.9,
    body: [[-2.1, 0.26], [2.2, 0.26], [2.28, 0.36], [-0.2, 0.86], [-2.0, 0.94], [-2.14, 0.68]],
    cabin: [[-1.3, 0.85], [0.42, 0.66], [-0.3, 1.12], [-1.12, 1.12]],
    wheel: { r: 0.36, z: [1.38, -1.36], x: 0.9, w: 0.3 },
    extras: ['neon', 'fins', 'lightBar'],
  },
  monster: {
    width: 1.9,
    body: [[-2.15, 0.95], [2.1, 0.95], [2.18, 1.3], [1.15, 1.42], [-2.15, 1.42]],
    cabin: [[-0.55, 1.4], [1.05, 1.4], [0.62, 2.0], [-0.48, 2.02]],
    wheel: { r: 0.72, z: [1.35, -1.38], x: 1.2, w: 0.55 },
    extras: ['chassis', 'bedBar', 'roofLights'],
  },
};

const glassMat = () => new THREE.MeshStandardMaterial({ color: '#10141c', roughness: 0.08, metalness: 0.4, envMapIntensity: 1.4 });
const darkMat = () => new THREE.MeshStandardMaterial({ color: '#16171b', roughness: 0.7, metalness: 0.2 });
const chromeMat = () => new THREE.MeshStandardMaterial({ color: '#d9dde3', roughness: 0.18, metalness: 1.0 });

function extrudeProfile(points, width, bevel = 0.05) {
  const shape = new THREE.Shape();
  points.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
  shape.closePath();
  const depth = Math.max(0.01, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 2, curveSegments: 1 });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2); // profil-x -> bilens z, ekstrudering -> bilens x
  return geo;
}

function colorOf(paintId, fallback) {
  const p = PAINT_BY_ID[paintId];
  return p && p.hex ? p.hex : fallback;
}

/**
 * Bygger en bil. opts.ghost = gennemsigtig ghost-udgave.
 * Returnerer { group, update(dt, vis), dispose() }.
 */
export function createCar(carId, cosmetics, opts = {}) {
  const car = CAR_BY_ID[carId] || CAR_BY_ID.starter;
  const st = STYLES[car.style] || STYLES.hatch;
  const cos = { ...DEFAULT_COSMETICS, ...(cosmetics || {}) };
  const bodyHex = colorOf(cos.paint, car.colors.body);
  const accentHex = colorOf(cos.accent, car.colors.accent);
  const metal = (PAINT_BY_ID[cos.paint] && PAINT_BY_ID[cos.paint].metal) || false;
  const disposables = [];
  const keep = (x) => { disposables.push(x); return x; };

  const paint = keep(new THREE.MeshPhysicalMaterial({
    color: bodyHex, roughness: metal ? 0.22 : 0.32, metalness: metal ? 0.95 : 0.25, clearcoat: 1, clearcoatRoughness: 0.12,
  }));
  const accent = keep(new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.4, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const glass = keep(glassMat());
  const dark = keep(darkMat());
  const chrome = keep(chromeMat());
  const headMat = keep(new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6d8', emissiveIntensity: 1.6 }));
  const tailMat = keep(new THREE.MeshStandardMaterial({ color: '#550000', emissive: '#ff1a1a', emissiveIntensity: 0.9 }));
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
    m.receiveShadow = false;
    parent.add(m);
    return m;
  };
  const box = (w, h, d, x, y, z, mat, parent) => {
    const m = add(new THREE.BoxGeometry(w, h, d), mat, parent);
    m.position.set(x, y, z);
    return m;
  };

  // Karrosseri og kabine
  add(extrudeProfile(st.body, st.width, 0.06), paint);
  if (st.cabin) {
    add(extrudeProfile(st.cabin, st.width - 0.22, 0.05), glass);
    // tag i lakfarve
    const [, , rf, rr] = st.cabin;
    const roofLen = rf[0] - rr[0];
    const roof = box(st.width - 0.2, 0.07, roofLen + 0.1, 0, Math.max(rf[1], rr[1]) + 0.02, (rf[0] + rr[0]) / 2, paint);
    roof.rotation.x = Math.atan2(rr[1] - rf[1], roofLen) * 1;
  }

  const front = Math.max(...st.body.map((p) => p[0]));
  const rear = Math.min(...st.body.map((p) => p[0]));
  const half = st.width / 2;
  const bodyBottom = Math.min(...st.body.map((p) => p[1]));
  // Lygter
  const lightY = bodyBottom + 0.32;
  for (const s of [-1, 1]) {
    box(0.34, 0.12, 0.06, s * (half - 0.32), lightY, front + 0.03, headMat);
    box(0.36, 0.1, 0.06, s * (half - 0.3), lightY + 0.1, rear - 0.03, tailMat);
  }
  // Grill / kofangere
  box(st.width * 0.9, 0.16, 0.12, 0, bodyBottom + 0.08, front + 0.02, dark);
  box(st.width * 0.9, 0.16, 0.12, 0, bodyBottom + 0.08, rear - 0.02, dark);

  /* ---------- Ekstra detaljer pr. stil ---------- */
  const ex = new Set(st.extras);
  const roofTop = st.cabin ? Math.max(st.cabin[2][1], st.cabin[3][1]) + 0.06 : 0;
  if (ex.has('roofRack')) {
    for (const s of [-1, 1]) box(0.05, 0.05, 1.5, s * 0.6, roofTop + 0.05, -0.7, chrome);
    box(1.05, 0.22, 0.9, 0, roofTop + 0.16, -0.75, dark);
  }
  if (ex.has('mudflaps')) {
    for (const s of [-1, 1]) for (const z of [st.wheel.z[1] - 0.48, st.wheel.z[0] - 0.48]) box(0.32, 0.26, 0.02, s * st.wheel.x, 0.2, z, accent);
  }
  if (ex.has('fogLights')) for (const s of [-1, 1]) {
    const m = add(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12), headMat);
    m.rotation.x = Math.PI / 2;
    m.position.set(s * 0.45, bodyBottom + 0.16, front + 0.1);
  }
  if (ex.has('ducktail')) box(st.width - 0.2, 0.05, 0.3, 0, 0.92, rear + 0.2, accent).rotation.x = -0.25;
  if (ex.has('skirts')) for (const s of [-1, 1]) box(0.06, 0.08, 2.2, s * (half + 0.02), bodyBottom + 0.05, 0, accent);
  if (ex.has('flares')) for (const s of [-1, 1]) for (const z of st.wheel.z) box(0.18, 0.18, 1.0, s * (half + 0.05), st.wheel.r + 0.28, z, paint);
  if (ex.has('lightPod')) for (let k = 0; k < 4; k++) {
    const m = add(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), headMat);
    m.rotation.x = Math.PI / 2;
    m.position.set(-0.54 + k * 0.36, 1.08, 1.75);
    box(0.26, 0.26, 0.05, -0.54 + k * 0.36, 1.08, 1.71, dark);
  }
  if (ex.has('roofWing')) box(st.width - 0.15, 0.06, 0.42, 0, 1.53, -1.55, accent);
  if (ex.has('windscreen')) {
    const w = box(st.width - 0.4, 0.38, 0.04, 0, 0.94, 0.4, glass);
    w.rotation.x = -0.5;
  }
  if (ex.has('rollHoop')) {
    const hoop = add(new THREE.TorusGeometry(0.42, 0.05, 8, 16, Math.PI), chrome);
    hoop.position.set(0, 0.82, -0.7);
    const seat = box(1.2, 0.3, 0.3, 0, 0.9, -0.9, dark);
    seat.rotation.x = 0.2;
  }
  if (ex.has('driver')) {
    const helmet = add(new THREE.SphereGeometry(0.17, 14, 10), accent);
    helmet.position.set(0.32, 1.1, -0.35);
    box(0.25, 0.08, 0.05, 0.32, 1.1, -0.2, glass);
  }
  if (ex.has('sideExhaust')) for (const s of [-1, 1]) {
    const m = add(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 10), chrome);
    m.rotation.x = Math.PI / 2;
    m.position.set(s * (half + 0.04), 0.34, -0.2);
  }
  if (ex.has('bigWing')) {
    for (const s of [-1, 1]) box(0.04, 0.36, 0.42, s * 0.78, 1.18, -1.82, dark);
    box(st.width - 0.05, 0.05, 0.5, 0, 1.38, -1.85, accent);
    box(st.width - 0.05, 0.04, 0.3, 0, 1.22, -1.82, dark);
  }
  if (ex.has('splitter')) box(st.width + 0.1, 0.04, 0.3, 0, bodyBottom + 0.02, front + 0.08, dark);
  if (ex.has('roofScoop')) box(0.4, 0.14, 0.5, 0, roofTop + 0.06, 0.0, paint);
  if (ex.has('hoodVents')) for (const s of [-1, 1]) box(0.36, 0.03, 0.5, s * 0.42, 0.93, 1.35, dark).rotation.x = -0.12;
  if (ex.has('neon')) {
    for (const s of [-1, 1]) box(0.03, 0.04, 3.6, s * (half + 0.03), bodyBottom + 0.06, 0, neonMat, body);
    box(st.width - 0.1, 0.04, 0.03, 0, 0.66, rear - 0.05, neonMat);
  }
  if (ex.has('fins')) for (const s of [-1, 1]) {
    const f = box(0.04, 0.32, 0.7, s * 0.7, 1.08, -1.75, accent);
    f.rotation.x = 0.4;
  }
  if (ex.has('lightBar')) box(1.0, 0.05, 0.05, 0, 0.42, front + 0.02, headMat);
  if (ex.has('chassis')) {
    for (const s of [-1, 1]) box(0.14, 0.18, 4.0, s * 0.62, 0.72, 0, dark);
    for (const z of st.wheel.z) box(2.2, 0.12, 0.14, 0, 0.72, z, dark);
    for (const s of [-1, 1]) for (const z of st.wheel.z) {
      const sh = add(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 8), accent);
      sh.position.set(s * 0.82, 0.95, z + 0.25);
      sh.rotation.z = s * 0.5;
    }
  }
  if (ex.has('bedBar')) {
    const bar = add(new THREE.TorusGeometry(0.75, 0.05, 8, 16, Math.PI), chrome);
    bar.rotation.y = Math.PI / 2;
    bar.position.set(0, 1.42, -1.0);
  }
  if (ex.has('roofLights')) {
    box(1.1, 0.1, 0.18, 0, 2.1, 0.4, dark);
    for (let k = 0; k < 4; k++) box(0.18, 0.08, 0.04, -0.4 + k * 0.27, 2.1, 0.5, headMat);
  }

  /* ---------- Dekorationer ---------- */
  if (cos.decal === 'stripes') {
    for (const s of [-1, 1]) {
      const g = extrudeProfile(st.body, 0.16, 0.06);
      g.translate(s * 0.2, 0.004, 0);
      add(g, accent, body, false);
    }
  } else if (cos.decal === 'side') {
    for (const s of [-1, 1]) {
      box(0.02, 0.12, (front - rear) * 0.85, s * (half + 0.012), bodyBottom + 0.36, (front + rear) / 2, accent);
    }
  } else if (cos.decal === 'number' || cos.decal === 'checker' || cos.decal === 'flames') {
    const num = 1 + (Math.abs(hashCode(carId)) % 98);
    const t = decalTexture(cos.decal, accentHex, num);
    const mat = keep(new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    const isNum = cos.decal === 'number';
    const w = isNum ? 0.5 : (front - rear) * 0.7, h = isNum ? 0.5 : w / 4;
    for (const s of [-1, 1]) {
      const p = add(new THREE.PlaneGeometry(w, h), mat, body, false);
      p.position.set(s * (half + 0.015), bodyBottom + (isNum ? 0.38 : 0.3), isNum ? -0.15 : (front + rear) / 2 + 0.1);
      p.rotation.y = s * Math.PI / 2;
      if (s < 0 && !isNum) p.scale.x = -1;
    }
  }

  /* ---------- Hjul ---------- */
  const wheels = [];
  const { r, x: wx, w: ww } = st.wheel;
  const tireGeo = keep(new THREE.CylinderGeometry(r, r, ww, 22));
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = keep(new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.9 }));
  const rimMat = cos.rim === 'gold' ? keep(new THREE.MeshStandardMaterial({ color: '#d4a017', roughness: 0.25, metalness: 1 })) : cos.rim === 'steel' ? keep(new THREE.MeshStandardMaterial({ color: '#8b9099', roughness: 0.5, metalness: 0.6 })) : chrome;
  const buildRim = (parent, side) => {
    const rr = r * 0.66;
    const face = side * (ww / 2 + 0.005);
    const disc = new THREE.Mesh(keep(new THREE.CylinderGeometry(rr, rr, 0.04, 20)), cos.rim === 'turbo' ? rimMat : dark);
    disc.rotation.z = Math.PI / 2;
    disc.position.x = face - side * 0.02;
    parent.add(disc);
    if (cos.rim === 'steel') {
      const hub = new THREE.Mesh(keep(new THREE.CylinderGeometry(rr * 0.9, rr * 0.9, 0.05, 16)), rimMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.x = face;
      parent.add(hub);
    } else {
      const spokes = cos.rim === 'turbo' ? 10 : 5;
      for (let k = 0; k < spokes; k++) {
        const sp = new THREE.Mesh(keep(new THREE.BoxGeometry(0.04, rr * 1.9, cos.rim === 'turbo' ? 0.08 : 0.11)), cos.rim === 'turbo' ? dark : rimMat);
        sp.position.x = face;
        sp.rotation.x = (k / spokes) * Math.PI;
        parent.add(sp);
      }
      const ring = new THREE.Mesh(keep(new THREE.TorusGeometry(rr, 0.03, 6, 24)), rimMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = face;
      parent.add(ring);
    }
    const cap = new THREE.Mesh(keep(new THREE.CylinderGeometry(rr * 0.22, rr * 0.22, 0.06, 10)), accent);
    cap.rotation.z = Math.PI / 2;
    cap.position.x = face + side * 0.01;
    parent.add(cap);
  };
  for (const z of st.wheel.z) for (const s of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(s * wx, r, z);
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
    const gm = keep(new THREE.MeshBasicMaterial({ color: opts.ghostColor || '#8fe6ff', transparent: true, opacity: 0.32, depthWrite: false }));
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
  const susp = { pitch: 0, roll: 0, y: 0, vy: 0, tiltX: 0, tiltZ: 0 };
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
    // Affjedring: nik ved acceleration/bremsning, krængning i sving, fjedring ved landing
    const tp = v.ground ? Math.max(-0.07, Math.min(0.07, -(v.lonAccel || 0) * 0.0028)) : 0;
    const tr = v.ground ? Math.max(-0.08, Math.min(0.08, (v.latAccel || 0) * 0.0026)) : 0;
    const ks = 1 - Math.exp(-dt * 8);
    susp.pitch += (tp - susp.pitch) * ks;
    susp.roll += (tr - susp.roll) * ks;
    if (v.landing > 2) susp.vy -= Math.min(3, v.landing * 0.12);
    susp.vy += (-susp.y * 180 - susp.vy * 14) * dt;
    susp.y += susp.vy * dt;
    body.rotation.x = susp.pitch;
    body.rotation.z = susp.roll;
    body.position.y = susp.y * 0.6;
    // Hjul
    const spinD = ((v.vF || 0) * dt) / r;
    for (const w of wheels) {
      w.spin.rotation.x += spinD;
      if (w.front) w.pivot.rotation.y = (v.steer || 0) * 0.5;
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

function hashCode(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}
