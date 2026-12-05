// GrejsHvemErHvem – brugerflade.

import { h, s, clear, add } from '../../shared/dom.js';
import { CHARACTERS, QUESTIONS, drawCharacter } from './characters.js';

function portrait(c, cls = '') {
  return s('svg', { viewBox: '0 0 100 110', class: `gw-portrait ${cls}`, 'aria-hidden': 'true' }, drawCharacter(s, c));
}

export function createUI(root, api) {
  let pub = null;
  let priv = null;
  let picked = null; // valgt figur i vælg-fasen
  let guessMode = false;
  const draft = { text: '', question: QUESTIONS[0].id, focus: false };

  const grid = h('div', { class: 'gw-grid', role: 'list' });
  const cards = CHARACTERS.map((c) => {
    const btn = h('button', { class: 'gw-card', type: 'button', role: 'listitem', 'aria-label': c.name },
      h('span', { class: 'gw-card-inner' },
        h('span', { class: 'gw-face' }, portrait(c), h('span', { class: 'gw-name' }, c.name)),
        h('span', { class: 'gw-back', 'aria-hidden': 'true' }, 'G')));
    btn.addEventListener('click', () => onCard(c.id));
    grid.append(btn);
    return btn;
  });

  const panel = h('div', { class: 'action-panel gw-panel' });
  root.append(h('div', { class: 'board-wrap gw-board' }, grid), panel);

  function onCard(id) {
    if (!pub) return;
    if (pub.phase === 'choose' && priv && priv.secret === null) {
      picked = id;
      render();
      return;
    }
    if (pub.phase === 'play' && guessMode) {
      const c = CHARACTERS[id];
      const warning = pub.settings.wrongGuess === 'lose' ? 'Er det forkert, taber du runden.' : 'Er det forkert, mister du turen.';
      api.confirm(`Gæt på ${c.name}?`, warning, 'Gæt').then((yes) => {
        if (!yes) return;
        guessMode = false;
        api.act({ type: 'guess', charId: id });
      });
      return;
    }
    if (pub.phase === 'play' || pub.phase === 'roundOver') {
      api.act({ type: 'toggle', charId: id });
      api.sound('flip');
    }
  }

  const myTurn = () => pub.turn === api.myId;
  const oppId = () => pub.players.find((p) => p !== api.myId);

  function renderCards() {
    const elim = new Set(priv?.eliminated || []);
    const reveal = pub.roundResult?.secrets;
    cards.forEach((btn, id) => {
      btn.classList.toggle('down', elim.has(id) && pub.phase !== 'choose');
      btn.classList.toggle('picked', pub.phase === 'choose' && picked === id && priv?.secret === null);
      btn.classList.toggle('mine', priv?.secret === id);
      btn.classList.toggle('guessable', guessMode && !elim.has(id));
      btn.classList.toggle('revealed', !!reveal && reveal[oppId()] === id);
    });
    grid.classList.toggle('guess-mode', guessMode);
  }

  function secretBox() {
    if (priv?.secret == null) return null;
    const c = CHARACTERS[priv.secret];
    return h('div', { class: 'gw-secret' }, portrait(c, 'small'), h('div', {}, h('small', {}, 'Din hemmelige figur'), h('strong', {}, c.name)));
  }

  function scoreLine() {
    const me = api.myId;
    return h('div', { class: 'gw-score' },
      h('span', {}, `Runde ${pub.round}`),
      h('span', {}, `Stilling: ${pub.scores[me] ?? 0}–${pub.scores[oppId()] ?? 0}`),
      h('span', {}, `Først til ${pub.target}`));
  }

  function logBox() {
    const ol = h('ol', { class: 'game-log gw-log' });
    for (const e of [...pub.log].reverse()) {
      const ans = e.answer === null ? h('em', { class: 'ans wait' }, 'venter…') : h('em', { class: `ans ${e.answer ? 'yes' : 'no'}` }, e.answer ? 'Ja' : 'Nej');
      ol.append(h('li', {}, h('b', {}, `${api.nameOf(e.by)}: `), e.text, ' ', ans));
    }
    return ol;
  }

  function render() {
    clear(panel);
    add(panel, scoreLine());

    if (pub.phase === 'choose') {
      if (priv?.secret === null) {
        add(panel, h('p', { class: 'action-hint' }, 'Vælg den figur, din modstander skal gætte. Klik på en figur og bekræft.'));
        const c = picked != null ? CHARACTERS[picked] : null;
        add(panel, h('button', {
          class: 'btn btn-gold btn-lg', type: 'button', disabled: !c,
          onclick: () => {
            api.act({ type: 'choose', charId: picked });
            picked = null;
          },
        }, c ? `Vælg ${c.name}` : 'Vælg en figur'));
      } else {
        add(panel, secretBox());
        add(panel, h('p', { class: 'action-hint' }, pub.chosen[oppId()] ? 'Starter…' : `Venter på at ${api.nameOf(oppId())} vælger sin figur…`));
      }
    } else if (pub.phase === 'play') {
      add(panel, secretBox());
      add(panel, h('p', { class: 'gw-remaining' }, `Du har ${pub.remaining[api.myId]} figurer tilbage · ${api.nameOf(oppId())} har ${pub.remaining[oppId()]}`));

      if (pub.pending && pub.pending.from !== api.myId) {
        add(panel, h('div', { class: 'gw-question' },
          h('small', {}, `${api.nameOf(pub.pending.from)} spørger:`),
          h('strong', {}, pub.pending.text),
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn btn-gold', type: 'button', onclick: () => api.act({ type: 'answer', yes: true }) }, 'Ja'),
            h('button', { class: 'btn', type: 'button', onclick: () => api.act({ type: 'answer', yes: false }) }, 'Nej'))));
      } else if (pub.pending) {
        add(panel, h('p', { class: 'action-hint' }, `Venter på at ${api.nameOf(oppId())} svarer…`));
      } else if (myTurn()) {
        // Panelet tegnes om ved hver opdatering (fx når modstanderen vender kort),
        // så valg, kladde og fokus gemmes i `draft` og sættes ind igen.
        const sel = h('select', {
          class: 'input', 'aria-label': 'Hurtigspørgsmål',
          onchange: (e) => (draft.question = e.target.value),
        }, QUESTIONS.map((q) => h('option', { value: q.id, selected: q.id === draft.question }, q.text)));
        const free = h('input', {
          class: 'input', type: 'text', maxlength: 120, placeholder: 'Eller skriv dit eget spørgsmål…', 'aria-label': 'Eget spørgsmål',
          oninput: (e) => (draft.text = e.target.value),
          onfocus: () => (draft.focus = true),
          onblur: () => (draft.focus = false),
        });
        free.value = draft.text;
        if (draft.focus) {
          requestAnimationFrame(() => {
            free.focus();
            free.setSelectionRange(free.value.length, free.value.length);
          });
        }
        add(panel, 
          h('div', { class: 'gw-ask' },
            h('label', { class: 'field-label' }, 'Hurtigspørgsmål (besvares automatisk)'),
            h('div', { class: 'input-row' }, sel, h('button', { class: 'btn btn-gold', type: 'button', onclick: () => api.act({ type: 'ask', questionId: sel.value }) }, 'Spørg')),
            h('label', { class: 'field-label' }, 'Eget spørgsmål (modstanderen svarer)'),
            h('form', {
              class: 'input-row',
              onsubmit: (e) => {
                e.preventDefault();
                if (!free.value.trim()) return;
                api.act({ type: 'ask', text: free.value });
                draft.text = '';
                draft.focus = false;
              },
            }, free, h('button', { class: 'btn', type: 'submit' }, 'Spørg'))),
          h('button', {
            class: `btn btn-block ${guessMode ? 'btn-danger' : 'btn-outline'}`, type: 'button',
            onclick: () => {
              guessMode = !guessMode;
              render();
            },
          }, guessMode ? 'Annullér gæt' : 'Gæt figuren'),
          guessMode ? h('p', { class: 'action-hint warn' }, 'Klik på den figur, du tror det er.') : null);
      } else {
        guessMode = false;
        add(panel, h('p', { class: 'action-hint' }, `${api.nameOf(pub.turn)} tænker over et spørgsmål…`));
      }
      add(panel, h('p', { class: 'action-hint subtle' }, 'Klik på figurer for at vende dem ned, når du har udelukket dem.'));
    } else if (pub.phase === 'roundOver') {
      guessMode = false;
      const r = pub.roundResult;
      const iWon = r.winner === api.myId;
      const oppSecret = CHARACTERS[r.secrets[oppId()]];
      add(panel, h('div', { class: `gw-round ${iWon ? 'won' : 'lost'}` },
        h('strong', {}, iWon ? 'Du vandt runden!' : `${api.nameOf(r.winner)} vandt runden`),
        h('p', {}, r.reason === 'wrong-guess' ? 'Afgjort ved et forkert gæt.' : 'Figuren blev gættet.'),
        h('div', { class: 'gw-reveal' },
          h('div', {}, portrait(oppSecret, 'small'), h('small', {}, `${api.nameOf(oppId())} havde`), h('b', {}, oppSecret.name)),
          priv?.secret != null ? h('div', {}, portrait(CHARACTERS[priv.secret], 'small'), h('small', {}, 'Du havde'), h('b', {}, CHARACTERS[priv.secret].name)) : null)));
      if (!pub.matchWinner) {
        add(panel, h('button', { class: 'btn btn-gold btn-lg', type: 'button', onclick: () => api.act({ type: 'nextRound' }) }, 'Næste runde'));
      }
    }

    add(panel, h('h4', { class: 'panel-title' }, 'Spørgsmål og svar'), logBox());
    renderCards();
  }

  return {
    update({ pub: p, priv: pr, events }) {
      pub = p;
      priv = pr;
      if (pub.phase !== 'choose') picked = null;
      if (!myTurn() || pub.pending) guessMode = false;
      for (const e of events) {
        if (e.kind === 'answer') api.sound(e.answer ? 'yes' : 'no');
        if (e.kind === 'ask' && e.by !== api.myId) api.sound('notify');
        if (e.kind === 'guess-right') api.sound(e.by === api.myId ? 'win' : 'lose');
        if (e.kind === 'guess-wrong') api.sound('error');
      }
      render();
    },
    destroy() {},
  };
}
