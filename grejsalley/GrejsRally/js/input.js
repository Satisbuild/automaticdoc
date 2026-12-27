/* =====================================================================
   GREJSRALLY - input.js
   Tastatur (med frie keybindings), gamepad og touch-knapper. Giver en input-maske pr.
   tick til simulationen og "handlinger" (genstart, kamera, pause).
   ===================================================================== */
import { IN } from './core/physics.js';

const down = new Set();
const pressedQueue = new Set(); // handlinger trykket siden sidste poll
let bindings = {};
let codeToActions = new Map();
let captureFn = null;
let prevPad = {};

/** Touch-knappernes tilstand (skrives af ui/touch.js). */
export const touchState = { throttle: false, brake: false, left: false, right: false, handbrake: false };

export function setBindings(b) {
  bindings = b;
  codeToActions = new Map();
  for (const [action, codes] of Object.entries(b)) {
    for (const c of codes) {
      if (!codeToActions.has(c)) codeToActions.set(c, []);
      codeToActions.get(c).push(action);
    }
  }
}

/** Næste tastetryk sendes til fn (bruges ved ændring af keybindings). */
export function captureNextKey(fn) { captureFn = fn; }

const isAction = (a) => {
  for (const c of bindings[a] || []) if (down.has(c)) return true;
  return false;
};

window.addEventListener('keydown', (e) => {
  if (captureFn) {
    e.preventDefault();
    const fn = captureFn;
    captureFn = null;
    fn(e.code);
    return;
  }
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  const acts = codeToActions.get(e.code);
  if (acts) {
    e.preventDefault();
    if (!e.repeat) acts.forEach((a) => pressedQueue.add(a));
  }
  down.add(e.code);
});
window.addEventListener('keyup', (e) => { down.delete(e.code); });
window.addEventListener('blur', () => down.clear());

/* Gamepad (standard-mapping): RT gas, LT bremse, venstre stik/D-pad styr,
   A håndbremse, B respawn, Y genstart, X kamera, Start pause. */
function padState() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p || p.mapping !== 'standard') continue;
    const b = (i) => !!(p.buttons[i] && (p.buttons[i].pressed || p.buttons[i].value > 0.4));
    const ax = p.axes[0] || 0;
    return {
      throttle: b(7), brake: b(6), handbrake: b(0) || b(5),
      left: ax < -0.35 || b(14), right: ax > 0.35 || b(15),
      respawn: b(1), restart: b(3), camera: b(2), pause: b(9),
    };
  }
  return null;
}

/** Input-maske til simulationen (kaldes én gang pr. tick). */
export function inputMask() {
  const pad = padState();
  const act = (a) => isAction(a) || (pad && pad[a]) || touchState[a];
  let m = 0;
  if (act('throttle')) m |= IN.THROTTLE;
  if (act('brake')) m |= IN.BRAKE;
  if (act('left')) m |= IN.LEFT;
  if (act('right')) m |= IN.RIGHT;
  if (act('handbrake')) m |= IN.HANDBRAKE;
  if (act('respawn')) m |= IN.RESPAWN;
  return m;
}

/** Handlinger trykket siden sidste kald (restart, camera, pause, respawn). */
export function pollActions() {
  const pad = padState();
  if (pad) {
    for (const a of ['restart', 'camera', 'pause']) {
      if (pad[a] && !prevPad[a]) pressedQueue.add(a);
    }
    prevPad = pad;
  }
  const out = new Set(pressedQueue);
  pressedQueue.clear();
  return out;
}

export function clearInput() {
  down.clear();
  pressedQueue.clear();
}

/** Pæn visning af en tastekode. */
export function keyLabel(code) {
  if (!code) return '-';
  const map = {
    Space: 'Mellemrum', Enter: 'Enter', Escape: 'Esc', Backspace: 'Backspace', ShiftLeft: 'Shift', ShiftRight: 'H. Shift',
    ControlLeft: 'Ctrl', ControlRight: 'H. Ctrl', AltLeft: 'Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Tab: 'Tab',
  };
  if (map[code]) return map[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}
