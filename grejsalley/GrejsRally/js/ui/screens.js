/* =====================================================================
   GREJSRALLY - ui/screens.js
   Menuskærme: hovedmenu, baner, garage, leaderboards, profil,
   indstillinger og login.
   ===================================================================== */
import { h, ui, btn, clear, put, toast, modal, fmtTime, fmtDate, fmtDuration, surfaceName, medalName } from './dom.js';
import { ICON, avatarEl, trackThumbSVG, trackGeometry, ACH_ICON } from './icons.js';
import { account } from '../account.js';
import { api, hasApi } from '../api.js';
import { TRACKS, TRACK_BY_ID, MEDALS, medalFor } from '../core/tracks.js';
import { CARS, CAR_BY_ID, PAINTS, RIMS, DECALS, AVATARS, PAINT_BY_ID } from '../core/cars.js';
import { ACHIEVEMENTS, unlockText, levelInfo, DAILY_XP } from '../core/progression.js';
import { PHYSICS } from '../core/physics.js';
import { GAME_VERSION } from '../core/version.js';
import { ENVIRONMENTS, QUALITY } from '../render/environments.js';
import { CAMERA_MODES } from '../render/cameraRig.js';
import { keyLabel, captureNextKey, setBindings } from '../input.js';
import { DEFAULT_BINDINGS } from '../store.js';
import { sfx, setVolumes } from '../audio.js';

const diffEl = (d) => h('span.diff', [1, 2, 3, 4].map((i) => h('i' + (i <= d ? '.on' : ''))));
const DIFF_NAME = ['', 'Let', 'Mellem', 'Svær', 'Ekspert'];

function topbar(title, app, back = 'menu', extra = null) {
  return h('div.topbar',
    h('button.icon-btn', { title: 'Tilbage (Esc)', html: ICON.back, onclick: () => { sfx.back(); app.go(back); } }),
    h('h1', { html: title }),
    h('div.spacer'),
    extra,
    onlinePill());
}

function onlinePill() {
  const on = account.online;
  return h('span.online-pill' + (on ? '.on' : hasApi() ? '.off' : ''), h('i'), on ? (account.loggedIn ? `Online · ${account.name}` : 'Online · gæst') : hasApi() ? 'Offline' : 'Lokal (gæst)');
}

function escBack(app, target = 'menu') {
  const fn = (e) => {
    if (e.code === 'Escape' && !document.querySelector('.modal-back')) { e.preventDefault(); sfx.back(); app.go(target); }
  };
  window.addEventListener('keydown', fn);
  return () => window.removeEventListener('keydown', fn);
}

/* =================================================================== */
export function mainMenu(app) {
  const lvl = account.level;
  const daily = TRACK_BY_ID[account.daily.trackId] || TRACKS[0];
  const dailyDone = account.progress.lastDaily === account.daily.day;
  const last = app.lastTrack();

  const items = [
    ['play', 'Play', last ? `Fortsæt: ${TRACK_BY_ID[last].name}` : 'Start et løb', () => app.go('play')],
    ['tracks', 'Tracks', `${TRACKS.length} baner`, () => app.go('tracks')],
    ['garage', 'Garage', CAR_BY_ID[account.selectedCar].name, () => app.go('garage')],
    ['lb', 'Leaderboards', account.online ? 'Globale ranglister' : 'Kræver forbindelse', () => app.go('leaderboards')],
    ['profile', 'Profile', account.loggedIn ? account.name : 'Gæst', () => app.go('profile')],
    ['settings', 'Settings', 'Grafik, lyd, styring', () => app.go('settings')],
  ];
  const list = h('div.menu-list', items.map(([k, label, sub, fn], i) => h('button.menu-item' + (k === 'play' ? '.play' : ''), {
    type: 'button',
    onclick: () => { sfx.click(); fn(); },
    onmouseenter: () => sfx.hover(),
  }, h('span.mi-num', String(i + 1).padStart(2, '0')), h('span.mi-label', label), h('span.mi-sub', sub))));

  const card = h('div.player-card', { onclick: () => (account.loggedIn ? app.go('profile') : authModal(app)), title: account.loggedIn ? 'Se profil' : 'Log ind eller opret konto' },
    avatarEl(account.avatar),
    h('div.pc-info',
      h('div.pc-name', account.name),
      h('div.pc-sub', account.loggedIn ? `Level ${lvl.level} · ${account.progress.xp} XP` : 'Klik for at logge ind / oprette konto'),
      h('div.xpbar', h('i', { style: { width: (lvl.progress * 100).toFixed(1) + '%' } })),
      h('div.xp-text', h('span', `${lvl.xpInto} / ${lvl.xpNeeded} XP`), h('span', `Level ${lvl.level + 1}`))),
    h('span.level-badge', String(lvl.level)));

  const dailyCard = h('div.daily-card' + (dailyDone ? '.done' : ''), { onclick: () => { sfx.click(); app.startRace(daily.id); } },
    h('div.tag', 'Dagens udfordring'),
    h('div.name', daily.name),
    h('div.desc', `Gennemfør banen i dag for +${DAILY_XP} XP · ${ENVIRONMENTS[daily.env].name} · ${DIFF_NAME[daily.difficulty]}`));

  const el = h('div.screen.shade',
    h('div.menu-wrap',
      h('div.logo', { html: 'GREJS<span>RALLY</span><small>EN GREJSALLEY-PRODUKTION</small>' }),
      list),
    card,
    dailyCard,
    h('div.menu-foot',
      h('a', { href: '../GREJSALLEY.html' }, '← Tilbage til GrejsAlley'),
      h('span', 'v' + GAME_VERSION),
      onlinePill(),
      h('a', { href: '#', onclick: (e) => { e.preventDefault(); app.toggleFullscreen(); } }, 'Fuld skærm (F11)')));

  const onKey = (e) => {
    if (document.querySelector('.modal-back')) return;
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= items.length) { sfx.click(); items[n - 1][3](); }
    if (e.code === 'Enter') { sfx.click(); app.go('play'); }
  };
  window.addEventListener('keydown', onKey);
  return { el, destroy: () => window.removeEventListener('keydown', onKey) };
}

