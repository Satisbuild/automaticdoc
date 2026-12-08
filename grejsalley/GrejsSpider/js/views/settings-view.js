// GrejsSpider – indstillinger.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { confirmDialog, toast } from '../ui/ui.js';
import { getSettings, updateSettings, resetSettings, CHOICES } from '../settings.js';
import { backBar } from './common.js';
import { play } from '../sound.js';

export function render(root, app) {
  const page = h('div.page.settings-page');

  const toggle = (key, label, desc, after) => {
    const input = h('input', { type: 'checkbox', role: 'switch', checked: getSettings()[key] });
    input.addEventListener('change', () => {
      updateSettings({ [key]: input.checked });
      if (after) after(input.checked);
    });
    return h('label.set-row', h('span.set-text', h('b', label), desc ? h('small', desc) : null), h('span.switch', input, h('i')));
  };

  const select = (key, label, desc) => {
    const sel = h(
      'select',
      { 'aria-label': label },
      CHOICES[key].map(([v, l]) => h('option', { value: v, selected: getSettings()[key] === v }, l))
    );
    sel.addEventListener('change', () => updateSettings({ [key]: sel.value }));
    return h('label.set-row', h('span.set-text', h('b', label), desc ? h('small', desc) : null), sel);
  };

  /** Valg med små forhåndsvisninger (bordfarve / kortbagside). */
  const swatches = (key, label, kind) => {
    const group = h('div.swatches', { role: 'radiogroup', 'aria-label': label });
    const paint = () =>
      group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === getSettings()[key])));
    for (const [v, l] of CHOICES[key]) {
      group.append(
        h(
          'button.swatch',
          { type: 'button', role: 'radio', dataset: { v }, title: l, onclick: () => (updateSettings({ [key]: v }), paint()) },
          h(`span.sw-prev.sw-${kind}`, { dataset: { [kind]: v } }),
          h('span.sw-label', l)
        )
      );
    }
    paint();
    return h('div.set-row.col', h('span.set-text', h('b', label)), group);
  };

  const card = (title, ...rows) => h('section.set-card', h('h2', title), ...rows);

  page.append(
    backBar(app),
    h('h1.page-title', 'Indstillinger'),
    card(
      'Udseende',
      select('theme', 'Tema', 'Mørkt eller lyst tema for menuer og knapper.'),
      swatches('table', 'Bordfarve', 'table'),
      swatches('cardBack', 'Kortbagside', 'back'),
      select('cardDesign', 'Kortdesign', 'Store tal er lettere at læse på små skærme.')
    ),
    card(
      'Lyd og bevægelse',
      toggle('sound', 'Lyd', 'Korte, diskrete lydeffekter.', (on) => on && play('flip')),
      toggle('animations', 'Animationer', 'Bløde bevægelser ved flytning, uddeling og vending.'),
      select('reducedMotion', 'Reduceret bevægelse', 'Slår animationer fra, hvis dit system eller du ønsker færre bevægelser.'),
      toggle('winAnimation', 'Vinderanimation', 'En afdæmpet fejring, når du vinder.')
    ),
    card(
      'Spil',
      toggle(
        'winnableDeals',
        'Kun vindbare spil',
        'Computeren spiller hvert nyt spil igennem, før det deles ud, så du ved, at det kan vindes. Gælder fra næste nye spil.'
      ),
      toggle('showHelp', 'Hjælpetekster', 'Vis en besked, når der ikke er flere gode træk.'),
      toggle('tapToMove', 'Ét tryk flytter', 'Tryk på et kort for at flytte det direkte til den bedste plads i stedet for at vælge det først.'),
      toggle('allowNegativeScore', 'Vis negativ score', 'Ellers vises scoren aldrig under 0.'),
      toggle('autosave', 'Automatisk gemning', 'Gem spillet efter hvert træk, så det kan fortsættes senere.', (on) => {
        if (on) {
          app.save();
          toast('Spillet gemmes automatisk igen.');
        } else {
          app.clearSave();
          toast('Automatisk gemning er slået fra. Det gemte spil er fjernet.');
        }
      })
    ),
    h(
      'div.page-actions',
      h('button.btn.ghost', {
        type: 'button',
        html: `${icon('undo')}<span>Nulstil indstillinger</span>`,
        onclick: async () => {
          const ok = await confirmDialog({ title: 'Nulstil indstillinger?', text: 'Alle indstillinger sættes tilbage til standard. Spil og statistik påvirkes ikke.', ok: 'Nulstil' });
          if (!ok) return;
          resetSettings();
          app.save();
          toast('Indstillingerne er nulstillet.');
          app.go('indstillinger');
        },
      })
    )
  );
  root.append(page);
  return null;
}
