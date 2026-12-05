// Forsiden: spilkort, statistik og "gendan spil"-banner.

import { h, clear } from '../shared/dom.js';
import { GAMES, gameById } from '../games/registry.js';
import { storage } from '../storage.js';

export function renderGameGrid(container, { onPlay }) {
  clear(container);
  const last = storage.getSettings().lastGame;
  // Spilbare spil først (stabil sortering bevarer rækkefølgen i registret).
  const sorted = [...GAMES].sort((a, b) => (a.status !== 'ready') - (b.status !== 'ready'));
  for (const g of sorted) {
    const ready = g.status === 'ready';
    const card = h('article', { class: `game-card${ready ? '' : ' is-soon'}`, style: { '--accent': g.accent } },
      h('div', { class: 'game-card-art', html: g.art }),
      ready ? null : h('span', { class: 'ribbon' }, 'Under udvikling'),
      ready && last === g.id ? h('span', { class: 'ribbon ribbon--gold' }, 'Senest spillet') : null,
      h('div', { class: 'game-card-body' },
        h('div', { class: 'game-card-meta' },
          h('span', { class: 'chip' }, g.type),
          h('span', { class: 'chip' }, `👥 ${g.players}`)),
        h('h3', {}, g.name),
        h('p', {}, g.desc),
        ready
          ? h('button', { class: 'btn btn-gold', type: 'button', onclick: () => onPlay(g) }, 'Spil nu')
          : h('button', { class: 'btn', type: 'button', disabled: true, title: 'Spillet er under udvikling' }, 'Kommer snart')));
    container.append(card);
  }
}

export function renderStats(container) {
  clear(container);
  const st = storage.getStats();
  const rate = st.played ? Math.round((st.won / st.played) * 100) : 0;
  container.append(
    h('div', { class: 'stat' }, h('b', {}, String(st.played)), h('span', {}, 'spil spillet')),
    h('div', { class: 'stat' }, h('b', {}, String(st.won)), h('span', {}, 'sejre')),
    h('div', { class: 'stat' }, h('b', {}, `${rate}%`), h('span', {}, 'sejrsprocent')));
  const per = Object.entries(st.perGame)
    .map(([id, v]) => ({ name: gameById(id)?.name || id, ...v }))
    .sort((a, b) => b.played - a.played)
    .slice(0, 3);
  if (per.length) {
    container.append(h('ul', { class: 'stat-list' }, per.map((p) => h('li', {}, `${p.name}: ${p.won}/${p.played}`))));
  }
}

export function renderRestoreBanner(container, { onRestore, onDiscard }) {
  clear(container);
  const saved = storage.getSavedHostGame();
  const meta = saved && gameById(saved.gameId);
  if (!saved || !meta || meta.status !== 'ready') {
    container.hidden = true;
    return;
  }
  const time = new Date(saved.savedAt).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
  container.hidden = false;
  container.append(
    h('div', { class: 'grow' },
      h('strong', {}, `Du har et igangværende ${meta.name}-spil som vært`),
      h('p', { class: 'muted small' }, `Gemt kl. ${time} i lobby ${saved.roomId}. Gendan det, så kan de andre spillere genforbinde (de skal stadig have siden åben, eller åbne invitationslinket igen).`)),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn btn-gold', type: 'button', onclick: () => onRestore(saved) }, 'Gendan spil'),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: onDiscard }, 'Kassér')));
}
