/* =====================================================================
   GREJSRALLY - render/textures.js
   Procedurale teksturer tegnet på canvas (ingen billedfiler at hente).
   ===================================================================== */
import * as THREE from 'three';
import { rng } from '../core/dmath.js';

const cache = new Map();

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, { repeat = true, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}

function speckle(g, w, h, n, colors, rand, size = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[Math.floor(rand() * colors.length)];
    const s = size * (0.5 + rand());
    g.fillRect(rand() * w, rand() * h, s, s);
  }
}

/** Vejtekstur: u går på tværs af vejen (0 = venstre kant), v langs vejen. */
export function roadTexture(surface) {
  const key = 'road:' + surface;
  if (cache.has(key)) return cache.get(key);
  const W = 256, H = 512;
  const [c, g] = canvas(W, H);
  const rand = rng(surface.length * 977);
  if (surface === 'asphalt') {
    g.fillStyle = '#3a3c41';
    g.fillRect(0, 0, W, H);
    speckle(g, W, H, 9000, ['#2f3135', '#45474d', '#34363a', '#4c4e54'], rand, 2);
    // dækspor
    g.fillStyle = 'rgba(20,20,22,0.18)';
    g.fillRect(W * 0.22, 0, W * 0.14, H);
    g.fillRect(W * 0.64, 0, W * 0.14, H);
    // kantlinjer + stiplet midte
    g.fillStyle = '#e9e9e4';
    g.fillRect(6, 0, 7, H);
    g.fillRect(W - 13, 0, 7, H);
    g.fillStyle = '#f2c230';
    for (let y = 0; y < H; y += 128) g.fillRect(W / 2 - 3, y + 16, 6, 64);
  } else if (surface === 'gravel') {
    g.fillStyle = '#9d8463';
    g.fillRect(0, 0, W, H);
    speckle(g, W, H, 14000, ['#8a7253', '#b09775', '#7a6448', '#c2aa86', '#6d5a42'], rand, 2.5);
    g.fillStyle = 'rgba(80,62,40,0.22)';
    g.fillRect(W * 0.2, 0, W * 0.16, H);
    g.fillRect(W * 0.64, 0, W * 0.16, H);
  } else if (surface === 'dirt') {
    g.fillStyle = '#6e5238';
    g.fillRect(0, 0, W, H);
    speckle(g, W, H, 11000, ['#5e4530', '#7d5f42', '#53402c', '#8a6b4c'], rand, 3);
    g.fillStyle = 'rgba(40,28,18,0.3)';
    g.fillRect(W * 0.2, 0, W * 0.15, H);
    g.fillRect(W * 0.65, 0, W * 0.15, H);
    g.fillStyle = 'rgba(70,110,40,0.35)';
    g.fillRect(0, 0, 10, H);
    g.fillRect(W - 10, 0, 10, H);
  } else if (surface === 'snow') {
    g.fillStyle = '#e8eef5';
    g.fillRect(0, 0, W, H);
    speckle(g, W, H, 7000, ['#dce5ef', '#f6f9fc', '#cfd9e6'], rand, 3);
    g.fillStyle = 'rgba(150,165,190,0.35)';
    g.fillRect(W * 0.2, 0, W * 0.15, H);
    g.fillRect(W * 0.65, 0, W * 0.15, H);
  } else {
    // is
    const grd = g.createLinearGradient(0, 0, W, H);
    grd.addColorStop(0, '#bfe3f2');
    grd.addColorStop(0.5, '#d9f1fa');
    grd.addColorStop(1, '#b4dbec');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    for (let i = 0; i < 60; i++) {
      g.lineWidth = 0.5 + rand() * 1.5;
      g.beginPath();
      const x = rand() * W, y = rand() * H;
      g.moveTo(x, y);
      g.lineTo(x + (rand() - 0.5) * 80, y + (rand() - 0.5) * 120);
      g.stroke();
    }
  }
  const t = tex(c);
  cache.set(key, t);
  return t;
}