/* =================================================================== */
function trackCard(def, app, { onClick, selected, info }) {
  const pb = account.personalBest(def.id);
  const medal = medalFor(def.id, pb);
  const isDaily = account.daily.trackId === def.id;
  const thumb = h('div.track-thumb', { html: trackThumbSVG(def, 300, 150) },
    h('span.env-label', ENVIRONMENTS[def.env].name), isDaily ? h('span.daily-flag', 'Dagens') : null);
  return h('div.track-card' + (selected ? '.selected' : ''), { onclick: () => { sfx.click(); onClick(def); }, onmouseenter: () => sfx.hover() },
    thumb,
    h('div.track-body',
      h('div.track-name', def.name),
      h('div.track-meta', diffEl(def.difficulty), h('span', DIFF_NAME[def.difficulty]), h('span', surfaceName[def.surface]), h('span', `${(trackGeometry(def).length / 1000).toFixed(2)} km`)),
      h('div.track-stats',
        h('div', h('span.k', 'Din rekord'), h('span.time', { html: pb != null ? `${medal ? `<span class="medal ${medal}"></span> ` : ''}${fmtTime(pb)}` : '<span class="dim">–</span>' })),
        h('div', { style: { textAlign: 'right' } }, h('span.k', 'Banerekord'), h('span.time', info && info.record ? `${fmtTime(info.record.timeMs)}` : '–'),
          info && info.record ? h('div.dim', { style: { fontSize: '11px' } }, `${info.record.username} · ${info.players} spillere`) : null))));
}

export function trackBrowser(app, { mode }) {
  const grid = h('div.track-grid');
  let infos = {};
  const render = () => {
    clear(grid);
    TRACKS.forEach((def) => grid.appendChild(trackCard(def, app, {
      info: infos[def.id],
      onClick: (d) => (mode === 'play' ? app.startRace(d.id) : app.go('track', { trackId: d.id })),
    })));
  };
  render();
  if (account.online) api.tracks().then((r) => { infos = Object.fromEntries(r.tracks.map((t) => [t.id, t])); render(); }).catch(() => {});
  const last = app.lastTrack();
  const head = mode === 'play'
    ? h('div.row', { style: { marginBottom: '20px', justifyContent: 'space-between' } },
      h('div.muted', 'Vælg en bane. Alle biler kører præcis ens - det er dig, der skal være hurtigst.'),
      last ? btn(`Kør igen: ${TRACK_BY_ID[last].name}`, () => app.startRace(last), 'primary') : null)
    : h('div.muted', { style: { marginBottom: '20px' } }, 'Klik på en bane for at se detaljer, medaljetider og leaderboard.');
  const el = h('div.screen.solid',
    topbar(mode === 'play' ? '<em>Play</em> · Vælg bane' : '<em>Tracks</em> · Alle baner', app),
    h('div.content', head, grid));
  return { el, destroy: escBack(app) };
}

