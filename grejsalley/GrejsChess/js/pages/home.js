// Forsiden: hurtig start, fortsæt parti, dagens opgave, næste lektion, tal og seneste aktivitet.

import { h, mount, fmtDate } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { db, profile, streakFrom } from '../storage.js';
import { getActive } from '../chess/active.js';
import { dailyPuzzle } from '../puzzles/puzzle-store.js';
import { miniBoard } from '../ui/mini-board.js';
import { nextLesson } from './learn.js';
import { courseById } from '../data/lessons.js';
import { avatarFor, botAvatar } from '../ui/avatars.js';
import { botById, BOTS } from '../engine/bot-profiles.js';
import { THEME_LABEL } from '../puzzles/puzzle-runner.js';
import { outcomeOf } from './history.js';

const FEED_ICON = { games: 'board', puzzles: 'puzzle', lessons: 'grad' };

export default {
  title: 'Hjem',
  async render(root) {
    const p = profile.get();
    const [lessonRows, days, feed, dailyDone, games] = await Promise.all([
      db.getAll('lessons'), db.meta('activityDays', {}), db.meta('activityFeed', []), db.meta('dailyDone', {}), db.getAll('games'),
    ]);
    const done = new Map(lessonRows.map((r) => [r.id, r]));
    const next = nextLesson(done);
    const streak = streakFrom(days);
    const act = getActive();
    const running = act && !act.ctrl.over ? act.ctrl : null;
    const { key, puzzle } = dailyPuzzle();
    const dailySolved = !!dailyDone[key];
    let lastBot = null;
    try {
      lastBot = botById(localStorage.getItem('grejsChess_lastBot_v1'));
    } catch {
      /* ignorér */
    }
    const suggested = lastBot || BOTS.slice().sort((a, b) => Math.abs(a.rating - p.rating) - Math.abs(b.rating - p.rating))[0];
    const recent = games.sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, 4);
    const hour = new Date().getHours();
    const greet = hour < 10 ? 'Godmorgen' : hour < 18 ? 'Hej' : 'Godaften';

    const continueCard = running ? h('a', { class: 'card card-link continue-card row', href: '#/game' },
      h('span', { class: 'card-icon' }, icon('play', { size: 26 })),
      h('div', { class: 'grow' }, h('div', { class: 'small faint' }, 'Parti i gang'),
        h('h2', {}, `${running.players.w.name} – ${running.players.b.name}`),
        h('div', { class: 'small muted' }, `${Math.ceil(running.game.ply / 2)} træk spillet · ${running.turn === 'w' ? 'hvid' : 'sort'} er i trækket`)),
      miniBoard(running.game.fen, { size: 96, orientation: running.myColor || 'w', lastMove: running.game.lastMove })) : null;

    mount(root,
      h('section', { class: 'hero card' },
        h('div', { class: 'row hero-top' }, avatarFor(p, 'lg'),
          h('div', { class: 'grow' }, h('h1', {}, `${greet}, ${p.name}!`),
            h('p', { class: 'muted' }, streak ? `Du har trænet ${streak} ${streak === 1 ? 'dag' : 'dage'} i træk. Bliv ved!` : 'Klar til et parti skak?'),
            h('div', { class: 'row wrap small' }, h('span', { class: 'chip green' }, `Lokal rating ${p.rating}`), h('span', { class: 'chip' }, `Opgaver ${p.puzzleRating}`), streak ? h('span', { class: 'chip gold' }, icon('fire', { size: 14 }), ` ${streak}`) : null))),
        h('div', { class: 'hero-actions' },
          h('a', { class: 'btn btn-primary btn-xl', href: '#/bots' }, icon('bot', { size: 24 }), 'Spil mod computer'),
          h('a', { class: 'btn btn-xl', href: '#/friend' }, icon('users', { size: 24 }), 'Spil mod en ven'),
          h('a', { class: 'btn btn-xl', href: '#/play' }, icon('board', { size: 24 }), 'Flere spilformer'))),

      continueCard,

      h('div', { class: 'grid grid-3 section' },
        // Dagens opgave
        h('a', { class: 'card card-link stack home-card', href: '#/puzzles?tab=daily' },
          h('div', { class: 'row between' }, h('h2', {}, 'Dagens opgave'), dailySolved ? h('span', { class: 'chip green' }, icon('check', { size: 14 }), ' Løst') : h('span', { class: 'chip gold' }, 'Ny')),
          puzzle ? miniBoard(puzzle.fen, { size: 220, orientation: puzzle.fen.split(' ')[1] }) : h('p', { class: 'muted' }, 'Ingen opgaver fundet.'),
          puzzle ? h('div', { class: 'small muted' }, `${puzzle.fen.split(' ')[1] === 'w' ? 'Hvid' : 'Sort'} trækker · ${(puzzle.themes || []).slice(0, 2).map((t) => THEME_LABEL[t] || t).join(', ')}`) : null),
        // Næste lektion
        next ? h('a', { class: 'card card-link stack home-card', href: `#/learn?lesson=${next.id}` },
          h('div', { class: 'row between' }, h('h2', {}, 'Næste lektion'), h('span', { class: 'chip' }, `Niveau ${courseById(next.course).level}`)),
          h('div', { class: 'home-lesson' }, icon('grad', { size: 54 })),
          h('b', {}, next.title), h('div', { class: 'small muted' }, `${courseById(next.course).title} · ${next.minutes} min`),
          h('span', { class: 'btn btn-primary btn-sm' }, icon('play', { size: 16 }), done.size ? 'Fortsæt' : 'Start'))
          : h('a', { class: 'card card-link stack home-card', href: '#/learn' }, h('h2', {}, 'Lær skak'), icon('trophy', { size: 54 }), h('p', {}, 'Alle lektioner er gennemført. Flot!')),
        // Foreslået bot
        suggested ? h('a', { class: 'card card-link stack home-card', href: `#/bots?bot=${suggested.id}` },
          h('div', { class: 'row between' }, h('h2', {}, lastBot ? 'Revanche?' : 'Foreslået bot'), h('span', { class: 'chip' }, `ca. ${suggested.rating}`)),
          h('div', { class: 'home-bot' }, botAvatar(suggested, 'lg')),
          h('b', {}, suggested.name), h('div', { class: 'small muted clamp-2' }, suggested.bio),
          h('span', { class: 'btn btn-primary btn-sm' }, icon('play', { size: 16 }), 'Spil')) : null),

      h('div', { class: 'grid grid-2 section' },
        h('section', { class: 'card stack' }, h('div', { class: 'row between' }, h('h2', {}, 'Seneste partier'), h('a', { class: 'small', href: '#/history' }, 'Se alle')),
          recent.length ? recent.map((g) => {
            const o = outcomeOf(g);
            return h('a', { class: 'lesson-row', href: `#/analysis?game=${encodeURIComponent(g.id)}` },
              h('span', { class: `lesson-ic ${o || ''}` }, icon(o === 'won' ? 'trophy' : o === 'lost' ? 'x' : 'handshake', { size: 16 })),
              h('span', { class: 'grow' }, `${g.white} – ${g.black}`), h('span', { class: 'chip' }, g.resultTag || '*'), h('span', { class: 'small faint' }, fmtDate(g.date)));
          }) : h('p', { class: 'muted small' }, 'Ingen partier endnu. Dit første parti venter!')),
        h('section', { class: 'card stack' }, h('h2', {}, 'Seneste aktivitet'),
          feed.length ? feed.slice(0, 6).map((f) => h('a', { class: 'lesson-row', href: safeLink(f.link) },
            h('span', { class: 'lesson-ic' }, icon(FEED_ICON[f.kind] || 'star', { size: 16 })),
            h('span', { class: 'grow' }, String(f.title || '')), f.sub ? h('span', { class: 'small faint' }, String(f.sub)) : null,
            h('span', { class: 'small faint' }, fmtDate(f.at, { day: 'numeric', month: 'short' }))))
            : h('p', { class: 'muted small' }, 'Her kan du se dine seneste partier, opgaver og lektioner.'))),

      h('div', { class: 'grid grid-4 section' },
        quick('puzzle', 'Opgaver', 'Ratede, temaer og Puzzle Rush', '#/puzzles'),
        quick('target', 'Træning', 'Åbninger, slutspil og klassikere', '#/practice'),
        quick('analysis', 'Analyse', 'Analysér stillinger og partier', '#/analysis'),
        quick('chart', 'Statistik', 'Rating, resultater og badges', '#/stats')));
    return null;
  },
};

const quick = (ic, title, text, href) => h('a', { class: 'card card-link stack-sm', href }, h('span', { class: 'card-icon' }, icon(ic)), h('b', {}, title), h('span', { class: 'small muted' }, text));

/** Kun interne hash-links fra aktivitetslisten. */
function safeLink(link) {
  return typeof link === 'string' && /^#\/[\w?=&%.-]*$/.test(link) ? link : '#/';
}
