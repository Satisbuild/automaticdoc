// GrejsSpider – fælles byggeklodser til undersiderne.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

/** "Tilbage til spillet" eller "Til forsiden" afhængigt af, om der er et spil i gang. */
export function backBar(app) {
  const toGame = app.hasActiveGame() && app.previousRoute === 'spil';
  return h(
    'div.back-bar',
    h('a.btn.ghost.small', { href: toGame ? '#/spil' : '#/', html: `${icon('back')}<span>${toGame ? 'Tilbage til spillet' : 'Til forsiden'}</span>` }),
    app.hasActiveGame() && !toGame ? h('a.btn.small', { href: '#/spil', html: `${icon('continue')}<span>Fortsæt spil</span>` }) : null
  );
}
