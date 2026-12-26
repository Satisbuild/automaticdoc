/* =====================================================================
   GREJSRALLY - ui/raceUi.js
   Pausemenu og resultatskærm.
   ===================================================================== */
import { h, ui, btn, fmtTime, fmtDelta, medalName } from './dom.js';
import { keyLabel } from '../input.js';
import { ACHIEVEMENT_BY_ID, levelInfo } from '../core/progression.js';
import { CAR_BY_ID } from '../core/cars.js';
import { TRACK_BY_ID } from '../core/tracks.js';
import { ACH_ICON } from './icons.js';
import { sfx } from '../audio.js';

export function showPause(session, { onResume, onRestart, onSettings, onQuit, bindings }) {
  const k = (a) => keyLabel((bindings[a] || [])[0]);
  const el = h('div.pause-back',
    h('div.pause-box',
      h('h2', 'PAUSE'),
      btn('Fortsæt', onResume, 'primary big'),
      btn('Genstart banen', onRestart),
      btn('Indstillinger', onSettings),
      btn('Tilbage til menuen', onQuit, 'ghost'),
      h('div.pause-keys', { html:
        `<kbd>${k('throttle')}</kbd><kbd>${k('left')}</kbd><kbd>${k('brake')}</kbd><kbd>${k('right')}</kbd> kør &nbsp; <kbd>${k('handbrake')}</kbd> drift/håndbremse<br>` +
        `<kbd>${k('restart')}</kbd> genstart &nbsp; <kbd>${k('respawn')}</kbd> til sidste checkpoint &nbsp; <kbd>${k('camera')}</kbd> kamera &nbsp; <kbd>${k('pause')}</kbd> pause` })
    )
  );
  ui.appendChild(el);
  return el;
}

/**
 * Resultatskærm. Vises straks med den lokale tid; serverens svar
 * (rekord, placering, XP) fyldes ind, når det kommer.
 */
export function showResults(run, { trackId, onRetry, onNext, onMenu, nextTrack }) {
  const def = TRACK_BY_ID[trackId];
  const banner = h('div');
  const deltaEl = h('div.res-delta');
  const pbVal = h('b', '…'), rankVal = h('b', '…'), medalVal = h('b', '…');
  const xpBox = h('div.res-xp', h('div.section-title', 'Erfaring'), h('div.muted', 'Beregner…'));
  const status = h('div.res-status', run.offlineNote || 'Gemmer tid…');
  const el = h('div.results-back',
    h('div.results',
      banner,
      h('div.res-track', def.name),
      h('div.res-time', fmtTime(run.timeMs)),
      deltaEl,
      h('div.res-grid',
        h('div.stat', h('span', 'Personlig rekord'), pbVal),
        h('div.stat', h('span', 'Placering'), rankVal),
        h('div.stat', h('span', 'Medalje'), medalVal)),
      xpBox,
      h('div.res-buttons',
        btn(h('span', 'Kør igen'), onRetry, 'primary big'),
        nextTrack ? btn(`Næste bane: ${nextTrack.name}`, onNext) : null,
        btn('Menu', onMenu, 'ghost')),
      status)
  );
  ui.appendChild(el);

  const onKey = (e) => {
    if (e.code === 'KeyR' || e.code === 'Enter') { e.preventDefault(); onRetry(); }
    else if (e.code === 'Escape') { e.preventDefault(); onMenu(); }
  };
  setTimeout(() => window.addEventListener('keydown', onKey), 400);
  const cleanup = () => window.removeEventListener('keydown', onKey);
  const obs = new MutationObserver(() => { if (!el.isConnected) { cleanup(); obs.disconnect(); } });
  obs.observe(ui, { childList: true });

  return {
    el,
    /** r: resultat fra account.submitRun */
    fill(r) {
      if (r.isTrackRecord) {
        banner.className = 'res-banner tr';
        banner.textContent = 'NEW TRACK RECORD!';
        sfx.unlock();
      } else if (r.isPB) {
        banner.className = 'res-banner pb';
        banner.textContent = 'NEW PERSONAL BEST!';
      }
      if (r.previousBestMs != null) {
        const d = run.timeMs - r.previousBestMs;
        deltaEl.className = 'res-delta ' + (d <= 0 ? 'ahead' : 'behind');
        deltaEl.textContent = `${fmtDelta(d)} i forhold til din tidligere rekord`;
      } else if (!r.rejected) {
        deltaEl.className = 'res-delta';
        deltaEl.textContent = 'Første gennemførsel!';
      }
      pbVal.textContent = fmtTime(r.bestMs != null ? r.bestMs : r.isPB ? run.timeMs : r.previousBestMs);
      rankVal.textContent = r.rank ? `#${r.rank} af ${r.totalPlayers}` : r.guest ? 'Kun online' : '–';
      medalVal.innerHTML = r.medal ? `<span class="medal ${r.medal}"></span> ${medalName[r.medal]}` : 'Ingen';

      xpBox.innerHTML = '';
      if (r.xpGained != null) {
        const lvl = r.level || levelInfo(0);
        const bar = h('i', { style: { width: '0%' } });
        xpBox.append(
          h('div.row', { style: { justifyContent: 'space-between' } },
            h('div.section-title', { style: { margin: 0 } }, 'Erfaring'),
            h('b', { style: { font: '700 26px var(--head)', color: 'var(--accent2)' } }, `+${r.xpGained} XP`)),
          h('div.lines', (r.breakdown || []).map((b, i) => h('div', { style: { animationDelay: `${i * 0.08}s` } }, h('span', b.label), h('b', `+${b.xp}`)))),
          h('div.row', h('span.level-badge.small', String(lvl.level)), h('div', { style: { flex: 1 } }, h('div.xpbar.big', bar), h('div.xp-text', h('span', `Level ${lvl.level}`), h('span', `${lvl.xpInto} / ${lvl.xpNeeded} XP`)))),
        );
        setTimeout(() => { bar.style.width = (lvl.progress * 100).toFixed(1) + '%'; }, 80);
        const unl = [];
        if (r.levelAfter > r.levelBefore) unl.push(`Level ${r.levelAfter}!`);
        for (const a of r.newAchievements || []) {
          const A = ACHIEVEMENT_BY_ID[a];
          if (A) unl.push(`${ACH_ICON[a] || '★'} ${A.name}`);
        }
        for (const c of r.newCars || []) unl.push(`Ny bil: ${CAR_BY_ID[c] ? CAR_BY_ID[c].name : c}`);
        if (r.daily) unl.push('📅 Dagens udfordring klaret');
        if (unl.length) {
          xpBox.append(h('div.res-unlocks', unl.map((u) => h('span', u))));
          setTimeout(() => sfx.unlock(), 500);
        }
      } else if (r.pending) {
        xpBox.append(h('div.section-title', 'Erfaring'), h('div.muted', 'XP gives, når tiden er sendt til serveren.'));
      } else {
        xpBox.append(h('div.section-title', 'Erfaring'), h('div.muted', 'Ingen XP for dette løb.'));
      }

      if (r.rejected) {
        status.textContent = 'Tiden blev ikke godkendt: ' + r.error;
        status.style.color = 'var(--bad)';
      } else if (r.pending) {
        status.textContent = r.error;
      } else if (r.guest) {
        status.innerHTML = 'Du spiller som gæst - tider gemmes kun på denne computer. Log ind for at komme på leaderboardet.';
      } else {
        status.textContent = '✓ Tiden er bekræftet af serveren og gemt.';
        status.style.color = 'var(--good)';
      }
    },
  };
}
