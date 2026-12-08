// GrejsSpider – statistik og personlige rekorder.

import { h, formatTime, formatDate } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { confirmDialog, toast } from '../ui/ui.js';
import { DIFFICULTIES, difficultyOf } from '../deck.js';
import { loadStats, resetStats, totals, winRate, averageScore, statsWereCorrupt } from '../statistics.js';
import { suitBadge } from './new-game.js';
import { backBar } from './common.js';

export function render(root, app) {
  const page = h('div.page.stats-page');
  const stats = loadStats();
  let tab = 'all';

  page.append(backBar(app), h('h1.page-title', 'Statistik'));
  if (statsWereCorrupt()) {
    page.append(h('div.notice.warn', { role: 'alert' }, h('span', { html: icon('flag') }), h('p', 'Den gemte statistik kunne ikke læses og er derfor vist som tom.')));
  }

  const tabs = h('div.tabs', { role: 'tablist', 'aria-label': 'Sværhedsgrad' });
  const panel = h('div.stats-panel', { role: 'tabpanel' });
  const tabDefs = [['all', 'Alle'], ...DIFFICULTIES.map((d) => [String(d.suits), d.label])];
  for (const [id, label] of tabDefs) {
    const b = h('button.tab', { type: 'button', role: 'tab', 'aria-selected': String(id === tab), dataset: { tab: id } }, id === 'all' ? null : suitBadge(+id), label);
    b.addEventListener('click', () => {
      tab = id;
      tabs.querySelectorAll('.tab').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === tab)));
      paint();
    });
    tabs.append(b);
  }

  function paint() {
    const b = tab === 'all' ? totals(stats) : stats.bySuits[tab];
    const avg = averageScore(b);
    const tile = (label, value, ic) => h('div.stat-tile', h('span.st-ico', { html: icon(ic) }), h('span.st-label', label), h('b.st-value', value));
    panel.textContent = '';
    panel.append(
      h(
        'div.tile-grid',
        tile('Spillede spil', b.played, 'cards'),
        tile('Vundne spil', b.won, 'trophy'),
        tile('Sejrsprocent', `${winRate(b)} %`, 'chart'),
        tile('Bedste score', b.bestScore ?? '–', 'trophy'),
        tile('Gennemsnitlig score', avg ?? '–', 'chart'),
        tile('Hurtigste sejr', b.fastestMs != null ? formatTime(b.fastestMs) : '–', 'clock'),
        tile('Færrest træk (sejr)', b.fewestMoves ?? '–', 'undo'),
        tile('Færdige sekvenser i alt', b.sets, 'cards'),
        tile('Længste sejrsstime', b.bestStreak, 'flag')
      )
    );
    const recent = stats.recent.filter((r) => tab === 'all' || String(r.suits) === tab);
    panel.append(h('h2.section-title', 'Seneste spil'));
    if (!recent.length) {
      panel.append(h('p.muted', 'Ingen afsluttede spil endnu. Et spil tæller, når du vinder – eller vælger at opgive det.'));
    } else {
      panel.append(
        h(
          'div.table-box',
          h(
            'table.recent',
            h('thead', h('tr', h('th', 'Dato'), h('th', 'Sværhed'), h('th', 'Resultat'), h('th.num', 'Point'), h('th.num', 'Tid'), h('th.num', 'Træk'), h('th.num', 'Sekv.'))),
            h(
              'tbody',
              recent.map((r) =>
                h(
                  'tr',
                  h('td', formatDate(r.date)),
                  h('td', suitBadge(r.suits), ` ${difficultyOf(r.suits).label}`),
                  h('td', h(`span.pill.${r.won ? 'won' : 'lost'}`, r.won ? 'Vundet' : 'Opgivet')),
                  h('td.num', r.score),
                  h('td.num', formatTime(r.ms)),
                  h('td.num', r.moves),
                  h('td.num', `${r.sets}/8`)
                )
              )
            )
          )
        )
      );
    }
  }

  page.append(
    tabs,
    panel,
    h(
      'div.page-actions',
      h('button.btn.danger.ghost', {
        type: 'button',
        html: `${icon('trash')}<span>Nulstil statistik</span>`,
        onclick: async () => {
          const ok = await confirmDialog({
            title: 'Nulstil statistik?',
            text: 'Alle resultater og rekorder for alle sværhedsgrader slettes permanent. Dit igangværende spil påvirkes ikke.',
            ok: 'Nulstil',
            danger: true,
          });
          if (!ok) return;
          resetStats();
          toast('Statistikken er nulstillet.');
          app.go('statistik');
        },
      })
    )
  );
  paint();
  root.append(page);
  return null;
}
