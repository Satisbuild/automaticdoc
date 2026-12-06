// Opgavedata og -resultater: valg af næste opgave, dagens opgave, lokal opgaverating.

import { PUZZLES } from '../data/puzzles.js';
import { db, profile, newRating, pushRatingHistory, logActivity } from '../storage.js';
import { localDateKey } from '../ui/dom.js';
import { checkBadges } from '../profile/records.js';

export { PUZZLES };
export const puzzleById = (id) => PUZZLES.find((p) => p.id === id) || null;

export async function allRecords() {
  const rows = await db.getAll('puzzles');
  return new Map(rows.map((r) => [r.id, r]));
}

/** Dagens opgave: fast for den lokale dato, virker offline. */
export function dailyPuzzle(date = new Date()) {
  const key = localDateKey(date);
  let x = 2166136261;
  for (let i = 0; i < key.length; i++) x = Math.imul(x ^ key.charCodeAt(i), 16777619) >>> 0;
  const pool = PUZZLES.filter((p) => p.rating >= 900 && p.rating <= 1800);
  const list = pool.length ? pool : PUZZLES;
  return { key, puzzle: list[x % list.length] };
}

/** Næste vurderede opgave nær spillerens opgaverating, helst en ikke-løst. */
export async function nextRated(exclude = new Set()) {
  const rating = profile.get().puzzleRating;
  const recs = await allRecords();
  const fresh = PUZZLES.filter((p) => !recs.get(p.id)?.attempts && !exclude.has(p.id));
  const pool = fresh.length ? fresh : PUZZLES.filter((p) => !exclude.has(p.id));
  const sorted = pool.slice().sort((a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating));
  const near = sorted.slice(0, Math.max(1, Math.min(12, sorted.length)));
  return near[Math.floor(Math.random() * near.length)] || PUZZLES[0];
}

/** Gem et forsøg. rated: påvirker opgaveratingen. Returnerer { before, after }. */
export async function saveAttempt(pz, { solved, clean, rated = false, mode = 'rated' }) {
  const rec = (await db.get('puzzles', pz.id)) || { id: pz.id, attempts: 0, solved: false, firstTry: null, fav: false };
  const first = !rec.attempts;
  rec.attempts++;
  rec.lastAt = Date.now();
  rec.lastClean = clean;
  if (solved) rec.solved = true;
  if (first) rec.firstTry = clean;
  rec.mode = mode;
  let change = null;
  if (rated && first) {
    const p = profile.get();
    const after = newRating(p.puzzleRating, pz.rating, clean ? 1 : 0, p.puzzleGames);
    change = { before: p.puzzleRating, after };
    rec.ratingChange = after - p.puzzleRating;
    profile.set({ puzzleRating: after, puzzleGames: p.puzzleGames + 1 });
    await pushRatingHistory('puzzle', after);
  }
  await db.put('puzzles', rec);
  if (solved) await logActivity('puzzles', mode === 'daily' ? { title: 'Dagens opgave løst', sub: (pz.themes || []).slice(0, 2).join(', '), link: '#/puzzles?tab=daily' } : null);
  await checkBadges();
  return change;
}

export async function toggleFavorite(id) {
  const rec = (await db.get('puzzles', id)) || { id, attempts: 0, solved: false, firstTry: null, fav: false };
  rec.fav = !rec.fav;
  await db.put('puzzles', rec);
  return rec.fav;
}

export function themeCounts() {
  const map = new Map();
  for (const p of PUZZLES) for (const t of p.themes || []) map.set(t, (map.get(t) || 0) + 1);
  return map;
}
