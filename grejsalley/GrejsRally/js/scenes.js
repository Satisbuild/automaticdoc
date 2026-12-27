/* =====================================================================
   GREJSRALLY - scenes.js
   Baggrundsscener: hovedmenuen (en bil kører banen med autopilot, mens
   kameraet langsomt kredser) og garagen (studie med drejeskive).
   ===================================================================== */
import * as THREE from 'three';
import { RaceSim, autopilotInput } from './core/race.js';
import { DT } from './core/physics.js';
import { getWorld, carVisual } from './world.js';
import { createCar } from './render/carModel.js';
import { getRenderer, onResize } from './render/renderer.js';

export class MenuScene {
  constructor(trackId, carId, cosmetics) {
    this.w = getWorld(trackId);
    this.scene = this.w.scene;
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 6000);
    this.offResize = onResize((W, H) => { this.camera.aspect = W / H; this.camera.updateProjectionMatrix(); });
    this.sim = new RaceSim(this.w.track, 1);
    this.acc = 0;
    this.t = 0;
    this.prev = this.cur = carVisual(this.sim.car);
    this.car = null;
    this.setCar(carId, cosmetics);
    // Spol lidt frem, så bilen allerede kører, når menuen vises.
    for (let i = 0; i < 400; i++) this.sim.step(autopilotInput(this.sim, 0.9));
    this.prev = this.cur = carVisual(this.sim.car);
  }

  setCar(carId, cosmetics) {
    if (this.car) { this.scene.remove(this.car.group); this.car.dispose(); }
    this.car = createCar(carId, cosmetics, { headlights: !!this.w.env.headlights });
    this.scene.add(this.car.group);
  }

  frame(dt) {
    this.t += dt;
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= DT) {
      this.acc -= DT;
      this.prev = this.cur;
      if (this.sim.finished) this.sim = new RaceSim(this.w.track, 1);
      this.sim.step(autopilotInput(this.sim, 0.9));
      this.cur = carVisual(this.sim.car);
    }
    const a = this.acc / DT, p = this.prev, c = this.cur;
    let dy = c.yaw - p.yaw;
    if (dy > Math.PI) dy -= Math.PI * 2; else if (dy < -Math.PI) dy += Math.PI * 2;
    const v = { ...c, x: p.x + (c.x - p.x) * a, y: p.y + (c.y - p.y) * a, z: p.z + (c.z - p.z) * a, yaw: p.yaw + dy * a };
    this.car.update(dt, v);
    // Langsomt kredsende kamera
    const ang = v.yaw + Math.PI * 0.75 + Math.sin(this.t * 0.12) * 1.3;
    const dist = 8.5 + Math.sin(this.t * 0.21) * 2;
    const tx = v.x + Math.sin(ang) * dist, tz = v.z + Math.cos(ang) * dist;
    const ty = Math.max(v.y + 2.2 + Math.sin(this.t * 0.17) * 0.8, this.w.visual.terrainHeight(tx, tz) + 1.2);
    if (!this.camInit) { this.camera.position.set(tx, ty, tz); this.camInit = true; }
    const k = 1 - Math.exp(-dt * 3);
    this.camera.position.x += (tx - this.camera.position.x) * k;
    this.camera.position.y += (ty - this.camera.position.y) * k;
    this.camera.position.z += (tz - this.camera.position.z) * k;
    this.camera.lookAt(v.x, v.y + 0.9, v.z);
    this.w.world.update(this.car.group.position);
    this.w.visual.update(this.camera.position);
  }

  destroy() {
    this.offResize();
    if (this.car) { this.scene.remove(this.car.group); this.car.dispose(); }
  }
}

export class GarageScene {
  constructor() {
    const scene = new THREE.Scene();
    this.scene = scene;
    scene.background = new THREE.Color('#0b0c10');
    scene.fog = new THREE.Fog('#0b0c10', 14, 40);
    this.camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 200);
    this.offResize = onResize((W, H) => { this.camera.aspect = W / H; this.camera.updateProjectionMatrix(); });

