/* =====================================================================
   GREJSRALLY - core/progression.js
   XP, levels, achievements, daglig udfordring og kosmetiske oplåsninger.
   Samme regler bruges af serveren (autoritativ for konti) og af
   browseren i gæstetilstand.

   VIGTIGT: Intet her påvirker kørslen. Levels og oplåsninger giver kun
   adgang til nye udseender.
   ===================================================================== */
import { TRACKS, TRACK_BY_ID, medalFor } from './tracks.js';
import { CARS } from './cars.js';
import { hashString } from './dmath.js';

export const MAX_LEVEL = 50;

/** Samlet XP, der kræves for at nå `level`. */
export function xpForLevel(level) {
  const l = Math.max(1, Math.min(MAX_LEVEL, level));
  return (150 * (l - 1) * l) / 2;
}

export function levelInfo(xp) {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++;
  const base = xpForLevel(level);
  const next = level < MAX_LEVEL ? xpForLevel(level + 1) : base;
  return {
    level,
    xp,
    xpInto: xp - base,
    xpNeeded: next - base,
    progress: next > base ? (xp - base) / (next - base) : 1,
  };
}

const MEDAL_RANK = { bronze: 1, silver: 2, gold: 3 };
const MEDAL_XP = { bronze: 50, silver: 75, gold: 150 };

export const ACHIEVEMENTS = [
  { id: 'first_finish', name: 'Første tur', desc: 'Gennemfør en bane.', xp: 50 },
  { id: 'all_tracks', name: 'Rundtur', desc: 'Gennemfør alle baner.', xp: 300 },
  { id: 'first_gold', name: 'Guldstandard', desc: 'Vind din første guldmedalje.', xp: 150 },
  { id: 'all_gold', name: 'Mester', desc: 'Guld på alle baner.', xp: 1000 },
  { id: 'drift_300', name: 'Driftkonge', desc: 'Drift 300 m i ét løb.', xp: 100 },
  { id: 'air_1500', name: 'Flyvetur', desc: 'Vær i luften i 1,5 sekund i ét hop.', xp: 100 },
  { id: 'clean_run', name: 'Ren tur', desc: 'Gennemfør en bane med sværhedsgrad 3+ uden at ramme væggen eller respawne.', xp: 150 },
  { id: 'speed_180', name: 'Fuld knald', desc: 'Kør 180 km/t.', xp: 75 },
  { id: 'races_10', name: 'Stamgæst', desc: 'Gennemfør 10 løb.', xp: 100 },
  { id: 'races_50', name: 'Veteran', desc: 'Gennemfør 50 løb.', xp: 300 },
  { id: 'races_200', name: 'Legende', desc: 'Gennemfør 200 løb.', xp: 800 },
  { id: 'pb_25', name: 'Altid bedre', desc: 'Sæt 25 personlige rekorder.', xp: 200 },
  { id: 'daily_7', name: 'Dagligdag', desc: 'Gennemfør 7 daglige udfordringer.', xp: 250 },
];
export const ACHIEVEMENT_BY_ID = Object.freeze(Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a])));

/** Dagens udfordring: én bane pr. UTC-dag. */
export function dateKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}
export function dailyTrackId(key) {
  return TRACKS[hashString('daily:' + key) % TRACKS.length].id;
}
export const DAILY_XP = 75;

/** Tom progression for en ny spiller. */
export function newProgress() {
  return {
    xp: 0,
    finishes: 0,
    pbCount: 0,
    dailyCount: 0,
    lastDaily: '',
    bests: {}, // trackId -> ms
    medals: {}, // trackId -> 'bronze'|'silver'|'gold'
    trackFinishes: {}, // trackId -> antal
    achievements: [], // ids
  };
}

/** Er bilen låst op for denne progression? */
export function isCarUnlocked(car, p) {
  const u = car.unlock || { type: 'free' };
  switch (u.type) {
    case 'free': return true;
    case 'level': return levelInfo(p.xp).level >= u.level;
    case 'tracks': return Object.keys(p.bests).length >= u.count;
    case 'finishes': return p.finishes >= u.count;
    case 'medal': return (MEDAL_RANK[p.medals[u.track]] || 0) >= MEDAL_RANK[u.medal];
    default: return false;
  }
}

export function unlockedCarIds(p) {
  return CARS.filter((c) => isCarUnlocked(c, p)).map((c) => c.id);
}

