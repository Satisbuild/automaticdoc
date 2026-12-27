/* =====================================================================
   GREJSRALLY - render/environments.js
   Miljøer: himmel, lys, tåge, marker, vegetation og bjerge pr. banetema.
   Kun grafik - køreegenskaber kommer fra banedefinitionen (core/tracks.js).

   fields: farver på markerne (lappetæppe med plovfurer), meadow = andel
   af landskabet, der bare er græs. trees: arter for løv- og nåletræer
   (core bestemmer om et træ er løv eller nål - grafikken vælger arten).
   ===================================================================== */
export const ENVIRONMENTS = {
  meadow: {
    name: 'Marker',
    skyTop: '#2f78d6', skyHorizon: '#cfe6f7', fog: '#cfe2f2', fogNear: 220, fogFar: 1500,
    sun: '#fff1d6', sunIntensity: 3.1, sunDir: [0.55, 0.62, 0.42], hemiSky: '#c4dcff', hemiGround: '#5d7a3a', hemiIntensity: 1.05,
    grass: '#6aa83e', grassDark: '#4f8a2f', forestFloor: '#3f6a2a', verge: '#a8a08a', rock: '#8a8a80',
    fields: ['#8dbb45', '#d9b44a', '#e6c65a', '#a7c94f', '#c9a24a', '#6f9e35'], meadow: 0.35, fieldSize: 75,
    hills: 26, mountains: 260, mountainColor: '#7e93a8', snowCap: 0.75, snowLine: null,
    trees: { broad: ['round', 'round', 'birch', 'poplar'], conifer: ['spruce'], foliage: ['#4f8f2e', '#5f9c35', '#3f7d29', '#6aa63b'] },
    bushes: 0.6, plants: 1, flowers: ['#ffe14d', '#ffffff', '#ff6fa8'], decoTrees: 1, farms: 4, water: null,
  },
  dry: {
    name: 'Tørt græsland',
    skyTop: '#3a86d8', skyHorizon: '#f1e3c4', fog: '#eee0c2', fogNear: 220, fogFar: 1500,
    sun: '#fff0cf', sunIntensity: 3.3, sunDir: [-0.45, 0.6, 0.5], hemiSky: '#dbe6ff', hemiGround: '#9a7c46', hemiIntensity: 1.0,
    grass: '#c9a54f', grassDark: '#a8873c', forestFloor: '#8d7a3e', verge: '#c4ae86', roadEdge: '#b89c68', rock: '#a88f70',
    fields: ['#e2be5c', '#d6a94a', '#c9b065', '#b89a50', '#e8cf7a', '#9fa04a'], meadow: 0.45, fieldSize: 95,
    hills: 34, mountains: 220, mountainColor: '#b49a7c', snowCap: 0, snowLine: null,
    trees: { broad: ['round', 'acacia', 'round'], conifer: ['pine'], foliage: ['#7c8a3a', '#6e7f34', '#8a9442'] },
    bushes: 0.9, plants: 0.8, flowers: ['#f2d34a'], decoTrees: 0.5, farms: 2, water: null,
  },
  forest: {
    name: 'Skov',
    skyTop: '#3d7fc4', skyHorizon: '#cddfd8', fog: '#c2d6cf', fogNear: 140, fogFar: 1000,
    sun: '#fff0d4', sunIntensity: 2.8, sunDir: [0.35, 0.7, -0.55], hemiSky: '#bcd3e6', hemiGround: '#35502a', hemiIntensity: 1.1,
    grass: '#4f8a34', grassDark: '#3c6f29', forestFloor: '#3a5a26', verge: '#8a7550', rock: '#757a70',
    fields: ['#6a9e3a', '#8ab048', '#5a8a32'], meadow: 0.75, fieldSize: 70,
    hills: 30, mountains: 240, mountainColor: '#5f7d80', snowCap: 0.6, snowLine: null,
    trees: { broad: ['round', 'birch'], conifer: ['spruce', 'pine', 'spruce'], foliage: ['#2c5e2a', '#356a2e', '#244f24', '#3f7432'] },
    bushes: 1, plants: 1.2, flowers: ['#ffffff', '#f6e05a'], decoTrees: 3, farms: 0, water: null,
  },
  mountain: {
    name: 'Bjerge',
    skyTop: '#2a6cc8', skyHorizon: '#d6e6f4', fog: '#d2e0ee', fogNear: 300, fogFar: 2200,
    sun: '#fff5e4', sunIntensity: 3.2, sunDir: [0.6, 0.58, 0.32], hemiSky: '#c8dcff', hemiGround: '#5a6448', hemiIntensity: 1.0,
    grass: '#6f9a45', grassDark: '#577f37', forestFloor: '#445f30', verge: '#9a9488', rock: '#8c8c88',
    fields: ['#7fa64a', '#93b356', '#6c9440'], meadow: 0.8, fieldSize: 80,
    hills: 60, mountains: 520, mountainColor: '#8a98aa', snowCap: 0.45, snowLine: 34,
    trees: { broad: ['birch'], conifer: ['spruce', 'pine'], foliage: ['#2f5a30', '#386636', '#2a4f2c'] },
    bushes: 0.6, plants: 0.8, flowers: ['#ffffff', '#c8a0ff'], decoTrees: 1.4, farms: 0, water: null,
  },
  snow: {
    name: 'Vinter',
    skyTop: '#6f9cc9', skyHorizon: '#e8eff6', fog: '#e2eaf2', fogNear: 160, fogFar: 1100,
    sun: '#ffffff', sunIntensity: 2.4, sunDir: [-0.5, 0.5, 0.45], hemiSky: '#dfe9f7', hemiGround: '#b9c6d4', hemiIntensity: 1.3,
    grass: '#eef3f8', grassDark: '#dce5ee', forestFloor: '#d5dee8', verge: '#cfd8e2', roadEdge: '#d8e0ea', rock: '#7b8592',
    fields: ['#f2f6fa', '#e6edf4', '#f7fafc'], meadow: 0.6, fieldSize: 85,
    hills: 30, mountains: 300, mountainColor: '#c8d5e4', snowCap: 0.05, snowLine: null,
    trees: { broad: ['birch'], conifer: ['snowspruce', 'snowspruce', 'snowpine'], foliage: ['#2d4f3b', '#35594a', '#284636'] },
    bushes: 0.3, plants: 0, flowers: [], decoTrees: 1.6, farms: 1, water: null, snowfall: true,
  },
  canyon: {
    name: 'Ørken',
    skyTop: '#3a7fd0', skyHorizon: '#f6d2a6', fog: '#f0d0aa', fogNear: 260, fogFar: 1800,
    sun: '#ffe8c4', sunIntensity: 3.4, sunDir: [0.3, 0.66, 0.6], hemiSky: '#d8e6ff', hemiGround: '#9a5432', hemiIntensity: 0.95,
    grass: '#cf8a52', grassDark: '#b87244', forestFloor: '#a86a40', verge: '#c08a5c', roadEdge: '#c9875a', rock: '#a45a36',
    fields: ['#d89a5e', '#c47e4a', '#e0a96c'], meadow: 0.85, fieldSize: 110,
    hills: 46, mountains: 360, mountainColor: '#c27650', snowCap: 0, snowLine: null, terraces: true,
    trees: { broad: ['deadtree', 'acacia'], conifer: ['cactus'], foliage: ['#7f8a3c', '#6c7a34', '#8f9446'] },
    bushes: 0.7, plants: 0.4, flowers: [], decoTrees: 0.3, farms: 0, water: null,
  },
  valley: {
    name: 'Grøn dal',
    skyTop: '#2f74cc', skyHorizon: '#f3dcc0', fog: '#ecd9c2', fogNear: 200, fogFar: 1500,
    sun: '#ffd9a8', sunIntensity: 3.0, sunDir: [-0.7, 0.36, 0.42], hemiSky: '#c9d4f0', hemiGround: '#4d6a34', hemiIntensity: 1.0,
    grass: '#5f9e3a', grassDark: '#4a852d', forestFloor: '#3a6228', verge: '#a39880', rock: '#857f78',
    fields: ['#7fb446', '#9cc552', '#dcb54e', '#6aa03c', '#b9c95a'], meadow: 0.4, fieldSize: 70,
    hills: 70, mountains: 340, mountainColor: '#6f86a0', snowCap: 0.7, snowLine: null,
    trees: { broad: ['round', 'poplar', 'round', 'birch'], conifer: ['spruce'], foliage: ['#3f7d2c', '#4d8a33', '#5a9a3a', '#2f6a26'] },
    bushes: 0.8, plants: 1, flowers: ['#ffffff', '#ffd84d', '#ff7aa0'], decoTrees: 1.2, farms: 3, water: { level: -9, color: '#3f7fa8' },
  },
};

/* Grafikprofiler. Mobil vælger automatisk "low" (se main.js), og
   dynamisk opløsning sænker renderScale, hvis billedraten falder. */
export const QUALITY = {
  low: {
    label: 'Lav', shadows: false, shadowSize: 0, maxPixelRatio: 1, trees: 0.45, plants: 0.25, particles: 0.4,
    terrainStep: 8, lodNear: 90, viewDist: 900, antialias: false, envMap: false,
  },
  medium: {
    label: 'Mellem', shadows: true, shadowSize: 1024, maxPixelRatio: 1.25, trees: 0.75, plants: 0.6, particles: 0.7,
    terrainStep: 5, lodNear: 150, viewDist: 1300, antialias: false, envMap: true,
  },
  high: {
    label: 'Høj', shadows: true, shadowSize: 2048, maxPixelRatio: 1.75, trees: 1, plants: 1, particles: 1,
    terrainStep: 4, lodNear: 220, viewDist: 1800, antialias: true, envMap: true,
  },
};
export const QUALITY_KEYS = Object.keys(QUALITY);
