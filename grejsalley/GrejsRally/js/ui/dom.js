/* =====================================================================
   GREJSRALLY - ui/dom.js
   Små DOM-hjælpere og formattering.
   ===================================================================== */
import { sfx } from '../audio.js';

export const ui = document.getElementById('ui');

/** h('div.cls#id', {attrs}, ...children) */
export function h(sel, attrs, ...children) {
  const m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(sel) || [];
  const el = document.createElement(m[1] || 'div');
  (m[2] || '').replace(/([.#])([\w-]+)/g, (_, t, v) => {
    if (t === '.') el.classList.add(v);
    else el.id = v;
  });
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    children.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className += ' ' + v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k in el && k !== 'list' && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  appendAll(el, children);
  return el;
}

function appendAll(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** Som el.append, men springer null/false over og flader arrays ud. */
export function put(el, ...children) {
  appendAll(el, children);
  return el;
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

/** Knap med klik-lyd. */
export function btn(label, onClick, cls = '') {
  return h('button.btn' + (cls ? '.' + cls.split(' ').join('.') : ''), {
    type: 'button',
    onclick: (e) => { sfx.click(); onClick && onClick(e); },
  }, label);
}

export function toast(msg, kind = '') {
  let box = ui.querySelector('.toasts');
  if (!box) { box = h('div.toasts'); ui.appendChild(box); }
  const t = h('div.toast' + (kind ? '.' + kind : ''), msg);
  box.appendChild(t);
  setTimeout(() => { t.style.transition = 'opacity 0.4s'; t.style.opacity = '0'; }, 3200);
  setTimeout(() => t.remove(), 3700);
}

/** Viser en modal. Returnerer en luk-funktion. */
export function modal(content, { onClose, closable = true } = {}) {
  const back = h('div.modal-back');
  const box = h('div.modal', content);
  back.appendChild(box);
  const close = () => {
    back.remove();
    document.removeEventListener('keydown', esc, true);
    onClose && onClose();
  };
  const esc = (e) => {
    if (e.key === 'Escape' && closable) { e.stopPropagation(); e.preventDefault(); close(); }
  };
  if (closable) back.addEventListener('mousedown', (e) => { if (e.target === back) close(); });
  document.addEventListener('keydown', esc, true);
  ui.appendChild(back);
  const first = box.querySelector('input');
  if (first) setTimeout(() => first.focus(), 50);
  return close;
}

export function fmtTime(ms) {
  if (ms == null || !isFinite(ms)) return '--:--.---';
  const neg = ms < 0;
  ms = Math.abs(Math.round(ms));
  const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000), r = ms % 1000;
  return (neg ? '-' : '') + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(r).padStart(3, '0');
}

export function fmtDelta(ms) {
  if (ms == null) return '';
  const s = (Math.abs(ms) / 1000).toFixed(3);
  return (ms <= 0 ? '-' : '+') + s;
}

export function fmtDate(d) {
  if (!d) return '';
  const x = new Date(d);
  return x.toLocaleDateString('da-DK', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

export function fmtDuration(sec) {
  sec = Math.floor(sec || 0);
  const hh = Math.floor(sec / 3600), mm = Math.floor((sec % 3600) / 60);
  if (hh) return `${hh} t ${mm} min`;
  if (mm) return `${mm} min`;
  return `${sec} s`;
}

export const surfaceName = { asphalt: 'Asfalt', gravel: 'Grus', dirt: 'Jord', snow: 'Sne', ice: 'Is', grass: 'Græs', mud: 'Mudder', sand: 'Sand', deepsnow: 'Dyb sne' };
export const medalName = { gold: 'Guld', silver: 'Sølv', bronze: 'Bronze' };
