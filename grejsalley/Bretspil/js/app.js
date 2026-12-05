// GrejsAlley Brætspil – opstart og navigation mellem forside, lobby og spil.

import { PeerManager, normalizeRoomId, isValidRoomId } from './network/peer-manager.js';
import { HostSession, GuestSession } from './network/lobby-manager.js';
import { storage } from './storage.js';
import { audio } from './audio.js';
import { editProfile, hasProfile } from './profile.js';
import { gameById, loadGame } from './games/registry.js';
import { showView, readInvite, setInviteInUrl } from './router.js';
import { h, $, clear } from './shared/dom.js';
import { toast, openModal, confirmDialog, avatarEl } from './shared/ui.js';
import { createLobbyView } from './views/lobby-view.js';
import { createGameView } from './shared/game-ui.js';
import { renderGameGrid, renderStats, renderRestoreBanner } from './views/home-view.js';

const pm = new PeerManager();
const app = { session: null, game: null, meta: null, lobbyView: null, gameView: null, busy: false };
const sound = (name) => audio.play(name);

/* ------------------------------ header ------------------------------ */

function renderHeader() {
  const profile = storage.getProfile();
  const chip = $('#profileBtn');
  clear(chip);
  if (profile.name) chip.append(avatarEl(profile, 30), h('span', { class: 'profile-name' }, profile.name));
  else chip.append(h('span', { class: 'avatar avatar--empty', style: { '--av-size': '30px' } }, '?'), h('span', { class: 'profile-name' }, 'Vælg profil'));

  const soundBtn = $('#soundBtn');
  soundBtn.textContent = audio.enabled ? '🔊' : '🔇';
  soundBtn.setAttribute('aria-pressed', String(audio.enabled));
  soundBtn.title = audio.enabled ? 'Slå lyd fra' : 'Slå lyd til';
}

const NET_LABELS = {
  connecting: 'Forbinder…',
  ready: 'Online klar',
  reconnecting: 'Genopretter forbindelse',
  offline: 'Offline',
  error: 'Offline – prøv igen',
};

function renderNetStatus() {
  const el = $('#netStatus');
  el.dataset.state = pm.status;
  $('.net-label', el).textContent = NET_LABELS[pm.status] || pm.status;
  el.title = pm.status === 'error'
    ? `${pm.lastError || 'Ingen forbindelse'} Klik for at prøve igen.`
    : 'Forbindelse til PeerJS Cloud (bruges kun til at finde hinanden – spildata går direkte mellem browserne).';
}

/* ------------------------------ peer ------------------------------ */

async function startPeer(opts) {
  try {
    await pm.open(opts);
  } catch (err) {
    console.warn('[Brætspil] PeerJS kunne ikke åbne', err);
  }
}

/** Venter på at PeerJS er klar (og prøver igen, hvis den fejlede). */
async function waitForPeer() {
  if (pm.isOpen) return;
  if (pm.status !== 'connecting' && pm.status !== 'reconnecting') await startPeer();
  if (pm.isOpen) return;
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => done(new Error('Kunne ikke komme online. Tjek din internetforbindelse.')), 25000);
    const onStatus = (e) => {
      if (e.detail.status === 'ready') done();
      if (e.detail.status === 'error') done(new Error(e.detail.message || 'Kunne ikke komme online.'));
    };
    function done(err) {
      clearTimeout(timer);
      pm.removeEventListener('status', onStatus);
      if (err) reject(err);
      else resolve();
    }
    pm.addEventListener('status', onStatus);
  });
}

async function ensureProfile(intro) {
  if (hasProfile()) return true;
  const p = await editProfile({ title: 'Hvem er du?', confirmLabel: 'Fortsæt', intro: intro || 'Vælg et navn og en avatar, så dine venner kan se hvem du er.' });
  renderHeader();
  return !!p;
}

/* ------------------------------ sessions ------------------------------ */

