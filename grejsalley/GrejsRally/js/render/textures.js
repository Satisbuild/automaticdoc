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

/** Vejtekstur: u går på tværs af vejen (0 = venstre kant), v langs vejen.
    trail = smal sti (smutvej): dybe hjulspor og græs i midten. */
export function roadTexture(surface, trail = false, edge = null) {
  const key = 'road:' + surface + (trail ? ':trail' : '') + (edge ? ':' + edge : '');
  // Kantfarve: miljøets rabat (edge = '#rrggbb'), ellers græsgrøn.
  const tint = (col) => {
    if (!edge) return col;
    const a = col.match(/([\d.]+)\)$/);
    const n = parseInt(edge.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a ? a[1] : 1})`;
  };
  if (cache.has(key)) return cache.get(key);
  const W = 256, H = 512;
  const [c, g] = canvas(W, H);
  const rand = rng(surface.length * 977 + (trail ? 13 : 0));
  const ruts = (col, w = 0.15) => {
    g.fillStyle = col;
    g.fillRect(W * 0.2, 0, W * w, H);
    g.fillRect(W * (0.8 - w), 0, W * w, H);
  };
  const softEdges = (col, width) => {
    // uregelmæssig kant, der glider over i rabatten
    g.fillStyle = tint(col);
    for (let y = 0; y < H; y += 4) {
      const a = width * (0.6 + rand() * 0.8), b = width * (0.6 + rand() * 0.8);
      g.fillRect(0, y, a, 4);
      g.fillRect(W - b, y, b, 4);
    }
  };
  if (surface === 'asphalt') {
    g.fillStyle = '#4a4d52';
    g.fillRect(0, 0, W, H);
    speckle(g, W, H, 12000, ['#3f4247', '#55585e', '#45484d', '#5c5f65', '#393b40'], rand, 2);
    // reparationer og slid
    for (let i = 0; i < 6; i++) {
      g.fillStyle = `rgba(30,32,36,${0.12 + rand() * 0.12})`;
      g.fillRect(rand() * W * 0.8, rand() * H, 20 + rand() * 50, 30 + rand() * 90);
    }
    ruts('rgba(28,29,32,0.16)', 0.14);
    // hvide kantlinjer + stiplet hvid midterlinje (landevej)
    g.fillStyle = '#f1f1ec';
    g.fillRect(9, 0, 8, H);
    g.fillRect(W - 17, 0, 8, H);
    for (let y = 0; y < H; y += 128) g.fillRect(W / 2 - 3, y + 20, 6, 58);
  } else if (surface === 'gravel') {
    g.fillStyle = '#b29a74';
    g.fillRect(0, 0, W, H);
    speckle(g, W, H, 16000, ['#a08660', '#c4ad88', '#8e7655', '#d2bd99', '#7d6849'], rand, 2.5);
    ruts('rgba(95,75,50,0.28)', 0.15);
    speckle(g, W * 0.12, H, 1500, ['#8e7655', '#6d5a42'], rand, 4);
    if (trail) { g.fillStyle = tint('rgba(110,150,60,0.45)'); g.fillRect(W * 0.42, 0, W * 0.16, H); }
    softEdges('rgba(120,140,70,0.35)', 10);
  } else if (surface === 'dirt') {
    g.fillStyle = '#7b5c3e';
    g.fillRect(0, 0, W, H);
    speckle(g, W, H, 12000, ['#6a4e34', '#8a6a4a', '#5e4530', '#97775a'], rand, 3);
    ruts('rgba(45,32,20,0.35)', 0.16);
    if (trail) { g.fillStyle = tint('rgba(90,130,50,0.55)'); g.fillRect(W * 0.4, 0, W * 0.2, H); if (!edge) speckle(g, W, H, 600, ['#5b8a36', '#6f9c40'], rand, 3); }
    softEdges('rgba(80,120,45,0.5)', 14);
  } else if (surface === 'mud') {
    g.fillStyle = '#4e3a28';
    g.fillRect(0, 0, W, H);
    speckle(g, W, H, 9000, ['#43311f', '#5c4530', '#3a2a1a', '#66503a'], rand, 4);
    for (let i = 0; i < 30; i++) {
      g.fillStyle = 'rgba(30,22,14,0.5)';
      g.beginPath(); g.ellipse(rand() * W, rand() * H, 10 + rand() * 25, 6 + rand() * 18, rand() * 3, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(150,170,190,0.18)'; // vandpytter
      g.beginPath(); g.ellipse(rand() * W, rand() * H, 6 + rand() * 14, 4 + rand() * 9, rand() * 3, 0, Math.PI * 2); g.fill();
    }
    ruts('rgba(25,18,10,0.45)', 0.17);
    softEdges('rgba(70,100,40,0.55)', 16);
  } else if (surface === 'snow') {
    g.fillStyle = '#e9eff6';
    g.fillRect(0, 0, W, H);
    speckle(g, W, H, 7000, ['#dce5ef', '#f7fafd', '#cfd9e6'], rand, 3);
    ruts('rgba(140,155,180,0.38)', 0.15);
    speckle(g, W, H, 900, ['#b9c5d4'], rand, 2);
  } else {
    // is
    const grd = g.createLinearGradient(0, 0, W, H);
    grd.addColorStop(0, '#a9d6ea');
    grd.addColorStop(0.5, '#cdebf7');
    grd.addColorStop(1, '#9fcfe4');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.65)';
    for (let i = 0; i < 70; i++) {
      g.lineWidth = 0.5 + rand() * 1.5;
      g.beginPath();
      const x = rand() * W, y = rand() * H;
      g.moveTo(x, y);
      g.lineTo(x + (rand() - 0.5) * 80, y + (rand() - 0.5) * 120);
      g.stroke();
    }
    softEdges('rgba(240,246,252,0.8)', 12);
  }
  const t = tex(c);
  cache.set(key, t);
  return t;
}

/** Skilte: 'left'/'right' (pile ved skarpe sving), 'shortcut' (smutvej). */
export function signTexture(kind) {
  const key = 'sign:' + kind;
  if (cache.has(key)) return cache.get(key);
  const [c, g] = canvas(256, 128);
  if (kind === 'shortcut') {
    g.fillStyle = '#7a5434';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#8f6640';
    for (let y = 0; y < 128; y += 32) g.fillRect(0, y + 2, 256, 26);
    g.fillStyle = '#ffe9c2';
    g.font = '700 46px Rajdhani, "Segoe UI", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('GENVEJ →', 128, 66);
  } else {
    g.fillStyle = '#ff5a1f';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#ffffff';
    const dir = kind === 'left' ? -1 : 1;
    for (let k = 0; k < 3; k++) {
      const x0 = 128 + (k - 1) * 70;
      g.beginPath();
      g.moveTo(x0 - dir * 22, 18); g.lineTo(x0 - dir * 2, 18); g.lineTo(x0 + dir * 28, 64); g.lineTo(x0 - dir * 2, 110); g.lineTo(x0 - dir * 22, 110); g.lineTo(x0 + dir * 8, 64);
      g.closePath(); g.fill();
    }
  }
  const t = tex(c, { repeat: false });
  cache.set(key, t);
  return t;
}

/** GrejsRally-logo til startportalen. */
export function logoTexture() {
  if (cache.has('logo')) return cache.get('logo');
  const [c, g] = canvas(1024, 192);
  const grd = g.createLinearGradient(0, 0, 0, 192);
  grd.addColorStop(0, '#16181e');
  grd.addColorStop(1, '#0b0c10');
  g.fillStyle = grd;
  g.fillRect(0, 0, 1024, 192);
  g.fillStyle = '#ff5a1f';
  g.fillRect(0, 0, 1024, 12);
  g.fillRect(0, 180, 1024, 12);
  // ternet flag-stribe i siderne
  for (let y = 0; y < 6; y++) for (let x = 0; x < 4; x++) {
    g.fillStyle = (x + y) % 2 ? '#f4f4f4' : '#111';
    g.fillRect(16 + x * 22, 30 + y * 22, 22, 22);
    g.fillRect(1024 - 104 + x * 22, 30 + y * 22, 22, 22);
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'italic 800 118px Rajdhani, "Segoe UI", sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText('GREJS', 400, 100);
  g.fillStyle = '#ff5a1f';
  g.fillText('RALLY', 668, 100);
  const t = tex(c, { repeat: false });
  cache.set('logo', t);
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
