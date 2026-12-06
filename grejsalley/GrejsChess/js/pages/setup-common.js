// Fælles opsætningsdele: tidskontrol, farvevalg og startstilling (FEN).

import { h, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { TIME_CONTROLS, parseTimeControl, describeTimeControl } from '../chess/clock.js';
import { parseFEN, START_FEN } from '../chess/chess-core.js';

/** Vælger for tidskontrol. Returnerer { el, get() }. */
export function timePicker(initial = '10+0', { allowNone = true } = {}) {
  let value = initial;
  const wrap = h('div', { class: 'stack' });
  const customBase = h('input', { class: 'input', type: 'number', min: 1, max: 180, value: 20, style: { width: '90px' }, 'aria-label': 'Minutter' });
  const customInc = h('input', { class: 'input', type: 'number', min: 0, max: 60, value: 10, style: { width: '90px' }, 'aria-label': 'Sekunder pr. træk' });
  const custom = h('div', { class: 'row hidden' }, customBase, h('span', { class: 'muted' }, 'min +'), customInc, h('span', { class: 'muted' }, 's pr. træk'));
  const desc = h('p', { class: 'small faint' });
  const render = () => {
    clear(wrap);
    for (const g of TIME_CONTROLS) {
      wrap.append(h('div', {}, h('div', { class: 'field-label' }, g.group), h('div', { class: 'seg' }, g.items.map((tc) => h('button', {
        type: 'button', class: value === tc ? 'on' : '', onclick: () => {
          value = tc;
          render();
        },
      }, tc)))));
    }
    const extra = [h('button', {
      type: 'button', class: value === 'custom' ? 'on' : '', onclick: () => {
        value = 'custom';
        render();
      },
    }, 'Egen')];
    if (allowNone) {
      extra.unshift(h('button', {
        type: 'button', class: value === 'none' ? 'on' : '', onclick: () => {
          value = 'none';
          render();
        },
      }, icon('clock', { size: 14 }), ' Uden ur'));
    }
    wrap.append(h('div', {}, h('div', { class: 'field-label' }, 'Andet'), h('div', { class: 'seg' }, extra)), custom, desc);
    custom.classList.toggle('hidden', value !== 'custom');
    desc.textContent = value === 'custom' ? '' : describeTimeControl(value);
  };
  render();
  return {
    el: wrap,
    get() {
      if (value !== 'custom') return value;
      const tc = `${Math.max(1, Math.min(180, Number(customBase.value) || 10))}+${Math.max(0, Math.min(60, Number(customInc.value) || 0))}`;
      return parseTimeControl(tc) ? tc : '10+0';
    },
  };
}

/** Farvevalg: w | random | b */
export function colorPicker(initial = 'random') {
  let value = initial;
  const seg = h('div', { class: 'seg color-seg' });
  const opts = [['w', 'Hvid', '♔'], ['random', 'Tilfældig', '?'], ['b', 'Sort', '♚']];
  const render = () => {
    clear(seg);
    for (const [v, label, sym] of opts) {
      seg.append(h('button', {
        type: 'button', class: value === v ? 'on' : '', 'aria-pressed': value === v ? 'true' : 'false', onclick: () => {
          value = v;
          render();
        },
      }, h('span', { class: `color-sym ${v}` }, sym), label));
    }
  };
  render();
  return { el: seg, get: () => value, resolve: () => (value === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : value) };
}

/** Startstilling: standard eller egen FEN. */
export function fenPicker() {
  let custom = false;
  const input = h('input', { class: 'input mono', type: 'text', placeholder: 'Indsæt FEN, fx 8/8/8/4k3/8/8/4P3/4K3 w - - 0 1', maxlength: 120 });
  const err = h('p', { class: 'small', style: { color: 'var(--danger)' } });
  const box = h('div', { class: 'stack hidden' }, input, err);
  const toggle = h('label', { class: 'switch-row' }, h('span', { class: 'switch-text' }, h('span', {}, 'Start fra egen stilling (FEN)'), h('small', {}, 'Til træning af en bestemt stilling.')),
    h('span', { class: 'switch' }, h('input', {
      type: 'checkbox', onchange: (e) => {
        custom = e.target.checked;
        box.classList.toggle('hidden', !custom);
      },
    }), h('span', { class: 'switch-track' })));
  return {
    el: h('div', {}, toggle, box),
    /** Returnerer FEN eller kaster en fejl med dansk tekst. */
    get() {
      err.textContent = '';
      if (!custom || !input.value.trim()) return START_FEN;
      try {
        parseFEN(input.value.trim());
        return input.value.trim();
      } catch (e) {
        err.textContent = `Ugyldig FEN: ${e.message}`;
        throw e;
      }
    },
  };
}
