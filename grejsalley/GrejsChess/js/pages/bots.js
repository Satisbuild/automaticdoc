// "Spil mod computer": vælg en GrejsBot og indstil partiet.

import { h, mount, clear } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast, switchControl } from '../ui/ui.js';
import { settings, profile, db } from '../storage.js';
import { BOTS, CATEGORIES, botById, botRating, styleOf } from '../engine/bot-profiles.js';
import { botAvatar } from '../ui/avatars.js';
import { GameController } from '../chess/game-session.js';
import { setActive } from '../chess/active.js';
import { engine } from '../engine/stockfish-manager.js';
import { timePicker, colorPicker, fenPicker } from './setup-common.js';

const LAST_BOT = 'grejsChess_lastBot_v1';

export default {
  title: 'Spil mod computer',
  wide: true,
  async render(root, params, { go }) {
    const st = settings.get();
    const p = profile.get();
    const adaptive = await db.meta('adaptiveRatings', {});
    const games = await db.getAll('games');
    const results = {};
    for (const g of games) {
      const id = g.opponent?.botId;
      if (!id || g.score == null) continue;
      results[id] = results[id] || { w: 0, d: 0, l: 0 };
      results[id][g.score === 1 ? 'w' : g.score === 0 ? 'l' : 'd']++;
    }
    let selected = botById(params.bot) || botById(localStorage.getItem(LAST_BOT)) || BOTS.find((b) => b.rating && b.rating >= p.rating - 150) || BOTS[2];
    const ratingOf = (bot) => botRating(bot, { playerRating: p.rating, adaptiveRating: adaptive[bot.id] });

    // Varm motoren op i baggrunden, så første træk ikke venter på indlæsning.
    engine('play').init().catch(() => {});

    const list = h('div', { class: 'bot-list' });
    const detail = h('aside', { class: 'bot-detail card' });

    const renderList = () => {
      clear(list);
      for (const cat of CATEGORIES) {
        const bots = BOTS.filter((b) => b.category === cat.id);
        if (!bots.length) continue;
        list.append(h('div', { class: 'bot-cat' },
          h('div', { class: 'bot-cat-head' }, h('h3', {}, cat.name), h('span', { class: 'chip' }, cat.range), h('span', { class: 'small faint grow' }, cat.desc)),
          h('div', { class: 'bot-grid' }, bots.map((b) => h('button', {
            type: 'button', class: `bot-tile ${b === selected ? 'on' : ''}`, 'aria-pressed': b === selected ? 'true' : 'false',
            title: `${b.name} (${ratingOf(b)})`, onclick: () => {
              selected = b;
              renderList();
              renderDetail();
              if (matchMedia('(max-width: 900px)').matches) detail.scrollIntoView({ behavior: 'smooth' });
            },
          }, botAvatar(b, 'md'), h('span', { class: 'bot-tile-name' }, b.name), h('span', { class: 'small faint' }, String(ratingOf(b))))))));
      }
    };

    let tp;
    let cp;
    let fp;
    const assist = { ...st.botAssist };
    const renderDetail = () => {
      const b = selected;
      const r = ratingOf(b);
      const rec = results[b.id];
      tp = timePicker('none');
      cp = colorPicker(st.preferredColor || 'random');
      fp = fenPicker();
      const assistBox = h('div', { class: 'stack', style: { gap: '0' } },
        [['evalBar', 'Evalueringsbjælke'], ['hints', 'Tip'], ['threats', 'Vis trusler'], ['feedback', 'Trækfeedback'], ['comments', 'Botkommentarer'], ['takebacks', 'Tillad fortryd']]
          .map(([k, label]) => switchControl({ label, checked: !!assist[k], onChange: (v) => { assist[k] = v; } })));
      mount(detail,
        h('div', { class: 'bot-hero' }, botAvatar(b, 'lg'), h('div', {},
          h('h2', {}, b.name),
          h('div', { class: 'row' }, h('span', { class: 'chip green' }, `Styrke ${r}`), h('span', { class: 'chip' }, styleOf(b).label),
            b.adaptive ? h('span', { class: 'chip blue' }, b.adaptive === 'coach' ? 'Træner' : 'Adaptiv') : null),
          rec ? h('p', { class: 'small faint', style: { marginTop: '6px' } }, `Dine resultater: ${rec.w} sejre · ${rec.d} remis · ${rec.l} tab`) : null)),
        h('p', { class: 'muted', style: { margin: '12px 0' } }, b.bio),
        b.adaptive ? h('p', { class: 'small faint' }, b.adaptive === 'coach'
          ? 'GrejsCoach spiller lidt over din lokale rating og forklarer, når du laver fejl.'
          : 'Styrken justeres efter hvert parti: vinder du, bliver den stærkere.') : null,
        h('div', { class: 'stack' },
          h('div', {}, h('div', { class: 'field-label' }, 'Jeg spiller'), cp.el),
          h('details', { class: 'more' }, h('summary', {}, icon('clock', { size: 16 }), ' Tidskontrol'), tp.el),
          h('details', { class: 'more' }, h('summary', {}, icon('bulb', { size: 16 }), ' Hjælp under partiet'), assistBox),
          h('details', { class: 'more' }, h('summary', {}, icon('edit', { size: 16 }), ' Startstilling'), fp.el)),
        h('button', { class: 'btn btn-primary btn-xl btn-block', type: 'button', style: { marginTop: '16px' }, onclick: start }, 'Spil'),
        h('p', { class: 'small faint', style: { marginTop: '8px', textAlign: 'center' } }, 'Styrken er et cirka-niveau – ikke en officiel rating.'));
    };

    const start = () => {
      let fen;
      try {
        fen = fp.get();
      } catch {
        toast('Ret FEN-stillingen først.', 'error');
        return;
      }
      const b = selected;
      const me = cp.resolve();
      const botColor = me === 'w' ? 'b' : 'w';
      const r = ratingOf(b);
      const pl = profile.get();
      const players = {
        [me]: { kind: 'human', name: pl.name },
        [botColor]: { kind: 'bot', name: b.name, botId: b.id, rating: r },
      };
      localStorage.setItem(LAST_BOT, b.id);
      const ctrl = new GameController({ mode: 'bot', players, timeControl: tp.get(), assist: { ...assist }, fen, botRatings: { [botColor]: r } });
      engine('play').newGame();
      setActive(ctrl);
      go('game');
    };

    renderList();
    renderDetail();
    mount(root,
      h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Spil mod computer'),
        h('p', {}, 'Vælg en GrejsBot. Hver bot har sin egen stil – fra den kaotiske begynder til den nådesløse maskine.'))),
      h('div', { class: 'bots-layout' }, list, detail));
    return null;
  },
};
