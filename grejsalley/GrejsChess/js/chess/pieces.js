// GrejsChess' egne brikker – tegnet til GrejsChess (ikke kopieret fra andre sites).
// Samme silhuetter i fire udtryk: Grejs (skygget), Klassisk (diagramstil), Træ og Bogstaver.
// Brikkerne bruges som data-URL'er i CSS (--p-wK osv.), så de er hurtige at tegne.

const BASE = 'M21 93 Q21 86 27 85 H73 Q79 86 79 93 Z M27 85 Q27 80 32 79 H68 Q73 80 73 85 Z';
const SHAPES = {
  p: [BASE, 'M35 79 Q38 64 44 55 H56 Q62 64 65 79 Z', 'M37 55 Q37 50 50 50 Q63 50 63 55 Q63 58 50 58 Q37 58 37 55 Z', 'M50 25 A13.5 13.5 0 1 1 49.9 25 Z'],
  r: [BASE, 'M33 79 L36 44 H64 L67 79 Z', 'M31 45 Q31 40 50 40 Q69 40 69 45 Q69 48 50 48 Q31 48 31 45 Z',
    'M29 41 V18 H38 V25 H45 V18 H55 V25 H62 V18 H71 V41 Z'],
  n: [BASE, 'M30 79 C29 66 36 58 45 51 C39 52 31 56 26 52 C20 47 23 40 30 35 C36 30 40 23 46 18 L45 9 L54 16 C67 17 75 31 74 48 C73 62 69 70 70 79 Z'],
  b: [BASE, 'M35 79 Q42 64 44 55 H56 Q58 64 65 79 Z', 'M36 55 Q36 50 50 50 Q64 50 64 55 Q64 58 50 58 Q36 58 36 55 Z',
    'M50 16 C36 26 34 41 41 51 H59 C66 41 64 26 50 16 Z', 'M50 6 A4.8 4.8 0 1 1 49.9 6 Z'],
  q: [BASE, 'M34 79 Q44 61 42 47 H58 Q56 61 66 79 Z', 'M35 47 Q35 42 50 42 Q65 42 65 47 Q65 50 50 50 Q35 50 35 47 Z',
    'M37 43 L27 20 L40 31 L42 14 L50 28 L58 14 L60 31 L73 20 L63 43 Z',
    'M27 16 A3.8 3.8 0 1 1 26.9 16 Z', 'M42 10 A3.8 3.8 0 1 1 41.9 10 Z', 'M58 10 A3.8 3.8 0 1 1 57.9 10 Z', 'M73 16 A3.8 3.8 0 1 1 72.9 16 Z'],
  k: [BASE, 'M34 79 Q44 61 42 47 H58 Q56 61 66 79 Z', 'M35 47 Q35 42 50 42 Q65 42 65 47 Q65 50 50 50 Q35 50 35 47 Z',
    'M36 43 C30 32 36 24 50 24 C64 24 70 32 64 43 Z', 'M47.5 25 V18 H42 V13 H47.5 V6 H52.5 V13 H58 V18 H52.5 V25 Z'],
};
const DETAILS = {
  n: ['M44 29.5 A2.8 2.8 0 1 1 43.9 29.5', 'M54 19 C63 26 67 36 67 48', 'M31 45 L36 43'],
  b: ['M55 26 L47 38'],
  k: ['M38 36 H62'],
  q: ['M39 38 H61'],
  r: ['M32 32 H68'],
};

const PALETTES = {
  grejs: {
    w: { stops: [['0', '#d9d9d9'], ['0.35', '#ffffff'], ['0.7', '#f1f1f1'], ['1', '#c9c9c9']], stroke: '#3b3b3b', detail: '#3b3b3b', shine: 'rgba(255,255,255,.9)' },
    b: { stops: [['0', '#1c1c1c'], ['0.35', '#5b5b5b'], ['0.65', '#3a3a3a'], ['1', '#141414']], stroke: '#0c0c0c', detail: '#d9d9d9', shine: 'rgba(255,255,255,.25)' },
  },
  klassisk: {
    w: { stops: [['0', '#ffffff'], ['1', '#ffffff']], stroke: '#000000', detail: '#000000', shine: null, width: 3.6 },
    b: { stops: [['0', '#000000'], ['1', '#000000']], stroke: '#000000', detail: '#ffffff', shine: null, width: 3.6 },
  },
  trae: {
    w: { stops: [['0', '#c9a565'], ['0.32', '#fff3d4'], ['0.62', '#f1dca9'], ['1', '#b99350']], stroke: '#7a5a28', detail: '#5a3f19', shine: 'rgba(255,255,255,.7)' },
    b: { stops: [['0', '#1c0e06'], ['0.32', '#6e3f22'], ['0.6', '#45250f'], ['1', '#160a04']], stroke: '#120804', detail: '#e9c58c', shine: 'rgba(255,210,160,.25)' },
  },
};