/* =================================================================== */
export function trackDetail(app, { trackId }) {
  const def = TRACK_BY_ID[trackId];
  const t = trackGeometry(def);
  const pb = account.personalBest(trackId);
  const m = MEDALS[trackId];
  let ghostSource = app.settings.ghostSource;
  const lbBox = h('div', h('div.empty', account.online ? 'Henter leaderboard…' : 'Leaderboards kræver forbindelse til serveren.'));

  const ghostSeg = h('div.seg',
    [['pb', 'Min rekord'], ['record', 'Banerekord'], ['off', 'Ingen']].map(([k, label]) => h('button' + ((k === 'off' ? !app.settings.ghost : app.settings.ghost && ghostSource === k) ? '.on' : ''), {
      onclick: (e) => {
        sfx.click();
        if (k === 'off') app.settings.ghost = false;
        else { app.settings.ghost = true; ghostSource = k; app.settings.ghostSource = k; }
        app.saveSettings();
        [...ghostSeg.children].forEach((b) => b.classList.remove('on'));
        e.currentTarget.classList.add('on');
      },
    }, label)));

  const el = h('div.screen.solid',
    topbar(`<em>${def.name}</em>`, app, 'tracks'),
    h('div.content',
      h('div.track-detail',
        h('div',
          h('div.track-hero', { html: trackThumbSVG(def, 640, 260, { detail: true }) }),
          h('p.muted', { style: { lineHeight: 1.6, marginTop: '16px' } }, def.description),
          h('div.kv',
            h('div', h('span', 'Sværhedsgrad'), h('b', DIFF_NAME[def.difficulty])),
            h('div', h('span', 'Længde'), h('b', `${(t.length / 1000).toFixed(2)} km`)),
            h('div', h('span', 'Checkpoints'), h('b', String(t.checkpoints.length - 1))),
            h('div', h('span', 'Underlag'), h('b', surfaceName[def.surface]))),
          h('div.panel.pad', { style: { marginTop: '16px' } },
            h('div.section-title', 'Medaljetider'),
            h('div.medal-row',
              ['gold', 'silver', 'bronze'].map((k) => h('span', h('span.medal.' + k), `${medalName[k]} ${fmtTime(m[k])}`))),
            h('div', { style: { marginTop: '12px', fontSize: '14px' } }, 'Din rekord: ', h('b.time', pb != null ? fmtTime(pb) : '–'),
              pb != null && medalFor(trackId, pb) ? h('span', { html: ` &nbsp;<span class="medal ${medalFor(trackId, pb)}"></span>` }) : null)),
          h('div.row.wrap', { style: { marginTop: '18px', gap: '14px' } },
            btn('Kør banen', () => app.startRace(trackId), 'primary big'),
            h('div', h('div.muted', { style: { fontSize: '12px', marginBottom: '6px' } }, 'Ghost'), ghostSeg))),
        h('div.panel.pad',
          h('div.row', { style: { justifyContent: 'space-between', marginBottom: '8px' } },
            h('div.section-title', { style: { margin: 0 } }, 'Top 10'),
            btn('Hele leaderboardet', () => app.go('leaderboards', { trackId }), 'small')),
          lbBox))));

  if (account.online) {
    api.leaderboard(trackId, 0, 10).then((r) => {
      clear(lbBox).appendChild(lbTable(r, app, trackId, { compact: true }));
    }).catch((e) => { clear(lbBox).appendChild(h('div.empty', e.message)); });
  }
  return { el, destroy: escBack(app, 'tracks') };
}

function lbTable(r, app, trackId, { compact = false } = {}) {
  if (!r.entries.length) return h('div.empty', 'Ingen tider endnu - bliv den første!');
  const best = r.entries[0] ? r.entries[0].timeMs : 0;
  return h('table.table',
    h('thead', h('tr', h('th', 'Plac.'), h('th', 'Spiller'), h('th', 'Tid'), compact ? null : h('th', 'Bilens udseende'), compact ? null : h('th', 'Dato'), h('th', ''))),
    h('tbody', r.entries.map((e) => h('tr.clickable' + (e.isMe ? '.me' : ''), {
      title: 'Kør mod denne spillers ghost',
      onclick: () => app.startRace(trackId, { ghost: { username: e.username }, ghostLabel: e.username }),
    },
    h('td', h('span.rank' + (e.rank <= 3 ? '.r' + e.rank : ''), String(e.rank))),
    h('td', h('div.pl', avatarEl(e.avatar, 'small'), h('span', e.username))),
    h('td.time', fmtTime(e.timeMs), e.rank > 1 ? h('span.dim', { style: { fontSize: '11px', marginLeft: '8px', fontFamily: 'var(--body)' } }, `+${((e.timeMs - best) / 1000).toFixed(3)}`) : null),
    compact ? null : h('td', h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
      h('i', { style: { width: '14px', height: '14px', borderRadius: '4px', background: (PAINT_BY_ID[e.cosmetics && e.cosmetics.paint] || {}).hex || (CAR_BY_ID[e.carId] || CARS[0]).colors.body } }), e.carName)),
    compact ? null : h('td.muted', fmtDate(e.date)),
    h('td', { style: { color: 'var(--blue)', width: '24px' }, html: ICON.ghost.replace('<svg', '<svg style="width:16px;height:16px"') })))));
}

