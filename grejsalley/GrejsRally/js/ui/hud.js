/* =====================================================================
   GREJSRALLY - ui/hud.js
   HUD under løbet - gennemsigtige paneler, der fylder så lidt som muligt:
     øverst i midten   : stor timer + personlig rekord + ghost-status
     øverst til højre  : checkpoint x/y, genstart- og pauseknap
     nederst til venstre: minikort (rute, smutveje, checkpoints, bilens retning)
     nederst til højre : speedometer (km/t)
   På touch-skærme flyttes minikort/speedometer, så de ikke ligger under
   kontrolknapperne (se .touch i rally.css).
   ===================================================================== */
import { h, ui, fmtTime, fmtDelta } from './dom.js';
import { ICON } from './icons.js';
import { trackPath } from './icons.js';

const ARC_LEN = 0.75; // 270° måler
const RESTART_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v5h5"/></svg>';

export function createHud(def, { onPause, onRestart, ghostLabel, pbMs = null, minimap = true, showFps = false }) {
  /* ---------- Timer-panel ---------- */
  const timer = h('div.timer', '00:00.000');
  const pbEl = h('span.pb', h('i', 'PB'), pbMs != null ? fmtTime(pbMs) : '--:--.---');
  const ghostEl = ghostLabel ? h('span.ghost', { html: ICON.ghost.replace('<svg', '<svg class="gi"') }) : null;
  const ghostDelta = h('b.gd', '');
  if (ghostEl) ghostEl.append(h('em', ghostLabel), ghostDelta);
  const sub = h('div.sub', pbEl, ghostEl);
  const top = h('div.hud-top.panel', timer, sub);
  const delta = h('div.cp-delta');

  /* ---------- Checkpoints + knapper ---------- */
  const cpNum = h('b', '0');
  const cpTot = h('small', '/0');
  const cp = h('div.cp-count.panel', h('span', 'CHECKPOINT'), h('div', cpNum, cpTot));
  const restartBtn = onRestart ? h('button.icon-btn.hud-btn', { title: 'Genstart (R)', 'aria-label': 'Genstart', onclick: () => onRestart(), html: RESTART_ICON }) : null;
  const pause = h('button.icon-btn.hud-btn', { title: 'Pause (Esc)', 'aria-label': 'Pause', onclick: () => onPause(), html: ICON.pause });
  const topRight = h('div.hud-tr', cp, restartBtn, pause);

  /* ---------- Speedometer ---------- */
  const R = 86, C = 2 * Math.PI * R;
  const speedo = h('div.speedo', {
    html: `<svg viewBox="0 0 210 210">
      <circle cx="105" cy="105" r="98" fill="rgba(10,12,18,0.42)"/>
      <circle cx="105" cy="105" r="${R}" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="9"
        stroke-dasharray="${C * ARC_LEN} ${C}" transform="rotate(135 105 105)" stroke-linecap="round"/>
      <circle class="arc" cx="105" cy="105" r="${R}" fill="none" stroke="#ff5a1f" stroke-width="9"
        stroke-dasharray="0 ${C}" transform="rotate(135 105 105)" stroke-linecap="round" style="filter:drop-shadow(0 0 6px rgba(255,90,31,.6))"/>
    </svg>`,
  });
  const speedNum = h('div.num', '0');
  speedo.append(speedNum, h('div.unit', 'KM/T'));
  const arc = speedo.querySelector('.arc');

  const driftBar = h('i', { style: { width: '0%' } });
  const driftScore = h('small', '');
  const drift = h('div.drift', h('b', 'DRIFT'), h('div.bar', driftBar), driftScore);

  const center = h('div.center-msg');
  const hint = h('div.hint');
  const fps = showFps ? h('div.fps') : null;

  /* ---------- Minikort ---------- */
  let map = null, carMark = null, ghostDot = null, proj = null, cpDots = [];
  if (minimap) {
    const W = 200, H = 200;
    proj = trackPath(def, W, H, 18);
    const { t, px, pz } = proj;
    const P = (x, z) => px(x).toFixed(1) + ' ' + pz(z).toFixed(1);
    let br = '';
    for (const b of t.branches || []) {
      let d = '';
      for (let i = 0; i < b.n; i += 2) d += (d ? 'L' : 'M') + P(b.x[i], b.z[i]);
      d += 'L' + P(b.x[b.n - 1], b.z[b.n - 1]);
      br += `<path d="${d}" stroke="#ffcf3f" stroke-width="2.2" stroke-dasharray="4 3.5" fill="none" stroke-linecap="round" opacity="0.95"/>`;
    }
    const cps = t.checkpoints.slice(0, -1).map((i, k) => `<circle class="cp" data-k="${k}" cx="${px(t.x[i]).toFixed(1)}" cy="${pz(t.z[i]).toFixed(1)}" r="4.2"/>`).join('');
    const si = t.startIndex, fi = t.finishIndex;
    map = h('div.minimap.panel', {
      html: `<svg viewBox="0 0 ${W} ${H}">
        <path d="${proj.d}" stroke="rgba(0,0,0,0.45)" stroke-width="8" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="${proj.d}" stroke="rgba(255,255,255,0.9)" stroke-width="3" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
        ${br}
        <circle cx="${px(t.x[si]).toFixed(1)}" cy="${pz(t.z[si]).toFixed(1)}" r="4" fill="#36d27a" stroke="#111" stroke-width="1.5"/>
        <rect x="${(px(t.x[fi]) - 5).toFixed(1)}" y="${(pz(t.z[fi]) - 5).toFixed(1)}" width="10" height="10" fill="#fff" stroke="#111" stroke-width="2"/>
        ${cps}
        <circle class="g" r="4" fill="#8fe6ff" opacity="0"/>
        <g class="c"><circle r="8" fill="rgba(255,90,31,0.25)"/><path d="M0 -8 L5.5 5.5 L0 3 L-5.5 5.5 Z" fill="#ff5a1f" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></g>
      </svg>`,
    });
    carMark = map.querySelector('.c');
    ghostDot = map.querySelector('.g');
    cpDots = [...map.querySelectorAll('.cp')];
  }

  const el = h('div.hud', top, delta, topRight, speedo, drift, center, hint, map, fps);
  ui.appendChild(el);

  let deltaTimer = null, hintTimer = null, lastSpeed = -1, lastTime = '';
  const setCpDots = (passed) => cpDots.forEach((d, k) => d.setAttribute('class', 'cp ' + (k < passed ? 'done' : k === passed ? 'next' : '')));
  setCpDots(0);
  return {
    el,
    setTime(ms) {
      const s = fmtTime(ms);
      if (s !== lastTime) { timer.textContent = s; lastTime = s; }
    },
    setSpeed(ms) {
      const kmh = Math.round(Math.abs(ms) * 3.6);
      if (kmh === lastSpeed) return;
      lastSpeed = kmh;
      speedNum.textContent = kmh;
      const f = Math.min(1, kmh / 200);
      arc.setAttribute('stroke-dasharray', `${C * ARC_LEN * f} ${C}`);
    },
    setCp(passed, total) {
      cpNum.textContent = passed;
      cpTot.textContent = '/' + total;
      setCpDots(passed);
    },
    showDelta(ms, label) {
      clearTimeout(deltaTimer);
      delta.className = 'cp-delta show ' + (ms == null ? 'neutral' : ms <= 0 ? 'ahead' : 'behind');
      delta.textContent = ms == null ? label : fmtDelta(ms);
      deltaTimer = setTimeout(() => { delta.className = 'cp-delta'; }, 2600);
      if (ms != null && ghostEl) {
        ghostDelta.textContent = fmtDelta(ms);
        ghostDelta.className = 'gd ' + (ms <= 0 ? 'ahead' : 'behind');
      }
    },
    setDrift(active, amount, meters) {
      drift.classList.toggle('show', active);
      if (active) {
        driftBar.style.width = Math.min(100, amount * 100).toFixed(0) + '%';
        driftScore.textContent = meters > 1 ? `${Math.round(meters)} m` : '';
      }
    },
    countdown(text) {
      center.innerHTML = '';
      if (text == null) return;
      center.appendChild(h('div.countdown' + (text === 'GO!' ? '.go' : ''), text));
    },
    flash(text, color) {
      center.innerHTML = '';
      const f = h('div.finish-flash', text);
      if (color) f.style.color = color;
      center.appendChild(f);
    },
    hint(text, ms = 2500) {
      clearTimeout(hintTimer);
      hint.textContent = text;
      hint.classList.add('show');
      hintTimer = setTimeout(() => hint.classList.remove('show'), ms);
    },
    minimap(car, ghost) {
      if (!map) return;
      const deg = (-car.yaw * 180) / Math.PI;
      carMark.setAttribute('transform', `translate(${proj.px(car.x).toFixed(1)} ${proj.pz(car.z).toFixed(1)}) rotate(${deg.toFixed(1)})`);
      if (ghost) {
        ghostDot.setAttribute('opacity', '0.9');
        ghostDot.setAttribute('cx', proj.px(ghost.x).toFixed(1));
        ghostDot.setAttribute('cy', proj.pz(ghost.z).toFixed(1));
      } else ghostDot.setAttribute('opacity', '0');
    },
    fps(n) { if (fps) fps.textContent = n + ' fps'; },
    hide(b) { el.style.display = b ? 'none' : ''; },
    destroy() {
      clearTimeout(deltaTimer);
      clearTimeout(hintTimer);
      el.remove();
    },
  };
}
