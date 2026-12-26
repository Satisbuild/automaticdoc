/* =====================================================================
   GREJSRALLY - ui/icons.js
   SVG-ikoner, avatarer og banekort (tegnet ud fra den rigtige geometri).
   ===================================================================== */
import { buildTrack } from '../core/track.js';
import { ENVIRONMENTS } from '../render/environments.js';

const svg = (inner, vb = '0 0 24 24') => `<svg viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const ICON = {
  back: svg('<path d="M15 18l-6-6 6-6"/>'),
  pause: svg('<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'),
  fullscreen: svg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 018 0v4"/>'),
  ghost: svg('<path d="M5 20V10a7 7 0 0114 0v10l-2.3-2-2.4 2-2.3-2-2.3 2-2.4-2z"/><circle cx="9.5" cy="10" r="1"/><circle cx="14.5" cy="10" r="1"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
};

const AV = {
  helmet: '<path d="M4 15a8 8 0 0116 0v2H4z" fill="#ff5a1f" stroke="none"/><path d="M12 9h8v4h-8z" fill="#1d1f26" stroke="none"/><path d="M4 17h16" stroke="#fff"/>',
  wheel: '<circle cx="12" cy="12" r="8.5" stroke="#f4f5f7" stroke-width="2.5"/><circle cx="12" cy="12" r="2.5" fill="#ff5a1f" stroke="none"/><path d="M12 14.5V20M9.8 11 4 9.5M14.2 11l5.8-1.5" stroke="#f4f5f7" stroke-width="2.5"/>',
  flag: '<path d="M5 21V4" stroke="#f4f5f7"/><path d="M5 4h14v10H5z" fill="#f4f5f7" stroke="none"/><path d="M5 4h3.5v2.5H5zM12 4h3.5v2.5H12zM8.5 6.5H12V9H8.5zM15.5 6.5H19V9h-3.5zM5 9h3.5v2.5H5zM12 9h3.5v2.5H12zM8.5 11.5H12V14H8.5zM15.5 11.5H19V14h-3.5z" fill="#111" stroke="none"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z" fill="#ffcf3f" stroke="none"/>',
  tire: '<circle cx="12" cy="12" r="9" fill="#2a2b30" stroke="#111"/><circle cx="12" cy="12" r="4.5" fill="#bfc4cc" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="#555" stroke="none"/>',
  mountain: '<path d="M2 20 9 7l4 6 2-3 7 10z" fill="#7f9bb8" stroke="none"/><path d="M9 7l2 3-2 1-1.5-1.5z" fill="#fff" stroke="none"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 2 3-2M9 20l3-2 3 2" stroke="#bfe6ff"/>',
  flame: '<path d="M12 2c1 4 6 6 6 12a6 6 0 01-12 0c0-3 2-5 3-7 0 2 1 3 2 3 0-3 0-5 1-8z" fill="#ff5a1f" stroke="none"/><path d="M12 13c1 1.5 3 2.5 3 5a3 3 0 01-6 0c0-2 2-3 3-5z" fill="#ffcf3f" stroke="none"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 01-10 0z" fill="#ffcf3f" stroke="none"/><path d="M7 6H4v1a3 3 0 003 3M17 6h3v1a3 3 0 01-3 3" stroke="#ffcf3f"/><path d="M12 14v4M8 21h8" stroke="#ffcf3f" stroke-width="2.5"/>',
  star: '<path d="m12 2 3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z" fill="#ffcf3f" stroke="none"/>',
  crown: '<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" fill="#ffcf3f" stroke="none"/><circle cx="12" cy="14" r="1.6" fill="#d81e2c" stroke="none"/>',
  rocket: '<path d="M12 2c4 3 5 8 3 14H9C7 10 8 5 12 2z" fill="#f4f5f7" stroke="none"/><circle cx="12" cy="9" r="2" fill="#3ea6ff" stroke="none"/><path d="M9 13l-3 4 3 1M15 13l3 4-3 1" fill="#ff5a1f" stroke="none"/><path d="M10.5 18h3l-1.5 4z" fill="#ffcf3f" stroke="none"/>',
};

export function avatarEl(id, size = '') {
  const d = document.createElement('div');
  d.className = 'avatar' + (size ? ' ' + size : '');
  d.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${AV[id] || AV.helmet}</svg>`;
  return d;
}

