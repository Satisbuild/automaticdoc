// GrejsHvemErHvem – originalt figursæt ("Grejs-pakken").
// Figurerne tegnes som SVG ud fra deres kendetegn, så stilen er helt ensartet.
// Dette modul har ingen DOM-afhængighed, undtagen tegnefunktionen, der får `s` ind.

// [navn, hår, langt hår, briller, fuldskæg, overskæg, hat, øreringe, øjne, hudtone]
const RAW = [
  ['Anders', 'brun', 0, 1, 0, 0, 0, 0, 'brune', 1],
  ['Bente', 'blond', 1, 0, 0, 0, 0, 1, 'blå', 0],
  ['Carl', 'sort', 0, 0, 1, 0, 0, 0, 'brune', 3],
  ['Dorthe', 'rød', 1, 1, 0, 0, 0, 1, 'grønne', 0],
  ['Erik', 'skaldet', 0, 0, 1, 0, 0, 0, 'blå', 1],
  ['Frida', 'sort', 1, 0, 0, 0, 1, 0, 'brune', 4],
  ['Gustav', 'grå', 0, 1, 0, 1, 0, 0, 'blå', 1],
  ['Hanne', 'brun', 1, 0, 0, 0, 0, 1, 'grønne', 2],
  ['Ib', 'blond', 0, 0, 0, 0, 1, 0, 'blå', 0],
  ['Jette', 'grå', 1, 1, 0, 0, 0, 0, 'brune', 1],
  ['Kasper', 'rød', 0, 0, 1, 0, 0, 0, 'grønne', 0],
  ['Lone', 'sort', 0, 0, 0, 0, 0, 1, 'brune', 3],
  ['Mads', 'brun', 0, 0, 0, 1, 1, 0, 'brune', 2],
  ['Nanna', 'blond', 1, 1, 0, 0, 0, 0, 'grønne', 1],
  ['Ole', 'skaldet', 0, 1, 0, 1, 0, 0, 'brune', 2],
  ['Pia', 'rød', 0, 0, 0, 0, 1, 1, 'blå', 1],
  ['Rasmus', 'sort', 0, 1, 0, 0, 0, 0, 'blå', 4],
  ['Sofie', 'brun', 1, 0, 0, 0, 0, 0, 'blå', 0],
  ['Thor', 'blond', 0, 0, 1, 0, 0, 0, 'grønne', 1],
  ['Ulla', 'grå', 0, 0, 0, 0, 1, 1, 'blå', 0],
  ['Viggo', 'brun', 0, 0, 0, 1, 0, 0, 'grønne', 3],
  ['Yrsa', 'sort', 1, 1, 0, 0, 0, 1, 'grønne', 2],
  ['Åge', 'skaldet', 0, 0, 1, 0, 0, 0, 'blå', 0],
  ['Zenia', 'rød', 1, 0, 0, 0, 0, 0, 'brune', 4],
];

export const CHARACTERS = RAW.map(([name, hair, long, glasses, beard, mustache, hat, earrings, eyes, skin], i) => ({
  id: i,
  name,
  hair,
  long: !!long,
  glasses: !!glasses,
  beard: !!beard,
  mustache: !!mustache,
  hat: !!hat,
  earrings: !!earrings,
  eyes,
  skin,
}));

