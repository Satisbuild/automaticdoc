// GrejsSpider – regler og hjælp.

import { h } from '../ui/dom.js';
import { SCORING } from '../scoring.js';
import { DIFFICULTIES } from '../deck.js';
import { suitBadge } from './new-game.js';
import { backBar } from './common.js';

export function render(root, app) {
  const sign = (n) => (n > 0 ? `+${n}` : `${n}`);
  const sec = (title, ...body) => h('section.rule-sec', h('h2', title), ...body);
  const kbd = (k) => h('kbd', k);

  const page = h(
    'div.page.rules-page',
    backBar(app),
    h('h1.page-title', 'Regler'),
    h('p.lead', 'Målet i Spider Solitaire er at samle alle 104 kort i otte komplette rækker fra konge ned til es i samme kulør. Hver færdig række fjernes automatisk fra bordet.'),

    sec(
      'Sværhedsgrader',
      h(
        'ul.diff-list',
        DIFFICULTIES.map((d) => h('li', suitBadge(d.suits), h('b', `${d.label} (${d.short})`), h('span', d.desc)))
      ),
      h('p', 'Uanset sværhedsgrad bruges altid 104 kort – svarende til to kortspil uden jokere.')
    ),

    sec(
      'Opstilling',
      h(
        'ul',
        h('li', 'Der er ti kolonner. De fire første får seks kort, de seks sidste får fem kort.'),
        h('li', 'Kun det øverste kort i hver kolonne vender opad fra start.'),
        h('li', 'De resterende 50 kort ligger i bunken øverst til venstre og deles ud senere – ti ad gangen.')
      )
    ),

    sec(
      'Flytning af kort',
      h(
        'ul',
        h('li', 'Et åbent kort kan lægges på et kort, der er præcis én højere – fx en 7\'er på en 8\'er. Kuløren er ligegyldig for selve placeringen.'),
        h('li', 'Flere kort kan kun flyttes samlet, hvis de danner en faldende række i samme kulør, fx 9♠ 8♠ 7♠.'),
        h('li', 'Du må godt bygge rækker med blandede kulører, men de kan ikke flyttes samlet.'),
        h('li', 'En tom kolonne kan modtage ethvert åbent kort eller en gyldig række.'),
        h('li', 'Når et skjult kort bliver frit, vendes det automatisk.')
      ),
      h('p.muted', 'Du kan trække kortene med mus eller finger – eller trykke på et kort for at vælge det og derefter trykke på den kolonne, det skal flyttes til. Dobbeltklik flytter et valgt kort til den bedste ledige plads.')
    ),

    sec(
      'Uddeling fra bunken',
      h(
        'ul',
        h('li', 'Tryk på bunken eller "Del ud" for at lægge ét nyt, åbent kort på hver af de ti kolonner.'),
        h('li', 'Der kan kun deles ud, når alle kolonner har mindst ét kort.'),
        h('li', 'Der er fem uddelinger i alt.')
      )
    ),

    sec(
      'Sejr',
      h('p', 'Når du har samlet en hel række fra konge til es i samme kulør, flyttes den op til de færdige sekvenser. Når alle otte er samlet, har du vundet.'),
      h('p', 'Hvis du går i stå, erklæres spillet ikke tabt automatisk – du kan altid fortryde, dele ud eller starte et nyt spil. Et spil tæller kun som tabt i statistikken, hvis du selv vælger at opgive det.')
    ),

    sec(
      'Point',
      h(
        'table.score-table',
        h(
          'tbody',
          h('tr', h('td', 'Startscore'), h('td.num', String(SCORING.start))),
          h('tr', h('td', 'Hvert træk mellem kolonner'), h('td.num', sign(SCORING.move))),
          h('tr', h('td', 'Hver uddeling fra bunken'), h('td.num', sign(SCORING.deal))),
          h('tr', h('td', 'Hver færdig sekvens (K–A)'), h('td.num', sign(SCORING.completedSet)))
        )
      ),
      h('p', 'Fortryd gendanner hele den tidligere stilling – også scoren. Et træk, der fortrydes, koster altså ikke point, men det er heller ikke gratis at gentage det. Scoren vises aldrig under 0, medmindre du vælger det i indstillingerne.')
    ),

    sec(
      'Hjælp',
      h(
        'ul',
        h('li', h('b', 'Kun vindbare spil'), ' (slået til som standard): computeren spiller hvert nyt spil igennem, før det deles ud, så du ved, at det kan vindes. Kortene blandes stadig helt tilfældigt – der vælges blot kun blandt blandinger, der kan vindes. Et vindbart spil har et ✓ ved sværhedsgraden.'),
        h('li', h('b', 'Tip'), ' viser det bedste træk, computeren kan finde, og fremhæver kortet og destinationen. Tryk igen for flere forslag. Tip flytter aldrig kort selv.'),
        h('li', h('b', 'Fortryd'), ' kan bruges så mange gange, historikken rækker – også efter du har genindlæst siden.'),
        h('li', h('b', 'Pause'), ' stopper uret og skjuler kortene. Uret stopper også, når fanen ikke er synlig.'),
        h('li', 'Spillet gemmes automatisk efter hvert træk, så du kan lukke siden og fortsætte senere.')
      )
    ),

    sec(
      'Tastatur',
      h(
        'table.keys',
        h(
          'tbody',
          h('tr', h('td', kbd('Tab'), ' / ', kbd('←'), kbd('→')), h('td', 'Gå til bordet og vælg kolonne')),
          h('tr', h('td', kbd('Enter'), ' / ', kbd('Mellemrum')), h('td', 'Vælg kort i kolonnen – eller flyt de valgte kort hertil')),
          h('tr', h('td', kbd('↑'), kbd('↓')), h('td', 'Vælg flere eller færre kort i kolonnen')),
          h('tr', h('td', kbd('Esc')), h('td', 'Fortryd valget')),
          h('tr', h('td', kbd('Ctrl'), '+', kbd('Z'), ' / ', kbd('U')), h('td', 'Fortryd')),
          h('tr', h('td', kbd('H')), h('td', 'Tip')),
          h('tr', h('td', kbd('D')), h('td', 'Del ud')),
          h('tr', h('td', kbd('P')), h('td', 'Pause / fortsæt')),
          h('tr', h('td', kbd('N')), h('td', 'Nyt spil'))
        )
      )
    )
  );
  root.append(page);
  return null;
}
