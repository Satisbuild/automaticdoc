// Cricket: luk 15-20 og bull (3 mærker hver). Ekstra mærker på et lukket tal giver point,
// så længe mindst én modstander ikke har lukket det. Man vinder, når alle tal er lukket,
// og man har mindst lige så mange point som alle andre.
(function (root) {
  'use strict';
  const GD = root.GD = root.GD || {};

  const NUMBERS = [20, 19, 18, 17, 16, 15, 25];

  function closedAll(leg, p) {
    return NUMBERS.every((n) => leg.marks[p][n] >= 3);
  }

  GD.Games.register({
    id: 'cricket',
    name: 'Cricket',
    input: 'cricket',
    NUMBERS,

    normalize(cfg) {
      return cfg;
    },

    title() {
      return 'Cricket';
    },

    describe() {
      return 'Cricket';
    },

    newLeg(cfg, n) {
      const marks = [];
      for (let i = 0; i < n; i++) {
        const m = {};
        NUMBERS.forEach((x) => { m[x] = 0; });
        marks.push(m);
      }
      return { marks, points: new Array(n).fill(0) };
    },

    applyTurn(leg, p, input) {
      const n = leg.points.length;
      const res = { points: 0, marks: 0, bust: false, won: false, darts: [], dartsThrown: 3, attempted: 0 };
      for (const d of (input.darts || []).slice(0, 3)) {
        res.darts.push(d);
        if (NUMBERS.includes(d.n)) {
          for (let h = 0; h < d.m; h++) {
            res.marks++;
            if (leg.marks[p][d.n] < 3) {
              leg.marks[p][d.n]++;
            } else {
              let open = false;
              for (let o = 0; o < n; o++) if (o !== p && leg.marks[o][d.n] < 3) open = true;
              if (open) { leg.points[p] += d.n; res.points += d.n; }
            }
          }
        }
        if (closedAll(leg, p) && leg.points.every((pts, o) => o === p || leg.points[p] >= pts)) {
          res.won = true;
          res.dartsThrown = res.darts.length;
          break;
        }
      }
      res.attempted = res.points;
      return res;
    },

    value(leg, p) {
      return leg.points[p];
    },

    closedCount(leg, p) {
      return NUMBERS.filter((x) => leg.marks[p][x] >= 3).length;
    },

    compare(leg, a, b) {
      const marks = (p) => NUMBERS.reduce((s, x) => s + Math.min(3, leg.marks[p][x]), 0);
      return (leg.points[b] - leg.points[a]) || (marks(b) - marks(a));
    },

    emptyStats() {
      return { turns: 0, darts: 0, marks: 0, points: 0, high: 0, bestLeg: 0, legsWon: 0, white: 0, fiveMark: 0 };
    },

    addStats(s, res, ctx) {
      s.turns++;
      s.darts += res.dartsThrown;
      s.marks += res.marks;
      s.points += res.points;
      if (res.marks > s.high) s.high = res.marks;
      if (res.marks >= 5) s.fiveMark++;
      if (res.won && (!s.bestLeg || ctx.playerDartsInLeg < s.bestLeg)) s.bestLeg = ctx.playerDartsInLeg;
    },

    /** Mærker pr. runde (MPR). */
    average(s) {
      return s && s.darts ? (s.marks / s.darts) * 3 : NaN;
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
