// Register over dartspil. Hvert spil er et selvstændigt modul, der kalder
// GD.Games.register({...}). Se README.md for, hvordan man tilføjer et nyt spil.
//
// Et spil skal have:
//   id, name                    – teknisk id og visningsnavn
//   input                       – hvilket tastatur der bruges: 'score' | 'cricket' | 'clock'
//   normalize(cfg)              – udfylder/validerer spillets egne indstillinger
//   describe(cfg)               – kort tekst, fx "501 · Double Out"
//   newLeg(cfg, n)              – starttilstand for et leg med n spillere
//   applyTurn(leg, p, input, cfg) – registrerer en tur og returnerer et resultat:
//        { points, darts, dartsThrown, bust, won, ... }
//   compare(leg, a, b)          – < 0 hvis spiller a fører over b i det aktuelle leg
//   emptyStats() / addStats(s, res, ctx) – statistik pr. spiller i en kamp
(function (root) {
  'use strict';
  const GD = root.GD = root.GD || {};
  const games = new Map();

  GD.Games = {
    register(def) {
      if (!def || !def.id) throw new Error('Et spil skal have et id');
      games.set(def.id, def);
    },
    get(id) {
      const g = games.get(id);
      if (!g) throw new Error('Ukendt spil: ' + id);
      return g;
    },
    has(id) {
      return games.has(id);
    },
    list() {
      return Array.from(games.values());
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
