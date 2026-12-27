/* =====================================================================
   GREJSRALLY - core/tracks.js
   Alle baner. En bane er en liste af segmenter - tilføj en ny bane ved
   at tilføje et objekt her (og hæv SIM_VERSION, hvis en eksisterende
   bane ændres, da gamle rekorder så ikke længere er sammenlignelige).

   Segmenter:
     { type:'straight', len }               lige stykke (meter)
     { type:'turn', angle, radius }         sving, angle i grader (+ = venstre)
   Fælles valgfrie felter:
     dy        højdeændring over segmentet (meter)
     profile   'linear' (rampe) - ellers blød overgang
     drop      brat fald i meter EFTER segmentet (afsats/hop)
     gap       true = ingen vej (hul man skal hoppe over)
     width     vejbredde (meter)
     bank      hældning på tværs i sving (0.1 = 10 %)
     surface   'asphalt' | 'gravel' | 'dirt' | 'snow' | 'ice'
     cp        true = checkpoint (port) i slutningen af segmentet

   Banefelter:
     env       miljø (render/environments.js)
     surface   vejens underlag; offroad = terrænets underlag ved siden af vejen;
               shoulder = rabattens underlag
     bumps     ujævnhed i terrænet (meter)
     scenery   træer/sten/gårde, som bilen kan køre ind i (se core/scenery.js)
     branches  smutveje: { name, from:[segment, brøkdel], to:[segment, brøkdel],
               surface, width, bend }. En smutvej må ikke springe en port over.

   medals: tider i ms. Kalibreret med autopiloten (se tests/run-tests.js).
   ===================================================================== */

const S = (len, o = {}) => ({ type: 'straight', len, ...o });
const L = (angle, radius, o = {}) => ({ type: 'turn', angle, radius, ...o });
const R = (angle, radius, o = {}) => ({ type: 'turn', angle: -angle, radius, ...o });
// Lille hop: rampe op og et brat fald bagefter.
const KICK = (h = 1.3, o = {}) => S(12, { dy: h, profile: 'linear', drop: h, ...o });

