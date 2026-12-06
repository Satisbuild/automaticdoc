// Gemte partier, lokal rating og badges. Alle tal er LOKALE og ikke officielle ratings.

import { db, profile, newRating, pushRatingHistory, logActivity, streakFrom } from '../storage.js';
import { botById, botRating } from '../engine/bot-profiles.js';
import { timeCategory } from '../chess/clock.js';
import { toast } from '../ui/ui.js';
import { play } from '../ui/sound.js';

/** Gemmer et afsluttet parti fra en GameController. Returnerer posten (med ratingændring). */
export async function saveFinishedGame(ctrl, extra = {}) {
  if (ctrl.saved || !ctrl.over) return null;
  ctrl.saved = true;
  const res = ctrl.result;
  const my = ctrl.myColor;
  const oppColor = my ? (my === 'w' ? 'b' : 'w') : null;
  const opp = oppColor ? ctrl.players[oppColor] : null;
  const score = my ? (res.winner === my ? 1 : res.winner ? 0 : 0.5) : null;
  const rec = {
    id: ctrl.id,
    date: ctrl.endedAt || Date.now(),
    startedAt: ctrl.startedAt,
    duration: ctrl.durationMs(),
    mode: ctrl.mode,
    white: ctrl.players.w.name,
    black: ctrl.players.b.name,
    myColor: my,
    opponent: opp ? { kind: opp.kind, name: opp.name, botId: opp.botId || null, rating: opp.rating ?? null } : null,
    result: res,
    resultTag: ctrl.game.resultTag(),
    score,
    plies: ctrl.game.ply,
    timeControl: ctrl.timeControl,
    category: timeCategory(ctrl.timeControl),
    startFen: ctrl.startFen,
    opening: extra.opening || null,
    pgn: ctrl.pgn(),
    ...extra,
  };

  // Rating mod botter
  if (ctrl.mode === 'bot' && my && opp?.kind === 'bot') {
    const bot = botById(opp.botId);
    const p = profile.get();
    const oppRating = ctrl.botRatings[oppColor] ?? botRating(bot, { playerRating: p.rating });
    const after = newRating(p.rating, oppRating, score, p.ratingGames);
    rec.ratingBefore = p.rating;
    rec.ratingAfter = after;
    rec.opponent.rating = oppRating;
    profile.set({ rating: after, ratingGames: p.ratingGames + 1 });
    await pushRatingHistory('chess', after);
    if (bot?.adaptive === 'adaptive') {
      const ad = await db.meta('adaptiveRatings', {});
      ad[bot.id] = Math.max(150, Math.min(2800, oppRating + (score === 1 ? 80 : score === 0 ? -80 : 0)));
      await db.setMeta('adaptiveRatings', ad);
    }
  }
  try {
    await db.put('games', rec);
  } catch (err) {
    toast(`Partiet kunne ikke gemmes: ${err.message}`, 'error');
  }
  await logActivity('games', { title: `${rec.white} – ${rec.black}`, sub: rec.resultTag, link: `#/analysis?game=${rec.id}` });
  await checkBadges();
  return rec;
}

// ------------------------------------------------------------------ badges

export const BADGES = [
  { id: 'first-game', name: 'Første parti', desc: 'Spil dit første parti.', icon: 'pawn' },
  { id: 'first-win', name: 'Første sejr', desc: 'Vind et parti.', icon: 'trophy' },
  { id: 'first-mate', name: 'Første skakmat', desc: 'Sæt din modstander skakmat.', icon: 'target' },
  { id: 'games-10', name: '10 partier', desc: 'Spil 10 partier.', icon: 'board' },
  { id: 'games-50', name: '50 partier', desc: 'Spil 50 partier.', icon: 'board' },
  { id: 'puzzles-10', name: '10 opgaver', desc: 'Løs 10 opgaver.', icon: 'puzzle' },
  { id: 'puzzles-100', name: '100 opgaver', desc: 'Løs 100 opgaver.', icon: 'puzzle' },
  { id: 'streak-7', name: 'Syv dage i træk', desc: 'Træn syv dage i træk.', icon: 'fire' },
  { id: 'course-1', name: 'Første kursus', desc: 'Gennemfør et helt kursus.', icon: 'grad' },
  { id: 'rush-15', name: 'Lynløser', desc: 'Løs 15 opgaver i én Puzzle Rush.', icon: 'bolt' },
  { id: 'beat-master', name: 'Slå GrejsMester', desc: 'Vind over GrejsMester.', icon: 'medal' },
  { id: 'friend-game', name: 'Venskabskamp', desc: 'Spil et parti mod en ven.', icon: 'users' },
];

export async function computeBadgeState() {
  const games = await db.getAll('games');
  const puzzles = await db.getAll('puzzles');
  const lessons = await db.getAll('lessons');
  const days = await db.meta('activityDays', {});
  const rushBest = (await db.meta('rushBest', {})) || {};
  const coursesDone = await db.meta('coursesDone', []);
  const mine = games.filter((g) => g.myColor);
  const wins = mine.filter((g) => g.score === 1);
  const solved = puzzles.filter((p) => p.solved).length;
  return {
    'first-game': games.length >= 1,
    'first-win': wins.length >= 1,
    'first-mate': wins.some((g) => g.result?.reason === 'mate'),
    'games-10': games.length >= 10,
    'games-50': games.length >= 50,
    'puzzles-10': solved >= 10,
    'puzzles-100': solved >= 100,
    'streak-7': streakFrom(days) >= 7,
    'course-1': coursesDone.length >= 1,
    'rush-15': Object.values(rushBest).some((v) => v >= 15),
    'beat-master': wins.some((g) => g.opponent?.botId === 'grejs-mester'),
    'friend-game': games.some((g) => g.mode === 'friend'),
    _counts: { games: games.length, wins: wins.length, solved, lessons: lessons.filter((l) => l.done).length },
  };
}

/** Tjekker for nye badges og viser en besked. */
export async function checkBadges() {
  const state = await computeBadgeState();
  const earned = await db.meta('badges', {});
  let changed = false;
  for (const b of BADGES) {
    if (state[b.id] && !earned[b.id]) {
      earned[b.id] = Date.now();
      changed = true;
      toast(`Nyt badge: ${b.name}!`, 'success', 5000);
      play('badge');
    }
  }
  if (changed) await db.setMeta('badges', earned);
  return earned;
}