export const ACH_ICON = {
  first_finish: '🏁', all_tracks: '🗺️', first_gold: '🥇', all_gold: '👑', drift_300: '🌀', air_1500: '🚀', clean_run: '✨',
  speed_180: '⚡', races_10: '🔟', races_50: '🎖️', races_200: '🏆', pb_25: '📈', daily_7: '📅',
};

/* ---------------- Banekort ---------------- */
const builtCache = new Map();
export function trackGeometry(def) {
  if (!builtCache.has(def.id)) builtCache.set(def.id, buildTrack(def));
  return builtCache.get(def.id);
}

/** Projektion af banen til et SVG-viewBox. */
export function trackProjection(def, W, H, pad = 18) {
  const t = trackGeometry(def);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < t.n; i++) {
    minX = Math.min(minX, t.x[i]); maxX = Math.max(maxX, t.x[i]);
    minZ = Math.min(minZ, t.z[i]); maxZ = Math.max(maxZ, t.z[i]);
  }
  const s = Math.min((W - pad * 2) / (maxX - minX || 1), (H - pad * 2) / (maxZ - minZ || 1));
  const ox = (W - (maxX - minX) * s) / 2, oz = (H - (maxZ - minZ) * s) / 2;
  // x spejles, så kortet vises som set ovenfra med venstre/højre som i spillet.
  const px = (x) => W - (ox + (x - minX) * s);
  const pz = (z) => H - (oz + (z - minZ) * s);
  return { t, px, pz, s };
}

export function trackPath(def, W, H, pad) {
  const { t, px, pz, s } = trackProjection(def, W, H, pad);
  let d = '';
  for (let i = 0; i <= t.finishIndex; i += 2) d += (d ? 'L' : 'M') + px(t.x[i]).toFixed(1) + ' ' + pz(t.z[i]).toFixed(1);
  return { d, t, px, pz, s };
}

export function trackThumbSVG(def, W = 300, H = 150, { detail = false } = {}) {
  const env = ENVIRONMENTS[def.env];
  const { d, t, px, pz } = trackPath(def, W, H, 22);
  const id = 'g' + def.id.replace(/[^a-z0-9]/g, '') + W;
  const cps = t.checkpoints.slice(0, -1).map((i) => `<circle cx="${px(t.x[i]).toFixed(1)}" cy="${pz(t.z[i]).toFixed(1)}" r="${detail ? 5 : 3.5}" fill="#ff5a1f" stroke="#111" stroke-width="1.5"/>`).join('');
  const si = t.startIndex, fi = t.finishIndex;
  return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${env.skyTop}"/><stop offset="0.55" stop-color="${env.skyHorizon}"/><stop offset="1" stop-color="${env.ground[0]}"/>
    </linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#${id})"/>
    <rect width="${W}" height="${H}" fill="rgba(5,6,10,0.45)"/>
    <path d="${d}" stroke="rgba(0,0,0,0.55)" stroke-width="${detail ? 12 : 9}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="${d}" stroke="#f4f5f7" stroke-width="${detail ? 5 : 3.5}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
    ${cps}
    <circle cx="${px(t.x[si]).toFixed(1)}" cy="${pz(t.z[si]).toFixed(1)}" r="${detail ? 7 : 5}" fill="#36d27a" stroke="#111" stroke-width="2"/>
    <rect x="${(px(t.x[fi]) - (detail ? 7 : 5)).toFixed(1)}" y="${(pz(t.z[fi]) - (detail ? 7 : 5)).toFixed(1)}" width="${detail ? 14 : 10}" height="${detail ? 14 : 10}" fill="#fff" stroke="#111" stroke-width="2"/>
  </svg>`;
}
