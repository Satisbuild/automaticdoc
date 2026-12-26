/* =====================================================================
   GREJSRALLY - render/effects.js
   Partikler (dækrøg, støv, sne, gnister) og bremsespor. Kun grafik.
   ===================================================================== */
import * as THREE from 'three';
import { particleTexture } from './textures.js';

const pVert = `
attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
varying float vAlpha; varying vec3 vColor;
uniform float uScale;
void main() {
  vAlpha = aAlpha; vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;
const pFrag = `
uniform sampler2D uMap;
varying float vAlpha; varying vec3 vColor;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  gl_FragColor = vec4(vColor, t.a * vAlpha);
  if (gl_FragColor.a < 0.01) discard;
  #include <colorspace_fragment>
}`;

export class Particles {
  constructor(max = 1500) {
    this.max = max;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.next = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: pVert,
      fragmentShader: pFrag,
      uniforms: { uMap: { value: particleTexture() }, uScale: { value: 600 } },
      transparent: true,
      depthWrite: false,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }

  emit(x, y, z, vx, vy, vz, { color, size = 1, life = 1, grow = 2, alpha = 0.6, drag = 1.5, gravity = 0 }) {
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.col[i * 3] = color.r; this.col[i * 3 + 1] = color.g; this.col[i * 3 + 2] = color.b;
    this.size[i] = size;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.grow[i] = grow;
    this.alpha[i] = alpha;
    this.baseAlpha = this.baseAlpha || new Float32Array(this.max);
    this.baseAlpha[i] = alpha;
    this.drag[i] = drag;
    this.grav[i] = gravity;
  }

  update(dt) {
    const p = this.pos, v = this.vel;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      const d = Math.max(0, 1 - this.drag[i] * dt);
      v[i * 3] *= d; v[i * 3 + 1] = v[i * 3 + 1] * d - this.grav[i] * dt; v[i * 3 + 2] *= d;
      p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      const t = this.life[i] / this.maxLife[i];
      this.alpha[i] = this.baseAlpha[i] * Math.min(1, t * 2) * Math.min(1, (1 - t) * 8);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aSize.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.geo.attributes.aColor.needsUpdate = true;
  }

  setScale(h) { this.mat.uniforms.uScale.value = h * 0.6; }

  clear() { this.life.fill(0); this.alpha.fill(0); }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

/** Bremsespor som ringbuffer af firkanter på vejen. */
export class SkidMarks {
  constructor(max = 1600) {
    this.max = max;
    this.pos = new Float32Array(max * 4 * 3);
    this.alpha = new Float32Array(max * 4);
    const idx = new Uint32Array(max * 6);
    for (let i = 0; i < max; i++) {
      const b = i * 4;
      idx.set([b, b + 1, b + 2, b + 1, b + 3, b + 2], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: 'attribute float aAlpha; varying float vA; void main(){ vA = aAlpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ gl_FragColor = vec4(uColor, vA); }',
      uniforms: { uColor: { value: new THREE.Color('#111111') } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.next = 0;
    this.last = [null, null];
  }

  /** Tilføjer et stykke spor for hjul k fra sidste punkt til (x,y,z). */
  add(k, x, y, z, rx, rz, strength, color) {
    if (color) this.mat.uniforms.uColor.value.copy(color);
    const prev = this.last[k];
    this.last[k] = [x, y, z];
    if (!prev) return;
    const dx = x - prev[0], dz = z - prev[2];
    if (dx * dx + dz * dz > 9) return; // teleport/respawn
    const w = 0.16;
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    const b = i * 12;
    this.pos.set([prev[0] - rx * w, prev[1] + 0.04, prev[2] - rz * w, prev[0] + rx * w, prev[1] + 0.04, prev[2] + rz * w,
      x - rx * w, y + 0.04, z - rz * w, x + rx * w, y + 0.04, z + rz * w], b);
    const a = Math.min(0.55, strength);
    this.alpha.set([a, a, a, a], i * 4);
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.aAlpha.needsUpdate = true;
  }

  lift(k) { this.last[k] = null; }

  clear() {
    this.alpha.fill(0);
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.last = [null, null];
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

/** Snefald omkring kameraet. */
export class Snowfall {
  constructor(count = 1500) {
    this.count = count;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 80;
      pos[i * 3 + 1] = Math.random() * 40;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 80;
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mat = new THREE.PointsMaterial({ color: '#ffffff', size: 0.18, transparent: true, opacity: 0.85, depthWrite: false, map: particleTexture() });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
  }

  update(dt, cam) {
    const p = this.geo.attributes.position.array;
    for (let i = 0; i < this.count; i++) {
      p[i * 3 + 1] -= dt * (3 + (i % 5));
      p[i * 3] += Math.sin(i + p[i * 3 + 1] * 0.3) * dt * 0.6;
      if (p[i * 3 + 1] < -5) p[i * 3 + 1] += 40;
    }
    this.points.position.set(Math.round(cam.position.x / 80) * 80, cam.position.y - 10, Math.round(cam.position.z / 80) * 80);
    // Wrap partikler omkring kameraet
    const ox = cam.position.x - this.points.position.x, oz = cam.position.z - this.points.position.z;
    for (let i = 0; i < this.count; i++) {
      if (p[i * 3] - ox > 40) p[i * 3] -= 80; else if (p[i * 3] - ox < -40) p[i * 3] += 80;
      if (p[i * 3 + 2] - oz > 40) p[i * 3 + 2] -= 80; else if (p[i * 3 + 2] - oz < -40) p[i * 3 + 2] += 80;
    }
    this.geo.attributes.position.needsUpdate = true;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
