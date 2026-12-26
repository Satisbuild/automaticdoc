/* =====================================================================
   GREJSRALLY - core/cars.js
   Bilkatalog og kosmetik. ALT her er udseende.

   Der må aldrig stå fysikværdier (fart, greb, vægt osv.) i dette
   katalog - fysikken ligger udelukkende i physics.js (PHYSICS) og er
   fælles for alle biler. tests/run-tests.js fejler, hvis et felt her
   ligner en ydeevneværdi.
   ===================================================================== */

export const CARS = [
  {
    id: 'starter',
    name: 'Rally Starter',
    description: 'Lille, kantet hatchback med tagboks og mudderflapper. Her starter alle.',
    style: 'hatch',
    colors: { body: '#f2f2f2', accent: '#ff5a1f' },
    unlock: { type: 'free' },
  },
  {
    id: 'gt',
    name: 'Rally GT',
    description: 'Lav coupé med langt motorhjelm og diskret hækvinge.',
    style: 'coupe',
    colors: { body: '#1d6fe0', accent: '#ffffff' },
    unlock: { type: 'level', level: 3 },
  },
  {
    id: 'rs',
    name: 'Rally RS',
    description: 'Firkantet 80er-legende med brede skærme og lygtebar.',
    style: 'boxy',
    colors: { body: '#d81e2c', accent: '#ffd21f' },
    unlock: { type: 'level', level: 5 },
  },
  {
    id: 'sport',
    name: 'Rally Sport',
    description: 'Strømlinet roadster med åbent cockpit og styrtbøjle.',
    style: 'roadster',
    colors: { body: '#14a36b', accent: '#101010' },
    unlock: { type: 'tracks', count: 5 },
  },
  {
    id: 'pro',
    name: 'Rally Pro',
    description: 'Moderne fabriksbil med enorm bagvinge og udstillede skærme.',
    style: 'wrc',
    colors: { body: '#ffffff', accent: '#ff5a1f' },
    unlock: { type: 'finishes', count: 10 },
  },
  {
    id: 'x',
    name: 'Rally X',
    description: 'Futuristisk kile med neonlister. Ser hurtig ud - er præcis lige så hurtig som alle de andre.',
    style: 'wedge',
    colors: { body: '#1a1a22', accent: '#25e8ff' },
    unlock: { type: 'level', level: 10 },
  },
  {
    id: 'monster',
    name: 'Rally Monster',
    description: 'Hævet monstertruck med kæmpehjul. Kun for dem, der har mestret hoppene.',
    style: 'monster',
    colors: { body: '#7b2ff7', accent: '#c6ff1a' },
    unlock: { type: 'medal', track: 'hoppebakken', medal: 'gold' },
  },
];

export const CAR_BY_ID = Object.freeze(Object.fromEntries(CARS.map((c) => [c.id, c])));
export const DEFAULT_CAR = 'starter';

/** Lakfarver. level = krævet niveau. */
export const PAINTS = [
  { id: 'factory', name: 'Fabrik', hex: null, level: 1 },
  { id: 'white', name: 'Hvid', hex: '#f2f2f2', level: 1 },
  { id: 'black', name: 'Sort', hex: '#15151a', level: 1 },
  { id: 'orange', name: 'Grejs-orange', hex: '#ff5a1f', level: 1 },
  { id: 'red', name: 'Rød', hex: '#d81e2c', level: 2 },
  { id: 'blue', name: 'Blå', hex: '#1d6fe0', level: 2 },
  { id: 'green', name: 'Grøn', hex: '#14a36b', level: 3 },
  { id: 'yellow', name: 'Gul', hex: '#ffd21f', level: 4 },
  { id: 'purple', name: 'Lilla', hex: '#7b2ff7', level: 6 },
  { id: 'teal', name: 'Petrol', hex: '#0f8b8d', level: 8 },
  { id: 'pink', name: 'Pink', hex: '#ff3d9a', level: 12 },
  { id: 'gold', name: 'Guld', hex: '#d4a017', level: 15, metal: true },
  { id: 'chrome', name: 'Krom', hex: '#c9ced6', level: 20, metal: true },
];

export const RIMS = [
  { id: 'steel', name: 'Stål', level: 1 },
  { id: 'spoke', name: 'Eger', level: 2 },
  { id: 'turbo', name: 'Turbofan', level: 5 },
  { id: 'gold', name: 'Guldfælge', level: 9 },
];

export const DECALS = [
  { id: 'none', name: 'Ingen', level: 1 },
  { id: 'number', name: 'Startnummer', level: 1 },
  { id: 'stripes', name: 'Racerstriber', level: 2 },
  { id: 'side', name: 'Sidestriber', level: 4 },
  { id: 'checker', name: 'Ternet', level: 7 },
  { id: 'flames', name: 'Flammer', level: 11 },
];

export const AVATARS = [
  { id: 'helmet', name: 'Hjelm', level: 1 },
  { id: 'wheel', name: 'Rat', level: 1 },
  { id: 'flag', name: 'Målflag', level: 1 },
  { id: 'bolt', name: 'Lyn', level: 2 },
  { id: 'tire', name: 'Dæk', level: 3 },
  { id: 'mountain', name: 'Bjerg', level: 4 },
  { id: 'snow', name: 'Snefnug', level: 5 },
  { id: 'flame', name: 'Flamme', level: 6 },
  { id: 'trophy', name: 'Pokal', level: 8 },
  { id: 'star', name: 'Stjerne', level: 10 },
  { id: 'crown', name: 'Krone', level: 15 },
  { id: 'rocket', name: 'Raket', level: 20 },
];

export const DEFAULT_COSMETICS = Object.freeze({ paint: 'factory', accent: 'factory', rim: 'steel', decal: 'number' });

const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
const PAINT_BY_ID = byId(PAINTS), RIM_BY_ID = byId(RIMS), DECAL_BY_ID = byId(DECALS), AVATAR_BY_ID = byId(AVATARS);
export { PAINT_BY_ID, RIM_BY_ID, DECAL_BY_ID, AVATAR_BY_ID };

/** Returnerer et rent kosmetik-objekt; ukendte eller låste værdier erstattes med standard. */
export function sanitizeCosmetics(c, level) {
  const src = c && typeof c === 'object' ? c : {};
  const pick = (val, table, dflt) => (typeof val === 'string' && table[val] && table[val].level <= level ? val : dflt);
  return {
    paint: pick(src.paint, PAINT_BY_ID, DEFAULT_COSMETICS.paint),
    accent: pick(src.accent, PAINT_BY_ID, DEFAULT_COSMETICS.accent),
    rim: pick(src.rim, RIM_BY_ID, DEFAULT_COSMETICS.rim),
    decal: pick(src.decal, DECAL_BY_ID, DEFAULT_COSMETICS.decal),
  };
}
