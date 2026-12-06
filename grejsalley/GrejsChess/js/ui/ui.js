// Fælles UI: beskeder (toasts), dialoger, bekræftelser og kopiering.

import { h, clear, append } from './dom.js';
import { icon } from './icons.js';

let toastHost = null;
export function toast(text, kind = 'info', ms = 3500) {
  if (!toastHost) {
    toastHost = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    document.body.append(toastHost);
  }
  const el = h('div', { class: `toast toast-${kind}` },
    icon(kind === 'error' ? 'x' : kind === 'success' ? 'check' : 'info', { size: 18 }), h('span', {}, text));
  toastHost.append(el);
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => {
    el.classList.remove('in');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

let current = null;
/**
 * Åbner en dialog. content: node(r) · actions: [{ label, kind, onClick → false for at holde den åben }]
 * Returnerer { close(), el }.
 */
export function openModal({ title, content, actions = [], wide = false, onClose = null, dismissable = true }) {
  if (current) current.close();
  const dlg = h('dialog', { class: `modal ${wide ? 'modal-wide' : ''}`, 'aria-label': title });
  const close = () => {
    if (!dlg.open && !dlg.isConnected) return;
    dlg.close();
    dlg.remove();
    if (current?.el === dlg) current = null;
    onClose?.();
  };
  const head = h('header', { class: 'modal-head' }, h('h2', {}, title),
    dismissable ? h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Luk', onclick: close }, icon('x')) : null);
  const body = h('div', { class: 'modal-body' });
  append(body, [content]);
  const foot = actions.length ? h('footer', { class: 'modal-foot' }, actions.map((a) => h('button', {
    class: `btn ${a.kind ? `btn-${a.kind}` : ''}`, type: 'button', disabled: a.disabled,
    onclick: async () => {
      const keep = await a.onClick?.();
      if (keep !== false) close();
    },
  }, a.icon ? icon(a.icon, { size: 18 }) : null, a.label))) : null;
  dlg.append(head, body, foot || '');
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (dismissable) close();
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg && dismissable) close();
  });
  document.body.append(dlg);
  dlg.showModal();
  current = { el: dlg, close };
  return current;
}

export function confirmDialog(title, text, { ok = 'OK', cancel = 'Annullér', danger = false } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    openModal({
      title,
      content: h('p', {}, text),
      actions: [
        { label: cancel, onClick: () => { answered = true; resolve(false); } },
        { label: ok, kind: danger ? 'danger' : 'primary', onClick: () => { answered = true; resolve(true); } },
      ],
      onClose: () => !answered && resolve(false),
    });
  });
}

/** Spørg om en tekst. multiline giver et tekstfelt. Returnerer teksten eller null. */
export function promptDialog(title, { label = '', value = '', placeholder = '', multiline = false, ok = 'OK', maxlength = 100000, help = null } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    const input = multiline
      ? h('textarea', { class: 'input mono', rows: 8, placeholder, maxlength, value })
      : h('input', { class: 'input', type: 'text', placeholder, maxlength, value });
    const form = h('form', {
      class: 'stack', onsubmit: (e) => {
        e.preventDefault();
        answered = true;
        resolve(input.value);
        current?.close();
      },
    }, label ? h('label', { class: 'field-label' }, label) : null, input, help ? h('p', { class: 'muted small' }, help) : null);
    openModal({
      title,
      content: form,
      actions: [
        { label: 'Annullér', onClick: () => { answered = true; resolve(null); } },
        { label: ok, kind: 'primary', onClick: () => { answered = true; resolve(input.value); } },
      ],
      onClose: () => !answered && resolve(null),
    });
    setTimeout(() => input.focus(), 50);
  });
}

export async function copyText(text, what = 'Teksten') {
  try {
    await navigator.clipboard.writeText(text);
    toast(`${what} er kopieret.`, 'success');
    return true;
  } catch {
    // Fallback for browsere uden clipboard-adgang
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    ta.remove();
    if (ok) toast(`${what} er kopieret.`, 'success');
    else openModal({ title: 'Kopiér manuelt', content: h('textarea', { class: 'input mono', rows: 6, readonly: true, value: text }) });
    return ok;
  }
}

/** Et lille "fanebånd". tabs: [{ id, label }] */
export function tabs(list, active, onChange) {
  const bar = h('div', { class: 'tabs', role: 'tablist' });
  const render = (cur) => {
    clear(bar);
    for (const t of list) {
      bar.append(h('button', {
        class: `tab ${t.id === cur ? 'active' : ''}`, type: 'button', role: 'tab', 'aria-selected': t.id === cur ? 'true' : 'false',
        onclick: () => {
          render(t.id);
          onChange(t.id);
        },
      }, t.icon ? icon(t.icon, { size: 16 }) : null, t.label));
    }
  };
  render(active);
  return bar;
}

export function switchControl({ label, checked, onChange, hint = null }) {
  const input = h('input', { type: 'checkbox', checked, onchange: (e) => onChange(e.target.checked) });
  return h('label', { class: 'switch-row' },
    h('span', { class: 'switch-text' }, h('span', {}, label), hint ? h('small', {}, hint) : null),
    h('span', { class: 'switch' }, input, h('span', { class: 'switch-track', 'aria-hidden': 'true' })));
}

export function emptyState(iconName, title, text, action = null) {
  return h('div', { class: 'empty' }, icon(iconName, { size: 40 }), h('h3', {}, title), h('p', { class: 'muted' }, text), action);
}