    // Studie-miljø til lakrefleksioner
    const pmrem = new THREE.PMREMGenerator(getRenderer());
    const studio = new THREE.Scene();
    studio.background = new THREE.Color('#15171d');
    const panel = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const warm = new THREE.MeshBasicMaterial({ color: '#ff8a3d' });
    for (const [x, y, z, w, h, m] of [[0, 6, 0, 8, 1.5, panel], [-7, 2, 0, 0.6, 4, panel], [7, 2, 0, 0.6, 4, warm], [0, 2, -7, 6, 0.4, panel]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      p.position.set(x, y, z);
      p.lookAt(0, 0, 0);
      studio.add(p);
    }
    this.envMap = pmrem.fromScene(studio, 0.03).texture;
    scene.environment = this.envMap;
    pmrem.dispose();

    scene.add(new THREE.HemisphereLight('#c8d4ff', '#201810', 0.6));
    const key = new THREE.SpotLight('#ffffff', 220, 30, 0.55, 0.6, 1.5);
    key.position.set(4, 9, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    scene.add(key);
    const rim = new THREE.SpotLight('#ff8a3d', 120, 30, 0.6, 0.8, 1.5);
    rim.position.set(-6, 4, -6);
    scene.add(rim);

    // Gulv og drejeskive
    const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: '#101116', roughness: 0.35, metalness: 0.4 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.7, 0.12, 64), new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.3, metalness: 0.7 }));
    disc.position.y = 0.06;
    disc.receiveShadow = true;
    scene.add(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.65, 0.035, 8, 96), new THREE.MeshBasicMaterial({ color: '#ff5a1f' }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.125;
    scene.add(ring);
    this.turntable = new THREE.Group();
    this.turntable.position.y = 0.12;
    scene.add(this.turntable);

    this.car = null;
    this.angle = 0.6;
    this.pitch = 0.18;
    this.dist = 9;
    this.auto = true;
    this.t = 0;
    this.drag = null;
    const canvas = getRenderer().domElement;
    this.onDown = (e) => { this.drag = { x: e.clientX, y: e.clientY }; this.auto = false; };
    this.onMove = (e) => {
      if (!this.drag) return;
      this.angle -= (e.clientX - this.drag.x) * 0.008;
      this.pitch = Math.max(0.02, Math.min(0.7, this.pitch + (e.clientY - this.drag.y) * 0.004));
      this.drag = { x: e.clientX, y: e.clientY };
    };
    this.onUp = () => { this.drag = null; clearTimeout(this.autoT); this.autoT = setTimeout(() => { this.auto = true; }, 3000); };
    this.onWheel = (e) => { this.dist = Math.max(5.5, Math.min(14, this.dist + e.deltaY * 0.005)); };
    canvas.addEventListener('pointerdown', this.onDown);
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
  }

  setCar(carId, cosmetics) {
    if (this.car) { this.turntable.remove(this.car.group); this.car.dispose(); }
    this.car = createCar(carId, cosmetics);
    this.car.group.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.turntable.add(this.car.group);
    this.car.update(0, { x: 0, y: 0, z: 0, yaw: 0, steer: 0.35, vF: 0, speed: 0, ground: true, gradF: 0, gradR: 0 });
  }

  frame(dt) {
    this.t += dt;
    if (this.auto) this.angle += dt * 0.25;
    const y = 1.0 + Math.sin(this.pitch) * this.dist;
    const r = Math.cos(this.pitch) * this.dist;
    this.camera.position.set(Math.sin(this.angle) * r, y, Math.cos(this.angle) * r);
    this.camera.lookAt(0, 0.75, 0);
  }

  destroy() {
    const canvas = getRenderer().domElement;
    canvas.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    canvas.removeEventListener('wheel', this.onWheel);
    clearTimeout(this.autoT);
    this.offResize();
    if (this.car) this.car.dispose();
    this.envMap.dispose();
    this.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    });
  }
}