async function createLobby(meta) {
  if (app.busy || app.session) return;
  if (!(await ensureProfile())) return;
  app.busy = true;
  try {
    const [game] = await Promise.all([loadGame(meta.id), waitForPeer()]);
    const session = new HostSession({ pm, profile: storage.getProfile(), clientId: storage.getClientId(), game });
    storage.setSettings({ lastGame: meta.id });
    attach(session, game, meta);
    sound('click');
  } catch (err) {
    toast(err.message || 'Lobbyen kunne ikke oprettes.', 'error');
  } finally {
    app.busy = false;
  }
}

async function joinLobby(raw, { auto = false, gameHint = null } = {}) {
  if (app.busy || app.session) return;
  const code = normalizeRoomId(raw);
  if (!isValidRoomId(code)) {
    toast('Lobbykoden ser forkert ud. Den har formen GREJS-XXXX-XXXX.', 'error');
    return;
  }
  if (!(await ensureProfile())) return;
  app.busy = true;
  const joinBtn = $('#joinBtn');
  joinBtn.disabled = true;
  joinBtn.textContent = 'Forbinder…';
  let session = null;
  try {
    await waitForPeer();
    if (code === pm.id) throw new Error('Det er din egen lobbykode.');
    session = new GuestSession({ pm, profile: storage.getProfile(), clientId: storage.getClientId(), roomId: code, gameId: gameHint });
    await session.join();
    const meta = gameById(session.view.gameId);
    if (!meta || meta.status !== 'ready') throw new Error('Lobbyen bruger et spil, som denne side ikke kender. Genindlæs siden.');
    const game = await loadGame(meta.id);
    attach(session, game, meta);
    storage.setSettings({ lastGame: meta.id });
    toast(`Du er med i ${meta.name}-lobbyen.`, 'ok');
  } catch (err) {
    session?.dispose();
    if (auto || err.fatal) storage.clearGuestSession();
    toast(err.message || 'Kunne ikke forbinde til lobbyen.', 'error', 6000);
    sound('error');
  } finally {
    app.busy = false;
    joinBtn.disabled = false;
    joinBtn.textContent = 'Deltag i lobby';
  }
}

async function restoreHostGame(saved) {
  if (app.busy || app.session) return;
  app.busy = true;
  toast('Genopretter din lobby… det kan tage op til et halvt minut.', 'info', 6000);
  try {
    const meta = gameById(saved.gameId);
    const game = await loadGame(saved.gameId);
    // Samme lobby-ID igen, så gæsterne kan finde værten. PeerJS Cloud kan holde
    // det gamle ID reserveret lidt efter en genindlæsning – derfor flere forsøg.
    await pm.open({ id: saved.roomId, attempts: 10, retryDelay: 3000 });
    const session = new HostSession({ pm, profile: storage.getProfile(), clientId: storage.getClientId(), game, restore: saved });
    attach(session, game, meta);
    toast('Spillet er gendannet. Gæsterne kan nu genforbinde.', 'ok');
  } catch (err) {
    toast(`Kunne ikke gendanne lobbyen: ${err.message}`, 'error', 7000);
    startPeer();
  } finally {
    app.busy = false;
  }
}

function attach(session, game, meta) {
  app.session = session;
  app.game = game;
  app.meta = meta;
  session.addEventListener('change', render);
  session.addEventListener('toast', (e) => {
    toast(e.detail.text, e.detail.kind);
    if (e.detail.kind === 'error') sound('error');
  });
  session.addEventListener('ended', (e) => {
    teardown();
    goHome();
    openModal({ title: 'Lobbyen er afsluttet', body: h('p', {}, e.detail.message), actions: [{ label: 'OK', primary: true }] });
  });
  setInviteInUrl(session.view.isHost ? null : session.view.roomId, session.view.isHost ? null : session.view.gameId);
  render();
}

