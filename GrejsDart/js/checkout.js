// Checkout-forslag: finder den bedste vej til at afslutte en score med højst 3 pile,
// ud fra afslutningsreglen (double, straight eller master out).
//
// Ruterne beregnes, ikke slås op i en tabel. Først vælges færrest mulige pile; derefter
// foretrækkes de afslutninger, som professionelle spillere normalt går efter
// (D20, D16, D8 …) og setup-pile, der er nemme at ramme.
(function (root) {
  'use strict';
  const GD = root.GD = root.GD || {};
  const D = GD.Darts;

  const ALL = [];
  for (let n = 20; n >= 1; n--) for (let m = 3; m >= 1; m--) ALL.push({ n, m });
  ALL.push({ n: 25, m: 1 }, { n: 25, m: 2 });

  // Rækkefølge for foretrukne doubles (lavere = bedre).
  const DOUBLE_PREF = [20, 16, 8, 10, 12, 18, 4, 6, 14, 2, 11, 9, 15, 13, 17, 5, 7, 19, 3, 1];

  function finishes(d, rule) {
    if (rule === 'straight') return d.n > 0;
    if (rule === 'master') return d.m >= 2;
    return d.m === 2; // double out (inkl. bullseye)
  }

  function finalCost(d, rule) {
    if (rule === 'straight') {
      if (d.n === 25) return d.m === 2 ? 6 : 5;
      return d.m === 1 ? 0 : d.m === 2 ? 2 : 3;
    }
    if (d.n === 25) return 14; // bullseye som afslutning
    if (d.m === 3) return 12;  // triple (master out)
    const i = DOUBLE_PREF.indexOf(d.n);
    return i < 0 ? 20 : i;
  }

  function setupCost(d) {
    if (d.n === 25) return d.m === 2 ? 9 : 6;
    if (d.m === 3) return d.n === 20 ? 1 : d.n === 19 ? 2 : d.n === 18 ? 3 : d.n === 17 ? 4 : 8;
    if (d.m === 2) return 7;
    return 2 + (20 - d.n) * 0.02;
  }

  const cache = new Map();

  /**
   * Bedste checkout for `score` med højst `darts` pile, eller null.
   * Returnerer et array af pile ({ n, m }).
   */
  function suggest(score, rule, darts) {
    rule = rule || 'double';
    darts = darts == null ? 3 : darts;
    if (!Number.isInteger(score) || score < 1 || darts < 1) return null;
    if (score > 180) return null;
    const key = rule + ':' + score + ':' + darts;
    if (cache.has(key)) return cache.get(key);

    let best = null, bestCost = Infinity;
    const finals = ALL.filter((d) => finishes(d, rule));
    const consider = (route) => {
      const last = route[route.length - 1];
      let cost = route.length * 1000 + finalCost(last, rule);
      for (let i = 0; i < route.length - 1; i++) cost += setupCost(route[i]);
      if (cost < bestCost) { bestCost = cost; best = route; }
    };

    for (const f of finals) {
      const fv = D.value(f);
      if (fv === score) consider([f]);
    }
    if (!best && darts >= 2) {
      for (const a of ALL) {
        const rest = score - D.value(a);
        if (rest <= 0) continue;
        for (const f of finals) if (D.value(f) === rest) consider([a, f]);
      }
    }
    if (!best && darts >= 3) {
      for (let i = 0; i < ALL.length; i++) {
        const a = ALL[i];
        for (let j = i; j < ALL.length; j++) {
          const b = ALL[j];
          const rest = score - D.value(a) - D.value(b);
          if (rest <= 0) continue;
          for (const f of finals) {
            if (D.value(f) !== rest) continue;
            // Den højeste setup-pil først (T20 før 19 osv.).
            const pair = D.value(a) >= D.value(b) ? [a, b] : [b, a];
            consider([pair[0], pair[1], f]);
          }
        }
      }
    }
    cache.set(key, best);
    return best;
  }

  /** Færrest pile, scoren kan afsluttes med (1-3), eller 0 hvis det ikke kan lade sig gøre. */
  function minDarts(score, rule) {
    const r = suggest(score, rule, 3);
    return r ? r.length : 0;
  }

  function format(route) {
    return route ? route.map(D.label).join(' · ') : '';
  }

  GD.Checkout = { suggest, minDarts, format, finishes };
})(typeof window !== 'undefined' ? window : globalThis);
