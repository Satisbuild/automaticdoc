/* =====================================================================
   GREJSRALLY - ui/touch.js
   Touch-styring til mobil og tablet:
     venstre side : ◀ / ▶ (styring) - glid fingeren mellem dem
     højre side   : stor GAS, BREMS/BAK og separat DRIFT (håndbremse)
   Multitouch: hver finger hit-testes mod knapperne ved hver bevægelse, så
   man kan holde gas og styre samtidig og glide fra knap til knap.
   Knapperne skriver direkte i input.touchState - ingen forsinkelse.
   ===================================================================== */
import { touchState } from '../input.js';
import { h, ui } from './dom.js';

/** Skal touch-styringen vises? setting: 'auto' | 'on' | 'off'. */
export function wantsTouch(setting = 'auto') {
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  return isTouchDevice();
}

export function isTouchDevice() {
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  return !!(coarse || navigator.maxTouchPoints > 0 && !window.matchMedia('(pointer: fine)').matches);
}

const ARROW = (dir) => `<svg viewBox="0 0 24 24"><path d="${dir < 0 ? 'M15 4 7 12l8 8' : 'M9 4l8 8-8 8'}" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function createTouchControls({ opacity = 0.55 } = {}) {
  const btn = (cls, key, label, html) => {
    const b = h('div.tc-btn.' + cls, { 'data-key': key, html: html || '' });
    if (label) b.appendChild(h('span', label));
    return b;
  };
  const left = btn('tc-left', 'left', null, ARROW(-1));
  const right = btn('tc-right', 'right', null, ARROW(1));
  const gas = btn('tc-gas', 'throttle', 'GAS');
  const brake = btn('tc-brake', 'brake', 'BREMS');
  const drift = btn('tc-drift', 'handbrake', 'DRIFT');
  const el = h('div.touch-controls', { style: { '--tc-alpha': String(opacity) } },
    h('div.tc-pad.tc-steer', left, right), h('div.tc-pad.tc-pedals', drift, brake, gas));
  ui.appendChild(el);
  document.body.classList.add('touch');

  const buttons = [left, right, gas, brake, drift];
  const pointers = new Map(); // pointerId -> {x, y}
  let rects = [];
  const measure = () => {
    rects = buttons.map((b) => {
      const r = b.getBoundingClientRect();
      // lidt ekstra fangeområde omkring hver knap
      return { b, key: b.dataset.key, l: r.left - 10, r: r.right + 10, t: r.top - 14, bo: r.bottom + 14 };
    });
  };
  const recompute = () => {
    const on = new Set();
    for (const p of pointers.values()) {
      // Styrezonen: venstre/højre efter fingerens side af midten (let at glide imellem).
      let hit = null;
      for (const r of rects) if (p.x >= r.l && p.x <= r.r && p.y >= r.t && p.y <= r.bo) { hit = r; break; }
      if (!hit && p.steer) hit = { key: p.x < p.steerMid ? 'left' : 'right' };
      if (hit) on.add(hit.key);
    }
    for (const k of Object.keys(touchState)) touchState[k] = on.has(k);
    for (const r of rects) r.b.classList.toggle('on', on.has(r.key));
  };
  const steerRect = () => el.querySelector('.tc-steer').getBoundingClientRect();
  const onDown = (e) => {
    e.preventDefault();
    if (!rects.length) measure();
    const sr = steerRect();
    const inSteer = e.clientX <= sr.right + 30 && e.clientY >= sr.top - 40;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, steer: inSteer, steerMid: (sr.left + sr.right) / 2 });
    try { el.setPointerCapture(e.pointerId); } catch { /* ignorer */ }
    recompute();
  };
  const onMove = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    e.preventDefault();
    p.x = e.clientX; p.y = e.clientY;
    recompute();
  };
  const onUp = (e) => {
    if (!pointers.delete(e.pointerId)) return;
    recompute();
  };
  el.addEventListener('pointerdown', onDown, { passive: false });
  el.addEventListener('pointermove', onMove, { passive: false });
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('lostpointercapture', onUp);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  const onResize = () => { measure(); };
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  requestAnimationFrame(measure);

  const release = () => {
    pointers.clear();
    recompute();
  };
  return {
    el,
    release,
    setVisible(b) { el.style.display = b ? '' : 'none'; if (!b) release(); },
    destroy() {
      release();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      document.body.classList.remove('touch');
      el.remove();
    },
  };
}

/* ---------- Mobil: drej telefonen / fuld skærm ---------- */

/** Forsøger fuld skærm + landskabslås (kun hvor browseren tillader det; kald fra et tryk). */
export function enterMobileFullscreen() {
  const d = document.documentElement;
  if (document.fullscreenElement || !d.requestFullscreen) return;
  d.requestFullscreen({ navigationUI: 'hide' }).then(() => {
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
  }).catch(() => {});
}

export const isPortrait = () => window.innerHeight > window.innerWidth * 1.05;

/**
 * Viser "Drej telefonen" før løbet, hvis skærmen står på højkant.
 * Resolver, når telefonen er drejet, eller spilleren vælger at fortsætte.
 */
export function rotateHint() {
  if (!isPortrait()) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      window.removeEventListener('resize', check);
      el.remove();
      resolve();
    };
    const check = () => { if (!isPortrait()) done(); };
    const el = h('div.rotate-hint',
      h('div.rotate-phone', { html: '<svg viewBox="0 0 64 64"><rect x="20" y="8" width="24" height="44" rx="4" fill="none" stroke="currentColor" stroke-width="3"/><circle cx="32" cy="46" r="2" fill="currentColor"/></svg>' }),
      h('h2', 'Drej telefonen'),
      h('p', 'GrejsRally spilles bedst på langs. Drej din telefon for at starte løbet.'),
      h('button.btn.ghost', { onclick: () => { enterMobileFullscreen(); done(); } }, 'Fortsæt alligevel'));
    ui.appendChild(el);
    window.addEventListener('resize', check);
  });
}