/* =================================================================== */
export function leaderboards(app, { trackId } = {}) {
  let current = trackId || app.lastTrack() || TRACKS[0].id;
  let offset = 0;
  const PAGE = 50;
  let full = !!trackId;
  const side = h('div.lb-tracks');
  const main = h('div');

  const renderSide = () => {
    clear(side);
    TRACKS.forEach((d) => side.appendChild(h('button' + (d.id === current ? '.on' : ''), {
      onclick: () => { sfx.click(); current = d.id; offset = 0; full = false; renderSide(); load(); },
    }, h('span.n', d.name), diffEl(d.difficulty))));
  };

  const load = async () => {
    const def = TRACK_BY_ID[current];
    const pb = account.personalBest(current);
    put(clear(main), h('div.lb-head', h('h2', def.name)), h('div.empty', 'Henter…'));
    if (!account.online) {
      put(clear(main), h('div.lb-head', h('h2', def.name)),
        h('div.panel.pad', h('div.empty', hasApi() ? 'Kan ikke forbinde til serveren lige nu.' : 'Leaderboards kræver, at spillet er forbundet til GrejsRally-serveren.'),
          h('div', { style: { textAlign: 'center' } }, 'Din lokale rekord: ', h('b.time', pb != null ? fmtTime(pb) : '–'))));
      return;
    }
    try {
      const r = await api.leaderboard(current, offset, full ? PAGE : 10);
      const me = r.me;
      put(clear(main), 
        h('div.lb-head',
          h('div', h('h2', def.name), h('div.muted', { style: { marginTop: '6px' } }, `${r.total} spillere har gennemført banen`)),
          h('div.lb-me',
            h('div', h('span', 'Din placering'), h('b', me ? `#${me.rank}` : '–')),
            h('div', h('span', 'Personlig rekord'), h('b.time', me ? fmtTime(me.timeMs) : pb != null ? fmtTime(pb) : '–')))),
        h('div.panel', { style: { padding: '6px 8px' } }, lbTable(r, app, current)),
        me && !r.entries.some((e) => e.isMe) ? h('div.panel', { style: { padding: '6px 8px', marginTop: '10px' } }, lbTable({ entries: [{ ...me, isMe: true }] }, app, current)) : null,
        h('div.row', { style: { marginTop: '14px', justifyContent: 'space-between' } },
          full
            ? h('div.row', btn('← Forrige', () => { offset = Math.max(0, offset - PAGE); load(); }, 'small' + (offset === 0 ? ' ghost' : '')),
              h('span.muted', `${offset + 1}-${Math.min(r.total, offset + PAGE)} af ${r.total}`),
              btn('Næste →', () => { if (offset + PAGE < r.total) { offset += PAGE; load(); } }, 'small'))
            : btn('Vis hele leaderboardet', () => { full = true; offset = 0; load(); }, 'small'),
          h('div.row',
            r.entries.length ? btn('Kør mod banerekorden', () => app.startRace(current, { ghost: 'record', ghostLabel: 'Banerekord' }), 'small') : null,
            btn('Kør banen', () => app.startRace(current), 'primary small'))),
        h('p.dim', { style: { fontSize: '12px', marginTop: '14px' } }, 'Klik på en spiller for at køre mod spillerens ghost. Alle tider er genberegnet og bekræftet af serveren.'));
    } catch (e) {
      put(clear(main), h('div.lb-head', h('h2', def.name)), h('div.panel.pad', h('div.empty', e.message)));
    }
  };
  renderSide();
  load();
  const el = h('div.screen.solid', topbar('<em>Leaderboards</em>', app), h('div.content', h('div.lb-layout', side, main)));
  return { el, destroy: escBack(app) };
}