/** Spørgsmål der kan besvares automatisk (og dermed altid ærligt) ud fra kendetegn. */
export const QUESTIONS = [
  { id: 'glasses', text: 'Har personen briller?', test: (c) => c.glasses },
  { id: 'beard', text: 'Har personen fuldskæg?', test: (c) => c.beard },
  // Et fuldskæg har altid overskæg med – så det tæller også.
  { id: 'mustache', text: 'Har personen overskæg?', test: (c) => c.mustache || c.beard },
  { id: 'hat', text: 'Har personen hat?', test: (c) => c.hat },
  { id: 'earrings', text: 'Har personen øreringe?', test: (c) => c.earrings },
  { id: 'bald', text: 'Er personen skaldet?', test: (c) => c.hair === 'skaldet' },
  { id: 'long', text: 'Har personen langt hår?', test: (c) => c.long },
  { id: 'hair_sort', text: 'Har personen sort hår?', test: (c) => c.hair === 'sort' },
  { id: 'hair_brun', text: 'Har personen brunt hår?', test: (c) => c.hair === 'brun' },
  { id: 'hair_blond', text: 'Har personen lyst hår?', test: (c) => c.hair === 'blond' },
  { id: 'hair_rød', text: 'Har personen rødt hår?', test: (c) => c.hair === 'rød' },
  { id: 'hair_grå', text: 'Har personen gråt hår?', test: (c) => c.hair === 'grå' },
  { id: 'eyes_blå', text: 'Har personen blå øjne?', test: (c) => c.eyes === 'blå' },
  { id: 'eyes_brune', text: 'Har personen brune øjne?', test: (c) => c.eyes === 'brune' },
  { id: 'eyes_grønne', text: 'Har personen grønne øjne?', test: (c) => c.eyes === 'grønne' },
];

const SKIN = ['#f6d7c3', '#eebf9c', '#d39a72', '#a8704b', '#7b4c30'];
const HAIR = { sort: '#2a2421', brun: '#6e4326', blond: '#e2bd68', 'rød': '#c4522a', 'grå': '#b8b8b8', skaldet: '#6e4326' };
const EYES = { 'blå': '#3d7fd3', brune: '#6b3e1f', 'grønne': '#3a9a5c' };
const BG = ['#244b43', '#2c3f5a', '#4a3552', '#54452a', '#2f4a2d', '#4f2f2f'];
const SHIRT = ['#2fbf9b', '#e5b84b', '#e5484d', '#3e7bfa', '#a26bfa', '#f08a3c', '#e054a6', '#4cc3e8'];
const HATS = ['#2d3436', '#8c2f39', '#2e5e4e', '#3b4a8c', '#7a5a2f'];

