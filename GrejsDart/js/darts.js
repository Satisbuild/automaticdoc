// En pil beskrives som { n, m }:
//   n = feltet (0 = miss, 1-20, 25 = bull)
//   m = multiplikator (1 = single, 2 = double, 3 = triple)
// Bull (25) er { n: 25, m: 1 }, Bullseye (50) er { n: 25, m: 2 }.
(function (root) {
  'use strict';
  const GD = root.GD = root.GD || {};

  // Totaler mellem 0 og 180, som ikke kan kastes med tre pile.
  const IMPOSSIBLE = new Set([163, 166, 169, 172, 173, 175, 176, 178, 179]);

  const Darts = GD.Darts = {
    MISS: Object.freeze({ n: 0, m: 1 }),
    BULL: Object.freeze({ n: 25, m: 1 }),
    BULLSEYE: Object.freeze({ n: 25, m: 2 }),

    /** Laver en gyldig pil, eller returnerer null hvis kombinationen ikke findes på skiven. */
    make(n, m) {
      n = Number(n); m = Number(m || 1);
      if (!Number.isInteger(n) || !Number.isInteger(m)) return null;
      if (n === 0) return m === 1 ? { n: 0, m: 1 } : null;
      if (n >= 1 && n <= 20 && m >= 1 && m <= 3) return { n, m };
      if (n === 25 && (m === 1 || m === 2)) return { n, m };
      if (n === 50 && m === 1) return { n: 25, m: 2 };
      return null;
    },

    /** Et indtastet tal som én pil: 0-20, 25 og 50 er gyldige. */
    fromPoints(points) {
      return Darts.make(points, 1);
    },

    value(d) {
      return d ? d.n * d.m : 0;
    },

    isDouble(d) {
      return !!d && d.m === 2 && d.n > 0;
    },

    isTriple(d) {
      return !!d && d.m === 3;
    },

    label(d) {
      if (!d || d.n === 0) return 'Miss';
      if (d.n === 25) return d.m === 2 ? 'Bullseye' : 'Bull';
      return (d.m === 2 ? 'D' : d.m === 3 ? 'T' : '') + d.n;
    },

    /** Kort etiket til trange steder (fx tavlen). */
    shortLabel(d) {
      if (!d || d.n === 0) return '–';
      if (d.n === 25) return d.m === 2 ? 'BE' : 'B';
      return Darts.label(d);
    },

    sum(darts) {
      return (darts || []).reduce((s, d) => s + Darts.value(d), 0);
    },

    validTotal(t) {
      return Number.isInteger(t) && t >= 0 && t <= 180 && !IMPOSSIBLE.has(t);
    },

    /** Kontrollerer en pil, der er indlæst fra gemte data. */
    valid(d) {
      return !!d && Darts.make(d.n, d.m) !== null;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