/* =================================================================== */
export function garage(app) {
  let carId = account.selectedCar;
  let cos = { ...account.cosmeticsFor(carId) };
  const lvl = account.level.level;
  const left = h('div.garage-left');
  const right = h('div.garage-right');
  const title = h('div.garage-title');

  const preview = () => app.garageScene && app.garageScene.setCar(carId, cos);

  const renderLeft = () => {
    clear(left);
    CARS.forEach((c) => {
      const unlocked = account.isCarUnlocked(c.id);
      left.appendChild(h('div.car-item' + (c.id === carId ? '.on' : '') + (unlocked ? '' : '.locked'), {
        onclick: () => { sfx.click(); carId = c.id; cos = { ...account.cosmeticsFor(c.id) }; renderAll(); preview(); },
      },
      h('span.swatch', { style: { background: `linear-gradient(135deg, ${c.colors.body} 60%, ${c.colors.accent} 60%)` } }),
      h('div', h('b', c.name), h('small', unlocked ? (c.id === account.selectedCar ? 'Valgt' : 'Låst op') : '🔒 ' + unlockText(c))),
      c.id === account.selectedCar ? h('span.sel', 'VALGT') : null));
    });
  };

  const swatches = (key, includeFactory) => h('div.swatches', PAINTS.filter((p) => includeFactory || p.hex).map((p) => {
    const car = CAR_BY_ID[carId];
    const color = p.hex || (key === 'paint' ? car.colors.body : car.colors.accent);
    return h('button' + (cos[key] === p.id ? '.on' : ''), {
      title: p.level > lvl ? `${p.name} - kræver level ${p.level}` : p.name,
      disabled: p.level > lvl,
      style: { background: p.metal ? `linear-gradient(135deg, ${color}, #fff8, ${color})` : color },
      onclick: () => { sfx.click(); cos[key] = p.id; renderRight(); preview(); },
    });
  }));
  const chips = (key, list) => h('div.chips', list.map((x) => h('button' + (cos[key] === x.id ? '.on' : ''), {
    disabled: x.level > lvl,
    title: x.level > lvl ? `Kræver level ${x.level}` : '',
    onclick: () => { sfx.click(); cos[key] = x.id; renderRight(); preview(); },
  }, x.name + (x.level > lvl ? ` 🔒${x.level}` : ''))));

  const renderRight = () => {
    clear(right);
    const c = CAR_BY_ID[carId];
    const unlocked = account.isCarUnlocked(carId);
    put(right, 
      h('div.panel.pad',
        h('div.section-title', 'Ydeevne'),
        h('div.perf-bars', ['Topfart', 'Acceleration', 'Bremser', 'Styring', 'Vejgreb', 'Drift'].map((k) => h('div', h('span', k), h('i')))),
        h('div.equal-note', { style: { marginTop: '12px' } }, h('span', { html: ICON.info.replace('<svg', '<svg style="width:18px;height:18px;flex:none"') }),
          h('span', `Alle biler deler præcis samme fysikprofil (${Math.round(PHYSICS.topSpeed * 3.6)} km/t topfart). Forskellen er kun udseendet - det er dig, der skal være hurtigst.`))),
      unlocked
        ? h('div.panel.pad',
          h('div.section-title', 'Lakfarve'), swatches('paint', true),
          h('div.section-title', { style: { marginTop: '16px' } }, 'Accentfarve'), swatches('accent', true),
          h('div.section-title', { style: { marginTop: '16px' } }, 'Fælge'), chips('rim', RIMS),
          h('div.section-title', { style: { marginTop: '16px' } }, 'Dekoration'), chips('decal', DECALS))
        : h('div.lock-box', h('b', '🔒 Låst'), h('div', { style: { marginTop: '6px' } }, unlockText(c) + '. Oplåsning giver kun et nyt design - aldrig en hurtigere bil.')),
      unlocked
        ? btn(carId === account.selectedCar ? 'Gem udseende' : `Vælg ${c.name}`, async () => {
          try {
            await account.selectCar(carId, cos);
            toast(`${c.name} er valgt`, 'good');
            app.refreshMenuCar();
            renderLeft();
            renderRight();
          } catch (e) { toast(e.message, 'bad'); }
        }, 'primary big')
        : null);
  };
  const renderTitle = () => {
    const c = CAR_BY_ID[carId];
    put(clear(title), h('h2', c.name), h('p', c.description));
  };
  const renderAll = () => { renderLeft(); renderRight(); renderTitle(); };
  renderAll();
  setTimeout(preview, 0);
  const el = h('div.screen', topbar('<em>Garage</em>', app), left, right, title);
  return { el, destroy: escBack(app), garage: true };
}

