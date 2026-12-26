/* =====================================================================
   GREJSRALLY - ui/hud.js
   HUD under løbet: stor timer, speedometer (km/t), checkpoints,
   ghost-sammenligning, driftindikator, minikort og pauseknap.
   ===================================================================== */
import { h, ui, fmtTime, fmtDelta } from './dom.js';
import { ICON } from './icons.js';
import { trackPath } from './icons.js';

const ARC_LEN = 0.75; // 270° måler

export function createHud(def, { onPause, ghostLabel, minimap = true, showFps = false }) {
  const timer = h('div.timer', '00:00.000');
  const delta = h('div.cp-delta');
  const cpNum = h('b', '0/0');
  const cp = h('div.cp-count', h('span', 'CHECKPOINT'), cpNum);
  const pause = h('button.icon-btn.pause-btn', { title: 'Pause (Esc)', onclick: () => onPause(), html: ICON.pause });

  // Speedometer
  const R = 86, C = 2 * Math.PI * R;
  const speedo = h('div.speedo', {
    html: `<svg viewBox="0 0 210 210">
      <circle cx="105" cy="105" r="${R}" fill="rgba(0,0,0,0.4)" stroke="rgba(255,255,255,0.12)" stroke-width="10"
        stroke-dasharray="${C * ARC_LEN} ${C}" transform="rotate(135 105 105)" stroke-linecap="round"/>
      <circle class="arc" cx="105" cy="105" r="${R}" fill="none" stroke="#ff5a1f" stroke-width="10"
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
  const ghostInfo = ghostLabel ? h('div.ghost-info', { html: `${ICON.ghost.replace('<svg', '<svg style="width:14px;height:14px;vertical-align:-2px"')} Ghost: <b></b>` }) : null;
  if (ghostInfo) ghostInfo.querySelector('b').textContent = ghostLabel;

  // Minikort
  let map = null, carDot = null, ghostDot = null, proj = null;
  if (minimap) {
    const W = 190, H = 190;
    proj = trackPath(def, W, H, 16);
    map = h('div.minimap', {
      html: `<svg viewBox="0 0 ${W} ${H}">
        <path d="${proj.d}" stroke="rgba(255,255,255,0.18)" stroke-width="7" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
        <path d="${proj.d}" stroke="rgba(255,255,255,0.8)" stroke-width="2.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/>
        <circle class="g" r="4" fill="#8fe6ff" opacity="0"/>
        <circle class="c" r="5.5" fill="#ff5a1f" stroke="#fff" stroke-width="2"/>
      </svg>`,
    });
    carDot = map.querySelector('.c');
    ghostDot = map.querySelector('.g');
  }

  const el = h('div.hud', timer, delta, cp, pause, speedo, drift, center, hint, map, ghostInfo, fps);
  ui.appendChild(el);

  let deltaTimer = null, hintTimer = null, lastSpeed = -1, lastTime = '';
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
    setCp(passed, total) { cpNum.textContent = `${passed}/${total}`; },
    showDelta(ms, label) {
      clearTimeout(deltaTimer);
      delta.className = 'cp-delta show ' + (ms == null ? 'neutral' : ms <= 0 ? 'ahead' : 'behind');
      delta.textContent = ms == null ? label : fmtDelta(ms);
      deltaTimer = setTimeout(() => { delta.className = 'cp-delta'; }, 2600);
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
      carDot.setAttribute('cx', proj.px(car.x).toFixed(1));
      carDot.setAttribute('cy', proj.pz(car.z).toFixed(1));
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