export const TRACKS = [
  {
    id: 'grejs-ring',
    name: 'Grejs Ring',
    description: 'Hurtig asfaltvej gennem grønne og gyldne marker forbi gamle gårde. Et lille hop, bløde bakker - og en grusvej over marken for de modige.',
    difficulty: 1,
    env: 'meadow',
    surface: 'asphalt',
    shoulder: 'gravel',
    offroad: 'grass',
    width: 12,
    bumps: 0.8,
    scenery: { trees: 7, forest: 0.32, conifer: 0.15, rocks: 0.5, farms: 3, clear: 5 },
    start: { x: 0, z: 0, y: 0, heading: 0 },
    segments: [
      S(110),
      L(90, 70, { bank: 0.06 }),
      S(70, { dy: 5 }),
      R(110, 48, { bank: 0.08, cp: true }),
      S(90, { dy: -5 }),
      L(50, 90),
      S(50, { dy: 4 }),
      S(50, { dy: -4, cp: true }),
      R(140, 42, { bank: 0.12 }),
      S(55),
      KICK(1.3),
      S(53),
      L(80, 55, { cp: true }),
      S(60),
      R(60, 70),
      S(90),
    ],
    branches: [
      { name: 'Markvejen', from: [0, 0.3], to: [2, 0.9], surface: 'gravel', width: 7 },
      { name: 'Gårdsvejen', from: [8, 0.05], to: [9, 0.75], surface: 'dirt', width: 6, bend: 0.8 },
    ],
  },
  {
    id: 'grusgraven',
    name: 'Grusgraven',
    description: 'Lange grusveje gennem tørt, gyldent græs. Bilen glider meget - drift gennem de lange sving og find de to genveje.',
    difficulty: 2,
    env: 'dry',
    surface: 'gravel',
    shoulder: 'gravel',
    offroad: 'grass',
    width: 11,
    bumps: 1.0,
    scenery: { trees: 4, forest: 0.22, conifer: 0.05, rocks: 1.6, farms: 2, clear: 5 },
    start: { x: 0, z: 0, y: 0, heading: 0 },
    segments: [
      S(80),
      R(70, 50),
      L(70, 50),
      S(60, { dy: 3 }),
      L(120, 40, { bank: 0.05, cp: true }),
      S(70, { dy: 2.5, profile: 'linear' }),
      S(14, { dy: 2.2, profile: 'linear', drop: 3 }),
      S(60, { dy: -2 }),
      R(100, 45, { cp: true }),
      S(50),
      R(60, 35),
      L(100, 38),
      S(90, { dy: -4 }),
      L(80, 60, { cp: true }),
      S(70),
      R(45, 80),
      S(60),
    ],
    branches: [
      { name: 'Traktorsporet', from: [1, 0.3], to: [4, 0.72], surface: 'dirt', width: 6 },
      { name: 'Grusgravens kant', from: [10, 0.1], to: [13, 0.85], surface: 'gravel', width: 7 },
    ],
  },
  {
    id: 'skovstien',
    name: 'Skovstien',
    description: 'Smal grus- og jordvej mellem tætte skove. Mange S-sving, og en mudret sti gennem skoven, hvis du tør køre mellem træerne.',
    difficulty: 3,
    env: 'forest',
    surface: 'dirt',
    shoulder: 'dirt',
    offroad: 'grass',
    width: 9,
    bumps: 0.9,
    scenery: { trees: 24, forest: 0.78, conifer: 0.8, rocks: 2, farms: 0, clear: 3 },
    start: { x: 0, z: 0, y: 0, heading: 0 },
    segments: [
      S(70, { surface: 'gravel' }),
      L(50, 45, { surface: 'gravel' }),
      R(80, 32),
      L(80, 32),
      S(40, { dy: 3 }),
      R(100, 28, { cp: true }),
      S(60, { width: 8, surface: 'gravel' }),
      L(40, 50, { width: 8, surface: 'gravel' }),
      S(40, { width: 8, dy: -3 }),
      R(70, 36, { cp: true }),
      L(110, 26),
      S(70, { dy: 4 }),
      S(30, { dy: -4 }),
      R(60, 40, { cp: true }),
      L(60, 40, { surface: 'gravel' }),
      S(50, { width: 8, surface: 'gravel' }),
      R(90, 30),
      S(80),
    ],
    branches: [
      { name: 'Mudderstien', from: [14, 0.3], to: [17, 0.75], surface: 'mud', width: 5 },
      { name: 'Skovsporet', from: [10, 0.1], to: [11, 0.7], surface: 'dirt', width: 5, bend: 0.8 },
    ],
  },
  {
    id: 'bjergpasset',
    name: 'Bjergpasset',
    description: 'Snoet asfaltvej op og ned ad bjerget med hårnålesving, store højdeforskelle og en stejl grusgenvej på vej ned.',
    difficulty: 4,
    env: 'mountain',
    surface: 'asphalt',
    shoulder: 'gravel',
    offroad: 'grass',
    width: 11,
    bumps: 1.3,
    scenery: { trees: 6, forest: 0.42, conifer: 0.85, rocks: 3, farms: 0, clear: 4 },
    start: { x: 0, z: 0, y: 0, heading: 0 },
    segments: [
      S(90, { dy: 6 }),
      L(70, 60, { dy: 6, bank: 0.06 }),
      S(80, { dy: 10 }),
      R(170, 18, { dy: 3, bank: 0.12, cp: true }),
      S(100, { dy: 12 }),
      L(170, 18, { dy: 3, bank: 0.12 }),
      S(110, { dy: 10, cp: true }),
      R(80, 50, { bank: 0.08 }),
      S(60, { dy: 2 }),
      S(60, { dy: -6 }),
      L(120, 30, { dy: -6, bank: 0.1, cp: true }),
      S(70, { dy: -9 }),
      R(60, 50, { dy: -4 }),
      L(60, 50, { dy: -4 }),
      S(40, { dy: -5 }),
      R(150, 24, { dy: -4, bank: 0.14 }),
      S(100, { dy: -10, cp: true }),
      L(60, 70, { dy: -4 }),
      S(80),
    ],
    branches: [
      { name: 'Gedestien', from: [11, 0.5], to: [14, 0.5], surface: 'gravel', width: 6, bend: 0.5 },
    ],
  },
  {
    id: 'snedriven',
    name: 'Snedriven',
    description: 'Vinterrally på sne og is mellem snedækkede graner. Genvejen over den frosne sø er hurtig - hvis du kan holde bilen på isen.',
    difficulty: 3,
    env: 'snow',
    surface: 'snow',
    shoulder: 'snow',
    offroad: 'deepsnow',
    width: 11,
    bumps: 0.7,
    scenery: { trees: 10, forest: 0.46, conifer: 0.95, rocks: 0.8, farms: 1, clear: 4 },
    start: { x: 0, z: 0, y: 0, heading: 0 },
    segments: [
      S(100),
      L(80, 65),
      S(60, { dy: -3 }),
      R(120, 45, { bank: 0.08, cp: true }),
      S(70, { surface: 'ice' }),
      L(60, 70, { surface: 'ice' }),
      S(60, { dy: 4 }),
      L(90, 40, { cp: true }),
      S(50, { dy: 3 }),
      S(40, { dy: -3 }),
      R(100, 38, { bank: 0.1 }),
      S(80, { surface: 'ice', cp: true }),
      R(70, 55),
      L(50, 75),
      S(90),
    ],
    branches: [
      { name: 'Den frosne sø', from: [4, 0.15], to: [7, 0.85], surface: 'ice', width: 9 },
      { name: 'Skisporet', from: [0, 0.2], to: [3, 0.1], surface: 'snow', width: 6 },
    ],
  },
  {
    id: 'hoppebakken',
    name: 'Hoppebakken',
    description: 'Ramper og store hop over kløfterne i det røde ørkenland. Hold farten oppe, ellers ryger du i hullet.',
    difficulty: 2,
    env: 'canyon',
    surface: 'dirt',
    shoulder: 'dirt',
    offroad: 'sand',
    width: 12,
    bumps: 1.0,
    scenery: { trees: 1.5, forest: 0.15, conifer: 0, rocks: 4, farms: 0, clear: 4 },
    start: { x: 0, z: 0, y: 0, heading: 0 },
    segments: [
      S(140),
      S(20, { dy: 3, profile: 'linear' }),
      S(18, { gap: true, dy: -1 }),
      S(50, { dy: -2 }),
      L(70, 60, { cp: true }),
      S(90),
      S(22, { dy: 3.5, profile: 'linear' }),
      S(24, { gap: true, dy: -2 }),
      S(60, { dy: -1.5, cp: true }),
      R(110, 45, { bank: 0.08 }),
      S(60, { dy: 4 }),
      S(40, { dy: -4 }),
      S(80),
      S(20, { dy: 3, profile: 'linear', drop: 2 }),
      S(70, { dy: -2, cp: true }),
      L(90, 50),
      S(100),
      S(22, { dy: 3.5, profile: 'linear' }),
      S(26, { gap: true, dy: -2.5 }),
      S(80, { dy: -1 }),
    ],
    branches: [
      { name: 'Ørkensporet', from: [9, 0.05], to: [10, 0.8], surface: 'dirt', width: 7, bend: 0.8 },
    ],
  },
  {
    id: 'kanten',
    name: 'Kanten',
    description: 'Teknisk ekspertbane gennem en grøn dal i eftermiddagssol: smalle passager, skarpe sving og en græsgenvej på bagstrækket.',
    difficulty: 4,
    env: 'valley',
    surface: 'asphalt',
    shoulder: 'gravel',
    offroad: 'grass',
    width: 9,
    bumps: 0.9,
    scenery: { trees: 9, forest: 0.36, conifer: 0.35, rocks: 1, farms: 2, clear: 4 },
    start: { x: 0, z: 0, y: 0, heading: 0 },
    segments: [
      S(90),
      R(90, 24),
      S(40, { width: 8 }),
      L(90, 22),
      S(60),
      L(130, 20, { bank: 0.08, cp: true }),
      S(50, { width: 7.5 }),
      R(45, 40, { width: 7.5 }),
      L(45, 40, { width: 7.5 }),
      S(60, { dy: 4 }),
      R(160, 18, { bank: 0.1, cp: true }),
      S(80, { dy: -4 }),
      L(70, 30),
      R(70, 30),
      S(70, { width: 8, cp: true }),
      R(100, 26),
      S(50),
      L(80, 34),
      S(80),
    ],
    branches: [
      { name: 'Dalstien', from: [15, 0.45], to: [18, 0.8], surface: 'dirt', width: 5 },
    ],
  },
];

export const TRACK_BY_ID = Object.freeze(Object.fromEntries(TRACKS.map((t) => [t.id, t])));

/** Medaljetider sættes efter kalibrering (ms). Bruges til XP og oplåsninger. */
/* Guld = autopilotens tid * 0.99, sølv * 1.08, bronze * 1.22 (afrundet). */
export const MEDALS = {
  'grejs-ring': { gold: 31700, silver: 34600, bronze: 39100 },
  grusgraven: { gold: 35100, silver: 38300, bronze: 43300 },
  skovstien: { gold: 33100, silver: 36100, bronze: 40700 },
  bjergpasset: { gold: 43700, silver: 47600, bronze: 53800 },
  snedriven: { gold: 37900, silver: 41300, bronze: 46700 },
  hoppebakken: { gold: 35200, silver: 38400, bronze: 43400 },
  kanten: { gold: 36000, silver: 39200, bronze: 44300 },
};

export function medalFor(trackId, ms) {
  const m = MEDALS[trackId];
  if (!m || ms == null) return null;
  if (ms <= m.gold) return 'gold';
  if (ms <= m.silver) return 'silver';
  if (ms <= m.bronze) return 'bronze';
  return null;
}
