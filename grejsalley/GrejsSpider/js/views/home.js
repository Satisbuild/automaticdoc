// GrejsSpider – startside: fortsæt gemt spil, nyt spil, genveje.

import { h, formatTime } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { confirmDialog, toast } from '../ui/ui.js';
import { DIFFICULTIES, difficultyOf, SETS_TO_WIN } from '../deck.js';
import { displayScore } from '../scoring.js';
import { getSettings } from '../settings.js';
import { loadStats, totals, winRate } from '../statistics.js';
import { newGameDialog, suitBadge, recordAbandon } from './new-game.js';

export function render(root, app) {
  const page = h('div.page.home');

  // --- hero
  page.append(
    h(
      'section.hero',
      h('div.hero-art', { 'aria-hidden': 'true' }, miniFan()),
      h(
        'div.hero-text',
        h('p.eyebrow', 'GrejsAlley · Kortspil · Singleplayer'),
        h('h1', 'Grejs', h('span', 'Spider')),
        h('p.lead', 'Det klassiske Spider Solitaire – spil alene, læg kortene i rækkefølge, og ryd hele bordet.')
      )
    )
  );

  // --- beskadiget gemt spil
  if (app.saveError && !app.session) {
    page.append(
      h(
        'div.notice.warn',
        { role: 'alert' },
        h('span', { html: icon('flag') }),
        h('p', app.saveError, ' Du kan slette det og starte et nyt spil.'),
        h(
          'button.btn.small',
          {
            type: 'button',
            onclick: () => {
              app.clearSave();
              toast('Det beskadigede spil er slettet.');
              app.go('');
            },
          },
          'Slet gemt spil'
        )
      )
    );
  }

  // --- fortsæt
  if (app.hasActiveGame()) {
    const s = app.session;
    const st = s.state;
    const d = difficultyOf(st.suitCount);
    page.append(
      h(
        'section.continue-card',
        { 'aria-labelledby': 'cont-h' },
        h(
          'div.continue-info',
          h('h2', { id: 'cont-h' }, 'Fortsæt spil'),
          h(
            'p.continue-meta',
            h('span', suitBadge(d.suits), ` ${d.label}`),
            h('span', `${st.completed.length}/${SETS_TO_WIN} sekvenser`),
            h('span', `${displayScore(st.score, getSettings().allowNegativeScore)} point`),
            h('span', formatTime(s.elapsed)),
            h('span', `${st.moves} træk`)
          ),
          h('div.progress', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': SETS_TO_WIN, 'aria-valuenow': st.completed.length, 'aria-label': 'Færdige sekvenser' },
            h('i', { style: { width: `${(st.completed.length / SETS_TO_WIN) * 100}%` } }))
        ),
        h(
          'div.continue-actions',
          h('button.btn.primary.big', { type: 'button', 'data-autofocus': true, onclick: () => app.go('spil'), html: `${icon('continue')}<span>Fortsæt</span>` }),
          h('button.btn.ghost', {
            type: 'button',
            onclick: async () => {
              const ok = await confirmDialog({
                title: 'Slet gemt spil?',
                text: 'Det igangværende spil slettes og kan ikke genoptages. Det tæller ikke i statistikken.',
                ok: 'Slet spil',
                danger: true,
              });
              if (!ok) return;
              app.discardSession();
              toast('Det gemte spil er slettet.');
              app.go('');
            },
            html: `${icon('trash')}<span>Slet</span>`,
          }),
          h('button.btn.ghost', {
            type: 'button',
            title: 'Afslut spillet og registrér det som tabt',
            onclick: async () => {
              const ok = await confirmDialog({
                title: 'Opgiv spillet?',
                text: 'Spillet afsluttes og registreres som tabt i statistikken.',
                ok: 'Opgiv spil',
                danger: true,
              });
              if (!ok) return;
              recordAbandon(app);
              app.discardSession();
              toast('Spillet er registreret som tabt.');
              app.go('');
            },
            html: `${icon('flag')}<span>Opgiv</span>`,
          })
        )
      )
    );
  }

  // --- nyt spil
  const last = getSettings().lastSuits;
  page.append(
    h(
      'section.new-section',
      { 'aria-labelledby': 'new-h' },
      h('h2', { id: 'new-h' }, app.hasActiveGame() ? 'Eller start et nyt spil' : 'Start et nyt spil'),
      h(
        'div.diff-grid',
        DIFFICULTIES.map((d) =>
          h(
            'button.diff-tile',
            {
              type: 'button',
              class: d.suits === last ? 'last' : '',
              'aria-label': `Nyt spil: ${d.label}, ${d.short}`,
              onclick: () => (app.hasProgress() ? newGameDialog(app, { preset: d.suits }) : app.newGame(d.suits)),
            },
            suitBadge(d.suits),
            h('b', d.label),
            h('small', d.short),
            h('span', d.desc)
          )
        )
      )
    )
  );

  // --- genveje
  const t = totals(loadStats());
  page.append(
    h(
      'nav.quick-links',
      { 'aria-label': 'Mere' },
      h('a.quick', { href: '#/statistik' }, h('span', { html: icon('chart') }), h('b', 'Statistik'),
        h('small', t.played ? `${t.played} spil · ${winRate(t)} % vundet` : 'Ingen spil endnu')),
      h('a.quick', { href: '#/regler' }, h('span', { html: icon('book') }), h('b', 'Regler'), h('small', 'Sådan spiller du')),
      h('a.quick', { href: '#/indstillinger' }, h('span', { html: icon('settings') }), h('b', 'Indstillinger'), h('small', 'Tema, lyd og kort'))
    ),
    h('p.footnote', 'Alt gemmes kun lokalt i din browser. Ingen konto, ingen server, ingen modstandere.')
  );

  root.append(page);
  const focus = page.querySelector('[data-autofocus]');
  if (focus) focus.focus({ preventScroll: true });
  return null;
}

/** Lille vifte af kort til forsiden (ren HTML/CSS). */
function miniFan() {
  const cards = [
    ['K', '♠', 'black'],
    ['Q', '♥', 'red'],
    ['J', '♣', 'black'],
    ['10', '♦', 'red'],
    ['A', '♠', 'black'],
  ];
  return h(
    'div.fan',
    cards.map(([r, s, c], i) =>
      h(`div.fan-card.${c}`, { style: { '--i': i } }, h('span.fc-i', r, h('i', s)), h('span.fc-c', s))
    )
  );
}
