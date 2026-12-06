// Statistik og lokal profil: redigér navn/avatar/bio, ratinggrafer, resultater, badges og streak.
// Alle tal er lokale for denne enhed og er ikke officielle ratings.

import { h, mount, clear, fmtDate } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast, openModal, tabs } from '../ui/ui.js';
import { db, profile, streakFrom, localDay } from '../storage.js';
import { BADGES, computeBadgeState } from '../profile/records.js';
import { PROFILE_AVATARS, avatarFor } from '../ui/avatars.js';
import { botById } from '../engine/bot-profiles.js';
import { lineChart } from '../ui/line-chart.js';
import { outcomeOf } from './history.js';
import { PUZZLES } from '../puzzles/puzzle-store.js';
import { LESSONS } from '../data/lessons.js';

export const NAME_MAX = 20;
export const BIO_MAX = 160;

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

export default {
  title: 'Statistik',
  async render(root, params, { go }) {
    const [games, puzzles, lessons, days, rushBest, badgesEarned, ratingHist, puzzleHist] = await Promise.all([
      db.getAll('games'), db.getAll('puzzles'), db.getAll('lessons'), db.meta('activityDays', {}), db.meta('rushBest', {}),
      db.meta('badges', {}), db.meta('ratingHistory', []), db.meta('puzzleRatingHistory', []),
    ]);
    const badgeState = await computeBadgeState();
    const p = profile.get();
    const mine = games.filter((g) => g.myColor && g.score != null);
    const count = (list) => {
      const c = { won: 0, draw: 0, lost: 0 };
      for (const g of list) c[outcomeOf(g)]++;
      return c;
    };
    const total = count(mine);
    const streak = streakFrom(days);
    const solved = puzzles.filter((x) => x.solved).length;
    const firstTry = puzzles.filter((x) => x.firstTry === true).length;
    const attempted = puzzles.filter((x) => x.attempts).length;
    const bestRush = Math.max(0, ...Object.values(rushBest || {}).map(Number).filter(Number.isFinite));

    const profileCard = h('section', { class: 'card profile-card' });
    const renderProfile = () => {
      const cur = profile.get();
      mount(profileCard,
        avatarFor(cur, 'lg'),
        h('div', { class: 'grow' },
          h('h1', {}, cur.name),
          cur.bio ? h('p', { class: 'muted' }, cur.bio) : h('p', { class: 'faint small' }, 'Ingen beskrivelse endnu.'),
          h('div', { class: 'row wrap small' },
            h('span', { class: 'chip green' }, `Lokal rating ${cur.rating}`),
            h('span', { class: 'chip' }, `Opgaverating ${cur.puzzleRating}`),
            cur.createdAt ? h('span', { class: 'chip' }, `Siden ${fmtDate(cur.createdAt)}`) : null)),
        h('button', { class: 'btn', type: 'button', onclick: () => editProfile(renderProfile) }, icon('edit', { size: 18 }), 'Redigér profil'));
    };
    renderProfile();

    const tile = (ic, value, label) => h('div', { class: 'stat card' }, icon(ic, { size: 22 }), h('div', { class: 'stat-value' }, String(value)), h('div', { class: 'stat-label' }, label));

    // Ratinggraf med faner
    const chartBox = h('div');
    const showChart = (id) => {
      const list = id === 'puzzle' ? puzzleHist : ratingHist;
      clear(chartBox);
      if (list.length < 2) {
        chartBox.append(h('p', { class: 'muted small', style: { padding: '20px 0' } }, id === 'puzzle'
          ? 'Løs nogle ratede opgaver, så vises din udvikling her.'
          : 'Spil nogle partier mod GrejsBots, så vises din udvikling her.'));
        return;
      }
      chartBox.append(lineChart(list, { label: id === 'puzzle' ? 'Lokal opgaverating' : 'Lokal partirating' }));
    };
    showChart('chess');

    // Resultater
    const wdl = (c, title) => {
      const n = c.won + c.draw + c.lost;
      return h('div', { class: 'wdl' },
        h('div', { class: 'row between small' }, h('b', {}, title), h('span', { class: 'faint' }, `${n} partier`)),
        h('div', { class: 'wdl-bar', role: 'img', 'aria-label': `${c.won} sejre, ${c.draw} remis, ${c.lost} tab` },
          n ? [h('i', { class: 'w', style: { width: `${pct(c.won, n)}%` } }), h('i', { class: 'd', style: { width: `${pct(c.draw, n)}%` } }), h('i', { class: 'l', style: { width: `${pct(c.lost, n)}%` } })] : h('i', { class: 'empty', style: { width: '100%' } })),
        h('div', { class: 'row small wdl-legend' }, h('span', {}, h('i', { class: 'sw w' }), `Sejre ${c.won}`), h('span', {}, h('i', { class: 'sw d' }), `Remis ${c.draw}`), h('span', {}, h('i', { class: 'sw l' }), `Tab ${c.lost}`)));
    };
    const cats = [...new Set(mine.map((g) => g.category).filter(Boolean))];

    // Mod botter
    const byBot = new Map();
    for (const g of mine) {
      const id = g.opponent?.botId;
      if (!id) continue;
      if (!byBot.has(id)) byBot.set(id, []);
      byBot.get(id).push(g);
    }
    const botRows = [...byBot.entries()].sort((a, b) => b[1].length - a[1].length).map(([id, list]) => {
      const c = count(list);
      return h('tr', {}, h('td', {}, botById(id)?.name || id), h('td', { class: 'num' }, String(list.length)),
        h('td', { class: 'num' }, String(c.won)), h('td', { class: 'num' }, String(c.draw)), h('td', { class: 'num' }, String(c.lost)),
        h('td', { class: 'num' }, `${pct(c.won + c.draw / 2, list.length)} %`));
    });

    // Aktivitet de sidste 12 uger
    const heat = h('div', { class: 'heat', role: 'img', 'aria-label': `Aktivitet de sidste 12 uger. Nuværende streak: ${streak} dage.` });
    const today = new Date();
    for (let i = 83; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const a = days[localDay(d)];
      const n = a ? (a.games || 0) + (a.puzzles || 0) + (a.lessons || 0) : 0;
      heat.append(h('i', { class: `lv${n === 0 ? 0 : n < 3 ? 1 : n < 8 ? 2 : 3}`, title: `${fmtDate(d.getTime())}: ${n} aktiviteter` }));
    }

    mount(root,
      profileCard,
      h('p', { class: 'notice small' }, icon('info', { size: 16 }), h('span', {}, 'Profil og statistik findes kun i denne browser. Der er ingen konto eller adgangskode, og ratings er lokale – ikke officielle.')),
      h('div', { class: 'grid grid-4 section' },
        tile('chart', p.rating, 'Lokal rating'), tile('puzzle', p.puzzleRating, 'Opgaverating'),
        tile('board', games.length, 'Partier'), tile('trophy', `${pct(total.won, mine.length)} %`, 'Sejrsprocent'),
        tile('check', solved, 'Opgaver løst'), tile('grad', `${lessons.filter((l) => l.done).length}/${LESSONS.length}`, 'Lektioner'),
        tile('fire', streak, streak === 1 ? 'Dag i træk' : 'Dage i træk'), tile('bolt', bestRush, 'Bedste Puzzle Rush')),
      h('section', { class: 'card section' },
        h('div', { class: 'row between wrap' }, h('h2', {}, 'Ratingudvikling'),
          tabs([{ id: 'chess', label: 'Partier' }, { id: 'puzzle', label: 'Opgaver' }], 'chess', showChart)),
        chartBox),
      h('div', { class: 'grid grid-2 section' },
        h('section', { class: 'card stack' }, h('h2', {}, 'Resultater'),
          wdl(total, 'Alle partier'),
          wdl(count(mine.filter((g) => g.myColor === 'w')), 'Som hvid'),
          wdl(count(mine.filter((g) => g.myColor === 'b')), 'Som sort'),
          ...cats.map((c) => wdl(count(mine.filter((g) => g.category === c)), c))),
        h('section', { class: 'card stack' }, h('h2', {}, 'Mod GrejsBots'),
          botRows.length ? h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ['Bot', 'Partier', 'V', 'R', 'T', 'Score'].map((t) => h('th', {}, t)))), h('tbody', {}, botRows))
            : h('p', { class: 'muted small' }, 'Du har ikke spillet mod nogen bots endnu.'),
          h('h2', { style: { marginTop: '10px' } }, 'Opgaver'),
          h('div', { class: 'grid grid-2' },
            h('div', { class: 'stat' }, h('div', { class: 'stat-value' }, `${attempted}/${PUZZLES.length}`), h('div', { class: 'stat-label' }, 'Forsøgt')),
            h('div', { class: 'stat' }, h('div', { class: 'stat-value' }, `${pct(firstTry, attempted)} %`), h('div', { class: 'stat-label' }, 'Løst i første forsøg')),
            h('div', { class: 'stat' }, h('div', { class: 'stat-value' }, String(puzzles.filter((x) => x.fav).length)), h('div', { class: 'stat-label' }, 'Favoritter')),
            h('div', { class: 'stat' }, h('div', { class: 'stat-value' }, String(p.puzzleGames)), h('div', { class: 'stat-label' }, 'Ratede forsøg'))))),
      h('section', { class: 'card section' }, h('div', { class: 'row between' }, h('h2', {}, 'Aktivitet'), h('span', { class: 'small faint' }, `${streak} ${streak === 1 ? 'dag' : 'dage'} i træk`)), heat,
        h('div', { class: 'row small faint heat-legend' }, 'Mindre', h('i', { class: 'lv0' }), h('i', { class: 'lv1' }), h('i', { class: 'lv2' }), h('i', { class: 'lv3' }), 'Mere')),
      h('section', { class: 'section' }, h('h2', {}, `Badges (${BADGES.filter((b) => badgesEarned[b.id]).length}/${BADGES.length})`),
        h('div', { class: 'grid grid-auto badges' }, BADGES.map((b) => {
          const at = badgesEarned[b.id];
          return h('div', { class: `card badge-card ${at ? 'earned' : 'locked'}` }, h('span', { class: 'badge-ic' }, icon(at ? b.icon : 'lock', { size: 26 })),
            h('b', {}, b.name), h('span', { class: 'small muted' }, b.desc),
            h('span', { class: 'small faint' }, at ? `Opnået ${fmtDate(at)}` : badgeState[b.id] ? 'Opnået' : 'Ikke opnået endnu'));
        }))));
    return null;
  },
};

