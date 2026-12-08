// GrejsSpider – dialog til nyt spil (sværhedsgrad + bekræftelse).

import { h } from '../ui/dom.js';
import { openDialog } from '../ui/ui.js';
import { DIFFICULTIES } from '../deck.js';
import { getSettings } from '../settings.js';
import { recordGame } from '../statistics.js';
import { displayScore } from '../scoring.js';

/** Små kortsymboler, der viser antal kulører. */
export function suitBadge(n) {
  const sym = { 1: '♠', 2: '♠♥', 4: '♠♥♦♣' }[n];
  return h('span.suit-badge', { 'aria-hidden': 'true' }, [...sym].map((s) => h(`span.${'♥♦'.includes(s) ? 'red' : 'black'}`, s)));
}

/** Registrerer det aktuelle spil som opgivet (tabt) i statistikken. */
export function recordAbandon(app) {
  const s = app.session;
  if (!s || s.recorded || s.state.won) return;
  s.recorded = true;
  recordGame({
    suits: s.state.suitCount,
    won: false,
    score: displayScore(s.state.score, getSettings().allowNegativeScore),
    ms: s.elapsed,
    moves: s.state.moves,
    sets: s.state.completed.length,
  });
}

/**
 * Åbner dialogen. Starter selv det nye spil, hvis spilleren bekræfter.
 * Returnerer true, hvis et nyt spil blev startet.
 */
export async function newGameDialog(app, { preset } = {}) {
  const inProgress = app.hasProgress();
  let suits = preset || getSettings().lastSuits || 1;
  let countLoss = false;

  const result = await openDialog({
    title: 'Nyt spil',
    className: 'new-game-dialog',
    build: (close) => {
      const options = DIFFICULTIES.map((d) => {
        const input = h('input', { type: 'radio', name: 'suits', value: d.suits, checked: d.suits === suits });
        input.addEventListener('change', () => (suits = d.suits));
        return h(
          'label.diff-option',
          input,
          h('span.diff-card', suitBadge(d.suits), h('b', d.label), h('small', d.short), h('span.diff-desc', d.desc))
        );
      });
      const warn = inProgress
        ? h(
            'div.dialog-warn',
            h('p', 'Du har et spil i gang. Det bliver erstattet af det nye spil.'),
            h(
              'label.check',
              h('input', { type: 'checkbox', onchange: (e) => (countLoss = e.target.checked) }),
              h('span', 'Registrér det nuværende spil som tabt i statistikken')
            ),
            h('p.muted.small', 'Ellers tæller det forladte spil hverken som sejr eller nederlag.')
          )
        : null;
      return [
        h('fieldset.diff-options', h('legend.sr-only', 'Sværhedsgrad'), options),
        warn,
        h(
          'div.dialog-actions',
          h('button.btn.ghost', { type: 'button', onclick: () => close(false) }, 'Annullér'),
          h('button.btn.primary', { type: 'button', 'data-autofocus': true, onclick: () => close(true) }, inProgress ? 'Start nyt spil' : 'Start spil')
        ),
      ];
    },
  });
  if (!result) return false;
  if (inProgress && countLoss) recordAbandon(app);
  app.newGame(suits);
  return true;
}
