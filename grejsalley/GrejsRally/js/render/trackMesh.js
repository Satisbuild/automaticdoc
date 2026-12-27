/* =====================================================================
   GREJSRALLY - render/trackMesh.js
   Bygger den visuelle verden omkring en bane:
     - terræn med marker (lappetæppe med plovfurer), skovbund, klipper,
       rabat langs vejen og bløde bakker - samme højder som fysikken
     - vejen UDEN bander eller autoværn, med hvide kantlinjer
     - smutveje som grus-/jord-/mudderspor gennem landskabet
     - startportal med GrejsRally-logo, checkpoint-buer og målbue
     - skilte ved skarpe sving og ved indkørslen til smutvejene
     - skove, buske, planter, sten, gårde (instancing + LOD)
     - bakker og bjerge i horisonten, evt. sø
   Kun grafik - højder og forhindringer, man kan køre ind i, kommer fra
   core (track.js/scenery.js), så det man ser, er det man kører på.
   ===================================================================== */
import * as THREE from 'three';
import { SURFACES, prepareTrack, queryTrack, makeQuery, terrainBase, bumpNoise, OFFROAD } from '../core/track.js';
import { KIND, SCENERY_REACH } from '../core/scenery.js';
import { rng, smoothstep, clamp, valueNoise, hash2 } from '../core/dmath.js';
import { roadTexture, bannerTexture, signTexture, logoTexture, checkerTexture } from './textures.js';
import { getQuality } from './renderer.js';
import { LodField } from './lod.js';
import { propMaterial, treeGeometry, bushGeometry, rockGeometry, plantGeometry, houseGeometry, barnGeometry, siloGeometry } from './props.js';

/* ---------------- Terrænmateriale (marker i shaderen) ---------------- */
const TERRAIN_GLSL = /* glsl */ `
uniform vec3 uGrass; uniform vec3 uGrassDark; uniform vec3 uForest; uniform vec3 uVerge; uniform vec3 uRock;
uniform vec3 uFields[6]; uniform int uFieldCount; uniform float uMeadow; uniform float uFieldSize;
uniform float uSnowLine; uniform float uShoulder; uniform float uSeed;
varying vec4 vInfo; varying vec3 vWPos;
float h21(vec2 p) { p = fract(p * vec2(233.34, 851.73)); p += dot(p, p + 23.45); return fract(p.x * p.y); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
vec3 terrainColor() {
  vec2 wp = vWPos.xz;
  float n1 = vn(wp * 0.018), n2 = vn(wp * 0.12), n3 = vn(wp * 0.5);
  vec3 col = mix(uGrassDark, uGrass, n1 * 0.85 + 0.1) * (0.93 + n2 * 0.1 + n3 * 0.04);
  float fok = vInfo.z;
  if (fok > 0.01) {
    vec2 warp = vec2(vn(wp * 0.006), vn(wp * 0.006 + 19.7)) * 46.0;
    vec2 q = wp + warp;
    float ang = (h21(floor(q / (uFieldSize * 4.0)) + uSeed) - 0.5) * 1.3;
    float ca = cos(ang), sa = sin(ang);
    vec2 p = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y) / uFieldSize;
    vec2 cell = floor(p), fr = fract(p);
    float hc = h21(cell + uSeed);
    if (hc > 0.55) {
      float sp = step(0.5, fr.x);
      cell = cell * 2.0 + vec2(sp, 0.0);
      fr.x = fract(fr.x * 2.0);
      hc = h21(cell + uSeed + 7.0);
    }
    if (hc >= uMeadow) {
      int idx = int(floor(h21(cell * 1.37 + uSeed + 3.0) * float(uFieldCount)));
      vec3 fc = uFields[0];
      for (int k = 1; k < 6; k++) { if (k == idx) fc = uFields[k]; }
      float along = h21(cell + 11.0) > 0.5 ? p.x : p.y;
      float rows = abs(fract(along * 24.0) - 0.5) * 2.0;
      fc *= 0.88 + 0.16 * smoothstep(0.2, 0.7, rows);
      fc *= 0.94 + 0.1 * n2;
      float edge = min(min(fr.x, 1.0 - fr.x), min(fr.y, 1.0 - fr.y));
      float border = 1.0 - smoothstep(0.01, 0.03, edge);
      fc = mix(fc, uGrassDark * 0.85, border);
      col = mix(col, fc, fok);
    }
  }
  col = mix(col, uForest * (0.88 + n2 * 0.18), vInfo.y);
  float slope = 1.0 - vInfo.w;
  col = mix(col, uRock * (0.82 + n2 * 0.3 + n3 * 0.08), smoothstep(0.3, 0.52, slope));
  col = mix(col, vec3(0.94, 0.96, 1.0), smoothstep(uSnowLine, uSnowLine + 16.0, vWPos.y + n2 * 6.0));
  float e = vInfo.x;
  float sh = (1.0 - smoothstep(uShoulder, uShoulder + 4.0 + n2 * 2.0, e)) * 0.45;
  col = mix(col, uVerge * (0.88 + n2 * 0.2 + n3 * 0.06), sh);
  return col;
}
`;

