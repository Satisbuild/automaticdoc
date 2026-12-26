/* =====================================================================
   GREJSRALLY - render/renderer.js
   Én fælles WebGLRenderer for menu, garage og løb + himmel/lys/tåge.
   ===================================================================== */
import * as THREE from 'three';
import { QUALITY } from './environments.js';

let renderer = null;
let quality = QUALITY.high;
let renderScale = 1;
const resizeHooks = new Set();

export function initRenderer(container, settings) {
  quality = QUALITY[settings.quality] || QUALITY.high;
  renderScale = settings.renderScale || 1;
  renderer = new THREE.WebGLRenderer({ antialias: quality.antialias, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);
  applyQuality(settings);
  window.addEventListener('resize', resize);
  resize();
  return renderer;
}

export const getRenderer = () => renderer;
export const getQuality = () => quality;

export function applyQuality(settings) {
  quality = QUALITY[settings.quality] || QUALITY.high;
  renderScale = settings.renderScale || 1;
  renderer.shadowMap.enabled = quality.shadows;
  resize();
}

export function onResize(fn) {
  resizeHooks.add(fn);
  return () => resizeHooks.delete(fn);
}

function resize() {
  if (!renderer) return;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio) * renderScale);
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
  vec3 col = mix(horizon, top, pow(max(h, 0.0), 0.55));
  col = mix(col, horizon * 0.8, clamp(-h * 4.0, 0.0, 1.0));
  float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
  col += sunColor * (pow(s, 800.0) * 3.0 + pow(s, 12.0) * 0.25);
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
  scene.fog = new THREE.Fog(env.fog, env.fogNear, env.fogFar);
  const sky = createSky(env);
  scene.add(sky);
  const hemi = new THREE.HemisphereLight(env.hemiSky, env.hemiGround, env.hemiIntensity);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(env.sun, env.sunIntensity);
  const dir = new THREE.Vector3(...env.sunDir).normalize();
  sun.castShadow = quality.shadows;
  if (quality.shadows) {
    sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
    const s = 70;
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 400 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
  }
  scene.add(sun);
  scene.add(sun.target);

  // Miljø-map til refleksioner i bilernes lak.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.add(createSky(env));
  const groundCol = new THREE.Color(env.ground[0]).multiplyScalar(0.6);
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
