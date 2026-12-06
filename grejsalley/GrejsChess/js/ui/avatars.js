// Avatarer tegnet som SVG: GrejsBots' ansigter ud fra deres avatar-beskrivelse og
// spillerens profilavatar (en brik på farvet baggrund eller et uploadet billede).

import { h, s } from './dom.js';
import { pieceURL } from '../chess/pieces.js';

export const PROFILE_AVATARS = [
  { id: 'knight', piece: 'n', bg: '#81b64c' },
  { id: 'queen', piece: 'q', bg: '#3b7dd8' },
  { id: 'rook', piece: 'r', bg: '#e0533d' },
  { id: 'bishop', piece: 'b', bg: '#9b5de5' },
  { id: 'king', piece: 'k', bg: '#f0a30a' },
  { id: 'pawn', piece: 'p', bg: '#2a9d8f' },
  { id: 'knight-dark', piece: 'n', bg: '#3b3936', dark: true },
  { id: 'queen-dark', piece: 'q', bg: '#6d597a', dark: true },
];

/** Profilens avatar. size: 'sm' | '' | 'md' | 'lg' */
export function avatarFor(p, size = '') {
  const box = h('span', { class: `avatar ${size}`, 'aria-hidden': 'true' });
  if (p?.avatarImage && /^data:image\/(png|jpeg|webp);base64,/.test(p.avatarImage)) {
    box.append(h('img', { src: p.avatarImage, alt: '' }));
    return box;
  }
  const a = PROFILE_AVATARS.find((x) => x.id === p?.avatar) || PROFILE_AVATARS[0];
  box.style.background = a.bg;
  box.append(h('img', { src: pieceURL('grejs', a.dark ? 'b' : 'w', a.piece), alt: '', style: { padding: '8%' } }));
  return box;
}

/** En lille avatar for en spiller i et parti (menneske, bot eller ven). */
export function playerAvatar(player, size = '', botLookup = null) {
  if (player?.kind === 'bot' && botLookup) {
    const bot = botLookup(player.botId);
    if (bot) return botAvatar(bot, size);
  }
  if (player?.avatarSpec) return avatarFor(player.avatarSpec, size);
  if (player?.kind === 'remote') {
    const box = h('span', { class: `avatar ${size}`, 'aria-hidden': 'true', style: { background: '#3b7dd8' } });
    box.append(h('img', { src: pieceURL('grejs', 'w', 'r'), alt: '', style: { padding: '8%' } }));
    return box;
  }
  return avatarFor(player?.profile || {}, size);
}

// ------------------------------------------------------------------ bot-ansigter