/** Barrieretekstur (gentages langs banen). */
export function barrierTexture(kind) {
  const key = 'barrier:' + kind;
  if (cache.has(key)) return cache.get(key);
  const [c, g] = canvas(256, 64);
  const rand = rng(kind.length * 131);
  if (kind === 'stripes') {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? '#f2f2f2' : '#d81e2c';
      g.fillRect(i * 64, 0, 64, 64);
    }
  } else if (kind === 'tires') {
    g.fillStyle = '#1b1b1d';
    g.fillRect(0, 0, 256, 64);
    for (let x = 0; x < 256; x += 32) {
      g.fillStyle = '#2a2a2d';
      g.beginPath();
      g.arc(x + 16, 32, 14, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#111';
      g.beginPath();
      g.arc(x + 16, 32, 6, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ff5a1f';
    g.fillRect(0, 24, 256, 6);
  } else if (kind === 'wood') {
    g.fillStyle = '#6b4a2b';
    g.fillRect(0, 0, 256, 64);
    for (let y = 0; y < 64; y += 21) {
      g.fillStyle = y % 2 ? '#7c5734' : '#5d3f24';
      g.fillRect(0, y, 256, 18);
    }
    speckle(g, 256, 64, 600, ['#4c331c', '#8a6640'], rand, 2);
    g.fillStyle = '#3d2814';
    for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 8, 64);
  } else if (kind === 'chevron') {
    g.fillStyle = '#8e9196';
    g.fillRect(0, 0, 256, 64);
    speckle(g, 256, 64, 1500, ['#7d8085', '#a0a3a8'], rand, 2);
    g.fillStyle = '#1a1a1a';
    g.fillRect(0, 18, 256, 28);
    g.fillStyle = '#ffcf3f';
    for (let x = -32; x < 256; x += 32) {
      g.beginPath();
      g.moveTo(x, 18); g.lineTo(x + 14, 18); g.lineTo(x + 28, 32); g.lineTo(x + 14, 46); g.lineTo(x, 46); g.lineTo(x + 14, 32);
      g.fill();
    }
  } else if (kind === 'snow') {
    g.fillStyle = '#eef3f8';
    g.fillRect(0, 0, 256, 64);
    speckle(g, 256, 64, 1500, ['#dfe7f0', '#ffffff', '#d3dde9'], rand, 3);
    g.fillStyle = '#ff5a1f';
    for (let x = 0; x < 256; x += 128) g.fillRect(x + 60, 0, 6, 64);
  } else if (kind === 'rock') {
    g.fillStyle = '#9a5a35';
    g.fillRect(0, 0, 256, 64);
    speckle(g, 256, 64, 3000, ['#86492a', '#ab6a42', '#7a4024', '#b97a50'], rand, 4);
    g.fillStyle = 'rgba(0,0,0,0.15)';
    for (let y = 8; y < 64; y += 14) g.fillRect(0, y, 256, 2);
  } else if (kind === 'neon') {
    g.fillStyle = '#1b1d27';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#25e8ff';
    g.fillRect(0, 26, 256, 8);
    g.fillStyle = '#ff3d9a';
    for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 4, 64);
  } else {
    g.fillStyle = '#888';
    g.fillRect(0, 0, 256, 64);
  }
  const t = tex(c);
  cache.set(key, t);
  return t;
}

export function curbTexture() {
  if (cache.has('curb')) return cache.get('curb');
  const [c, g] = canvas(32, 128);
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#f2f2f2' : '#d81e2c';
    g.fillRect(0, i * 32, 32, 32);
  }
  const t = tex(c);
  cache.set('curb', t);
  return t;
}

export function checkerTexture(n = 8) {
  const key = 'checker' + n;
  if (cache.has(key)) return cache.get(key);
  const [c, g] = canvas(256, 256);
  const s = 256 / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4';
    g.fillRect(x * s, y * s, s, s);
  }
  const t = tex(c);
  cache.set(key, t);
  return t;
}

/** Banner med tekst til porte (start, checkpoints, mål). */
export function bannerTexture(text, { bg = '#111318', fg = '#ffffff', accent = '#ff5a1f', checker = false } = {}) {
  const [c, g] = canvas(1024, 128);
  if (checker) {
    const s = 32;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 32; x++) {
      g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4';
      g.fillRect(x * s, y * s, s, s);
    }
    g.fillStyle = 'rgba(0,0,0,0.75)';
    g.fillRect(280, 14, 464, 100);
  } else {
    g.fillStyle = bg;
    g.fillRect(0, 0, 1024, 128);
    g.fillStyle = accent;
    g.fillRect(0, 0, 1024, 10);
    g.fillRect(0, 118, 1024, 10);
  }
  g.fillStyle = fg;
  g.font = 'italic 700 78px Rajdhani, "Segoe UI", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 512, 68);
  return tex(c, { repeat: false });
}

/** Startnummer-/decal-teksturer til bilerne. */
export function decalTexture(kind, accentHex = '#ff5a1f', number = 7) {
  const key = `decal:${kind}:${accentHex}:${number}`;
  if (cache.has(key)) return cache.get(key);
  let c, g;
  if (kind === 'number') {
    [c, g] = canvas(128, 128);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(64, 64, 60, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = accentHex;
    g.stroke();
    g.fillStyle = '#111';
    g.font = '700 80px Rajdhani, "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(number), 64, 70);
  } else if (kind === 'flames') {
    [c, g] = canvas(512, 128);
    const grd = g.createLinearGradient(0, 0, 512, 0);
    grd.addColorStop(0, '#ffd21f');
    grd.addColorStop(0.5, accentHex);
    grd.addColorStop(1, 'rgba(216,30,44,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(0, 30);
    const r = rng(42);
    for (let x = 0; x <= 512; x += 32) g.quadraticCurveTo(x + 16, 30 - r() * 40, x + 32, 40 + r() * 20);
    for (let x = 512; x >= 0; x -= 32) g.quadraticCurveTo(x - 16, 110 + r() * 25, x - 32, 92 - r() * 20);
    g.closePath();
    g.fill();
  } else if (kind === 'checker') {
    [c, g] = canvas(512, 128);
    const s = 32;
    for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) {
      const a = 1 - x / 16;
      g.fillStyle = (x + y) % 2 ? `rgba(17,17,17,${a})` : `rgba(244,244,244,${a})`;
      g.fillRect(x * s, y * s, s, s);
    }
  } else {
    [c, g] = canvas(4, 4);
  }
  const t = tex(c, { repeat: false });
  cache.set(key, t);
  return t;
}

/** Blød rund partikel. */
export function particleTexture() {
  if (cache.has('particle')) return cache.get('particle');
  const [c, g] = canvas(64, 64);
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = tex(c, { repeat: false });
  cache.set('particle', t);
  return t;
}
