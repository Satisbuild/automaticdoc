// GrejsSpider – fælles UI: modale dialoger og diskrete beskeder.

import { h } from './dom.js';
import { icon } from './icons.js';

let toastTimer = null;

/** Rolig besked nederst på skærmen. Læses også op for skærmlæsere. */
export function toast(text, { kind = 'info', ms = 3200 } = {}) {
  let el = document.getElementById('toast');
  if (!el) {
    el = h('div.toast', { id: 'toast', role: 'status', 'aria-live': 'polite' });
    document.body.append(el);
  }
  el.textContent = text;
  el.dataset.kind = kind;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

export function hideToast() {
  const el = document.getElementById('toast');
  if (el) el.classList.remove('show');
}

/**
 * Viser en modal dialog. `build(close)` returnerer indholdet.
 * Returnerer et promise, der resolver med værdien givet til close().
 */
export function openDialog({ title, build, className = '', dismissable = true, labelledIcon = null }) {
  return new Promise((resolve) => {
    const dlg = h('dialog.dialog', { class: className, 'aria-labelledby': 'dlg-title' });
    let done = false;
    const close = (value) => {
      if (done) return;
      done = true;
      dlg.classList.add('closing');
      const finish = () => {
        try {
          dlg.close();
        } catch {
          /* allerede lukket */
        }
        dlg.remove();
        resolve(value);
      };
      if (document.documentElement.classList.contains('no-motion')) finish();
      else setTimeout(finish, 140);
    };
    const head = h(
      'div.dialog-head',
      h('h2', { id: 'dlg-title' }, labelledIcon ? h('span', { html: icon(labelledIcon) }) : null, title),
      dismissable ? h('button.icon-btn', { type: 'button', 'aria-label': 'Luk', onclick: () => close(null), html: icon('close') }) : null
    );
    dlg.append(head, h('div.dialog-body', build(close)));
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      if (dismissable) close(null);
    });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg && dismissable) close(null);
    });
    document.body.append(dlg);
    dlg.showModal();
    const first = dlg.querySelector('[data-autofocus]') || dlg.querySelector('.dialog-body button, .dialog-body input');
    if (first) first.focus();
  });
}

/** Ja/nej-bekræftelse. */
export function confirmDialog({ title, text, ok = 'OK', cancel = 'Annullér', danger = false }) {
  return openDialog({
    title,
    build: (close) => [
      h('p.dialog-text', text),
      h(
        'div.dialog-actions',
        h('button.btn.ghost', { type: 'button', onclick: () => close(false) }, cancel),
        h(`button.btn.${danger ? 'danger' : 'primary'}`, { type: 'button', 'data-autofocus': true, onclick: () => close(true) }, ok)
      ),
    ],
  }).then((v) => v === true);
}