/* =================================================================== */
export function profile(app) {
  const content = h('div.content');
  const render = () => {
    clear(content);
    const lvl = account.level;
    const p = account.progress;
    const prof = account.profile;
    const stats = account.loggedIn && prof ? prof.stats : {
      races: p.finishes, completedTracks: Object.keys(p.bests).length, playTimeSec: account.guest.playTimeSec, unlockedCars: account.unlockedCars.length,
    };
    const recs = account.loggedIn && prof ? Object.fromEntries(prof.records.map((r) => [r.trackId, r])) : {};

    put(content, 
      h('div.panel.pad',
        h('div.profile-head',
          avatarEl(account.avatar, 'big'),
          h('div', { style: { flex: 1 } },
            h('h2', account.name),
            h('div.muted', { style: { margin: '6px 0 10px' } }, account.loggedIn ? `Spiller siden ${fmtDate(account.user.createdAt)}` : 'Gæst - fremskridt gemmes kun på denne computer'),
            h('div.row', h('span.level-badge', String(lvl.level)),
              h('div', { style: { flex: 1, maxWidth: '460px' } }, h('div.xpbar.big', h('i', { style: { width: (lvl.progress * 100).toFixed(1) + '%' } })),
                h('div.xp-text', h('span', `${p.xp} XP i alt`), h('span', `${lvl.xpInto} / ${lvl.xpNeeded} til level ${lvl.level + 1}`))))),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } },
            account.loggedIn
              ? [btn('Skift adgangskode', () => passwordModal()), btn('Log ud', async () => { await account.logout(); toast('Du er logget ud'); app.go('menu'); }, 'ghost')]
              : btn('Log ind / opret konto', () => authModal(app, () => render()), 'primary')))),
      h('div.stat-grid', { style: { marginTop: '16px' } },
        h('div.stat', h('span', 'Gennemførte løb'), h('b', String(stats.races))),
        h('div.stat', h('span', 'Baner gennemført'), h('b', `${stats.completedTracks}/${TRACKS.length}`)),
        h('div.stat', h('span', 'Oplåste biler'), h('b', `${stats.unlockedCars}/${CARS.length}`)),
        h('div.stat', h('span', 'Samlet spilletid'), h('b', fmtDuration(stats.playTimeSec))),
        h('div.stat', h('span', 'Achievements'), h('b', `${p.achievements.length}/${ACHIEVEMENTS.length}`)),
        h('div.stat', h('span', 'Guldmedaljer'), h('b', String(Object.values(p.medals).filter((m) => m === 'gold').length)))),
      h('div.grid', { style: { gridTemplateColumns: '1.3fr 1fr', marginTop: '16px' } },
        h('div.panel.pad',
          h('div.section-title', 'Personlige rekorder'),
          h('table.table', h('thead', h('tr', h('th', 'Bane'), h('th', 'Tid'), h('th', 'Medalje'), h('th', 'Placering'))),
            h('tbody', TRACKS.map((d) => {
              const pb = account.personalBest(d.id);
              const md = medalFor(d.id, pb);
              return h('tr.clickable', { onclick: () => app.go('track', { trackId: d.id }) },
                h('td', d.name), h('td.time', pb != null ? fmtTime(pb) : '–'),
                h('td', { html: md ? `<span class="medal ${md}"></span> ${medalName[md]}` : '<span class="dim">–</span>' }),
                h('td', recs[d.id] ? `#${recs[d.id].rank}` : '–'));
            })))),
        h('div.panel.pad',
          h('div.section-title', 'Avatar'),
          h('div.avatar-grid', AVATARS.map((a) => h('button' + (account.avatar === a.id ? '.on' : ''), {
            disabled: a.level > lvl.level,
            title: a.level > lvl.level ? `${a.name} - kræver level ${a.level}` : a.name,
            onclick: async () => { sfx.click(); try { await account.setAvatar(a.id); render(); } catch (e) { toast(e.message, 'bad'); } },
          }, avatarEl(a.id), a.level > lvl.level ? h('span.lock', `🔒${a.level}`) : null))))),
      h('div.panel.pad', { style: { marginTop: '16px' } },
        h('div.section-title', 'Achievements'),
        h('div.ach-grid', ACHIEVEMENTS.map((a) => h('div.ach' + (p.achievements.includes(a.id) ? '.on' : ''),
          h('div.ic', ACH_ICON[a.id] || '★'), h('div', h('b', a.name), h('small', `${a.desc} · +${a.xp} XP`)))))));
  };
  render();
  const off = account.on(() => { if (content.isConnected) render(); });
  if (account.loggedIn && account.online) account.refresh().catch(() => {});
  const el = h('div.screen.solid', topbar('<em>Profile</em>', app), content);
  const offEsc = escBack(app);
  return { el, destroy: () => { off(); offEsc(); } };
}