/** Profilredigering: navn, bio og avatar (indbygget eller uploadet billede, nedskaleret lokalt). */
export function editProfile(onDone) {
  const cur = profile.get();
  let avatar = cur.avatar;
  let image = cur.avatarImage;
  const preview = h('div', { class: 'avatar-preview' });
  const renderPreview = () => mount(preview, avatarFor({ avatar, avatarImage: image }, 'lg'));
  renderPreview();
  const name = h('input', { class: 'input', maxlength: NAME_MAX, value: cur.name, 'aria-label': 'Navn', autocomplete: 'nickname' });
  const bio = h('textarea', { class: 'input', maxlength: BIO_MAX, rows: 3, 'aria-label': 'Om mig', placeholder: 'Fx "Elsker sicilianske åbninger."' }, cur.bio || '');
  const grid = h('div', { class: 'avatar-grid' });
  const renderGrid = () => {
    clear(grid);
    for (const a of PROFILE_AVATARS) {
      grid.append(h('button', {
        class: `avatar-opt ${!image && avatar === a.id ? 'on' : ''}`, type: 'button', 'aria-label': `Avatar ${a.id}`, 'aria-pressed': String(!image && avatar === a.id),
        onclick: () => {
          avatar = a.id;
          image = null;
          renderGrid();
          renderPreview();
        },
      }, avatarFor({ avatar: a.id }, 'md')));
    }
  };
  renderGrid();
  const file = h('input', {
    type: 'file', accept: 'image/png,image/jpeg,image/webp', class: 'input', 'aria-label': 'Upload billede',
    onchange: async () => {
      const f = file.files?.[0];
      if (!f) return;
      try {
        image = await resizeImage(f, 128);
        renderGrid();
        renderPreview();
      } catch (err) {
        toast(err.message, 'error');
      }
    },
  });
  openModal({
    title: 'Redigér profil',
    content: h('div', { class: 'stack' },
      h('div', { class: 'row' }, preview, h('div', { class: 'grow stack-sm' }, h('label', { class: 'field-label' }, `Navn (maks. ${NAME_MAX} tegn)`), name)),
      h('label', { class: 'field-label' }, `Om mig (maks. ${BIO_MAX} tegn)`), bio,
      h('label', { class: 'field-label' }, 'Avatar'), grid,
      h('label', { class: 'field-label' }, 'Eller upload dit eget billede'), file,
      h('p', { class: 'small faint' }, 'Billedet skaleres ned og gemmes kun i denne browser. Det sendes aldrig til en server. Del ikke personlige oplysninger i navn eller beskrivelse.')),
    actions: [
      { label: 'Annullér' },
      {
        label: 'Gem', kind: 'primary', onClick: () => {
          const n = cleanName(name.value);
          if (!n) {
            toast('Skriv et navn.', 'error');
            return false;
          }
          const ok = profile.set({ name: n, bio: bio.value.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, BIO_MAX), avatar, avatarImage: image });
          if (!ok) toast('Profilen kunne ikke gemmes (lagerpladsen er måske fuld).', 'error');
          onDone?.();
          return true;
        },
      },
    ],
  });
}

export function cleanName(v) {
  return String(v || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
}

/** Skalerer et billede til size×size (beskåret til kvadrat) og returnerer en JPEG-data-URL. */
function resizeImage(file, size) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return reject(new Error('Vælg et PNG-, JPEG- eller WebP-billede.'));
    if (file.size > 8_000_000) return reject(new Error('Billedet er for stort (maks. 8 MB).'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const min = Math.min(img.naturalWidth, img.naturalHeight);
      const sx = (img.naturalWidth - min) / 2;
      const sy = (img.naturalHeight - min) / 2;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, sx, sy, min, min, 0, 0, size, size);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Billedet kunne ikke læses.'));
    };
    img.src = url;
  });
}