function render() {
  const s = app.session;
  if (!s) return;
  const common = { session: s, game: app.game, meta: app.meta, onLeave: leave, onRules: openRules, sound };
  if (s.view.phase === 'game') {
    if (app.lobbyView) {
      app.lobbyView.destroy();
      app.lobbyView = null;
    }
    if (!app.gameView) {
      app.gameView = createGameView($('#view-game'), common);
      showView('game');
    } else app.gameView.update();
  } else {
    if (app.gameView) {
      app.gameView.destroy();
      app.gameView = null;
    }
    if (!app.lobbyView) {
      app.lobbyView = createLobbyView($('#view-lobby'), common);
      showView('lobby');
    } else app.lobbyView.render();
  }
}

function teardown() {
  app.lobbyView?.destroy();
  app.gameView?.destroy();
  app.lobbyView = null;
  app.gameView = null;
  clear($('#view-lobby'));
  clear($('#view-game'));
  app.session = null;
  app.game = null;
  app.meta = null;
  setInviteInUrl(null);
}

async function leave() {
  const s = app.session;
  if (!s) return;
  const midGame = s.view.phase === 'game' && !s.view.result;
  const text = s.view.isHost
    ? 'Du er vært. Forlader du lobbyen, afsluttes den for alle spillere.'
    : midGame ? 'Spillet er i gang. Forlader du det nu, kan de andre ikke spille videre med dig.' : 'Vil du forlade lobbyen?';
  if (!(await confirmDialog('Forlad lobbyen?', text, 'Forlad', { danger: true }))) return;
  const wasHost = s.view.isHost;
  s.leave();
  teardown();
  goHome();
  // En vært får et nyt lobby-ID, så den gamle kode ikke genbruges ved en fejl.
  if (wasHost) setTimeout(() => startPeer(), 400);
}

function goHome() {
  renderStats($('#stats'));
  renderBanner();
  renderGameGrid($('#gameGrid'), { onPlay: openGameDialog });
  showView('home');
}

/* ------------------------------ dialoger ------------------------------ */

async function openRules() {
  const meta = app.meta;
  const game = app.game;
  if (!meta || !game) return;
  openModal({
    title: `Regler – ${meta.name}`,
    wide: true,
    body: `<div class="rules">${game.rulesHelp}
      <h3>Om forbindelsen</h3>
      <p>Værten ejer spillet og kontrollerer alle træk. Mister du forbindelsen, prøver siden selv at forbinde igen. Lukker værten siden, stopper spillet – værten kan dog gendanne det fra forsiden, og så kan I fortsætte.</p></div>`,
  });
}

async function openGameDialog(meta) {
  const codeInput = h('input', { class: 'input input-mono', type: 'text', placeholder: 'GREJS-XXXX-XXXX', 'aria-label': 'Lobbykode', autocomplete: 'off' });
  const rulesBox = h('div', { class: 'rules rules--inline', hidden: true });
  const body = h('div', { class: 'game-dialog' },
    h('div', { class: 'game-dialog-art', html: meta.art, style: { '--accent': meta.accent } }),
    h('p', {}, meta.desc),
    h('p', { class: 'muted small' }, `${meta.type} · ${meta.players} spillere`),
    h('div', { class: 'choice-grid' },
      h('div', { class: 'choice' },
        h('h3', {}, 'Opret lobby'),
        h('p', { class: 'muted small' }, 'Du bliver vært og får en kode og et link, du kan sende til vennerne.'),
        h('button', { class: 'btn btn-gold btn-block', type: 'button', onclick: () => { modal.close(); createLobby(meta); } }, 'Opret lobby')),
      h('form', {
        class: 'choice',
        onsubmit: (e) => {
          e.preventDefault();
          modal.close();
          joinLobby(codeInput.value, { gameHint: meta.id });
        },
      },
      h('h3', {}, 'Deltag i lobby'),
      h('p', { class: 'muted small' }, 'Har en ven allerede oprettet en lobby? Indtast koden.'),
      h('div', { class: 'input-row' }, codeInput, h('button', { class: 'btn', type: 'submit' }, 'Deltag')))),
    h('button', {
      class: 'btn btn-ghost btn-sm', type: 'button',
      onclick: async () => {
        const game = await loadGame(meta.id);
        rulesBox.innerHTML = game.rulesHelp; // statisk tekst fra vores eget spilmodul
        rulesBox.hidden = !rulesBox.hidden;
      },
    }, 'Vis reglerne'),
    rulesBox);
  const modal = openModal({ title: meta.name, body, wide: true });
}