/* =================================================================== */
export function settingsPanel(app, { inRace = false } = {}) {
  const s = app.settings;
  const save = () => app.saveSettings();
  const wrap = h('div.settings');

  const slider = (key, min, max, step, fmt, onChange) => {
    const val = h('span.val', fmt(s[key]));
    const inp = h('input', { type: 'range', min, max, step, value: s[key] });
    inp.addEventListener('input', () => { s[key] = parseFloat(inp.value); val.textContent = fmt(s[key]); onChange && onChange(); save(); });
    return h('div.r', inp, val);
  };
  const toggle = (key, onChange) => {
    const b = h('button.toggle' + (s[key] ? '.on' : ''), { type: 'button' });
    b.addEventListener('click', () => { s[key] = !s[key]; b.classList.toggle('on', s[key]); sfx.click(); onChange && onChange(); save(); });
    return h('div.r', b);
  };
  const seg = (key, options, onChange) => {
    const box = h('div.seg');
    options.forEach(([v, label]) => box.appendChild(h('button' + (s[key] === v ? '.on' : ''), {
      type: 'button',
      onclick: (e) => { s[key] = v; [...box.children].forEach((x) => x.classList.remove('on')); e.currentTarget.classList.add('on'); sfx.click(); onChange && onChange(); save(); },
    }, label)));
    return h('div.r', box);
  };
  const row = (title, sub, ctrl) => h('div.set-row', h('div.l', h('b', title), sub ? h('small', sub) : null), ctrl);
  const pct = (v) => Math.round(v * 100) + '%';
  const vol = () => setVolumes({ master: s.masterVolume, sfx: s.sfxVolume, music: s.musicVolume, musicOn: s.music });

  const tabs = h('div.tabs');
  const body = h('div');
  const sections = {
    Grafik: () => [
      row('Grafikkvalitet', 'Skygger, antal træer, terrændetaljer og partikler', seg('quality', [['auto', 'Auto'], ...Object.entries(QUALITY).map(([k, q]) => [k, q.label])], () => app.applyGraphics(true))),
      row('Dynamisk opløsning', 'Sænker opløsningen midlertidigt, hvis billedraten falder (stabil FPS)', toggle('dynamicRes')),
      row('Renderingsopløsning', 'Lavere giver flere billeder pr. sekund', slider('renderScale', 0.5, 1, 0.05, pct, () => app.applyGraphics(false))),
      row('Fuld skærm', 'Også med F11', h('div.r', btn('Skift fuld skærm', () => app.toggleFullscreen(), 'small'))),
      row('Minikort', 'Vis banekort under løbet', toggle('minimap')),
      row('Vis FPS', 'Billeder pr. sekund i hjørnet', toggle('showFps')),
    ],
    Lyd: () => [
      row('Samlet lydstyrke', null, slider('masterVolume', 0, 1, 0.05, pct, vol)),
      row('Effekter', 'Motor, dæk, kollisioner', slider('sfxVolume', 0, 1, 0.05, pct, vol)),
      row('Musik', null, toggle('music', () => { vol(); app.applyMusic(); })),
      row('Musikstyrke', null, slider('musicVolume', 0, 1, 0.05, pct, vol)),
      row('Musik under løb', 'Ellers kun i menuerne', toggle('musicInRace')),
    ],
    Styring: () => {
      const rows = [
        row('Styringsfølsomhed', 'Hvor hurtigt rattet drejer. Gemmes i replayen, så tiden kan valideres.', slider('steerSens', 0.5, 1.5, 0.1, (v) => v.toFixed(1))),
        row('Touch-knapper', 'Knapper på skærmen til mobil og tablet. Auto = kun på touch-skærme.', seg('touchControls', [['auto', 'Auto'], ['on', 'Til'], ['off', 'Fra']])),
        row('Knappernes synlighed', 'Gennemsigtighed for touch-knapperne', slider('touchOpacity', 0.2, 0.9, 0.05, pct)),
      ];
      const names = { throttle: 'Accelerér', brake: 'Brems / bak', left: 'Drej til venstre', right: 'Drej til højre', handbrake: 'Drift / håndbremse', respawn: 'Til sidste checkpoint', restart: 'Genstart banen', camera: 'Skift kamera', pause: 'Pause' };
      for (const [action, label] of Object.entries(names)) {
        const keys = h('div.r');
        const renderKeys = () => {
          clear(keys);
          [0, 1].forEach((slot) => {
            const code = (s.bindings[action] || [])[slot];
            const b = h('button.keycap', { type: 'button' }, keyLabel(code));
            b.addEventListener('click', () => {
              b.classList.add('listening');
              b.textContent = 'Tryk en tast…';
              captureNextKey((c) => {
                const list = [...(s.bindings[action] || [])];
                if (c === 'Escape' && action !== 'pause') { renderKeys(); return; }
                list[slot] = c;
                s.bindings = { ...s.bindings, [action]: list.filter(Boolean) };
                setBindings(s.bindings);
                save();
                renderKeys();
              });
            });
            keys.appendChild(b);
          });
        };
        renderKeys();
        rows.push(row(label, null, keys));
      }
      rows.push(row('Nulstil taster', 'Standard: WASD, mellemrum = drift, R = genstart, C = kamera', h('div.r', btn('Nulstil', () => {
        s.bindings = { ...DEFAULT_BINDINGS };
        setBindings(s.bindings);
        save();
        show('Styring');
      }, 'small'))));
      rows.push(row('Gamepad', 'RT gas · LT bremse · venstre stik styr · A drift · B checkpoint · Y genstart · X kamera', h('div.r')));
      return rows;
    },
    Kamera: () => [
      row('Kameratilstand', 'Kan også skiftes med C under løbet', seg('cameraMode', CAMERA_MODES.map((n, i) => [i, n]))),
      row('Kameraafstand', null, slider('cameraDistance', 0.7, 1.5, 0.05, (v) => v.toFixed(2) + '×')),
    ],
  };
  const show = (name) => {
    [...tabs.children].forEach((b) => b.classList.toggle('on', b.textContent === name));
    put(clear(body), sections[name]());
  };
  Object.keys(sections).forEach((n) => tabs.appendChild(h('button', { type: 'button', onclick: () => { sfx.click(); show(n); } }, n)));
  show('Grafik');
  put(wrap, tabs, body);
  if (inRace) return wrap;
  return wrap;
}

