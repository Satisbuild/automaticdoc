// Fælles UI-elementer: beskeder (toasts), bekræftelsesdialog og modal.

import { h, clear, $ } from './dom.js';

export function toast(text, kind = 'info', ms = 3800) {
  const host = $('#toasts');
  if (!host) return;
  const el = h('div', { class: `toast toast--${kind}`, role: kind === 'error' ? 'alert' : 'status' }, text);
  host.append(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

/** Generel modal. `body` er en Node eller statisk HTML vi selv har skrevet. */
export function openModal({ title, body, actions = [], wide = false, onClose }) {
  const dlg = $('#modal');
  // Er en anden modal åben, lukkes den først (og dens onClose kaldes med det samme).
  const prev = dlg.onclose;
  dlg.onclose = null;
  if (dlg.open) {
    dlg.close();
    prev?.();
  }
  clear(dlg);
  dlg.classList.toggle('modal--wide', wide);
  const content = h('div', { class: 'modal-body' });
  if (typeof body === 'string') content.innerHTML = body;
  else if (body) content.append(body);
  const close = () => dlg.close();
  dlg.append(
    h('div', { class: 'modal-head' },
      h('h2', {}, title),
      h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Luk', onclick: close }, '✕')),
    content,
    actions.length ? h('div', { class: 'modal-actions' }, actions.map((a) =>
      h('button', {
        class: `btn ${a.primary ? 'btn-gold' : ''} ${a.danger ? 'btn-danger' : ''}`,
        type: 'button',
        onclick: () => {
          const keep = a.onClick?.() === false;
          if (!keep) close();
        },
      }, a.label))) : null);
  dlg.onclose = () => onClose?.();
  dlg.showModal();
  return { close, el: dlg };
}

export function confirmDialog(title, text, okLabel = 'OK', { danger = false } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    openModal({
      title,
      body: h('p', {}, text),
      actions: [
        { label: 'Annullér', onClick: () => { answered = true; resolve(false); } },
        { label: okLabel, primary: !danger, danger, onClick: () => { answered = true; resolve(true); } },
      ],
      onClose: () => {
        if (!answered) resolve(false);
      },
    });
  });
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback til ældre browsere / usikre sider
    const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } }, text);
    document.body.append(ta);
    ta.select();
    let okCopy = false;
    try {
      okCopy = document.execCommand('copy');
    } catch {
      okCopy = false;
    }
    ta.remove();
    return okCopy;
  }
}

/** Lille rund avatar med emoji på spillerens farve. */
export function avatarEl(player, size = 36) {
  return h('span', {
    class: 'avatar',
    style: { '--av-color': player.color, '--av-size': `${size}px` },
    'aria-hidden': 'true',
  }, player.avatar);
}