/** Tegner en figur som SVG. `s` er SVG-hjælperen fra shared/dom.js. */
export function drawCharacter(s, c) {
  const skin = SKIN[c.skin];
  const hair = HAIR[c.hair];
  const dark = 'rgba(30,20,15,.85)';
  const g = [];

  g.push(s('rect', { x: 0, y: 0, width: 100, height: 110, fill: BG[c.id % BG.length] }));
  g.push(s('circle', { cx: 50, cy: 46, r: 40, fill: 'rgba(255,255,255,.06)' }));

  // Langt hår bag hovedet
  if (c.long && c.hair !== 'skaldet') {
    g.push(s('path', { d: 'M24 50 Q22 20 50 18 Q78 20 76 50 L80 92 Q50 100 20 92 Z', fill: hair }));
  }
  // Skuldre / trøje
  g.push(s('path', { d: 'M14 110 Q16 84 40 80 L60 80 Q84 84 86 110 Z', fill: SHIRT[(c.id * 3) % SHIRT.length] }));
  g.push(s('path', { d: 'M42 80 L50 90 L58 80 Z', fill: 'rgba(255,255,255,.35)' }));
  // Hals
  g.push(s('rect', { x: 43, y: 68, width: 14, height: 14, rx: 4, fill: skin }));
  // Ører
  g.push(s('ellipse', { cx: 27.5, cy: 50, rx: 4.5, ry: 6.5, fill: skin }));
  g.push(s('ellipse', { cx: 72.5, cy: 50, rx: 4.5, ry: 6.5, fill: skin }));
  if (c.earrings) {
    g.push(s('circle', { cx: 27, cy: 58.5, r: 2.4, fill: '#f2c94c', stroke: '#a77f12', 'stroke-width': 0.6 }));
    g.push(s('circle', { cx: 73, cy: 58.5, r: 2.4, fill: '#f2c94c', stroke: '#a77f12', 'stroke-width': 0.6 }));
  }
  // Hoved
  g.push(s('ellipse', { cx: 50, cy: 48, rx: 22, ry: 25, fill: skin }));

  // Hår foran
  if (c.hair === 'skaldet') {
    g.push(s('path', { d: 'M28.5 46 Q28 38 31 35 L31 50 Z M71.5 46 Q72 38 69 35 L69 50 Z', fill: '#8d7a6a', opacity: 0.8 }));
    g.push(s('ellipse', { cx: 43, cy: 30, rx: 6, ry: 2.4, fill: 'rgba(255,255,255,.35)' }));
  } else if (c.long) {
    g.push(s('path', { d: 'M27 46 Q26 22 50 21 Q74 22 73 46 Q66 32 52 30 Q40 34 27 46 Z', fill: hair }));
  } else {
    g.push(s('path', { d: 'M27.5 44 Q26 21 50 20 Q74 21 72.5 44 Q70 33 62 31 Q50 36 38 31 Q30 33 27.5 44 Z', fill: hair }));
  }

  // Øjenbryn
  const brow = c.hair === 'skaldet' ? '#6b5a4c' : hair === HAIR.blond ? '#b8913e' : hair;
  g.push(s('path', { d: 'M36 41 Q41 38 46 41', stroke: brow, 'stroke-width': 2.2, fill: 'none', 'stroke-linecap': 'round' }));
  g.push(s('path', { d: 'M54 41 Q59 38 64 41', stroke: brow, 'stroke-width': 2.2, fill: 'none', 'stroke-linecap': 'round' }));
  // Øjne
  for (const x of [41, 59]) {
    g.push(s('ellipse', { cx: x, cy: 47, rx: 4.2, ry: 3.4, fill: '#fff' }));
    g.push(s('circle', { cx: x, cy: 47.3, r: 2.4, fill: EYES[c.eyes] }));
    g.push(s('circle', { cx: x, cy: 47.3, r: 1.1, fill: '#111' }));
    g.push(s('circle', { cx: x + 0.8, cy: 46.4, r: 0.6, fill: '#fff' }));
  }
  // Næse
  g.push(s('path', { d: 'M50 49 Q47.5 56 49 57.5 Q50.5 58.3 52 57.5', stroke: 'rgba(90,50,30,.55)', 'stroke-width': 1.3, fill: 'none', 'stroke-linecap': 'round' }));
  // Briller
  if (c.glasses) {
    g.push(s('rect', { x: 34.5, y: 42.3, width: 13, height: 10, rx: 3.5, fill: 'rgba(200,230,255,.18)', stroke: dark, 'stroke-width': 1.6 }));
    g.push(s('rect', { x: 52.5, y: 42.3, width: 13, height: 10, rx: 3.5, fill: 'rgba(200,230,255,.18)', stroke: dark, 'stroke-width': 1.6 }));
    g.push(s('path', { d: 'M47.5 46 Q50 44.5 52.5 46', stroke: dark, 'stroke-width': 1.4, fill: 'none' }));
  }
  // Skæg
  const beardColor = c.hair === 'skaldet' ? '#6e4326' : hair;
  if (c.beard) {
    g.push(s('path', { d: 'M28.5 50 Q30 74 50 76 Q70 74 71.5 50 Q68 62 60 63 Q50 60 40 63 Q32 62 28.5 50 Z', fill: beardColor }));
  }
  // Mund
  g.push(s('path', { d: 'M43.5 63 Q50 67.5 56.5 63', stroke: '#8a3b32', 'stroke-width': 1.8, fill: 'none', 'stroke-linecap': 'round' }));
  // Overskæg
  if (c.mustache || c.beard) {
    g.push(s('path', { d: 'M41 61 Q45 57.2 50 59.2 Q55 57.2 59 61 Q55 60.5 50 61.4 Q45 60.5 41 61 Z', fill: beardColor }));
  }
  // Hat
  if (c.hat) {
    const hc = HATS[c.id % HATS.length];
    g.push(s('path', { d: 'M24 33 Q50 27 76 33 Q78 37 76 38 Q50 32 24 38 Q22 37 24 33 Z', fill: hc }));
    g.push(s('path', { d: 'M31 33 Q32 12 50 11 Q68 12 69 33 Q50 28 31 33 Z', fill: hc }));
    g.push(s('path', { d: 'M31.5 29 Q50 24.5 68.5 29 L68.8 32 Q50 27.5 31.2 32 Z', fill: '#f2c94c', opacity: 0.9 }));
  }
  return g;
}