function terrainMaterial(env, track) {
  const mat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const fields = env.fields.map((c) => new THREE.Color(c));
  while (fields.length < 6) fields.push(fields[fields.length % env.fields.length].clone());
  const uniforms = {
    uGrass: { value: new THREE.Color(env.grass) },
    uGrassDark: { value: new THREE.Color(env.grassDark) },
    uForest: { value: new THREE.Color(env.forestFloor) },
    uVerge: { value: new THREE.Color(env.verge) },
    uRock: { value: new THREE.Color(env.rock) },
    uFields: { value: fields },
    uFieldCount: { value: env.fields.length },
    uMeadow: { value: env.meadow },
    uFieldSize: { value: env.fieldSize },
    uSnowLine: { value: env.snowLine == null ? 1e6 : env.snowLine },
    uShoulder: { value: track.shoulderW },
    uSeed: { value: (track.seed % 1000) * 0.137 },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = 'attribute vec4 aInfo;\nvarying vec4 vInfo;\nvarying vec3 vWPos;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vInfo = aInfo;\n  vWPos = (modelMatrix * vec4(position, 1.0)).xyz;',
    );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + TERRAIN_GLSL)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( terrainColor(), opacity );');
  };
  mat.customProgramCacheKey = () => 'grejsterrain';
  return mat;
}

/** Højre-vektor ved sample i (vandret). */
const rightAt = (t, i) => [-Math.cos(t.yaw[i]), Math.sin(t.yaw[i])];