const EYES = {
  round: (c) => [s('circle', { cx: 39, cy: 47, r: 4.2, fill: c }), s('circle', { cx: 61, cy: 47, r: 4.2, fill: c })],
  big: (c) => [s('circle', { cx: 38, cy: 46, r: 8, fill: '#fff' }), s('circle', { cx: 62, cy: 46, r: 8, fill: '#fff' }),
    s('circle', { cx: 39, cy: 47, r: 4, fill: c }), s('circle', { cx: 61, cy: 47, r: 4, fill: c })],
  calm: (c) => [s('path', { d: 'M33 47 Q39 51 45 47', stroke: c, 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' }),
    s('path', { d: 'M55 47 Q61 51 67 47', stroke: c, 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' })],
  wink: (c) => [s('circle', { cx: 39, cy: 47, r: 4.2, fill: c }),
    s('path', { d: 'M55 48 Q61 43 67 48', stroke: c, 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' })],
  angry: (c) => [s('circle', { cx: 39, cy: 49, r: 4, fill: c }), s('circle', { cx: 61, cy: 49, r: 4, fill: c }),
    s('path', { d: 'M32 40 L45 44 M68 40 L55 44', stroke: c, 'stroke-width': 3.2, 'stroke-linecap': 'round' })],
  glasses: (c) => [s('circle', { cx: 39, cy: 47, r: 7.5, fill: 'rgba(255,255,255,.35)', stroke: c, 'stroke-width': 2.6 }),
    s('circle', { cx: 61, cy: 47, r: 7.5, fill: 'rgba(255,255,255,.35)', stroke: c, 'stroke-width': 2.6 }),
    s('path', { d: 'M46.5 47 H53.5', stroke: c, 'stroke-width': 2.6 }),
    s('circle', { cx: 39, cy: 47, r: 2.6, fill: c }), s('circle', { cx: 61, cy: 47, r: 2.6, fill: c })],
  robot: (c, acc) => [s('rect', { x: 31, y: 41, width: 14, height: 11, rx: 2, fill: acc || '#fde74c', stroke: c, 'stroke-width': 2 }),
    s('rect', { x: 55, y: 41, width: 14, height: 11, rx: 2, fill: acc || '#fde74c', stroke: c, 'stroke-width': 2 })],
  spiral: (c) => [s('path', { d: 'M39 47 m-5 0 a5 5 0 1 0 5 -5 a3 3 0 1 0 3 3', stroke: c, 'stroke-width': 2.4, fill: 'none' }),
    s('path', { d: 'M61 47 m-5 0 a5 5 0 1 0 5 -5 a3 3 0 1 0 3 3', stroke: c, 'stroke-width': 2.4, fill: 'none' })],
};

const MOUTHS = {
  smile: (c) => s('path', { d: 'M40 63 Q50 71 60 63', stroke: c, 'stroke-width': 3.2, fill: 'none', 'stroke-linecap': 'round' }),
  grin: (c) => s('path', { d: 'M38 61 Q50 75 62 61 Z', fill: '#fff', stroke: c, 'stroke-width': 2.6, 'stroke-linejoin': 'round' }),
  flat: (c) => s('path', { d: 'M42 65 H58', stroke: c, 'stroke-width': 3.2, 'stroke-linecap': 'round' }),
};

function hair(type, color, acc) {
  const f = color || '#333';
  switch (type) {
    case 'short': return [s('path', { d: 'M27 44 Q26 20 50 19 Q74 20 73 44 Q68 30 50 30 Q32 30 27 44 Z', fill: f })];
    case 'side': return [s('path', { d: 'M27 46 Q24 19 52 18 Q76 20 73 40 Q60 26 36 34 Q30 38 27 46 Z', fill: f })];
    case 'curly': return [0, 1, 2, 3, 4, 5, 6].map((i) => s('circle', { cx: 28 + i * 7.3, cy: 26 + (i % 2) * 4, r: 8, fill: f }));
    case 'wild': return [s('path', { d: 'M24 44 L18 22 L32 28 L34 10 L45 24 L52 6 L58 24 L70 10 L68 28 L82 22 L76 44 Q66 30 50 30 Q34 30 24 44 Z', fill: f })];
    case 'spiky': return [s('path', { d: 'M27 40 L28 18 L36 26 L42 12 L50 24 L58 12 L64 26 L72 18 L73 40 Q62 30 50 30 Q38 30 27 40 Z', fill: f })];
    case 'mohawk': return [s('path', { d: 'M44 30 L42 8 L50 14 L58 8 L56 30 Z', fill: f })];
    case 'bun': return [s('circle', { cx: 50, cy: 14, r: 9, fill: f }), s('path', { d: 'M27 44 Q26 21 50 21 Q74 21 73 44 Q66 30 50 31 Q34 30 27 44 Z', fill: f })];
    case 'helmet': return [s('path', { d: 'M24 46 Q22 16 50 15 Q78 16 76 46 L70 46 Q68 28 50 28 Q32 28 30 46 Z', fill: f }),
      s('rect', { x: 46, y: 12, width: 8, height: 8, rx: 2, fill: acc })];
    case 'cap': return [s('path', { d: 'M26 38 Q26 18 50 18 Q74 18 74 38 Z', fill: f }), s('path', { d: 'M50 36 H84 Q82 41 74 41 H50 Z', fill: f })];
    case 'crown': return [s('path', { d: 'M30 30 L30 12 L40 22 L50 8 L60 22 L70 12 L70 30 Z', fill: f, stroke: '#a07400', 'stroke-width': 1.6 }),
      s('circle', { cx: 50, cy: 22, r: 3, fill: acc === f ? '#e63946' : acc })];
    case 'antenna': return [s('path', { d: 'M50 24 V8', stroke: color || '#333', 'stroke-width': 3 }), s('circle', { cx: 50, cy: 8, r: 5, fill: acc })];
    case 'bald': return [s('path', { d: 'M24 48 Q22 36 28 34 M76 48 Q78 36 72 34', stroke: f, 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round' })];
    default: return [];
  }
}

const cache = new Map();
/** SVG-avatar for en GrejsBot. */
export function botAvatar(bot, size = '') {
  const box = h('span', { class: `avatar ${size}`, 'aria-hidden': 'true' });
  const a = bot.avatar || {};
  const ink = '#1f1f1f';
  const robotFace = a.eyes === 'robot';
  const svg = s('svg', { viewBox: '0 0 100 100' },
    s('rect', { width: 100, height: 100, fill: a.bg || '#555' }),
    s('path', { d: 'M18 100 Q20 78 50 76 Q80 78 82 100 Z', fill: a.accent || '#333' }),
    robotFace
      ? s('rect', { x: 26, y: 24, width: 48, height: 52, rx: 10, fill: a.skin || '#ccc', stroke: ink, 'stroke-width': 2 })
      : s('ellipse', { cx: 50, cy: 50, rx: 24, ry: 27, fill: a.skin || '#f1c27d', stroke: 'rgba(0,0,0,.18)', 'stroke-width': 1.5 }),
    ...hair(a.hair, a.hairColor, a.accent),
    ...(EYES[a.eyes] || EYES.round)(ink, a.accent),
    a.beard ? s('path', { d: 'M30 56 Q32 82 50 84 Q68 82 70 56 Q64 70 50 70 Q36 70 30 56 Z', fill: a.hairColor || '#ccc' }) : null,
    (MOUTHS[a.mouth] || MOUTHS.smile)(ink),
    s('circle', { cx: 33, cy: 58, r: 4, fill: 'rgba(255,100,100,.25)' }),
    s('circle', { cx: 67, cy: 58, r: 4, fill: 'rgba(255,100,100,.25)' }));
  box.append(svg);
  cache.set(bot.id, true);
  return box;
}