export function settings(app) {
  const el = h('div.screen.solid', topbar('<em>Settings</em>', app), h('div.content', settingsPanel(app)));
  return { el, destroy: escBack(app) };
}

/* =================================================================== */
export function authModal(app, onDone) {
  if (!hasApi()) {
    modal([h('h2', 'Konto'), h('p', 'Online-konti er ikke slået til for denne udgave af spillet endnu. Du kan spille som gæst - dine tider gemmes på denne computer.'), btn('OK', () => document.querySelector('.modal-back').remove(), 'primary')]);
    return;
  }
  let tab = 'login';
  const err = h('div.form-error');
  const user = h('input.input', { placeholder: 'Brugernavn', autocomplete: 'username', maxLength: 16 });
  const pass = h('input.input', { type: 'password', placeholder: 'Adgangskode', autocomplete: 'current-password' });
  const pass2 = h('input.input', { type: 'password', placeholder: 'Gentag adgangskode', autocomplete: 'new-password' });
  const repeatField = h('div.field', h('label', 'Gentag adgangskode'), pass2);
  const submit = btn('Log ind', null, 'primary big');
  submit.type = 'submit';
  submit.style.width = '100%';
  const tabs = h('div.tabs');
  const intro = h('p');
  const setTab = (t) => {
    tab = t;
    [...tabs.children].forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    repeatField.style.display = t === 'register' ? '' : 'none';
    pass.autocomplete = t === 'register' ? 'new-password' : 'current-password';
    submit.textContent = t === 'register' ? 'Opret konto' : 'Log ind';
    intro.textContent = t === 'register'
      ? 'Brugernavn: 3-16 tegn (bogstaver, tal og _). Adgangskode: mindst 8 tegn. Gæstefremskridt flyttes ikke med over på kontoen.'
      : 'Log ind for at gemme dine tider på leaderboards, optjene XP og låse nye bildesigns op.';
    err.textContent = '';
  };
  [['login', 'Log ind'], ['register', 'Opret konto']].forEach(([t, l]) => tabs.appendChild(h('button', { type: 'button', 'data-t': t, onclick: () => setTab(t) }, l)));
  let busy = false;
  const go = async () => {
    if (busy) return;
    err.textContent = '';
    if (tab === 'register' && pass.value !== pass2.value) { err.textContent = 'Adgangskoderne er ikke ens.'; return; }
    busy = true;
    submit.disabled = true;
    try {
      if (tab === 'register') await account.register(user.value.trim(), pass.value);
      else await account.login(user.value.trim(), pass.value);
      close();
      toast(tab === 'register' ? `Velkommen til GrejsRally, ${account.name}!` : `Velkommen tilbage, ${account.name}!`, 'good');
      app.refreshMenuCar();
      onDone ? onDone() : app.go(app.currentName === 'menu' ? 'menu' : app.currentName);
    } catch (e) {
      err.textContent = e.message;
    } finally {
      busy = false;
      submit.disabled = false;
    }
  };
  const form = h('form', { onsubmit: (e) => { e.preventDefault(); go(); } },
    h('div.field', h('label', 'Brugernavn'), user),
    h('div.field', h('label', 'Adgangskode'), pass),
    repeatField, err, submit);
  const close = modal([h('h2', 'GrejsRally-konto'), tabs, intro, form]);
  setTab('login');
}

function passwordModal() {
  const err = h('div.form-error');
  const cur = h('input.input', { type: 'password', autocomplete: 'current-password' });
  const n1 = h('input.input', { type: 'password', autocomplete: 'new-password' });
  const n2 = h('input.input', { type: 'password', autocomplete: 'new-password' });
  const submit = btn('Skift adgangskode', null, 'primary big');
  submit.type = 'submit';
  submit.style.width = '100%';
  const go = async () => {
    err.textContent = '';
    if (n1.value !== n2.value) { err.textContent = 'De nye adgangskoder er ikke ens.'; return; }
    submit.disabled = true;
    try {
      await account.changePassword(cur.value, n1.value);
      close();
      toast('Adgangskoden er skiftet. Andre enheder er logget ud.', 'good');
    } catch (e) {
      err.textContent = e.message;
    } finally {
      submit.disabled = false;
    }
  };
  const close = modal([h('h2', 'Skift adgangskode'), h('p', 'Alle andre steder, hvor du er logget ind, bliver logget ud.'),
    h('form', { onsubmit: (e) => { e.preventDefault(); go(); } },
      h('div.field', h('label', 'Nuværende adgangskode'), cur),
      h('div.field', h('label', 'Ny adgangskode (mindst 8 tegn)'), n1),
      h('div.field', h('label', 'Gentag ny adgangskode'), n2),
      err, submit)]);
}

export { levelInfo };
