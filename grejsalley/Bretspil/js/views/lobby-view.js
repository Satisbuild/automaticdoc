// Lobbyvisning: invitation, spillere, klar-status, indstillinger og chat.

import { h, clear, add } from '../shared/dom.js';
import { avatarEl, copyText, toast } from '../shared/ui.js';
import { createChat } from '../shared/chat.js';
import { inviteLink } from '../router.js';

export function createLobbyView(root, { session, game, meta, onLeave, onRules, sound }) {
  const v = session.view;
  clear(root);

  const statusEl = h('span', { class: 'conn-pill' });
  const playersList = h('ul', { class: 'player-list' });
  const countEl = h('p', { class: 'muted small' });
  const settingsBox = h('div', { class: 'settings-list' });
  const actionsBox = h('div', { class: 'lobby-actions' });
  const banner = h('div', { class: 'banner banner--warn', hidden: true });
  const chat = createChat(session, { onIncoming: () => sound('notify') });

  const code = v.roomId;
  const link = inviteLink(code, v.gameId);

  const copyBtn = (label, text, okMsg) => h('button', {
    class: 'btn btn-sm', type: 'button',
    onclick: async () => {
      if (await copyText(text)) toast(okMsg, 'ok');
      else toast('Kunne ikke kopiere – markér og kopiér manuelt.', 'error');
    },
  }, label);

  root.append(
    h('div', { class: 'lobby-head' },
      h('div', { class: 'lobby-art', html: meta.art }),
      h('div', { class: 'grow' },
        h('p', { class: 'eyebrow' }, v.isHost ? 'Du er vært' : 'Lobby'),
        h('h1', {}, meta.name),
        h('p', { class: 'muted' }, `${meta.type} · ${meta.players} spillere`)),
      statusEl),
    banner,
    h('div', { class: 'lobby-layout' },
      h('div', { class: 'lobby-main' },
        h('section', { class: 'card invite-card' },
          h('h2', { class: 'card-title' }, 'Invitér dine venner'),
          h('div', { class: 'invite-row' },
            h('div', { class: 'grow' },
              h('span', { class: 'field-label' }, 'Lobbykode'),
              h('code', { class: 'lobby-code', 'aria-label': `Lobbykode ${code}` }, code)),
            copyBtn('Kopiér kode', code, 'Lobbykoden er kopieret.')),
          h('div', { class: 'invite-row' },
            h('div', { class: 'grow' },
              h('span', { class: 'field-label' }, 'Invitationslink'),
              h('input', { class: 'input input-mono', readonly: true, value: link, onfocus: (e) => e.target.select(), 'aria-label': 'Invitationslink' })),
            copyBtn('Kopiér invitationslink', link, 'Invitationslinket er kopieret.')),
          h('p', { class: 'muted small' }, 'Send linket, eller bed vennerne vælge "Deltag i lobby" og indtaste koden.')),
        h('section', { class: 'card' },
          h('div', { class: 'card-title-row' }, h('h2', { class: 'card-title' }, 'Spillere'), countEl),
          playersList),
        h('section', { class: 'card' },
          h('h2', { class: 'card-title' }, 'Indstillinger'),
          settingsBox),
        actionsBox),
      h('aside', { class: 'lobby-side card' }, chat.el)));

  function renderPlayers() {
    clear(playersList);
    const n = v.players.length;
    const range = v.minPlayers === v.maxPlayers ? `${v.minPlayers}` : `${v.minPlayers}–${v.maxPlayers}`;
    countEl.textContent = `${n} af ${v.maxPlayers} · kræver ${range}`;
    for (const p of v.players) {
      const me = p.id === v.myId;
      playersList.append(h('li', { class: `player-row${p.connected ? '' : ' offline'}` },
        avatarEl(p, 40),
        h('div', { class: 'grow' },
          h('div', { class: 'player-name' }, p.name, me ? h('span', { class: 'muted' }, ' (dig)') : null),
          h('div', { class: 'player-tags' },
            p.isHost ? h('span', { class: 'tag tag-gold' }, '👑 Vært') : null,
            p.isHost ? null : h('span', { class: `tag ${p.ready ? 'tag-ok' : ''}` }, p.ready ? '✓ Klar' : 'Ikke klar'),
            p.connected ? null : h('span', { class: 'tag tag-warn' }, 'Afbrudt'))),
        v.isHost && !me ? h('button', {
          class: 'btn btn-sm btn-ghost', type: 'button', 'aria-label': `Fjern ${p.name}`,
          onclick: () => session.kick(p.id),
        }, 'Fjern') : null));
    }
    for (let i = n; i < v.maxPlayers; i++) {
      playersList.append(h('li', { class: 'player-row empty' }, h('span', { class: 'avatar avatar--empty', 'aria-hidden': 'true' }, '+'), h('span', { class: 'muted' }, 'Ledig plads')));
    }
  }

  let settingsKey = '';
  function renderSettings() {
    // Tegn kun om, når indstillingerne faktisk ændrer sig (så en åben menu ikke lukkes).
    const key = JSON.stringify(v.settings);
    if (key === settingsKey) return;
    settingsKey = key;
    clear(settingsBox);
    const defs = game.rules.settings || [];
    if (!defs.length) settingsBox.append(h('p', { class: 'muted' }, 'Ingen indstillinger for dette spil.'));
    for (const def of defs) {
      const id = `set-${def.key}`;
      const value = v.settings[def.key];
      let control;
      if (def.type === 'toggle') {
        control = h('label', { class: 'switch' },
          h('input', {
            type: 'checkbox', id, checked: !!value, disabled: !v.isHost,
            onchange: (e) => session.updateSettings({ [def.key]: e.target.checked }),
          }),
          h('span', { class: 'switch-track', 'aria-hidden': 'true' }));
      } else {
        control = h('select', {
          class: 'input input-sm', id, disabled: !v.isHost,
          onchange: (e) => session.updateSettings({ [def.key]: e.target.value }),
        }, def.options.map((o) => h('option', { value: o.value, selected: o.value === value }, o.label)));
      }
      settingsBox.append(h('div', { class: 'setting-row' }, h('label', { for: id }, def.label), control));
    }
    if (!v.isHost) settingsBox.append(h('p', { class: 'muted small' }, 'Kun værten kan ændre indstillingerne.'));
  }

  function renderActions() {
    clear(actionsBox);
    const me = session.me;
    if (v.isHost) {
      const c = session.canStart();
      add(actionsBox, 
        h('button', { class: 'btn btn-gold btn-lg', type: 'button', disabled: !c.ok, onclick: () => session.startGame() }, 'Start spil'),
        c.ok ? null : h('span', { class: 'muted small start-reason' }, c.reason));
    } else if (me) {
      add(actionsBox, 
        h('button', { class: `btn btn-lg ${me.ready ? '' : 'btn-gold'}`, type: 'button', onclick: () => session.setReady(!me.ready) }, me.ready ? 'Ikke klar alligevel' : 'Jeg er klar'),
        h('span', { class: 'muted small start-reason' }, 'Værten starter spillet, når alle er klar.'));
    }
    add(actionsBox, 
      h('span', { class: 'grow' }),
      h('button', { class: 'btn btn-outline', type: 'button', onclick: onRules }, 'Regler'),
      h('button', { class: 'btn btn-ghost', type: 'button', onclick: onLeave }, 'Forlad lobby'));
  }

  function renderStatus() {
    const states = {
      connecting: ['Forbinder', 'wait'],
      connected: ['Forbundet', 'ok'],
      reconnecting: ['Genopretter forbindelse', 'warn'],
      lost: ['Forbindelse mistet', 'err'],
    };
    const [label, cls] = states[v.connection] || states.connecting;
    statusEl.className = `conn-pill conn-${cls}`;
    statusEl.textContent = label;
    banner.hidden = v.connection !== 'reconnecting';
    banner.textContent = 'Forbindelsen til værten er afbrudt. Prøver at genoprette forbindelsen…';
  }

  function render() {
    renderStatus();
    renderPlayers();
    renderSettings();
    renderActions();
  }

  render();
  return {
    render,
    destroy: () => chat.destroy(),
  };
}
