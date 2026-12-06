// Fælles spilskal: topbjælke, spilleroversigt, spilleområde, chat og sejrsskærm.
// Selve brættet og handlingsområdet leveres af spillets egen createUI().

import { h, clear } from './dom.js';
import { avatarEl, copyText, toast, confirmDialog } from './ui.js';
import { createChat } from './chat.js';
import { nameLookup } from './player-manager.js';

export function createGameView(root, { session, game, meta, onLeave, onRules, sound }) {
  const v = session.view;
  clear(root);

  let lastVersion = -1;
  let lastTurnWasMine = false;
  let resultShownFor = null;
  let unread = 0;
  let chatOpen = window.matchMedia('(min-width: 1180px)').matches;

  const statusText = h('p', { class: 'game-status', 'aria-live': 'polite' });
  const connEl = h('span', { class: 'conn-pill' });
  const chatBadge = h('span', { class: 'badge', hidden: true });
  const chatBtn = h('button', { class: 'btn btn-sm', type: 'button', 'aria-expanded': String(chatOpen) }, 'Chat', chatBadge);
  const playersEl = h('ul', { class: 'game-players' });
  const stage = h('div', { class: 'game-stage' });
  const banner = h('div', { class: 'banner banner--warn', hidden: true });
  const overlay = h('div', { class: 'result-overlay', hidden: true });
  const chat = createChat(session, {
    onIncoming: () => {
      sound('notify');
      if (!chatOpen) {
        unread++;
        chatBadge.textContent = String(unread);
        chatBadge.hidden = false;
      }
    },
  });
  const chatAside = h('aside', { class: 'game-chat card' }, chat.el);

  const menuBtns = [
    h('button', { class: 'btn btn-sm btn-outline', type: 'button', onclick: onRules }, 'Regler'),
    chatBtn,
  ];
  if (v.isHost) {
    menuBtns.push(h('button', {
      class: 'btn btn-sm btn-ghost', type: 'button',
      onclick: async () => {
        if (await confirmDialog('Afslut spillet?', 'Spillet stoppes for alle, og I vender tilbage til lobbyen.', 'Afslut spil', { danger: true })) session.returnToLobby();
      },
    }, 'Til lobby'));
  }
  menuBtns.push(h('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: onLeave }, 'Forlad'));

  root.append(
    h('header', { class: 'game-topbar' },
      h('div', { class: 'game-title' },
        h('span', { class: 'game-title-art', html: meta.art }),
        h('div', {},
          h('h1', {}, meta.name),
          h('button', {
            class: 'code-pill', type: 'button', title: 'Kopiér lobbykode',
            onclick: async () => {
              if (await copyText(v.roomId)) toast('Lobbykoden er kopieret.', 'ok');
            },
          }, v.roomId))),
      statusText,
      h('div', { class: 'game-menu' }, connEl, ...menuBtns)),
    banner,
    h('div', { class: `game-body${chatOpen ? ' chat-open' : ''}` },
      h('aside', { class: 'game-sidebar card' }, h('h2', { class: 'card-title' }, 'Spillere'), playersEl),
      stage,
      chatAside),
    overlay);

  const body = root.querySelector('.game-body');
  chatBtn.addEventListener('click', () => {
    chatOpen = !chatOpen;
    body.classList.toggle('chat-open', chatOpen);
    chatBtn.setAttribute('aria-expanded', String(chatOpen));
    if (chatOpen) {
      unread = 0;
      chatBadge.hidden = true;
      chat.scrollToEnd();
      chat.focus();
    }
  });

  const nameOf = (id) => nameLookup(v.players)(id);
  const ui = game.createUI(stage, {
    myId: v.myId,
    nameOf,
    act: (action) => session.act(action),
    sound,
    toast,
    confirm: (title, text, okLabel) => confirmDialog(title, text, okLabel),
  });

  function renderPlayers(pub) {
    clear(playersEl);
    const turnId = pub ? game.turnPlayer?.(pub) : null;
    for (const p of v.players) {
      const seat = pub ? game.seatColor?.(pub, p.id) : null;
      const isTurn = turnId === p.id;
      playersEl.append(h('li', { class: `game-player${isTurn ? ' is-turn' : ''}${p.connected ? '' : ' offline'}`, style: seat ? { '--seat': seat } : null },
        avatarEl(p, 38),
        h('div', { class: 'grow' },
          h('div', { class: 'player-name' }, p.name, p.id === v.myId ? h('span', { class: 'muted' }, ' (dig)') : null, p.isHost ? h('span', { class: 'host-mark', title: 'Vært' }, ' 👑') : null),
          h('div', { class: 'player-sub' }, pub ? game.playerSummary?.(pub, p.id) || '' : '')),
        isTurn ? h('span', { class: 'turn-tag' }, '▶ Tur') : null,
        p.connected ? null : h('span', { class: 'tag tag-warn' }, 'Afbrudt')));
    }
  }

  function renderConn() {
    const states = {
      connecting: ['Forbinder', 'wait'],
      connected: ['Forbundet', 'ok'],
      reconnecting: ['Genopretter forbindelse', 'warn'],
      lost: ['Forbindelse mistet', 'err'],
    };
    const [label, cls] = states[v.connection] || states.connecting;
    connEl.className = `conn-pill conn-${cls}`;
    connEl.textContent = label;

    const gone = v.players.filter((p) => !p.connected);
    if (v.connection === 'reconnecting') {
      banner.hidden = false;
      banner.textContent = 'Forbindelsen til værten er afbrudt. Prøver at genoprette forbindelsen…';
    } else if (gone.length) {
      banner.hidden = false;
      banner.textContent = `${gone.map((p) => p.name).join(', ')} har mistet forbindelsen. Spillet venter på at ${gone.length > 1 ? 'de' : 'spilleren'} kommer tilbage${v.isHost ? ' – eller gå til lobbyen for at stoppe.' : '.'}`;
    } else banner.hidden = true;
  }

  function renderResult() {
    const r = v.result;
    if (!r) {
      overlay.hidden = true;
      resultShownFor = null;
      return;
    }
    if (resultShownFor === r) return;
    resultShownFor = r;
    const iWon = r.winners.includes(v.myId);
    const draw = r.winners.length === 0;
    sound(iWon ? 'win' : draw ? 'notify' : 'lose');
    const winners = r.winners.map(nameOf).join(' og ');
    clear(overlay);
    overlay.append(h('div', { class: `result-card ${iWon ? 'won' : ''}`, role: 'dialog', 'aria-label': 'Spillet er slut' },
      h('div', { class: 'result-trophy', 'aria-hidden': 'true' }, iWon ? '🏆' : draw ? '🤝' : '🎲'),
      h('h2', {}, iWon ? 'Du vandt!' : draw ? 'Uafgjort!' : `${winners} vandt!`),
      h('p', {}, r.text),
      h('div', { class: 'btn-row center' },
        v.isHost
          ? h('button', { class: 'btn btn-gold btn-lg', type: 'button', onclick: () => session.returnToLobby() }, 'Spil igen')
          : h('p', { class: 'muted' }, 'Venter på at værten starter en ny runde…'),
        h('button', { class: 'btn', type: 'button', onclick: () => (overlay.hidden = true) }, 'Se brættet'),
        h('button', { class: 'btn btn-ghost', type: 'button', onclick: onLeave }, 'Forlad'))));
    overlay.hidden = false;
  }

  function update() {
    const g = v.game;
    renderConn();
    if (!g || !g.pub) {
      statusText.textContent = 'Indlæser spillet…';
      renderPlayers(null);
      return;
    }
    if (g.version !== lastVersion) {
      lastVersion = g.version;
      try {
        ui.update({ pub: g.pub, priv: g.priv, events: g.events || [] });
      } catch (err) {
        console.error('[Brætspil] Fejl ved visning af spillet', err);
      }
      const mine = game.turnPlayer?.(g.pub) === v.myId;
      if (mine && !lastTurnWasMine) {
        sound('turn');
        if (document.hidden) document.title = '● Din tur – GrejsAlley Brætspil';
      }
      lastTurnWasMine = mine;
    }
    const text = game.statusText(g.pub, v.myId, nameOf);
    statusText.textContent = text;
    statusText.classList.toggle('my-turn', lastTurnWasMine);
    renderPlayers(g.pub);
    renderResult();
  }

  const onVisible = () => {
    if (!document.hidden) document.title = 'GrejsAlley – Brætspil';
  };
  document.addEventListener('visibilitychange', onVisible);

  update();
  return {
    update,
    destroy() {
      ui.destroy?.();
      chat.destroy();
      document.removeEventListener('visibilitychange', onVisible);
      document.title = 'GrejsAlley – Brætspil';
    },
  };
}
