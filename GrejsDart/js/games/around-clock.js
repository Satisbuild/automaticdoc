// Around the Clock: ram 1, 2, 3 … 20 i rækkefølge (og eventuelt bull til sidst).
// Den første, der rammer det sidste felt, vinder.
(function (root) {
  'use strict';
  const GD = root.GD = root.GD || {};

  function sequence(cfg) {
    const s = [];
    for (let i = 1; i <= 20; i++) s.push(i);
    if (cfg.clockBull) s.push(25);
    return s;
  }

  GD.Games.register({
    id: 'clock',
    name: 'Around the Clock',
    input: 'clock',
    sequence,

    normalize(cfg) {
      cfg.clockBull = cfg.clockBull !== false;
      cfg.clockMulti = !!cfg.clockMulti;
      return cfg;
    },

    title() {
      return 'Around the Clock';
    },

    describe(cfg) {
      return 'Around the Clock' + (cfg.clockBull ? ' · med bull' : '') + (cfg.clockMulti ? ' · D/T springer' : '');
    },

    newLeg(cfg, n) {
      return { pos: new Array(n).fill(0), seq: sequence(cfg) };
    },

    /** Det felt, spilleren skal ramme nu (25 = bull), eller null når spilleren er færdig. */
    target(leg, p) {
      const i = leg.pos[p];
      return i < leg.seq.length ? leg.seq[i] : null;
    },

    applyTurn(leg, p, input, cfg) {
      const res = { hits: 0, points: 0, bust: false, won: false, darts: [], dartsThrown: 3, attempted: 0 };
      for (const d of (input.darts || []).slice(0, 3)) {
        res.darts.push(d);
        const target = leg.seq[leg.pos[p]];
        if (d.n > 0 && d.n === target) {
          const step = cfg.clockMulti && target !== 25 ? d.m : 1;
          leg.pos[p] = Math.min(leg.seq.length, leg.pos[p] + step);
          res.hits++;
        }
        if (leg.pos[p] >= leg.seq.length) {
          res.won = true;
          res.dartsThrown = res.darts.length;
          break;
        }
      }
      res.points = res.hits;
      res.attempted = res.hits;
      return res;
    },

    value(leg, p) {
      const t = this.target(leg, p);
      return t === null ? '✓' : t === 25 ? 'Bull' : t;
    },

    compare(leg, a, b) {
      return leg.pos[b] - leg.pos[a];
    },

    emptyStats() {
      return { turns: 0, darts: 0, hits: 0, bestLeg: 0 };
    },

    addStats(s, res, ctx) {
      s.turns++;
      s.darts += res.dartsThrown;
      s.hits += res.hits;
      if (res.won && (!s.bestLeg || ctx.playerDartsInLeg < s.bestLeg)) s.bestLeg = ctx.playerDartsInLeg;
    },

    /** Træfprocent. */
    average(s) {
      return s && s.darts ? (s.hits / s.darts) * 100 : NaN;
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
