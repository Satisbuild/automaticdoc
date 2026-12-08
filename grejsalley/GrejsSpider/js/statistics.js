// GrejsSpider – lokal statistik og personlige rekorder.
//
// Et spil tæller først, når det er afsluttet: enten vundet, eller eksplicit
// opgivet af spilleren. Et spil, der bare forlades, tæller ikke.

import { KEYS, read, write, remove } from './storage.js';

const SUIT_KEYS = ['1', '2', '4'];
const RECENT_MAX = 30;

function emptyBucket() {
  return {
    played: 0,
    won: 0,
    totalScore: 0, // sum af slutscore for afsluttede spil
    bestScore: null,
    fastestMs: null,
    fewestMoves: null,
    sets: 0, // færdige sekvenser i afsluttede spil
    streak: 0,
    bestStreak: 0,
  };
}

export function emptyStats() {
  return { bySuits: { 1: emptyBucket(), 2: emptyBucket(), 4: emptyBucket() }, recent: [] };
}

function num(v, fallback) {
  return Number.isFinite(v) ? v : fallback;
}

function sanitize(raw) {
  const out = emptyStats();
  if (!raw || typeof raw !== 'object') return out;
  for (const k of SUIT_KEYS) {
    const b = raw.bySuits && raw.bySuits[k];
    if (!b) continue;
    const t = out.bySuits[k];
    for (const f of Object.keys(t)) t[f] = num(b[f], t[f]);
  }
  if (Array.isArray(raw.recent)) {
    out.recent = raw.recent
      .filter((r) => r && SUIT_KEYS.includes(String(r.suits)) && Number.isFinite(r.score))
      .slice(0, RECENT_MAX);
  }
  return out;
}

let lastLoadCorrupt = false;

export function loadStats() {
  const r = read(KEYS.stats);
  lastLoadCorrupt = !r.ok;
  return sanitize(r.ok ? r.data : null);
}

export function statsWereCorrupt() {
  return lastLoadCorrupt;
}

export function resetStats() {
  remove(KEYS.stats);
}

/**
 * Registrerer et afsluttet spil. Returnerer { stats, records } hvor records
 * angiver nye personlige rekorder (bedste score, hurtigst, færrest træk).
 */
export function recordGame(result, stats = loadStats()) {
  const key = String(result.suits);
  const b = stats.bySuits[key];
  if (!b) return { stats, records: {} };
  const records = {};
  b.played += 1;
  b.totalScore += result.score;
  b.sets += result.sets;
  if (result.won) {
    b.won += 1;
    b.streak += 1;
    b.bestStreak = Math.max(b.bestStreak, b.streak);
    if (b.bestScore == null || result.score > b.bestScore) {
      records.score = b.bestScore != null;
      b.bestScore = result.score;
    }
    if (b.fastestMs == null || result.ms < b.fastestMs) {
      records.time = b.fastestMs != null;
      b.fastestMs = result.ms;
    }
    if (b.fewestMoves == null || result.moves < b.fewestMoves) {
      records.moves = b.fewestMoves != null;
      b.fewestMoves = result.moves;
    }
  } else {
    b.streak = 0;
  }
  stats.recent.unshift({
    date: Date.now(),
    suits: result.suits,
    won: !!result.won,
    score: result.score,
    ms: Math.round(result.ms),
    moves: result.moves,
    sets: result.sets,
  });
  stats.recent = stats.recent.slice(0, RECENT_MAX);
  write(KEYS.stats, stats);
  // Kun "rigtige" forbedringer tæller som ny rekord (ikke det allerførste resultat).
  for (const k of Object.keys(records)) if (!records[k]) delete records[k];
  return { stats, records };
}

/** Samlede tal på tværs af sværhedsgrader. */
export function totals(stats) {
  const t = emptyBucket();
  for (const k of SUIT_KEYS) {
    const b = stats.bySuits[k];
    t.played += b.played;
    t.won += b.won;
    t.totalScore += b.totalScore;
    t.sets += b.sets;
    if (b.bestScore != null) t.bestScore = Math.max(t.bestScore ?? -Infinity, b.bestScore);
    if (b.fastestMs != null) t.fastestMs = Math.min(t.fastestMs ?? Infinity, b.fastestMs);
    if (b.fewestMoves != null) t.fewestMoves = Math.min(t.fewestMoves ?? Infinity, b.fewestMoves);
    t.bestStreak = Math.max(t.bestStreak, b.bestStreak);
  }
  return t;
}

export function winRate(b) {
  return b.played ? Math.round((b.won / b.played) * 100) : 0;
}

export function averageScore(b) {
  return b.played ? Math.round(b.totalScore / b.played) : null;
}
