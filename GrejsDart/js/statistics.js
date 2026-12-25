// Spillerstatistik beregnes altid ud fra de gemte, afsluttede kampe. Rettes eller slettes
// en kamp, bliver statistikken automatisk rigtig igen.
(function (root) {
  'use strict';
  const GD = root.GD = root.GD || {};

  // Afspillede kampe huskes, så statistiksiden ikke skal regne alt igen ved hvert besøg.
  const cache = new Map();
  function replayCached(m) {
    const key = m.id + ':' + m.turns.length + ':' + (m.edited || 0);
    const hit = cache.get(m.id);
    if (hit && hit.key === key) return hit.st;
    const st = GD.Match.replay(m);
    cache.set(m.id, { key, st });
    return st;
  }

  function empty() {
    return {
      played: 0, won: 0, lost: 0, winPct: NaN,
      legsPlayed: 0, legsWon: 0,
      // X01
      x01Matches: 0, turns: 0, darts: 0, points: 0, avg: NaN, first9: NaN, f9Points: 0, f9Darts: 0,
      high: 0, s180: 0, s140: 0, s100: 0, checkouts: 0, highCheckout: 0, bestLeg: 0, busts: 0,
      bestMatchAvg: NaN,
      // Cricket
      cricketMatches: 0, cricketMarks: 0, cricketDarts: 0, mpr: NaN,
      // Around the Clock
      clockMatches: 0, clockHits: 0, clockDarts: 0, clockPct: NaN,
      lastPlayed: 0,
      form: [], // seneste resultater (true = sejr), nyeste først
    };
  }

  function forPlayer(playerId, matches) {
    const r = empty();
    const sorted = matches.slice().sort((a, b) => (b.finished || b.created) - (a.finished || a.created));
    for (const m of sorted) {
      const p = m.players.findIndex((x) => x.id === playerId);
      if (p < 0) continue;
      const st = replayCached(m);
      if (!st.finished) continue;
      const s = st.stats[p];
      r.played++;
      const won = st.winner === p;
      if (won) r.won++; else r.lost++;
      if (r.form.length < 10) r.form.push(won);
      r.lastPlayed = Math.max(r.lastPlayed, m.finished || m.created);
      r.legsWon += st.totalLegsWon[p];
      r.legsPlayed += st.legs.length;

      if (m.config.game === 'x01') {
        r.x01Matches++;
        r.turns += s.turns; r.darts += s.darts; r.points += s.points;
        r.f9Points += s.f9Points; r.f9Darts += s.f9Darts;
        r.high = Math.max(r.high, s.high);
        r.s180 += s.s180; r.s140 += s.s140; r.s100 += s.s100;
        r.checkouts += s.checkouts; r.busts += s.busts;
        r.highCheckout = Math.max(r.highCheckout, s.highCheckout);
        if (s.bestLeg && (!r.bestLeg || s.bestLeg < r.bestLeg)) r.bestLeg = s.bestLeg;
        const avg = s.darts ? (s.points / s.darts) * 3 : NaN;
        if (Number.isFinite(avg) && !(r.bestMatchAvg >= avg)) r.bestMatchAvg = avg;
      } else if (m.config.game === 'cricket') {
        r.cricketMatches++;
        r.cricketMarks += s.marks; r.cricketDarts += s.darts;
      } else if (m.config.game === 'clock') {
        r.clockMatches++;
        r.clockHits += s.hits; r.clockDarts += s.darts;
      }
    }
    if (r.played) r.winPct = (r.won / r.played) * 100;
    if (r.darts) r.avg = (r.points / r.darts) * 3;
    if (r.f9Darts) r.first9 = (r.f9Points / r.f9Darts) * 3;
    if (r.cricketDarts) r.mpr = (r.cricketMarks / r.cricketDarts) * 3;
    if (r.clockDarts) r.clockPct = (r.clockHits / r.clockDarts) * 100;
    return r;
  }

  /** Indbyrdes opgør: kampe hvor begge spillere var med. */
  function headToHead(aId, bId, matches) {
    const r = { played: 0, aWins: 0, bWins: 0, other: 0 };
    for (const m of matches) {
      const a = m.players.findIndex((x) => x.id === aId);
      const b = m.players.findIndex((x) => x.id === bId);
      if (a < 0 || b < 0) continue;
      const st = replayCached(m);
      if (!st.finished) continue;
      r.played++;
      if (st.winner === a) r.aWins++;
      else if (st.winner === b) r.bWins++;
      else r.other++;
    }
    return r;
  }

  /** Statistik for alle spillere i én kamp (resultatskærm og kamphistorik). */
  function matchSummary(m, st) {
    st = st || replayCached(m);
    return m.players.map((pl, p) => {
      const s = st.stats[p];
      return {
        id: pl.id, name: pl.name, index: p,
        winner: st.winner === p,
        legs: st.totalLegsWon[p], sets: st.setsWon[p],
        avg: st.game.average(s),
        stats: s,
      };
    });
  }

  function totals(matches) {
    const t = { matches: 0, darts: 0, s180: 0, highCheckout: 0, high: 0 };
    for (const m of matches) {
      const st = replayCached(m);
      if (!st.finished) continue;
      t.matches++;
      st.stats.forEach((s) => {
        t.darts += s.darts || 0;
        if (m.config.game === 'x01') {
          t.s180 += s.s180;
          t.highCheckout = Math.max(t.highCheckout, s.highCheckout);
          t.high = Math.max(t.high, s.high);
        }
      });
    }
    return t;
  }

  function forget(id) {
    if (id) cache.delete(id); else cache.clear();
  }

  GD.Statistics = { forPlayer, headToHead, matchSummary, totals, replay: replayCached, forget };
})(typeof window !== 'undefined' ? window : globalThis);
