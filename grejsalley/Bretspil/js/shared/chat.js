// Chat-komponent til lobby og spil. Beskeder vises altid som TEKST (textContent),
// så ingen kan indsætte HTML eller scripts via chatten.

import { h } from './dom.js';
import { LIMITS } from '../config.js';

export function createChat(session, { onIncoming, title = 'Chat' } = {}) {
  const list = h('ol', { class: 'chat-list', 'aria-live': 'polite', 'aria-label': 'Chatbeskeder' });
  const input = h('input', {
    class: 'input', type: 'text', maxlength: LIMITS.chatLength,
    placeholder: 'Skriv en besked…', 'aria-label': 'Chatbesked', autocomplete: 'off',
  });
  const form = h('form', {
    class: 'chat-form',
    onsubmit: (e) => {
      e.preventDefault();
      const t = input.value.trim();
      if (!t) return;
      session.sendChat(t);
      input.value = '';
    },
  }, input, h('button', { class: 'btn btn-gold', type: 'submit' }, 'Send'));

  const el = h('div', { class: 'chat' }, h('div', { class: 'chat-head' }, title), list, form);

  const time = (ts) => new Date(ts).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });

  function add(m) {
    const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
    const li = m.system
      ? h('li', { class: 'chat-system' }, m.text)
      : h('li', { class: `chat-msg${m.from === session.view.myId ? ' mine' : ''}` },
          h('span', { class: 'chat-meta' },
            h('b', { style: { color: m.color } }, m.name),
            h('time', {}, time(m.ts))),
          h('span', { class: 'chat-text' }, m.text));
    list.append(li);
    while (list.children.length > LIMITS.chatHistory) list.firstChild.remove();
    if (nearBottom || m.from === session.view.myId) list.scrollTop = list.scrollHeight;
  }

  session.view.chat.forEach(add);
  requestAnimationFrame(() => (list.scrollTop = list.scrollHeight));

  const onChat = (e) => {
    add(e.detail);
    if (!e.detail.system && e.detail.from !== session.view.myId) onIncoming?.(e.detail);
  };
  session.addEventListener('chat', onChat);

  return {
    el,
    focus: () => input.focus(),
    scrollToEnd: () => (list.scrollTop = list.scrollHeight),
    destroy: () => session.removeEventListener('chat', onChat),
  };
}
