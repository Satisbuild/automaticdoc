// Spillerprofil: navn, avatar og farve. Gemmes kun lokalt i browseren.

import { h } from './shared/dom.js';
import { openModal } from './shared/ui.js';
import { storage } from './storage.js';
import { AVATARS, PROFILE_COLORS, sanitizeProfile } from './shared/player-manager.js';
import { LIMITS } from './config.js';

export function getProfile() {
  return storage.getProfile();
}

export function hasProfile() {
  return !!storage.getProfile().name;
}

/**
 * Åbner profildialogen. Løser med den gemte profil, eller null hvis brugeren lukker.
 * @param {{ title?: string, confirmLabel?: string, intro?: string }} opts
 */
export function editProfile({ title = 'Din spillerprofil', confirmLabel = 'Gem profil', intro = '' } = {}) {
  return new Promise((resolve) => {
    const current = storage.getProfile();
    let avatar = AVATARS.includes(current.avatar) ? current.avatar : AVATARS[0];
    let color = current.color;
    let saved = null;

    const nameInput = h('input', {
      class: 'input', id: 'profileName', type: 'text', maxlength: LIMITS.nameLength,
      autocomplete: 'nickname', placeholder: 'Fx Grejs-Mester', value: current.name,
    });
    const preview = h('span', { class: 'avatar avatar--xl', style: { '--av-color': color } }, avatar);
    const error = h('p', { class: 'field-error', hidden: true });

    const avatarGrid = h('div', { class: 'avatar-grid', role: 'radiogroup', 'aria-label': 'Vælg avatar' },
      AVATARS.map((a) => {
        const b = h('button', { type: 'button', class: `avatar-option${a === avatar ? ' selected' : ''}`, role: 'radio', 'aria-checked': String(a === avatar), 'aria-label': `Avatar ${a}` }, a);
        b.addEventListener('click', () => {
          avatar = a;
          preview.textContent = a;
          avatarGrid.querySelectorAll('.avatar-option').forEach((x) => {
            x.classList.toggle('selected', x === b);
            x.setAttribute('aria-checked', String(x === b));
          });
        });
        return b;
      }));

    const colorRow = h('div', { class: 'color-row', role: 'radiogroup', 'aria-label': 'Vælg farve' },
      PROFILE_COLORS.map((c) => {
        const b = h('button', { type: 'button', class: `color-swatch${c === color ? ' selected' : ''}`, style: { background: c }, role: 'radio', 'aria-checked': String(c === color), 'aria-label': `Farve ${c}` });
        b.addEventListener('click', () => {
          color = c;
          preview.style.setProperty('--av-color', c);
          colorRow.querySelectorAll('.color-swatch').forEach((x) => {
            x.classList.toggle('selected', x === b);
            x.setAttribute('aria-checked', String(x === b));
          });
        });
        return b;
      }));

    const save = () => {
      const name = nameInput.value.trim();
      if (!name) {
        error.textContent = 'Skriv et navn, så de andre kan se hvem du er.';
        error.hidden = false;
        nameInput.focus();
        return false;
      }
      saved = storage.setProfile(sanitizeProfile({ name, avatar, color }));
      return true;
    };

    const form = h('form', {
      class: 'profile-form',
      onsubmit: (e) => {
        e.preventDefault();
        if (save()) modal.close();
      },
    },
    intro ? h('p', { class: 'muted' }, intro) : null,
    h('div', { class: 'profile-top' }, preview, h('div', { class: 'grow' },
      h('label', { class: 'field-label', for: 'profileName' }, 'Spillernavn'), nameInput, error)),
    h('label', { class: 'field-label' }, 'Avatar'), avatarGrid,
    h('label', { class: 'field-label' }, 'Farve'), colorRow,
    h('p', { class: 'muted small' }, 'Navn og avatar gemmes kun i denne browser. Der er ingen konti eller login.'));

    const modal = openModal({
      title,
      body: form,
      actions: [{ label: confirmLabel, primary: true, onClick: () => save() }],
      onClose: () => resolve(saved),
    });
    setTimeout(() => nameInput.focus(), 50);
  });
}
