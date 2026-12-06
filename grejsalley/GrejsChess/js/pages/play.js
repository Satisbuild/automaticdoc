// "Spil": vælg spilform. Lokalt parti for to opsættes direkte her.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast } from '../ui/ui.js';
import { settings } from '../storage.js';
import { GameController } from '../chess/game-session.js';
import { setActive, hasRunningGame, getActive } from '../chess/active.js';
import { timePicker, fenPicker } from './setup-common.js';

export default {
  title: 'Spil',
  render(root, params, { go }) {
    const st = settings.get();
    const running = hasRunningGame() ? getActive() : null;

    const mode = (ic, title, text, href, extra = {}) => h('a', { class: 'card card-link mode-card', href, ...extra },
      h('span', { class: 'card-icon' }, icon(ic, { size: 26 })), h('h3', {}, title), h('p', { class: 'muted small' }, text));

    const tp = timePicker(st.defaultTime === 'none' ? 'none' : st.defaultTime);
    const fp = fenPicker();
    const nameW = h('input', { class: 'input', type: 'text', maxlength: 20, value: 'Hvid', 'aria-label': 'Navn for hvid' });
    const nameB = h('input', { class: 'input', type: 'text', maxlength: 20, value: 'Sort', 'aria-label': 'Navn for sort' });

    const startLocal = () => {
      let fen;
      try {
        fen = fp.get();
      } catch {
        toast('Ret FEN-stillingen først.', 'error');
        return;
      }
      const clean = (v, d) => v.trim().replace(/\s+/g, ' ').slice(0, 20) || d;
      const ctrl = new GameController({
        mode: 'local',
        players: { w: { kind: 'human', name: clean(nameW.value, 'Hvid') }, b: { kind: 'human', name: clean(nameB.value, 'Sort') } },
        timeControl: tp.get(),
        fen,
      });
      setActive(ctrl);
      go('game');
    };

    root.append(
      h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Spil skak'), h('p', {}, 'Vælg modstander og tidskontrol.'))),
      running ? h('div', { class: 'notice', style: { marginBottom: '16px' } }, icon('play'), h('div', { class: 'grow' },
        h('b', {}, 'Du har et parti i gang. '), `${running.ctrl.players.w.name} – ${running.ctrl.players.b.name}, ${running.ctrl.game.ply} halvtræk.`),
      h('a', { class: 'btn btn-primary btn-sm', href: '#/game' }, 'Fortsæt')) : null,
      h('div', { class: 'grid grid-3' },
        mode('bot', 'Spil mod computer', '16 GrejsBots fra helt ny til mester – med tips, kommentarer og fortryd.', '#/bots'),
        mode('users', 'Spil mod en ven', 'Opret en lobby og send et link. Forbindelsen går direkte mellem jeres browsere.', '#/friend'),
        mode('board', 'To på samme enhed', 'Del skærmen og skiftes til at trække. Brættet kan vende automatisk.', '#local', {
          onclick: (e) => {
            e.preventDefault();
            document.getElementById('local-setup').scrollIntoView({ behavior: 'smooth' });
          },
        })),
      h('section', { class: 'section card', id: 'local-setup' },
        h('h2', {}, 'To spillere på samme enhed'),
        h('div', { class: 'grid grid-2', style: { marginTop: '12px' } },
          h('div', { class: 'stack' }, h('div', { class: 'grid grid-2' },
            h('label', { class: 'field' }, h('span', { class: 'field-label' }, '♔ Hvid'), nameW),
            h('label', { class: 'field' }, h('span', { class: 'field-label' }, '♚ Sort'), nameB)),
          fp.el,
          h('p', { class: 'small faint' }, 'Partier for to på samme enhed gemmes i din historik, men påvirker ikke din lokale rating.')),
          h('div', { class: 'stack' }, h('span', { class: 'field-label' }, 'Tidskontrol'), tp.el)),
        h('div', { class: 'row', style: { marginTop: '16px' } }, h('button', { class: 'btn btn-primary btn-lg', type: 'button', onclick: startLocal }, icon('play'), 'Start parti'))),
      h('section', { class: 'section' },
        h('div', { class: 'section-title' }, h('h2', {}, 'Kommer måske senere')),
        h('div', { class: 'grid grid-3' },
          future('wifi', 'Online matchmaking', 'Kræver en server – GrejsChess er bevidst uden server.'),
          future('trophy', 'Globale ranglister', 'Alle ratings i GrejsChess er lokale og gemmes kun hos dig.'),
          future('users', 'Klubber og turneringer', 'Ikke en del af denne version.'))),
    );
    return null;
  },
};

function future(ic, title, text) {
  return h('div', { class: 'card future' }, h('div', { class: 'row between' }, icon(ic), h('span', { class: 'chip' }, 'Fremtidig funktion')),
    h('h3', { style: { marginTop: '8px' } }, title), h('p', { class: 'muted small' }, text));
}