export function unlockText(car) {
  const u = car.unlock || { type: 'free' };
  switch (u.type) {
    case 'free': return 'Gratis fra start';
    case 'level': return `Nå level ${u.level}`;
    case 'tracks': return `Gennemfør ${u.count} forskellige baner`;
    case 'finishes': return `Gennemfør ${u.count} løb`;
    case 'medal': {
      const t = TRACK_BY_ID[u.track];
      const m = { gold: 'guld', silver: 'sølv', bronze: 'bronze' }[u.medal];
      return `Vind ${m} på ${t ? t.name : u.track}`;
    }
    default: return '';
  }
}

/**
 * Anvender et gyldigt, gennemført løb på en progression.
 * @param p      progression (ændres ikke - en ny returneres)
 * @param run    { trackId, timeMs, stats:{driftDist,maxAirMs,wallHits,respawns,topSpeed}, day }
 */
export function applyRun(p0, run) {
  const p = JSON.parse(JSON.stringify(p0));
  const track = TRACK_BY_ID[run.trackId];
  const before = levelInfo(p.xp);
  const unlockedBefore = new Set(unlockedCarIds(p));
  const breakdown = [];
  const add = (label, xp) => { if (xp > 0) { breakdown.push({ label, xp }); p.xp += xp; } };

  const prev = p.bests[run.trackId];
  const firstTime = prev == null;
  const isPB = firstTime || run.timeMs < prev;

  p.finishes++;
  p.trackFinishes[run.trackId] = (p.trackFinishes[run.trackId] || 0) + 1;
  add('Bane gennemført', 40 + 15 * (track ? track.difficulty : 1));
  if (firstTime) add('Første gennemførsel', 100);
  else if (isPB) { add('Ny personlig rekord', 30); }
  if (isPB) {
    p.bests[run.trackId] = run.timeMs;
    if (!firstTime) p.pbCount++;
  }

  // Medaljer giver XP én gang pr. trin.
  const medal = medalFor(run.trackId, run.timeMs);
  const oldRank = MEDAL_RANK[p.medals[run.trackId]] || 0;
  const newRank = MEDAL_RANK[medal] || 0;
  let medalUp = null;
  if (newRank > oldRank) {
    for (const m of ['bronze', 'silver', 'gold']) {
      if (MEDAL_RANK[m] > oldRank && MEDAL_RANK[m] <= newRank) add(`Medalje: ${m === 'gold' ? 'guld' : m === 'silver' ? 'sølv' : 'bronze'}`, MEDAL_XP[m]);
    }
    p.medals[run.trackId] = medal;
    medalUp = medal;
  }

  let daily = false;
  if (run.day && run.trackId === dailyTrackId(run.day) && p.lastDaily !== run.day) {
    p.lastDaily = run.day;
    p.dailyCount++;
    daily = true;
    add('Dagens udfordring', DAILY_XP);
  }

  // Achievements
  const has = new Set(p.achievements);
  const st = run.stats || {};
  const golds = TRACKS.filter((t) => p.medals[t.id] === 'gold').length;
  const checks = {
    first_finish: true,
    all_tracks: TRACKS.every((t) => p.bests[t.id] != null),
    first_gold: golds >= 1,
    all_gold: golds === TRACKS.length,
    drift_300: st.driftDist >= 300,
    air_1500: st.maxAirMs >= 1500,
    clean_run: track && track.difficulty >= 3 && st.wallHits === 0 && st.respawns === 0,
    speed_180: st.topSpeed >= 50,
    races_10: p.finishes >= 10,
    races_50: p.finishes >= 50,
    races_200: p.finishes >= 200,
    pb_25: p.pbCount >= 25,
    daily_7: p.dailyCount >= 7,
  };
  const newAchievements = [];
  for (const a of ACHIEVEMENTS) {
    if (!has.has(a.id) && checks[a.id]) {
      p.achievements.push(a.id);
      newAchievements.push(a.id);
      add(`Achievement: ${a.name}`, a.xp);
    }
  }

  const after = levelInfo(p.xp);
  const newCars = unlockedCarIds(p).filter((id) => !unlockedBefore.has(id));
  return {
    progress: p,
    isPB,
    firstTime,
    prevBest: prev == null ? null : prev,
    medal,
    medalUp,
    daily,
    xpGained: after.xp - before.xp,
    breakdown,
    levelBefore: before.level,
    levelAfter: after.level,
    newAchievements,
    newCars,
  };
}
