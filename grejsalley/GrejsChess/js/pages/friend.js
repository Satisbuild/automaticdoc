// "Spil mod en ven": opret eller deltag i en lobby (PeerJS), vælg farver og tid, start.

import { h, mount, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast, copyText, openModal } from '../ui/ui.js';
import { profile, settings } from '../storage.js';
import { FriendSession, currentFriend, hasSavedFriendSession } from '../multiplayer/friend-session.js';
import { normalizeCode, inviteLink } from '../multiplayer/peer.js';
import { describeTimeControl } from '../chess/clock.js';
import { timePicker } from './setup-common.js';
import { avatarFor } from '../ui/avatars.js';

export default {
  title: 'Spil mod en ven',
  async render(root, params, { go }) {
    let s = currentFriend();
    if (!s && hasSavedFriendSession()) {
      mount(root, h('div', { class: 'card' }, h('div', { class: 'row' }, h('span', { class: 'spinner' }), 'Genopretter forbindelsen til din ven …')));
      s = await FriendSession.restore();
    }
    let offs = [];
    const unbind = () => {
      offs.forEach((f) => f());
      offs = [];
    };

    const renderStart = () => {
      unbind();
      const p = profile.get();
      const nameIn = h('input', { class: 'input', type: 'text', maxlength: 20, value: p.name, 'aria-label': 'Dit navn' });
      const tp = timePicker(settings.get().defaultTime || '10+0');
      let hostColor = 'random';
      const colorSeg = h('div', { class: 'seg' });
      const drawColors = () => mount(colorSeg, [['w', 'Hvid'], ['random', 'Tilfældig'], ['b', 'Sort']].map(([v, l]) => h('button', {
        type: 'button', class: hostColor === v ? 'on' : '', onclick: () => {
          hostColor = v;
          drawColors();
        },
      }, l)));
      drawColors();
      const codeIn = h('input', { class: 'input mono code-input', type: 'text', maxlength: 80, placeholder: 'Fx K7M2QX', value: params.join || '', 'aria-label': 'Lobbykode eller invitationslink' });
      const joinName = h('input', { class: 'input', type: 'text', maxlength: 20, value: p.name, 'aria-label': 'Dit navn' });
      const busy = (btn, on, text) => {
        btn.disabled = on;
        mount(btn, on ? h('span', { class: 'spinner' }) : null, text);
      };
      const saveName = (v) => {
        const n = v.trim().replace(/\s+/g, ' ').slice(0, 20);
        if (n && n !== profile.get().name) profile.set({ name: n });
      };
      const hostBtn = h('button', {
        class: 'btn btn-primary btn-lg btn-block', type: 'button', onclick: async () => {
          saveName(nameIn.value);
          busy(hostBtn, true, 'Opretter lobby …');
          try {
            s = await FriendSession.host({ tc: tp.get(), hostColor, fen: null });
            renderLobby();
          } catch (err) {
            toast(err.message, 'error', 7000);
            busy(hostBtn, false, 'Opret lobby');
          }
        },
      }, 'Opret lobby');
      const joinBtn = h('button', {
        class: 'btn btn-blue btn-lg btn-block', type: 'button', onclick: async () => {
          const code = normalizeCode(codeIn.value);
          if (!code) {
            toast('Koden skal være 6 tegn (bogstaver og tal) – eller indsæt hele invitationslinket.', 'error');
            codeIn.focus();
            return;
          }
          saveName(joinName.value);
          busy(joinBtn, true, 'Forbinder …');
          try {
            s = await FriendSession.join(code);
            renderLobby();
          } catch (err) {
            toast(err.message, 'error', 8000);
            busy(joinBtn, false, 'Deltag');
          }
        },
      }, 'Deltag');
      mount(root,
        h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Spil mod en ven'),
          h('p', {}, 'Opret en lobby og send koden eller linket til din ven. Partiet går direkte mellem jeres browsere.'))),
        params.join ? h('div', { class: 'notice', style: { marginBottom: '16px' } }, icon('link'), h('div', {},
          h('b', {}, 'Du er inviteret! '), 'Tjek dit navn og tryk på "Deltag".')) : null,
        h('div', { class: 'grid grid-2' },
          h('div', { class: 'card stack' }, h('div', { class: 'row' }, h('span', { class: 'card-icon' }, icon('plus')), h('h2', {}, 'Opret lobby')),
            h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Dit navn'), nameIn),
            h('div', {}, h('div', { class: 'field-label' }, 'Jeg spiller'), colorSeg),
            h('details', { class: 'more', open: true }, h('summary', {}, icon('clock', { size: 16 }), ' Tidskontrol'), tp.el),
            hostBtn),
          h('div', { class: `card stack ${params.join ? 'highlight' : ''}` }, h('div', { class: 'row' }, h('span', { class: 'card-icon' }, icon('link')), h('h2', {}, 'Deltag i en lobby')),
            h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Kode eller link'), codeIn),
            h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'Dit navn'), joinName),
            joinBtn)),
        helpCard());
      if (params.join) joinBtn.focus();
    };

    const renderLobby = () => {
      unbind();
      if (!s) return renderStart();
      const on = (type, fn) => {
        s.addEventListener(type, fn);
        offs.push(() => s.removeEventListener(type, fn));
      };
      const draw = () => {
        if (s.status === 'closed') return renderStart();
        const isHost = s.role === 'host';
        const link = inviteLink(s.code);
        const p = profile.get();
        const players = h('div', { class: 'lobby-players' },
          h('div', { class: 'lobby-player' }, avatarFor(p, 'md'), h('div', {}, h('b', {}, `${s.myName} (dig)`), h('div', { class: 'small faint' }, isHost ? 'Vært' : 'Gæst'))),
          h('div', { class: 'lobby-vs' }, 'mod'),
          s.oppName
            ? h('div', { class: 'lobby-player' }, h('span', { class: 'avatar md', style: { background: '#3b7dd8' } }, icon('users', { size: 26 })),
              h('div', {}, h('b', {}, s.oppName), h('div', { class: 'small faint' }, isHost ? (s.guestReady ? 'Klar ✓' : 'Ikke klar endnu') : 'Vært')))
            : h('div', { class: 'lobby-player waiting' }, h('span', { class: 'spinner' }), h('span', { class: 'muted' }, 'Venter på din ven …')));
        const cfg = s.config;
        const colorText = { w: 'hvid', b: 'sort', random: 'tilfældig farve' };
        const cfgText = isHost
          ? `Du spiller ${colorText[cfg.hostColor]} · ${describeTimeControl(cfg.tc)}`
          : `Du spiller ${cfg.hostColor === 'random' ? 'tilfældig farve' : colorText[cfg.hostColor === 'w' ? 'b' : 'w']} · ${describeTimeControl(cfg.tc)}`;
        const statusText = s.statusText();
        const actions = h('div', { class: 'row' });
        if (s.ctrl) {
          actions.append(h('a', { class: 'btn btn-primary btn-lg', href: '#/game' }, icon('play'), s.ctrl.over ? 'Se partiet' : 'Gå til partiet'));
        } else if (isHost) {
          actions.append(h('button', {
            class: 'btn btn-primary btn-lg', type: 'button', disabled: !(s.status === 'connected' && s.guestReady), onclick: () => s.startGame(),
          }, icon('play'), 'Start parti'));
          actions.append(h('button', {
            class: 'btn', type: 'button', onclick: () => {
              const tp = timePicker(cfg.tc);
              let col = cfg.hostColor;
              const seg = h('div', { class: 'seg' });
              const dr = () => mount(seg, [['w', 'Hvid'], ['random', 'Tilfældig'], ['b', 'Sort']].map(([v, l]) => h('button', {
                type: 'button', class: col === v ? 'on' : '', onclick: () => {
                  col = v;
                  dr();
                },
              }, l)));
              dr();
              openModal({
                title: 'Indstillinger for partiet',
                content: h('div', { class: 'stack' }, h('div', {}, h('div', { class: 'field-label' }, 'Jeg spiller'), seg), tp.el),
                actions: [{ label: 'Annullér' }, { label: 'Gem', kind: 'primary', onClick: () => s.setConfig({ tc: tp.get(), hostColor: col }) }],
              });
            },
          }, icon('settings', { size: 18 }), 'Skift indstillinger'));
        } else {
          actions.append(h('button', {
            class: `btn btn-lg ${s.guestReady ? '' : 'btn-primary'}`, type: 'button', disabled: s.status !== 'connected',
            onclick: () => s.setReady(!s.guestReady),
          }, icon('check'), s.guestReady ? 'Klar – venter på værten' : 'Jeg er klar'));
        }
        actions.append(h('button', {
          class: 'btn btn-ghost', type: 'button', onclick: () => {
            s.leave();
            s = null;
            renderStart();
          },
        }, 'Forlad lobby'));

        mount(root,
          h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, isHost ? 'Din lobby' : 'Lobby'), h('p', {}, cfgText))),
          statusText ? h('div', { class: `notice ${s.status === 'error' || s.status === 'lost' ? 'warn' : ''}`, style: { marginBottom: '16px' } },
            icon(s.status === 'error' ? 'info' : 'wifi'), h('div', {}, statusText)) : null,
          h('div', { class: 'grid grid-2' },
            h('div', { class: 'card stack' },
              isHost ? h('div', { class: 'stack' },
                h('div', { class: 'field-label' }, 'Lobbykode'),
                h('div', { class: 'code-display', 'aria-label': `Kode ${s.code.split('').join(' ')}` }, s.code),
                h('div', { class: 'row' },
                  h('button', { class: 'btn btn-primary', type: 'button', onclick: () => copyText(link, 'Invitationslinket') }, icon('link', { size: 18 }), 'Kopiér link'),
                  h('button', { class: 'btn', type: 'button', onclick: () => copyText(s.code, 'Koden') }, icon('copy', { size: 18 }), 'Kopiér kode'),
                  navigator.share ? h('button', {
                    class: 'btn', type: 'button', onclick: () => navigator.share({ title: 'Skak på GrejsChess', text: `Spil skak med mig! Kode: ${s.code}`, url: link }).catch(() => {}),
                  }, icon('external', { size: 18 }), 'Del') : null),
                h('p', { class: 'small faint' }, 'Send linket til din ven. Lobbyen er åben, så længe denne fane er åben.'))
                : h('div', { class: 'stack' }, h('div', { class: 'field-label' }, 'Forbundet til lobby'), h('div', { class: 'code-display' }, s.code)),
              players, actions),
            chatCard(s, on)),
          helpCard());
      };
      on('status', draw);
      on('lobby', draw);
      on('request', draw);
      draw();
    };

    if (s && s.status !== 'closed') renderLobby();
    else renderStart();
    return () => unbind();
  },
};

