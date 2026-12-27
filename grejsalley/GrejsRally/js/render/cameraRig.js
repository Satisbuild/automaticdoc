/* =====================================================================
   GREJSRALLY - render/cameraRig.js
   Kameratilstande: bag bilen (standard), tæt på bilen og cockpit.
   Kameraet følger glidende med eksponentiel dæmpning (ingen rystelser).
   ===================================================================== */
import * as THREE from 'three';

export const CAMERA_MODES = ['Bag bilen', 'Tæt på', 'Cockpit'];

const wrap = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = 0;
    this.distance = 1;
    this.yaw = 0;
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.fov = 70;
    this.initialized = false;
  }

  setMode(m) {
    this.mode = ((m % 3) + 3) % 3;
    this.initialized = false;
  }

  reset() { this.initialized = false; }

  /** v: { x, y, z, yaw, speed, vF, ground }  floorY: mindste kamerahøjde */
  update(dt, v, floorY) {
    const cam = this.camera;
    const k = (rate) => 1 - Math.exp(-dt * rate);
    // Kameraets retning følger bilens retning, lidt forsinket - og kigger bagud ved bakning.
    const targetYaw = v.vF < -3 ? v.yaw + Math.PI : v.yaw;
    if (!this.initialized) this.yaw = targetYaw;
    this.yaw = wrap(this.yaw + wrap(targetYaw - this.yaw) * k(this.mode === 2 ? 20 : this.mode === 0 ? 4.2 : 5.5));
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const speedK = Math.min(1, v.speed / 50);

    let px, py, pz, lx, ly, lz;
    if (this.mode === 2) {
      // Cockpit: førerens hoved, kigger frem langs bilen.
      const hx = Math.sin(v.yaw), hz = Math.cos(v.yaw);
      px = v.x + hx * 0.1;
      py = v.y + 1.18;
      pz = v.z + hz * 0.1;
      lx = v.x + hx * 20;
      ly = v.y + 1.0;
      lz = v.z + hz * 20;
      this.pos.set(px, py, pz);
      this.look.set(lx, ly, lz);
    } else {
      // Standard: bag og et stykke over bilen med godt udsyn over vejen.
      const d = (this.mode === 0 ? 7.6 : 4.8) * this.distance * (1 + speedK * 0.1);
      const h = (this.mode === 0 ? 3.15 : 1.8) * (0.8 + this.distance * 0.2);
      px = v.x - fx * d;
      pz = v.z - fz * d;
      py = Math.max(v.y + h, floorY + 0.8);
      const ahead = this.mode === 0 ? 5 : 3;
      lx = v.x + fx * ahead;
      ly = v.y + (this.mode === 0 ? 1.0 : 0.9);
      lz = v.z + fz * ahead;
      if (!this.initialized) {
        this.pos.set(px, py, pz);
        this.look.set(lx, ly, lz);
      } else {
        // Vandret følger kameraet bilen direkte (retningen er allerede dæmpet);
        // lodret dæmpes, så hop og bump ikke ryster billedet.
        this.pos.x = px;
        this.pos.z = pz;
        this.pos.y += (py - this.pos.y) * k(6);
        this.look.x = lx;
        this.look.z = lz;
        this.look.y += (ly - this.look.y) * k(10);
      }
    }
    this.initialized = true;
    cam.position.copy(this.pos);
    cam.lookAt(this.look);
    const fov = (this.mode === 2 ? 78 : this.mode === 0 ? 62 : 68) + speedK * 9;
    this.fov += (fov - this.fov) * k(3);
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }
}
