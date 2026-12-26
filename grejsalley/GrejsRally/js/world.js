/* =====================================================================
   GREJSRALLY - world.js
   Cache af færdigbyggede banescener (geometri + himmel + lys), så menu
   og løb kan genbruge samme bane uden at bygge den igen.
   ===================================================================== */
import * as THREE from 'three';
import { buildTrack } from './core/track.js';
import { TRACK_BY_ID } from './core/tracks.js';
import { ENVIRONMENTS } from './render/environments.js';
import { setupWorld } from './render/renderer.js';
import { buildTrackScene } from './render/trackMesh.js';

const cache = new Map();
const MAX = 2;

/** Returnerer { track, env, scene, visual, world } for en bane. */
export function getWorld(trackId) {
  if (cache.has(trackId)) {
    const w = cache.get(trackId);
    cache.delete(trackId);
    cache.set(trackId, w); // senest brugt sidst
    return w;
  }
  const def = TRACK_BY_ID[trackId];
  const track = buildTrack(def);
  const env = ENVIRONMENTS[def.env];
  const scene = new THREE.Scene();
  const world = setupWorld(scene, env);
  const visual = buildTrackScene(track, env);
  scene.add(visual.group);
  const w = { id: trackId, def, track, env, scene, visual, world };
  cache.set(trackId, w);
  while (cache.size > MAX) {
    const [oldId, old] = cache.entries().next().value;
    cache.delete(oldId);
    disposeWorld(old);
  }
  return w;
}

function disposeWorld(w) {
  w.visual.dispose();
  w.world.dispose();
}

/** Tømmer cachen (fx når grafikkvaliteten ændres). */
export function clearWorlds(exceptId) {
  for (const [id, w] of [...cache.entries()]) {
    if (id === exceptId) continue;
    cache.delete(id);
    disposeWorld(w);
  }
}

/** Visuelle hældninger for en bil i simulationen (til karrosseriets tilt). */
export function carVisual(car) {
  const q = car.q;
  const fx = Math.sin(car.yaw), fz = Math.cos(car.yaw);
  const rx = -fz, rz = fx;
  const trx = -q.tz, trz = q.tx;
  return {
    x: car.x, y: car.y, z: car.z, yaw: car.yaw, steer: car.steer, speed: car.speed, vF: car.vF, vy: car.vy,
    ground: car.ground, lonAccel: car.lonAccel, latAccel: car.latAccel, landing: car.landing,
    gradF: q.slope * (fx * q.tx + fz * q.tz) + q.bank * (fx * trx + fz * trz),
    gradR: q.slope * (rx * q.tx + rz * q.tz) + q.bank * (rx * trx + rz * trz),
  };
}
