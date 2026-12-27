/* =====================================================================
   GREJSRALLY - render/renderer.js
   Én fælles WebGLRenderer for menu, garage og løb + himmel/lys/tåge.
   ===================================================================== */
import * as THREE from 'three';
import { QUALITY } from './environments.js';

let renderer = null;
let quality = QUALITY.high;
/** 'auto': lav på telefoner/tablets, mellem på svage maskiner, ellers høj. */
export function autoQualityKey() {
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.screen.width, window.screen.height) < 820;
  if (coarse && (small || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent))) return 'low';
  if (coarse || (navigator.deviceMemory && navigator.deviceMemory < 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4)) return 'medium';
  return 'high';
}
const pickQuality = (k) => (k === 'auto' ? QUALITY[autoQualityKey()] : QUALITY[k] || (k === 'ultra' ? QUALITY.high : QUALITY.medium));
let renderScale = 1;
const resizeHooks = new Set();

export function initRenderer(container, settings) {
  quality = pickQuality(settings.quality);
  renderScale = settings.renderScale || 1;
  renderer = new THREE.WebGLRenderer({ antialias: quality.antialias, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Neutral tone mapping bevarer de mættede, farverige farver.
  renderer.toneMapping = THREE.NeutralToneMapping !== undefined ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.appendChild(renderer.domElement);
  applyQuality(settings);
  window.addEventListener('resize', resize);
  resize();
  return renderer;
}

export const getRenderer = () => renderer;
export const getQuality = () => quality;

export function applyQuality(settings) {
  quality = pickQuality(settings.quality);
  renderScale = settings.renderScale || 1;
  renderer.shadowMap.enabled = quality.shadows;
  resize();
}

export function onResize(fn) {
  resizeHooks.add(fn);
  return () => resizeHooks.delete(fn);
}

/** Dynamisk opløsning: game.js sænker skalaen, hvis billedraten falder. */
let dynScale = 1;
export function setDynamicScale(v) {
  const nv = Math.max(0.55, Math.min(1, v));
  if (Math.abs(nv - dynScale) < 0.01) return;
  dynScale = nv;
  resize();
}
export const getDynamicScale = () => dynScale;

function resize() {
  if (!renderer) return;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio) * renderScale * dynScale);
  renderer.setSize(w, h, false);
  resizeHooks.forEach((fn) => fn(w, h));
}

/* ---------------- Himmel og lys ---------------- */

const skyVert = `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;
const skyFrag = `
uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunColor;
varying vec3 vDir;
void main() {
  float h = clamp(vDir.y, -0.2, 1.0);
  vec3 col = mix(horizon, top, pow(max(h, 0.0), 0.5));
  col = mix(col, horizon * 0.92, clamp(-h * 4.0, 0.0, 1.0));
  float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
  // Varmt skær omkring solen og ved horisonten (atmosfærisk dybde).
  col += sunColor * (pow(s, 900.0) * 4.0 + pow(s, 24.0) * 0.22 + pow(s, 4.0) * 0.08 * (1.0 - max(h, 0.0)));
  // Bløde, lave skyer.
  vec2 p = vDir.xz / max(vDir.y + 0.12, 0.05) * 1.4;
  float c = sin(p.x * 1.7 + sin(p.y * 1.3)) * sin(p.y * 1.9 + sin(p.x * 0.7)) * 0.5 + 0.5;
  c = smoothstep(0.62, 0.95, c) * smoothstep(0.02, 0.25, h) * (1.0 - smoothstep(0.45, 0.9, h));
  col = mix(col, vec3(1.0) * mix(0.92, 1.05, s), c * 0.55);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export function createSky(env) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: skyVert,
    fragmentShader: skyFrag,
    uniforms: {
      top: { value: new THREE.Color(env.skyTop) },
      horizon: { value: new THREE.Color(env.skyHorizon) },
      sunDir: { value: new THREE.Vector3(...env.sunDir).normalize() },
      sunColor: { value: new THREE.Color(env.sun) },
    },
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
  mesh.scale.setScalar(4000);
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Lys + tåge + himmel til en scene. Returnerer { sun, update(target) } -
 * update flytter skyggekameraet med bilen, så skyggerne er skarpe.
 */
export function setupWorld(scene, env) {
  scene.background = new THREE.Color(env.skyHorizon);
  scene.fog = new THREE.Fog(env.fog, Math.min(env.fogNear, quality.viewDist * 0.25), Math.min(env.fogFar, quality.viewDist));
  const sky = createSky(env);
  scene.add(sky);
  const hemi = new THREE.HemisphereLight(env.hemiSky, env.hemiGround, env.hemiIntensity);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(env.sun, env.sunIntensity);
  const dir = new THREE.Vector3(...env.sunDir).normalize();
  sun.castShadow = quality.shadows;
  if (quality.shadows) {
    sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
    const s = 60;
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 420 });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.05;
    sun.shadow.radius = 3; // bløde skygger
  }
  scene.add(sun);
  scene.add(sun.target);

  // Miljø-map til refleksioner i bilernes lak (slås fra på lav kvalitet).
  if (!quality.envMap) {
    const tmp0 = new THREE.Vector3();
    return {
      sun, sky, envMap: null,
      update(target) { tmp0.copy(target); sun.position.copy(tmp0).addScaledVector(dir, 180); sun.target.position.copy(tmp0); },
      dispose() { sky.geometry.dispose(); sky.material.dispose(); },
    };
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(createSky(env));
  const groundCol = new THREE.Color(env.grass).multiplyScalar(0.6);
  const g = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color: groundCol, side: THREE.DoubleSide }));
  g.rotation.x = -Math.PI / 2;
  g.position.y = -0.5;
  envScene.add(g);
  const envMap = pmrem.fromScene(envScene, 0.02).texture;
  scene.environment = envMap;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  const tmp = new THREE.Vector3();
  return {
    sun,
    sky,
    envMap,
    update(target) {
      tmp.copy(target);
      sun.position.copy(tmp).addScaledVector(dir, 180);
      sun.target.position.copy(tmp);
    },
    dispose() {
      envMap.dispose();
      sky.geometry.dispose();
      sky.material.dispose();
    },
  };
}
