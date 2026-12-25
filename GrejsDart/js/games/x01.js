// X01: 301, 401, 501, 701, 1001 og brugerdefineret startscore.
(function (root) {
  'use strict';
  const GD = root.GD = root.GD || {};
  const D = GD.Darts;

  const OUT_LABEL = { double: 'Double Out', straight: 'Straight Out', master: 'Master Out' };

  function finishOk(d, out) {
    if (out === 'straight') return d.n > 0;
    if (out === 'master') return d.m >= 2;
    return d.m === 2;
  }

  // Under denne score kan man ikke afslutte (1 tilbage ved double/master out).
  function deadScore(rem, out) {
    return out !== 'straight' && rem === 1;
  }

  GD.Games.register({
    id: 'x01',
    name: 'X01',
    input: 'score',
    hasCheckout: true,
    OUT_LABEL,

    normalize(cfg) {
      const start = Math.round(Number(cfg.start));
      cfg.start = Number.isFinite(start) && start >= 2 && start <= 9999 ? start : 501;
      if (!OUT_LABEL[cfg.out]) cfg.out = 'double';
      return cfg;
    },

    title(cfg) {
      return String(cfg.start);
    },

    describe(cfg) {
      return cfg.start + ' · ' + OUT_LABEL[cfg.out];
    },

    newLeg(cfg, n) {
      return { remaining: new Array(n).fill(cfg.start) };
    },

    /**
     * input: { type: 'total', total, checkoutDarts?, finish? }  eller  { type: 'darts', darts: [...] }
     *  - finish === false betyder, at spilleren ramte 0 uden at afslutte korrekt (bust).
     */
    applyTurn(leg, p, input, cfg) {
      const out = cfg.out;
      const before = leg.remaining[p];
      const res = { before, after: before, points: 0, attempted: 0, bust: false, won: false, darts: null, dartsThrown: 3, checkout: 0 };

      if (input.type === 'darts') {
        let rem = before;
        const used = [];
        for (const d of input.darts.slice(0, 3)) {
          used.push(d);
          rem -= D.value(d);
          if (rem < 0 || deadScore(rem, out)) { res.bust = true; break; }
          if (rem === 0) {
            if (finishOk(d, out)) res.won = true; else res.bust = true;
            break;
          }
        }
        res.darts = used;
        res.attempted = D.sum(used);
        if (res.won) res.dartsThrown = used.length;
      } else {
        const t = Math.max(0, Math.round(Number(input.total) || 0));
        const rem = before - t;
        res.attempted = t;
        if (rem < 0 || deadScore(rem, out)) res.bust = true;
        else if (rem === 0) {
          if (out !== 'straight' && input.finish === false) res.bust = true;
          else {
            res.won = true;
            res.dartsThrown = [1, 2, 3].includes(input.checkoutDarts) ? input.checkoutDarts : 3;
          }
        }
      }

      if (!res.bust) {
        res.points = res.attempted;
        leg.remaining[p] = before - res.points;
      }
      res.after = leg.remaining[p];
      if (res.won) res.checkout = before;
      return res;
    },

    /** Det, der vises stort for spilleren: resterende point. */
    value(leg, p) {
      return leg.remaining[p];
    },

    compare(leg, a, b) {
      return leg.remaining[a] - leg.remaining[b];
    },

    emptyStats() {
      return {
        turns: 0, darts: 0, points: 0, busts: 0, high: 0,
        s180: 0, s140: 0, s100: 0, s60: 0,
        checkouts: 0, highCheckout: 0, bestLeg: 0,
        f9Points: 0, f9Darts: 0,
      };
    },

    addStats(s, res, ctx) {
      s.turns++;
      s.darts += res.dartsThrown;
      s.points += res.points;
      if (res.bust) s.busts++;
      if (res.points > s.high) s.high = res.points;
      if (res.points === 180) s.s180++;
      else if (res.points >= 140) s.s140++;
      else if (res.points >= 100) s.s100++;
      else if (res.points >= 60) s.s60++;
      if (ctx.playerTurnInLeg < 3) { s.f9Points += res.points; s.f9Darts += res.dartsThrown; }
      if (res.won) {
        s.checkouts++;
        if (res.checkout > s.highCheckout) s.highCheckout = res.checkout;
        if (!s.bestLeg || ctx.playerDartsInLeg < s.bestLeg) s.bestLeg = ctx.playerDartsInLeg;
      }
    },

    /** Hovedtallet for en spillers form i kampen: 3-pils gennemsnit. */
    average(s) {
      return s && s.darts ? (s.points / s.darts) * 3 : NaN;
    },
  });
})(typeof window !== 'undefined' ? window : globalThis);
