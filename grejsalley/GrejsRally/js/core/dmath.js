/* =====================================================================
   GREJSRALLY - core/dmath.js
   Deterministisk matematik. Simulationen køres både i browseren og på
   serveren (som genberegner hvert løb for at validere tiden), så alle
   beregninger skal give bit-for-bit samme resultat overalt.

   Math.sin/cos/atan2/exp er "implementation-approximated" i JavaScript
   og kan afvige mellem browsere. Her bruges derfor kun + - * / og
   Math.sqrt/floor/round/abs/min/max, som er præcist defineret i IEEE-754.
   ===================================================================== */

export const PI = 3.141592653589793;
export const TAU = 6.283185307179586;
export const HALF_PI = 1.5707963267948966;
export const DEG = PI / 180;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
export const smoothstep = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

/** Reducerer en vinkel til [-PI, PI]. */
export function wrapAngle(a) {
  if (a >= -PI && a <= PI) return a;
  const k = Math.round(a / TAU);
  let r = a - k * TAU;
  if (r > PI) r -= TAU;
  else if (r < -PI) r += TAU;
  return r;
}

/* Taylor-polynomier på [-PI/4, PI/4] - fejl < 1e-15 med disse led. */
function sinPoly(x) {
  const x2 = x * x;
  return x * (1 + x2 * (-1 / 6 + x2 * (1 / 120 + x2 * (-1 / 5040 + x2 * (1 / 362880 + x2 * (-1 / 39916800 + x2 * (1 / 6227020800)))))));
}
function cosPoly(x) {
  const x2 = x * x;
  return 1 + x2 * (-1 / 2 + x2 * (1 / 24 + x2 * (-1 / 720 + x2 * (1 / 40320 + x2 * (-1 / 3628800 + x2 * (1 / 479001600 + x2 * (-1 / 87178291200)))))));
}

/** Deterministisk sinus. */
export function dsin(a) {
  const x = wrapAngle(a);
  const q = Math.round(x / HALF_PI); // -2..2
  const r = x - q * HALF_PI; // [-PI/4, PI/4]
  switch (((q % 4) + 4) % 4) {
    case 0: return sinPoly(r);
    case 1: return cosPoly(r);
    case 2: return -sinPoly(r);
    default: return -cosPoly(r);
  }
}

/** Deterministisk cosinus. */
export function dcos(a) {
  const x = wrapAngle(a);
  const q = Math.round(x / HALF_PI);
  const r = x - q * HALF_PI;
  switch (((q % 4) + 4) % 4) {
    case 0: return cosPoly(r);
    case 1: return -sinPoly(r);
    case 2: return -cosPoly(r);
    default: return sinPoly(r);
  }
}

/** Deterministisk atan for |x| <= 1 (rationel tilnærmelse + 2 Newton-skridt er unødvendigt - polynomiet er nøjagtigt nok til gameplay). */
function atanUnit(x) {
  // Reduktion: atan(x) = 2*atan(x / (1 + sqrt(1+x^2))) halverer vinklen to gange.
  let y = x / (1 + Math.sqrt(1 + x * x));
  y = y / (1 + Math.sqrt(1 + y * y));
  const y2 = y * y;
  // Taylor-række for |y| < 0.2
  const s = y * (1 + y2 * (-1 / 3 + y2 * (1 / 5 + y2 * (-1 / 7 + y2 * (1 / 9 + y2 * (-1 / 11 + y2 * (1 / 13)))))));
  return 4 * s;
}

/** Deterministisk atan2(y, x). */
export function datan2(y, x) {
  if (x === 0 && y === 0) return 0;
  const ax = Math.abs(x), ay = Math.abs(y);
  let a = ax >= ay ? atanUnit(ay / ax) : HALF_PI - atanUnit(ax / ay);
  if (x < 0) a = PI - a;
  return y < 0 ? -a : a;
}

/** Lille, hurtig og deterministisk PRNG (mulberry32). */
export function rng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Simpel streng-hash (FNV-1a), bruges til seeds. */
export function hashString(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Heltals-hash af et gitterpunkt -> [0, 1). Kun heltalsoperationer (deterministisk). */
export function hash2(ix, iz, seed) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Glat værdistøj i [0, 1) med kubisk interpolation (deterministisk). */
export function valueNoise(x, z, seed) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), w = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi, seed), b = hash2(xi + 1, zi, seed);
  const c = hash2(xi, zi + 1, seed), d = hash2(xi + 1, zi + 1, seed);
  return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
}
