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
     cp        true = checkpoint i slutningen af segmentet

   medals: tider i ms. Kalibreret med autopiloten (se tests/run-tests.js).
   ===================================================================== */

const S = (len, o = {}) => ({ type: 'straight', len, ...o });
const L = (angle, radius, o = {}) => ({ type: 'turn', angle, radius, ...o });
const R = (angle, radius, o = {}) => ({ type: 'turn', angle: -angle, radius, ...o });

export const TRACKS = [
  {
    id: 'grejs-ring',
    name: 'Grejs Ring',
    description: 'Bred asfaltbane gennem grønne marker. Perfekt til at lære bilen og de første drifts at kende.',
    difficulty: 1,
    env: 'meadow',
    surface: 'asphalt',
    width: 14,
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
      S(120),
      L(80, 55, { cp: true }),
      S(60),
      R(60, 70),
      S(90),
    ],
  },
  {
    id: 'grusgraven',
    name: 'Grusgraven',
    description: 'Løst grus i den gamle grusgrav. Bilen glider meget - brug håndbremsen og drift gennem de lange sving.',
    difficulty: 2,
    env: 'quarry',
    surface: 'gravel',
    width: 13,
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
  },
  {
    id: 'skovstien',
    name: 'Skovstien',
    description: 'Smal jordvej mellem høje graner. Mange S-sving og smalle passager kræver præcis styring.',
    difficulty: 3,
    env: 'forest',
    surface: 'dirt',
    width: 10,
    start: { x: 0, z: 0, y: 0, heading: 0 },
    segments: [
      S(70),
      L(50, 45),
      R(80, 32),
      L(80, 32),
      S(40, { dy: 3 }),
      R(100, 28, { cp: true }),
      S(60, { width: 8 }),
      L(40, 50, { width: 8 }),
      S(40, { width: 8, dy: -3 }),
      R(70, 36, { cp: true }),
      L(110, 26),
      S(70, { dy: 4 }),
      S(30, { dy: -4 }),
      R(60, 40, { cp: true }),
      L(60, 40),
      S(50, { width: 8 }),
      R(90, 30),
      S(80),
    ],
  },
  {
    id: 'bjergpasset',
    name: 'Bjergpasset',
    description: 'Asfaltvej op og ned ad bjerget med hårnålesving, store højdeforskelle og banking.',
    difficulty: 4,
    env: 'mountain',
    surface: 'asphalt',
    width: 12,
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
      S(140, { dy: -18 }),
      R(150, 24, { dy: -4, bank: 0.14 }),
      S(100, { dy: -10, cp: true }),
      L(60, 70, { dy: -4 }),
      S(80),
    ],
  },
  {
    id: 'snedriven',
    name: 'Snedriven',
    description: 'Vinterrally på sne og is. Meget lidt greb - bremse tidligt og lade bilen glide.',
    difficulty: 3,
    env: 'snow',
    surface: 'snow',
    width: 13,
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
  },
  {
    id: 'hoppebakken',
    name: 'Hoppebakken',
    description: 'Ramper og store hop over kløften. Hold farten oppe, ellers ryger du i hullet.',
    difficulty: 2,
    env: 'canyon',
    surface: 'dirt',
    width: 14,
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
  },
  {
    id: 'kanten',
    name: 'Kanten',
    description: 'Ekspertbane i solnedgang: smalle passager, skarpe sving og ingen plads til fejl.',
    difficulty: 4,
    env: 'dusk',
    surface: 'asphalt',
    width: 10,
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
  },
];

export const TRACK_BY_ID = Object.freeze(Object.fromEntries(TRACKS.map((t) => [t.id, t])));

/** Medaljetider sættes efter kalibrering (ms). Bruges til XP og oplåsninger. */
/* Guld = autopilotens tid * 0.99, sølv * 1.08, bronze * 1.22 (afrundet). */
export const MEDALS = {
  'grejs-ring': { gold: 31600, silver: 34500, bronze: 39000 },
  grusgraven: { gold: 34200, silver: 37300, bronze: 42200 },
  skovstien: { gold: 31500, silver: 34400, bronze: 38900 },
  bjergpasset: { gold: 41700, silver: 45500, bronze: 51300 },
  snedriven: { gold: 36600, silver: 40000, bronze: 45200 },
  hoppebakken: { gold: 32000, silver: 35000, bronze: 39500 },
  kanten: { gold: 35900, silver: 39100, bronze: 44200 },
};

export function medalFor(trackId, ms) {
  const m = MEDALS[trackId];
  if (!m || ms == null) return null;
  if (ms <= m.gold) return 'gold';
  if (ms <= m.silver) return 'silver';
  if (ms <= m.bronze) return 'bronze';
  return null;
}