export const PIECE_SETS = [
  { id: 'grejs', name: 'Grejs' },
  { id: 'klassisk', name: 'Klassisk' },
  { id: 'trae', name: 'Træ' },
  { id: 'bogstaver', name: 'Bogstaver' },
];

function svgFor(set, color, type) {
  if (set === 'bogstaver') {
    const dk = { k: 'K', q: 'D', r: 'T', b: 'L', n: 'S', p: 'B' }[type];
    const fill = color === 'w' ? '#ffffff' : '#262626';
    const ink = color === 'w' ? '#262626' : '#ffffff';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="52" r="38" fill="${fill}" stroke="${ink}" stroke-width="4"/><text x="50" y="66" font-family="Arial,Helvetica,sans-serif" font-size="42" font-weight="700" text-anchor="middle" fill="${ink}">${dk}</text></svg>`;
  }
  const pal = (PALETTES[set] || PALETTES.grejs)[color];
  const id = `g${color}${type}`;
  const stops = pal.stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('');
  const body = `<path d="${SHAPES[type].join(' ')}" fill="url(#${id})" stroke="${pal.stroke}" stroke-width="${pal.width || 2.6}" stroke-linejoin="round"/>`;
  const details = (DETAILS[type] || []).map((d) => `<path d="${d}" fill="${d.includes('A') ? pal.detail : 'none'}" stroke="${pal.detail}" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>`).join('');
  const shine = pal.shine ? `<path d="M40 84 Q41 66 46 57" fill="none" stroke="${pal.shine}" stroke-width="2.6" stroke-linecap="round"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="${id}" x1="0" x2="1" y1="0" y2="0">${stops}</linearGradient></defs>${body}${details}${shine}</svg>`;
}

const cache = new Map();
/** data-URL til en brik (fx piece('grejs', 'w', 'n')). */
export function pieceURL(set, color, type) {
  const key = `${set}${color}${type}`;
  if (!cache.has(key)) cache.set(key, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgFor(set, color, type))}`);
  return cache.get(key);
}

/** Sætter CSS-variablerne --p-wK … --p-bP på et element. */
export function applyPieceSet(el, set) {
  for (const c of ['w', 'b']) {
    for (const t of ['k', 'q', 'r', 'b', 'n', 'p']) el.style.setProperty(`--p-${c}${t.toUpperCase()}`, `url("${pieceURL(set, c, t)}")`);
  }
}

/** Et lille <img> af en brik (til slåede brikker, forvandlingsvalg osv.). FEN-tegn eller farve+type. */
export function pieceImg(fenChar, set, cls = 'piece-img') {
  const color = fenChar === fenChar.toUpperCase() ? 'w' : 'b';
  const img = document.createElement('img');
  img.src = pieceURL(set, color, fenChar.toLowerCase());
  img.alt = '';
  img.className = cls;
  img.draggable = false;
  return img;
}

export const BOARD_THEMES = [
  { id: 'green', name: 'Grøn', light: '#ebecd0', dark: '#739552' },
  { id: 'brown', name: 'Brun', light: '#f0d9b5', dark: '#b58863' },
  { id: 'blue', name: 'Blå', light: '#dee3e6', dark: '#8ca2ad' },
  { id: 'gray', name: 'Grå', light: '#e3e3e3', dark: '#9a9a9a' },
  { id: 'purple', name: 'Lilla', light: '#ece4f4', dark: '#8a6fb3' },
  { id: 'wood', name: 'Træ', light: '#f2ddb3', dark: '#a8592f' },
  { id: 'ice', name: 'Is', light: '#e9f3f7', dark: '#7fa9c4' },
];
export const boardTheme = (id) => BOARD_THEMES.find((t) => t.id === id) || BOARD_THEMES[0];
