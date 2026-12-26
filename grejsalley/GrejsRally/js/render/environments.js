/* =====================================================================
   GREJSRALLY - render/environments.js
   Miljøer: himmel, tåge, lys, terræn og natur pr. banetype.
   ===================================================================== */
export const ENVIRONMENTS = {
  meadow: {
    name: 'Marker',
    skyTop: '#3f7fd0', skyHorizon: '#cfe4f4', fog: '#c9def0', fogNear: 160, fogFar: 950,
    sun: '#fff3dc', sunIntensity: 2.6, sunDir: [0.5, 0.75, 0.35], hemiSky: '#bcd8ff', hemiGround: '#4a6a32', hemiIntensity: 1.0,
    ground: ['#5d9a3c', '#4f8a33', '#6aa848'], verge: '#7d8f4c', rock: '#7d7f76', snowLine: null,
    hills: 10, mountains: '#7f9bb8', barrier: 'stripes', barrierHeight: 0.9,
    trees: { count: 700, kind: 'mixed', foliage: ['#3f7a2e', '#4d8a35', '#2f6a28'] }, rocks: 60, curbs: true,
  },
  quarry: {
    name: 'Grusgrav',
    skyTop: '#4d8fd6', skyHorizon: '#f2e2c6', fog: '#e9dcc4', fogNear: 150, fogFar: 900,
    sun: '#fff0d0', sunIntensity: 2.8, sunDir: [-0.4, 0.7, 0.45], hemiSky: '#d6e4ff', hemiGround: '#8a7353', hemiIntensity: 1.0,
    ground: ['#b39a70', '#a68b60', '#c2a97e'], verge: '#8f7a58', rock: '#a08c72', snowLine: null,
    hills: 22, terraces: true, mountains: '#a89a86', barrier: 'tires', barrierHeight: 0.8,
    trees: { count: 220, kind: 'bush', foliage: ['#6b7a3a', '#5f6f34', '#7d8a46'] }, rocks: 260, curbs: false,
  },
  forest: {
    name: 'Skov',
    skyTop: '#4f82b8', skyHorizon: '#c4d6cf', fog: '#b8cbc3', fogNear: 90, fogFar: 620,
    sun: '#fff1d6', sunIntensity: 2.3, sunDir: [0.3, 0.8, -0.5], hemiSky: '#b6cde0', hemiGround: '#2f4a25', hemiIntensity: 1.05,
    ground: ['#3d6a2e', '#355e28', '#4a7836'], verge: '#5c5430', rock: '#6f716a', snowLine: null,
    hills: 14, mountains: '#5e7a7a', barrier: 'wood', barrierHeight: 0.8,
    trees: { count: 2600, kind: 'conifer', foliage: ['#1f4a24', '#24552a', '#2c5f2f', '#193f1f'] }, rocks: 120, curbs: false,
  },
  mountain: {
    name: 'Bjerge',
    skyTop: '#2f6cc4', skyHorizon: '#d4e4f2', fog: '#cddced', fogNear: 220, fogFar: 1400,
    sun: '#fff6e6', sunIntensity: 2.9, sunDir: [0.6, 0.65, 0.3], hemiSky: '#c3daff', hemiGround: '#545a44', hemiIntensity: 1.0,
    ground: ['#6f7f4e', '#62724a', '#7c8a58'], verge: '#77746a', rock: '#8a8a86', snowLine: 70,
    hills: 70, mountains: '#8ea3bd', barrier: 'chevron', barrierHeight: 1.0,
    trees: { count: 900, kind: 'conifer', foliage: ['#2a4d2c', '#335a33', '#24452a'] }, rocks: 220, curbs: true,
  },
  snow: {
    name: 'Sne',
    skyTop: '#7da2c8', skyHorizon: '#e6edf4', fog: '#dfe7ef', fogNear: 110, fogFar: 700,
    sun: '#ffffff', sunIntensity: 2.0, sunDir: [-0.5, 0.55, 0.4], hemiSky: '#dde8f6', hemiGround: '#b7c3d0', hemiIntensity: 1.25,
    ground: ['#eef3f8', '#e3eaf2', '#f7fafc'], verge: '#d6dfe9', rock: '#7c8590', snowLine: null,
    hills: 18, mountains: '#c4d2e2', barrier: 'snow', barrierHeight: 1.0, snowfall: true,
    trees: { count: 1400, kind: 'snowy', foliage: ['#2d4f3b', '#35594a', '#284636'] }, rocks: 60, curbs: false,
  },
  canyon: {
    name: 'Kløft',
    skyTop: '#3e7fcc', skyHorizon: '#f6cfa0', fog: '#efcfa8', fogNear: 200, fogFar: 1200,
    sun: '#ffe8c8', sunIntensity: 3.0, sunDir: [0.3, 0.7, 0.6], hemiSky: '#d6e4ff', hemiGround: '#8a4a2a', hemiIntensity: 0.95,
    ground: ['#bd6e40', '#a95f36', '#c97d4c'], verge: '#a0663e', rock: '#9c5232', snowLine: null,
    hills: 30, terraces: true, mountains: '#c07a52', barrier: 'rock', barrierHeight: 1.4,
    trees: { count: 160, kind: 'bush', foliage: ['#7b7f3a', '#6c7034', '#8a8c46'] }, rocks: 320, curbs: false,
  },
  dusk: {
    name: 'Solnedgang',
    skyTop: '#232a5c', skyHorizon: '#ff9555', fog: '#d9826a', fogNear: 120, fogFar: 800,
    sun: '#ffb27a', sunIntensity: 2.0, sunDir: [-0.7, 0.18, 0.5], hemiSky: '#8c7cc4', hemiGround: '#3a3045', hemiIntensity: 0.9,
    ground: ['#4c5c3a', '#435335', '#566844'], verge: '#585047', rock: '#5f5a5e', snowLine: null,
    hills: 12, mountains: '#4a3f6e', barrier: 'neon', barrierHeight: 0.9, lamps: true, headlights: true,
    trees: { count: 650, kind: 'conifer', foliage: ['#24402e', '#2b4a33', '#1f3828'] }, rocks: 80, curbs: true,
  },
};

export const QUALITY = {
  low: { label: 'Lav', shadows: false, shadowSize: 0, maxPixelRatio: 1, trees: 0.35, particles: 0.4, terrain: 110, antialias: false },
  medium: { label: 'Mellem', shadows: true, shadowSize: 1024, maxPixelRatio: 1.25, trees: 0.65, particles: 0.7, terrain: 150, antialias: false },
  high: { label: 'Høj', shadows: true, shadowSize: 2048, maxPixelRatio: 1.5, trees: 1, particles: 1, terrain: 190, antialias: true },
  ultra: { label: 'Ultra', shadows: true, shadowSize: 4096, maxPixelRatio: 2, trees: 1.4, particles: 1.3, terrain: 240, antialias: true },
};
