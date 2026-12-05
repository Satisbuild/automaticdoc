// Terning-komponent (HTML/CSS), bruges af Ludo og Backgammon.

import { h, clear, prefersReducedMotion } from './dom.js';

const PIPS = {
  1: [5],
  2: [1, 9],
  3: [1, 5, 9],
  4: [1, 3, 7, 9],
  5: [1, 3, 5, 7, 9],
  6: [1, 3, 4, 6, 7, 9],
};

export function createDie({ size = 64, label = 'Terning' } = {}) {
  const el = h('div', { class: 'die', role: 'img', 'aria-label': label, style: { '--die-size': `${size}px` } });
  setDie(el, null);
  return el;
}

export function setDie(el, value, { used = false } = {}) {
  clear(el);
  el.classList.toggle('die--empty', !value);
  el.classList.toggle('die--used', used);
  el.setAttribute('aria-label', value ? `Terning viser ${value}${used ? ' (brugt)' : ''}` : 'Terning – ikke slået');
  for (let i = 1; i <= 9; i++) {
    el.append(h('span', { class: `pip${value && PIPS[value].includes(i) ? ' on' : ''}` }));
  }
}

/** Kort rulle-animation, derefter vises den rigtige værdi. */
export function rollDie(el, value, opts) {
  if (prefersReducedMotion()) {
    setDie(el, value, opts);
    return;
  }
  el.classList.remove('rolling');
  void el.offsetWidth; // genstart CSS-animation
  el.classList.add('rolling');
  let n = 0;
  const timer = setInterval(() => {
    setDie(el, 1 + Math.floor(Math.random() * 6));
    if (++n >= 6) {
      clearInterval(timer);
      setDie(el, value, opts);
      el.classList.remove('rolling');
    }
  }, 60);
}