export function buildTrackScene(track, env) {
  prepareTrack(track);
  const T = track.terrain;
  const q = getQuality();
  const group = new THREE.Group();
  const disposables = [];
  const keep = (o) => { disposables.push(o); return o; };
  const seed = track.seed;
  const Q = makeQuery();
  const n = track.n;
  const r = rng((seed ^ 0x2545f491) >>> 0);

  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) { minY = Math.min(minY, track.y[i]); maxY = Math.max(maxY, track.y[i]); }

  /* ================= Højder ================= */
  const REACH = SCENERY_REACH;
  const inCand = (x, z) => x >= T.cx0 && z >= T.cz0 && x < T.cx0 + T.cnx * 8 && z < T.cz0 + T.cnz * 8;
  const sub = [];
  for (let i = 0; i < n; i += 4) sub.push(i);
  const farEdge = (x, z) => {
    let best = Infinity, bi = 0;
    for (const i of sub) {
      const dx = track.x[i] - x, dz = track.z[i] - z;
      const d = dx * dx + dz * dz;
      if (d < best) { best = d; bi = i; }
    }
    return { e: Math.sqrt(best) - track.w[bi], gap: track.gap[bi] === 1, refY: track.y[bi] };
  };
  // Pyntebakker uden for det område, bilen kan nå.
  const decor = (x, z, e) => {
    const k = smoothstep((e - REACH - 4) / 150);
    if (k <= 0) return 0;
    let h = (valueNoise(x / 190, z / 190, seed + 101) - 0.4) * env.hills * 1.7 + (valueNoise(x / 70, z / 70, seed + 102) - 0.5) * env.hills * 0.35;
    if (env.terraces) { const st = 7; const f = Math.floor(h / st); h = f * st + (h - f * st) * 0.2; }
    return h * k;
  };
  /** Visuel højde + info om stedet. */
  const info = { y: 0, e: 0, hole: false, gap: false };
  const sampleAt = (x, z) => {
    if (inCand(x, z)) {
      queryTrack(track, x, z, Q);
      info.e = Q.edge; info.gap = Q.gap;
      info.be = Q.branchEdge;
      info.hole = Q.gap && Q.branchEdge > 1; // også uden for banegrænsen fortsætter kløften
      info.y = info.hole ? Q.refY - 26 : Q.y + decor(x, z, Q.edge);
      if (!info.hole && Q.edge < -0.4) info.y -= 0.12; // under vejen
    } else {
      const f = farEdge(x, z);
      info.e = f.e; info.gap = f.gap; info.be = Infinity;
      info.hole = f.gap;
      info.y = f.gap ? f.refY - 26 : terrainBase(track, x, z) + track.bumps * 2 * bumpNoise(track, x, z) + decor(x, z, f.e);
    }
    return info;
  };
  const heightAt = (x, z) => sampleAt(x, z).y;
  const forestAmt = (x, z) => {
    const forest = (track.def.scenery && track.def.scenery.forest) || 0;
    return smoothstep((valueNoise(x / 115, z / 115, seed + 31) - (1 - forest)) / 0.05);
  };

  /* ================= Terræn (nær) ================= */
  const EXT = REACH + 300;
  const x0 = T.minX - EXT, x1 = T.maxX + EXT, z0 = T.minZ - EXT, z1 = T.maxZ + EXT;
  const step = q.terrainStep;
  {
    const nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1;
    const pos = new Float32Array(nx * nz * 3);
    const inf = new Float32Array(nx * nz * 4);
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const x = x0 + ix * step, z = z0 + iz * step;
        const s = sampleAt(x, z);
        const k = iz * nx + ix;
        // Sænk det grove terrængitter under vej og rabat, så dets flader aldrig stikker op
        // gennem vej-/rabatbåndet (en korde over en konkav skråning ligger ellers over overfladen).
        const dip = s.hole ? 0 : (0.25 + step * 0.1) * (1 - smoothstep((s.e - track.shoulderW - 1.6) / step));
        pos[k * 3] = x; pos[k * 3 + 1] = s.y - dip; pos[k * 3 + 2] = z;
        const fa = s.hole ? 0 : forestAmt(x, z);
        inf[k * 4] = clamp(s.e, -5, 80);
        inf[k * 4 + 1] = fa * smoothstep((s.e - 3) / 6);
        inf[k * 4 + 2] = s.hole ? 0 : smoothstep((s.e - 10) / 14) * (1 - fa) * smoothstep((s.be - 4) / 8);
      }
    }
    const idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    let o = 0;
    for (let iz = 0; iz < nz - 1; iz++) for (let ix = 0; ix < nx - 1; ix++) {
      const a = iz * nx + ix, b = a + 1, c = a + nx, d = c + 1;
      idx[o++] = a; idx[o++] = c; idx[o++] = b;
      idx[o++] = b; idx[o++] = c; idx[o++] = d;
    }
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    for (let v = 0; v < nrm.count; v++) inf[v * 4 + 3] = nrm.getY(v);
    geo.setAttribute('aInfo', new THREE.BufferAttribute(inf, 4));
    const mesh = new THREE.Mesh(geo, keep(terrainMaterial(env, track)));
    mesh.receiveShadow = q.shadows;
    group.add(mesh);
  }

  /* ================= Horisont: bakker og bjerge ================= */
  {
    const cx = (T.minX + T.maxX) / 2, cz = (T.minZ + T.maxZ) / 2;
    const half = Math.max(T.maxX - T.minX, T.maxZ - T.minZ) / 2 + EXT;
    const size = (half + 1500) * 2;
    const seg = 96;
    const geo = keep(new THREE.PlaneGeometry(size, size, seg, seg));
    geo.rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    const grass = new THREE.Color(env.grassDark), rock = new THREE.Color(env.mountainColor), snow = new THREE.Color('#f4f7fb');
    const tmp = new THREE.Color();
    const hs = [];
    for (let v = 0; v < p.count; v++) {
      const x = p.getX(v) + cx, z = p.getZ(v) + cz;
      const ox = Math.max(x0 - x, 0, x - x1), oz = Math.max(z0 - z, 0, z - z1);
      const out = Math.sqrt(ox * ox + oz * oz);
      const insideDepth = Math.min(x - x0, x1 - x, z - z0, z1 - z);
      const base = terrainBase(track, x, z) + decor(x, z, REACH + 400);
      let y;
      if (out <= 0) {
        y = base - 2 - 40 * smoothstep(insideDepth / 160);
      } else {
        const ridge = 1 - Math.abs(valueNoise(x / 520, z / 520, seed + 7) * 2 - 1);
        const ridge2 = 1 - Math.abs(valueNoise(x / 210, z / 210, seed + 8) * 2 - 1);
        const m = (ridge * ridge * 0.75 + ridge2 * ridge2 * 0.25) * env.mountains;
        y = base + m * smoothstep((out - 150) / 700);
      }
      p.setY(v, y);
      hs.push(y - minY);
    }
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal;
    const col = new Float32Array(p.count * 3);
    for (let v = 0; v < p.count; v++) {
      const h = hs[v], sl = 1 - nrm.getY(v);
      tmp.copy(grass).lerp(rock, smoothstep((h - 30) / 120) * 0.85 + smoothstep((sl - 0.25) / 0.3) * 0.15);
      if (env.snowCap > 0) tmp.lerp(snow, smoothstep((h - env.mountains * env.snowCap) / 40));
      col[v * 3] = tmp.r; col[v * 3 + 1] = tmp.g; col[v * 3 + 2] = tmp.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const farMat = keep(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
    // Svagere og længere tåge på horisonten: bjergene bevarer farve og form, men får luftperspektiv.
    farMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG
  float fogFactor = smoothstep(fogNear, fogFar * 2.4, vFogDepth) * 0.78;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`);
    };
    const far = new THREE.Mesh(geo, farMat);
    far.position.set(cx, 0, cz);
    group.add(far);
    if (env.water) {
      const wg = keep(new THREE.PlaneGeometry(size, size));
      wg.rotateX(-Math.PI / 2);
      const water = new THREE.Mesh(wg, keep(new THREE.MeshStandardMaterial({ color: env.water.color, roughness: 0.15, metalness: 0.1, envMapIntensity: 0.8 })));
      water.position.set(cx, minY + env.water.level, cz);
      group.add(water);
    }
  }

  /* ================= Vejen (ingen bander) ================= */
  const edge = (i, side, extra = 0) => {
    const [rx, rz] = rightAt(track, i);
    const w = (track.w[i] + extra) * side;
    return [track.x[i] + rx * w, track.y[i] + w * track.bank[i], track.z[i] + rz * w];
  };
  const skipQuad = (i) => track.gap[i] || track.gap[i + 1] || track.y[i] - track.y[i + 1] > 0.9;
  {
    const groups = new Map();
    for (let i = 0; i < n - 1; i++) {
      if (skipQuad(i)) continue;
      const s = track.surf[i];
      if (!groups.has(s)) groups.set(s, { pos: [], uv: [], idx: [] });
      const g = groups.get(s);
      const base = g.pos.length / 3;
      for (const k of [i, i + 1]) {
        const Lp = edge(k, -1), Rp = edge(k, 1);
        g.pos.push(Lp[0], Lp[1] + 0.04, Lp[2], Rp[0], Rp[1] + 0.04, Rp[2]);
        const v = track.s[k] / 12;
        g.uv.push(0, v, 1, v);
      }
      g.idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    for (const [s, g] of groups) {
      const geo = keep(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
      geo.setIndex(g.idx);
      geo.computeVertexNormals();
      const key = SURFACES[s].key;
      const mat = keep(new THREE.MeshStandardMaterial({
        map: roadTexture(key, false, env.roadEdge || null), roughness: key === 'ice' ? 0.12 : key === 'asphalt' ? 0.82 : 0.95, metalness: 0,
        envMapIntensity: key === 'ice' ? 1.2 : 0.25, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      }));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = q.shadows;
      group.add(mesh);
    }
    // Rabat: et blødt bånd langs vejkanten (skarp kant ved vejen, glidende overgang ud i terrænet).
    {
      const sp = [], sc = [], si = [];
      const vc = new THREE.Color(env.roadEdge || env.verge);
      const SW = track.shoulderW;
      const lat = [0, SW * 0.55, SW, SW + 1.6];
      const alpha = [1, 1, 0.75, 0];
      for (const side of [-1, 1]) {
        let prevOk = false;
        for (let i = 0; i < n; i++) {
          const ok = i < n - 1 ? !skipQuad(i) : prevOk;
          const base = sp.length / 3;
          const [rx, rz] = rightAt(track, i);
          for (let k = 0; k < 4; k++) {
            let x, y, z;
            if (k === 0) [x, y, z] = edge(i, side);
            else {
              const w = track.w[i] + lat[k];
              x = track.x[i] + rx * w * side; z = track.z[i] + rz * w * side;
              y = sampleAt(x, z).y;
            }
            sp.push(x, y + 0.07, z);
            const n1 = hash2(i, k + side * 7, 91);
            const f = 0.86 + n1 * 0.2;
            sc.push(vc.r * f, vc.g * f, vc.b * f, alpha[k] * (k === 2 ? 0.7 + n1 * 0.5 : 1));
          }
          if (i > 0 && prevOk) {
            const b0 = base - 4;
            for (let k = 0; k < 3; k++) {
              const a = b0 + k, b = b0 + k + 1, c = base + k, d = base + k + 1;
              if (side > 0) si.push(a, c, b, b, c, d); else si.push(a, b, c, b, d, c);
            }
          }
          prevOk = ok;
        }
      }
      const geo = keep(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(sc, 4));
      geo.setIndex(si);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, keep(new THREE.MeshLambertMaterial({
        vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      })));
      mesh.receiveShadow = q.shadows;
      mesh.renderOrder = 1;
      group.add(mesh);
    }
    // Lav jordvold under ramper/hop, så der ikke ses huller under vejen.
    const pos = [], idx = [];
    for (let i = 0; i < n - 1; i++) {
      if (skipQuad(i)) continue;
      const a0 = edge(i, -1), b0 = edge(i + 1, -1), a1 = edge(i, 1), b1 = edge(i + 1, 1);
      const ga = heightAt(track.x[i], track.z[i]);
      if (track.y[i] - ga < 0.6) continue;
      for (const [a, b] of [[a0, b0], [a1, b1]]) {
        const base = pos.length / 3;
        pos.push(a[0], a[1], a[2], b[0], b[1], b[2], a[0], a[1] - 5, a[2], b[0], b[1] - 5, b[2]);
        idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
      if (skipQuad(i + 1) && i + 1 < n - 1) {
        const base = pos.length / 3;
        const L1 = edge(i + 1, -1), R1 = edge(i + 1, 1);
        pos.push(L1[0], L1[1], L1[2], R1[0], R1[1], R1[2], L1[0], L1[1] - 8, L1[2], R1[0], R1[1] - 8, R1[2]);
        idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }
    if (pos.length) {
      const geo = keep(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      group.add(new THREE.Mesh(geo, keep(new THREE.MeshLambertMaterial({ color: new THREE.Color(env.verge).multiplyScalar(0.8), side: THREE.DoubleSide }))));
    }
  }

  /* ================= Smutveje ================= */
  for (const b of track.branches) {
    const pos = [], uv = [], idx = [];
    const LAT = [-1, -0.5, 0, 0.5, 1];
    let vAcc = 0;
    for (let i = 0; i < b.n; i++) {
      if (i > 0) vAcc += b.len[i - 1];
      const rx = -b.tz[i], rz = b.tx[i];
      for (let k = 0; k < LAT.length; k++) {
        const x = b.x[i] + rx * b.w * LAT[k] * 1.08, z = b.z[i] + rz * b.w * LAT[k] * 1.08;
        const s = sampleAt(x, z);
        const onRoad = Q.edge < 0.6 && inCand(x, z);
        pos.push(x, s.y + (onRoad ? -0.3 : 0.07), z);
        uv.push(k / (LAT.length - 1), vAcc / 10);
      }
      if (i < b.n - 1) {
        const a = i * LAT.length;
        for (let k = 0; k < LAT.length - 1; k++) {
          idx.push(a + k, a + k + 1, a + k + LAT.length, a + k + 1, a + k + 1 + LAT.length, a + k + LAT.length);
        }
      }
    }
    const geo = keep(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const key = SURFACES[b.surf].key;
    const mesh = new THREE.Mesh(geo, keep(new THREE.MeshStandardMaterial({
      map: roadTexture(key, true, env.roadEdge || null), roughness: key === 'ice' ? 0.15 : 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    })));
    mesh.receiveShadow = q.shadows;
    group.add(mesh);
  }

  /* ================= Porte ================= */
  const gates = [];
  const darkMat = keep(new THREE.MeshStandardMaterial({ color: '#1a1c22', roughness: 0.6, metalness: 0.3 }));
  const whiteMat = keep(new THREE.MeshStandardMaterial({ color: '#f4f4f4', roughness: 0.5 }));
  const placeGate = (g, i) => {
    g.position.set(track.x[i], track.y[i], track.z[i]);
    g.rotation.y = track.yaw[i];
    group.add(g);
  };
  const shadowAll = (g) => g.traverse((o) => { if (o.isMesh) o.castShadow = q.shadows; });

  // Startportal med GrejsRally-logo
  {
    const i = track.startIndex;
    const g = new THREE.Group();
    const w = track.w[i] + 2.6;
    for (const side of [-1, 1]) {
      const pil = new THREE.Mesh(keep(new THREE.BoxGeometry(1.1, 7.4, 1.1)), darkMat);
      pil.position.set(side * w, 3.7, 0);
      g.add(pil);
      const stripe = new THREE.Mesh(keep(new THREE.BoxGeometry(1.14, 6.6, 0.25)), keep(new THREE.MeshBasicMaterial({ color: '#ff5a1f' })));
      stripe.position.set(side * w, 3.7, 0.46);
      g.add(stripe);
      // flag
      const pole = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.05, 0.05, 5, 6)), whiteMat);
      pole.position.set(side * (w + 3.2), 2.5, 2);
      g.add(pole);
      const flag = new THREE.Mesh(keep(new THREE.PlaneGeometry(1.6, 1)), keep(new THREE.MeshStandardMaterial({ map: checkerTexture(4), side: THREE.DoubleSide })));
      flag.position.set(side * (w + 3.2) + 0.8 * side, 4.4, 2);
      g.add(flag);
    }
    const logo = logoTexture();
    const banner = new THREE.Mesh(keep(new THREE.BoxGeometry(w * 2 + 1.1, 2.1, 0.5)), [
      darkMat, darkMat, darkMat, darkMat,
      keep(new THREE.MeshBasicMaterial({ map: logo })), keep(new THREE.MeshBasicMaterial({ map: logo })),
    ]);
    banner.position.y = 7.6;
    g.add(banner);
    shadowAll(g);
    placeGate(g, i);
  }
  // Checkpoint-buer og mål
  track.gates.forEach((gt, k) => {
    const isFinish = k === track.gates.length - 1;
    const g = new THREE.Group();
    const R = gt.hw;
    const archMat = keep(new THREE.MeshStandardMaterial({
      color: isFinish ? '#ffffff' : '#ff5a1f', map: isFinish ? checkerTexture(8) : null, roughness: 0.55,
      emissive: isFinish ? '#000000' : '#ff5a1f', emissiveIntensity: isFinish ? 0 : 0.15,
    }));
    const arch = new THREE.Mesh(keep(new THREE.TorusGeometry(R, isFinish ? 0.75 : 0.6, 10, 28, Math.PI)), archMat);
    arch.scale.y = 0.68;
    g.add(arch);
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.85, 0.95, 0.5, 12)), darkMat);
      foot.position.set(side * R, 0.25, 0);
      g.add(foot);
    }
    const tex = keep(bannerTexture(isFinish ? 'MÅL' : `CHECKPOINT ${k + 1}`, isFinish ? { checker: true } : {}));
    const bannerMat = keep(new THREE.MeshBasicMaterial({ map: tex }));
    const banner = new THREE.Mesh(keep(new THREE.BoxGeometry(Math.min(R * 1.3, 11), 1.35, 0.3)), [darkMat, darkMat, darkMat, darkMat, bannerMat, bannerMat]);
    banner.position.y = R * 0.68 - 0.15;
    g.add(banner);
    shadowAll(g);
    placeGate(g, gt.i);
    gates.push({ group: g, mat: archMat, finish: isFinish });
  });
  // Start- og mållinje malet på vejen
  for (const [i, checker] of [[track.startIndex, false], [track.finishIndex, true]]) {
    const geo = keep(new THREE.PlaneGeometry(track.w[i] * 2, checker ? 2.4 : 1.2));
    const mat = keep(new THREE.MeshStandardMaterial({
      map: checker ? checkerTexture(8) : null, color: '#f2f2f2', roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    }));
    const line = new THREE.Mesh(geo, mat);
    line.rotation.order = 'YXZ';
    line.rotation.set(-Math.PI / 2, track.yaw[i], 0);
    line.position.set(track.x[i], track.y[i] + 0.06, track.z[i]);
    line.receiveShadow = q.shadows;
    group.add(line);
  }

  /* ================= Skilte ================= */
  {
    const boards = { left: [], right: [], shortcut: [] };
    // Pileskilte i yderkanten af skarpe sving.
    let i = track.startIndex;
    while (i < track.finishIndex) {
      if (Math.abs(track.curv[i]) < 1 / 50) { i++; continue; }
      let j = i, ang = 0;
      while (j < track.finishIndex && Math.sign(track.curv[j]) === Math.sign(track.curv[i]) && Math.abs(track.curv[j]) >= 1 / 50) { ang += track.curv[j] * track.len[j]; j++; }
      if (Math.abs(ang) > 1.1) {
        const outer = track.curv[i] > 0 ? 1 : -1; // venstresving -> skilte i højre side
        const mid = Math.floor((i + j) / 2);
        for (const k of [mid - 6, mid, mid + 6]) {
          if (k <= i || k >= j) continue;
          const [rx, rz] = rightAt(track, k);
          const off = track.w[k] + track.shoulderW + 2.6;
          const x = track.x[k] + rx * off * outer, z = track.z[k] + rz * off * outer;
          boards[track.curv[i] > 0 ? 'left' : 'right'].push({ x, z, y: heightAt(x, z), yaw: track.yaw[Math.max(0, k - 8)] + Math.PI });
        }
      }
      i = j + 1;
    }
    // "GENVEJ"-skilte ved indkørslen til smutvejene.
    for (const b of track.branches) {
      const k = Math.min(b.n - 1, 5);
      queryTrack(track, b.x[k], b.z[k], Q);
      const side = Q.lat > 0 ? 1 : -1;
      const rx = -b.tz[k] * side, rz = b.tx[k] * side;
      const x = b.x[k] + rx * (b.w + 2), z = b.z[k] + rz * (b.w + 2);
      boards.shortcut.push({ x, z, y: heightAt(x, z), yaw: Math.atan2(b.tx[0], b.tz[0]) + Math.PI });
    }
    const postGeo = keep(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 5));
    postGeo.translate(0, 0.8, 0);
    const postMat = keep(new THREE.MeshLambertMaterial({ color: '#d8d8d8' }));
    for (const kind of Object.keys(boards)) {
      const list = boards[kind];
      if (!list.length) continue;
      const bg = keep(new THREE.PlaneGeometry(kind === 'shortcut' ? 2.2 : 1.8, kind === 'shortcut' ? 1.0 : 0.9));
      bg.translate(0, kind === 'shortcut' ? 1.9 : 1.75, 0);
      const bm = keep(new THREE.MeshLambertMaterial({ map: signTexture(kind), side: THREE.DoubleSide }));
      const boardsMesh = new THREE.InstancedMesh(bg, bm, list.length);
      const posts = new THREE.InstancedMesh(postGeo, postMat, list.length * 2);
      const m = new THREE.Matrix4(), qt = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
      list.forEach((s, k) => {
        qt.setFromAxisAngle(up, s.yaw);
        m.compose(new THREE.Vector3(s.x, s.y, s.z), qt, one);
        boardsMesh.setMatrixAt(k, m);
        for (const d of [-0.7, 0.7]) {
          m.compose(new THREE.Vector3(s.x + Math.cos(s.yaw) * d, s.y, s.z - Math.sin(s.yaw) * d), qt, new THREE.Vector3(1, kind === 'shortcut' ? 1.15 : 1.05, 1));
          posts.setMatrixAt(k * 2 + (d > 0 ? 1 : 0), m);
        }
      });
      boardsMesh.castShadow = posts.castShadow = q.shadows;
      group.add(boardsMesh, posts);
      keep(boardsMesh); keep(posts);
    }
  }

  /* ================= Natur og bygninger (instancing + LOD) ================= */
  const field = new LodField(group);
  const pmat = keep(propMaterial());
  const lodNear = q.lodNear, far = q.viewDist;
  const kinds = new Set([...env.trees.broad, ...env.trees.conifer]);
  let sd = 11;
  for (const k of kinds) {
    const g = treeGeometry(k, sd++);
    field.addSpecies('tree:' + k, g.hi, g.lo, pmat, { near: lodNear, far, shadow: q.shadows });
  }
  { const g = bushGeometry(5); field.addSpecies('bush', g.hi, g.lo, pmat, { near: lodNear * 0.7, far: far * 0.6, shadow: false }); }
  { const g = rockGeometry(9); field.addSpecies('rock', g.hi, g.lo, pmat, { near: lodNear * 0.8, far: far * 0.8, shadow: q.shadows }); }
  if (env.plants > 0) {
    field.addSpecies('tuft', plantGeometry('tuft'), null, pmat, { near: 65, far: 65, shadow: false });
    if (env.flowers.length) field.addSpecies('flower', plantGeometry('flower'), null, pmat, { near: 45, far: 45, shadow: false });
  }
  const houseVariants = new Map();
  const building = (kind, o) => {
    const key = kind === KIND.HOUSE ? 'house' + (o.v % 4) : kind === KIND.BARN ? 'barn' : 'silo';
    if (!field.has(key)) {
      const geo = kind === KIND.HOUSE ? houseGeometry(o.hx, o.hz, o.v % 4) : kind === KIND.BARN ? barnGeometry(o.hx, o.hz) : siloGeometry(o.r);
      field.addSpecies(key, geo, null, pmat, { near: far, far, shadow: q.shadows });
      houseVariants.set(key, true);
    }
    return key;
  };

  const fol = env.trees.foliage.map((c) => new THREE.Color(c));
  const tmpCol = new THREE.Color();
  const rockCol = new THREE.Color(env.rock);
  const treeKind = (conifer, sv) => {
    const list = conifer ? env.trees.conifer : env.trees.broad;
    return list[sv % list.length];
  };
  const addTree = (kind, x, z, s, rot, colorSeed) => {
    tmpCol.copy(fol[Math.floor(colorSeed * fol.length) % fol.length]).multiplyScalar(0.88 + (colorSeed * 7.3 % 1) * 0.24);
    field.add('tree:' + kind, x, heightAt(x, z) - 0.15, z, rot, s, tmpCol);
  };

  // 1) Forhindringer fra kernen (dem kan bilen køre ind i).
  for (const o of T.scenery.list) {
    if (o.k === KIND.TREE) addTree(treeKind(o.v === 1, o.sv), o.x, o.z, o.s, o.rot, (o.sv * 0.27 + o.s) % 1);
    else if (o.k === KIND.ROCK) {
      tmpCol.copy(rockCol).multiplyScalar(0.8 + o.sv * 0.1);
      field.add('rock', o.x, heightAt(o.x, o.z) - o.s * 0.15, o.z, o.rot, [o.s * 1.05, o.s * 0.9, o.s], tmpCol);
    } else {
      const key = building(o.k, o);
      const rot = o.rot != null ? o.rot : 0;
      field.add(key, o.x, heightAt(o.x, o.z) - 0.2, o.z, rot, 1, null);
    }
  }

  // 2) Pynt uden for rækkevidde: skove, enkeltstående træer, gårde.
  const budget = Math.floor(5200 * q.trees * env.decoTrees);
  const forestCfg = (track.def.scenery && track.def.scenery.forest) || 0.3;
  const conCfg = (track.def.scenery && track.def.scenery.conifer) || 0.3;
  let placed = 0;
  for (let k = 0; k < budget * 4 && placed < budget; k++) {
    const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
    const sz = r(), rot = r() * 6.283, cs = r(), coin = r(), cn = r();
    const s = sampleAt(x, z);
    if (s.hole || s.e < REACH + 2 || s.e > EXT - 20) continue;
    if (env.water && s.y < minY + env.water.level + 0.5) continue;
    const inForest = valueNoise(x / 115, z / 115, seed + 31) > 1 - forestCfg;
    if (coin > (inForest ? 0.9 : 0.05)) continue;
    addTree(treeKind(cn < conCfg, Math.floor(cs * 8)), x, z, 0.8 + sz * 0.8, rot, cs);
    placed++;
  }
  for (let f = 0; f < env.farms; f++) {
    for (let a = 0; a < 30; a++) {
      const x = x0 + 60 + r() * (x1 - x0 - 120), z = z0 + 60 + r() * (z1 - z0 - 120);
      const rot = r() * 6.28;
      const s = sampleAt(x, z);
      if (s.hole || s.e < REACH + 15 || s.e > EXT - 60) continue;
      const h1 = heightAt(x + 10, z), h2 = heightAt(x - 10, z), h3 = heightAt(x, z + 10), h4 = heightAt(x, z - 10);
      if (Math.max(h1, h2, h3, h4) - Math.min(h1, h2, h3, h4) > 4) continue;
      const v = Math.floor(r() * 4);
      const ux = Math.cos(rot), uz = -Math.sin(rot);
      field.add(building(KIND.HOUSE, { hx: 3.2, hz: 4.4, v }), x, heightAt(x, z) - 0.2, z, rot, 1, null);
      const bx = x + ux * 15, bz = z + uz * 15;
      field.add(building(KIND.BARN, { hx: 4.6, hz: 6.4 }), bx, heightAt(bx, bz) - 0.2, bz, rot + 1.57, 1, null);
      const sx = bx + ux * 9 + uz * 4, sz = bz + uz * 9 - ux * 4;
      field.add(building(KIND.SILO, { r: 2 }), sx, heightAt(sx, sz) - 0.2, sz, 0, 1, null);
      break;
    }
  }

  // 3) Buske (bløde - man kan køre igennem dem) og planter langs vejen.
  const bushN = Math.floor(1600 * env.bushes * q.trees);
  const bushCol = new THREE.Color(env.trees.foliage[0]).lerp(new THREE.Color(env.grass), 0.3);
  for (let k = 0, p = 0; k < bushN * 3 && p < bushN; k++) {
    const i = Math.floor(r() * n);
    const side = r() < 0.5 ? -1 : 1;
    const e = track.shoulderW + 2 + r() * r() * 140;
    const [rx, rz] = rightAt(track, i);
    const x = track.x[i] + rx * (track.w[i] + e) * side + (r() - 0.5) * 10, z = track.z[i] + rz * (track.w[i] + e) * side + (r() - 0.5) * 10;
    const sz = 0.6 + r() * 0.9, rot = r() * 6.28, cv = r();
    const s = sampleAt(x, z);
    if (s.hole || s.e < track.shoulderW + 1.5 || s.be < 1.5) continue;
    tmpCol.copy(bushCol).multiplyScalar(0.8 + cv * 0.35);
    field.add('bush', x, s.y - 0.1, z, rot, sz, tmpCol);
    p++;
  }
  if (env.plants > 0) {
    const plantN = Math.floor(9000 * env.plants * q.plants);
    const grassCol = new THREE.Color(env.grass);
    const flowerCols = env.flowers.map((c) => new THREE.Color(c));
    for (let k = 0; k < plantN; k++) {
      const i = Math.floor(r() * n);
      const side = r() < 0.5 ? -1 : 1;
      const e = track.shoulderW * 0.6 + r() * r() * 34;
      const [rx, rz] = rightAt(track, i);
      const x = track.x[i] + rx * (track.w[i] + e) * side + (r() - 0.5) * 2, z = track.z[i] + rz * (track.w[i] + e) * side + (r() - 0.5) * 2;
      const isFlower = flowerCols.length && r() < 0.22;
      const sz = 0.7 + r() * 0.8, rot = r() * 6.28, cv = r();
      const s = sampleAt(x, z);
      if (s.hole || s.e < track.shoulderW * 0.4 || s.be < 0.5) continue;
      if (isFlower) field.add('flower', x, s.y, z, rot, sz, flowerCols[Math.floor(cv * flowerCols.length)]);
      else { tmpCol.copy(grassCol).multiplyScalar(0.75 + cv * 0.4); field.add('tuft', x, s.y - 0.05, z, rot, sz, tmpCol); }
    }
  }
  field.finalize();

  return {
    group,
    gates,
    terrainHeight: heightAt,
    bounds: { minX: T.minX, maxX: T.maxX, minZ: T.minZ, maxZ: T.maxZ },
    stats: { instances: field.total },
    /** Kaldes hver frame med kameraets position (LOD/afstands-culling). */
    update(camPos, force) { field.update(camPos, force); },
    setGateState(k, state) {
      const g = gates[k];
      if (!g || g.finish) return;
      const c = state === 'next' ? '#ff5a1f' : state === 'passed' ? '#2fcf6e' : '#d8dbe0';
      g.mat.color.set(c);
      g.mat.emissive.set(state === 'idle' ? '#000000' : c);
    },
    dispose() {
      field.dispose();
      disposables.forEach((d) => d.dispose && d.dispose());
    },
  };
}