function chatCard(s, on) {
  const log = h('div', { class: 'chat-log', role: 'log', 'aria-live': 'polite', style: { minHeight: '180px', maxHeight: '260px' } });
  const line = (m) => {
    log.append(h('div', { class: m.sys ? 'sys' : m.me ? 'me' : '' }, m.from ? h('b', {}, `${m.from}: `) : null, m.text));
    log.scrollTop = log.scrollHeight;
  };
  s.chatHistory.forEach(line);
  on('chat', (e) => line(e.detail));
  on('system', (e) => line({ text: e.detail.text, sys: true }));
  const input = h('input', { class: 'input', type: 'text', maxlength: 200, placeholder: 'Skriv en besked …', 'aria-label': 'Chatbesked' });
  return h('div', { class: 'card stack' }, h('h3', {}, icon('chat', { size: 18 }), ' Chat'), log,
    h('form', {
      class: 'chat-form', style: { padding: 0 }, onsubmit: (e) => {
        e.preventDefault();
        const t = input.value.trim();
        if (!t) return;
        if (s.sendChat(t)) {
          line({ from: 'Dig', text: t, me: true });
          input.value = '';
        } else toast('Vent lidt, før du skriver igen (eller ingen forbindelse).');
      },
    }, input, h('button', { class: 'btn', type: 'submit' }, 'Send')),
    h('p', { class: 'small faint' }, 'Beskeder vises som ren tekst, højst 200 tegn.'));
}