function renderBanner() {
  renderRestoreBanner($('#restoreBanner'), {
    onRestore: (saved) => restoreHostGame(saved),
    onDiscard: async () => {
      if (await confirmDialog('Kassér gemt spil?', 'Det gemte spil slettes fra denne browser.', 'Kassér', { danger: true })) {
        storage.clearHostGame();
        renderBanner();
      }
    },
  });
}

/* ------------------------------ opstart ------------------------------ */

function wireHome() {
  $('#joinForm').addEventListener('submit', (e) => {
    e.preventDefault();
    joinLobby($('#joinCode').value);
  });
  $('#profileBtn').addEventListener('click', async () => {
    await editProfile({ intro: app.session ? 'Ændringer gælder fra næste lobby.' : '' });
    renderHeader();
  });
  $('#soundBtn').addEventListener('click', () => {
    const settings = storage.setSettings({ sound: !audio.enabled });
    audio.configure(settings);
    renderHeader();
    sound('click');
  });
  $('#netStatus').addEventListener('click', () => {
    if (pm.status === 'error' || pm.status === 'offline') startPeer();
  });
  $('#resetBtn').addEventListener('click', async () => {
    if (app.session) return toast('Forlad lobbyen først.', 'error');
    if (!(await confirmDialog('Nulstil lokale data?', 'Profil, lydindstillinger, statistik og gemte spil slettes fra denne browser.', 'Nulstil', { danger: true }))) return;
    storage.resetAll();
    audio.configure(storage.getSettings());
    renderHeader();
    goHome();
    toast('Lokale data er nulstillet.', 'ok');
  });
  $('#brandLink').addEventListener('click', (e) => {
    if (app.session) {
      e.preventDefault();
      leave();
    }
  });
  window.addEventListener('beforeunload', (e) => {
    // Advar før man lukker fanen midt i et spil.
    if (app.session && app.session.view.phase === 'game' && !app.session.view.result) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}

async function handleStartupRouting() {
  // 1) Gæst der genindlæste fanen midt i en lobby → forbind automatisk igen.
  const guest = storage.getGuestSession();
  if (guest && Date.now() - (guest.at || 0) < 6 * 3600 * 1000 && hasProfile()) {
    toast('Forbinder igen til din lobby…', 'info');
    await joinLobby(guest.roomId, { auto: true, gameHint: guest.gameId });
    return;
  }
  // 2) Åbnet via invitationslink → udfyld koden og lad gæsten vælge navn først.
  const invite = readInvite();
  if (invite.room) {
    const code = normalizeRoomId(invite.room);
    $('#joinCode').value = code;
    const meta = gameById(invite.game);
    const p = await editProfile({
      title: meta ? `Du er inviteret til ${meta.name}` : 'Du er inviteret til en lobby',
      confirmLabel: 'Deltag i lobby',
      intro: 'Vælg dit navn og din avatar, før du forbinder til lobbyen.',
    });
    renderHeader();
    if (p) await joinLobby(code, { gameHint: invite.game || null });
  }
}

async function boot() {
  audio.configure(storage.getSettings());
  renderHeader();
  wireHome();
  pm.addEventListener('status', renderNetStatus);
  renderNetStatus();
  goHome();

  if (!window.isSecureContext) {
    toast('Siden er ikke åbnet via HTTPS – onlinespil kræver HTTPS (eller localhost).', 'error', 8000);
  }
  if (typeof window.Peer !== 'function') {
    renderNetStatus();
  }
  await startPeer();
  await handleStartupRouting();
}

boot();