function helpCard() {
  return h('details', { class: 'card section help-card' },
    h('summary', {}, icon('info', { size: 18 }), ' Sådan virker spil mod en ven – og hvorfor det nogle gange fejler'),
    h('div', { class: 'stack', style: { marginTop: '12px' } },
      h('p', {}, 'GrejsChess har ingen egen server. Til at finde hinanden bruges den gratis signaleringstjeneste ', h('b', {}, 'PeerJS Cloud'),
        '. Derefter sendes trækkene direkte mellem jeres browsere via WebRTC.'),
      h('p', {}, 'Der sendes kun: dit navn, din lokale rating, trækkene, uret og chatbeskeder. Ingen konti, ingen adgangskoder.'),
      h('p', {}, 'Begge browsere tjekker hvert træk med de samme regler. Værten styrer uret. Mister I forbindelsen, står uret stille, og gæsten prøver at genforbinde i op til 2 minutter. Genindlæser du siden i samme fane, prøver GrejsChess at genoprette partiet.'),
      h('p', {}, h('b', {}, 'Begrænsninger: '), 'På nogle firma-, skole- og mobilnetværk kan en direkte forbindelse være blokeret. Så skal trafikken gå gennem et TURN-relæ. GrejsChess bruger PeerJS\' offentlige TURN-servere, som kan være langsomme eller utilgængelige. Virker det ikke, så prøv et andet netværk (fx hjemmenettet i stedet for mobildata).'),
      h('p', { class: 'small faint' }, 'Siden skal åbnes via HTTPS (eller localhost), og spil mod en ven kræver internetforbindelse.')));
}
