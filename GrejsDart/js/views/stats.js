// Statistik: rangliste, rekorder og sammenligning af to spillere (inkl. indbyrdes opgør).
(function (root) {
  'use strict';
  const GD = root.GD;
  const { esc, num1, pct, orDash } = GD.util;
  const UI = GD.UI;
  const S = GD.Store;

  let mode = 'overview';
  let sortKey = 'winPct';
  let cmpA = null, cmpB = null;

  const SORTS = [
    ['winPct', 'Sejrsprocent', (s) => s.winPct, pct],
    ['won', 'Sejre', (s) => s.won, String],
    ['avg', 'Gennemsnit', (s) => s.avg, num1],
    ['s180', '180\'ere', (s) => s.s180, String],
    ['highCheckout', 'Checkout', (s) => s.highCheckout, orDash],
  ];

  const COMPARE = [
    ['Kampe', (s) => s.played, String],
    ['Sejre', (s) => s.won, String],
    ['Sejrsprocent', (s) => s.winPct, pct],
    ['Gennemsnit', (s) => s.avg, num1],
    ['Første 9 gns.', (s) => s.first9, num1],
    ['Højeste score', (s) => s.high, orDash],
    ['180\'ere', (s) => s.s180, String],
    ['140+', (s) => s.s140, String],
    ['100+', (s) => s.s100, String],
    ['Afslutninger', (s) => s.checkouts, String],
    ['Højeste checkout', (s) => s.highCheckout, orDash],
    ['Bedste leg (pile)', (s) => s.bestLeg, orDash, true],
  ];

  function allStats() {
    const matches = S.matches();
    return S.players().map((p) => ({ p, s: GD.Statistics.forPlayer(p.id, matches) }));
  }

  function val(v) { return Number.isFinite(v) ? v : -Infinity; }

  function overview(rows) {
    const played = rows.filter((r) => r.s.played);
    if (!played.length) return UI.empty('chart', 'Ingen statistik endnu', 'Statistikken opdateres automatisk, når en kamp er afsluttet.', '<a class="btn primary" href="#/setup">' + UI.icon('target') + '<span>Start nyt spil</span></a>');

    const best = (fn, minFn) => {
      let top = null;
      for (const r of played) {
        const v = val(fn(r.s));
        if (v <= 0 && !minFn) continue;
        if (!top || v > val(fn(top.s))) top = r;
      }
      return top;
    };
    const rec = [
      ['Flest sejre', best((s) => s.won), (s) => s.won],
      ['Bedste sejrsprocent', best((s) => s.played >= 1 ? s.winPct : NaN), (s) => pct(s.winPct)],
      ['Højeste gennemsnit', best((s) => s.avg), (s) => num1(s.avg)],
      ['Flest 180\'ere', best((s) => s.s180), (s) => s.s180],
      ['Højeste checkout', best((s) => s.highCheckout), (s) => s.highCheckout],
      ['Højeste score', best((s) => s.high), (s) => s.high],
    ].filter((r) => r[1]);

    const sort = SORTS.find((x) => x[0] === sortKey) || SORTS[0];
    const ranked = rows.slice().sort((a, b) => (b.s.played ? 1 : 0) - (a.s.played ? 1 : 0) || val(sort[2](b.s)) - val(sort[2](a.s)) || b.s.won - a.s.won);

    return '<h2 class="section-title">Rekorder</h2><div class="records">' + rec.map(([label, r, fmt]) =>
      '<a class="record" href="#/players/' + esc(r.p.id) + '">' + UI.avatar(r.p, 34) + '<span class="rec-main"><span class="rec-label">' + esc(label) + '</span><b>' + esc(r.p.name) + '</b></span><span class="rec-val">' + fmt(r.s) + '</span></a>').join('') + '</div>' +
      '<h2 class="section-title">Rangliste</h2>' +
      '<div class="chip-row scroll">' + SORTS.map(([k, l]) => '<button type="button" class="chip' + (k === sortKey ? ' on' : '') + '" data-sort="' + k + '">' + esc(l) + '</button>').join('') + '</div>' +
      '<div class="list">' + ranked.map((r, i) => {
        const s = r.s;
        return '<a class="row rank-row" href="#/players/' + esc(r.p.id) + '"><span class="rank' + (i < 3 && s.played ? ' r' + (i + 1) : '') + '">' + (s.played ? i + 1 : '–') + '</span>' + UI.avatar(r.p, 40) +
          '<span class="row-main"><span class="row-title">' + esc(r.p.name) + '</span><span class="row-sub">' +
          (s.played ? GD.util.plural(s.played, 'kamp', 'kampe') + ' · ' + s.won + '–' + s.lost + (Number.isFinite(s.avg) ? ' · gns. ' + num1(s.avg) : '') : 'Ingen kampe') + '</span></span>' +
          '<span class="rank-val">' + (s.played ? sort[3](sort[2](s)) : '') + '</span></a>';
      }).join('') + '</div>';
  }

  function compare(rows) {
    if (rows.length < 2) return UI.empty('users', 'Opret mindst to spillere', 'Så kan du sammenligne dem her.', '<a class="btn primary" href="#/players">Til spillere</a>');
    const ids = rows.map((r) => r.p.id);
    if (!ids.includes(cmpA)) cmpA = ids[0];
    if (!ids.includes(cmpB) || cmpB === cmpA) cmpB = ids.find((x) => x !== cmpA);
    const A = rows.find((r) => r.p.id === cmpA), B = rows.find((r) => r.p.id === cmpB);
    const sel = (name, cur, other) => '<select class="input select" name="' + name + '" aria-label="Vælg spiller">' + rows.map((r) =>
      '<option value="' + esc(r.p.id) + '"' + (r.p.id === cur ? ' selected' : '') + (r.p.id === other ? ' disabled' : '') + '>' + esc(r.p.name) + '</option>').join('') + '</select>';
    const h2h = GD.Statistics.headToHead(cmpA, cmpB, S.matches());

    const bars = COMPARE.map(([label, fn, fmt, lowerBetter]) => {
      const a = fn(A.s), b = fn(B.s);
      const av = Number.isFinite(a) ? a : 0, bv = Number.isFinite(b) ? b : 0;
      const max = Math.max(av, bv) || 1;
      let win = 0;
      if (av && bv && av !== bv) win = (lowerBetter ? av < bv : av > bv) ? 1 : 2;
      else if (av !== bv) win = (lowerBetter ? (av && !bv) : av > bv) ? 1 : 2;
      return '<div class="cmp-row"><div class="cmp-val' + (win === 1 ? ' win' : '') + '">' + fmt(a) + '</div>' +
        '<div class="cmp-mid"><span>' + esc(label) + '</span><div class="cmp-bars"><i class="a' + (win === 1 ? ' win' : '') + '" style="width:' + (av / max * 100).toFixed(0) + '%"></i><i class="b' + (win === 2 ? ' win' : '') + '" style="width:' + (bv / max * 100).toFixed(0) + '%"></i></div></div>' +
        '<div class="cmp-val' + (win === 2 ? ' win' : '') + '">' + fmt(b) + '</div></div>';
    }).join('');

    return '<div class="cmp-head">' +
      '<div class="cmp-player">' + UI.avatar(A.p, 64) + sel('cmpA', cmpA, cmpB) + '</div>' +
      '<button type="button" class="icon-btn" data-swap aria-label="Byt om">' + UI.icon('swap') + '</button>' +
      '<div class="cmp-player">' + UI.avatar(B.p, 64) + sel('cmpB', cmpB, cmpA) + '</div></div>' +
      '<div class="card h2h"><span class="eyebrow">Indbyrdes opgør</span>' +
      (h2h.played ? '<div class="h2h-score"><b class="' + (h2h.aWins > h2h.bWins ? 'win' : '') + '">' + h2h.aWins + '</b><span>–</span><b class="' + (h2h.bWins > h2h.aWins ? 'win' : '') + '">' + h2h.bWins + '</b></div>' +
        '<span class="muted">' + GD.util.plural(h2h.played, 'kamp', 'kampe') + ' sammen' + (h2h.other ? ' · ' + h2h.other + ' vundet af andre' : '') + '</span>'
        : '<span class="muted">Har ikke spillet mod hinanden endnu</span>') + '</div>' +
      '<div class="card cmp-card">' + bars + '</div>';
  }

  GD.Views.stats = {
    tab: 'stats',
    title: 'Statistik',
    render() {
      const rows = allStats();
      const totals = GD.Statistics.totals(S.matches());
      return '<div class="page">' + GD.App.header('Statistik') +
        '<div class="stat-tiles small"><div class="tile"><b>' + totals.matches + '</b><span>Kampe</span></div><div class="tile"><b>' + totals.darts + '</b><span>Pile</span></div>' +
        '<div class="tile"><b>' + totals.s180 + '</b><span>180\'ere</span></div><div class="tile"><b>' + (totals.highCheckout || '–') + '</b><span>Bedste checkout</span></div></div>' +
        '<div class="segmented col2 tabs"><button type="button" class="seg' + (mode === 'overview' ? ' on' : '') + '" data-mode="overview"><b>Oversigt</b></button>' +
        '<button type="button" class="seg' + (mode === 'compare' ? ' on' : '') + '" data-mode="compare"><b>Sammenlign</b></button></div>' +
        (mode === 'overview' ? overview(rows) : compare(rows)) + '</div>';
    },
    mount(el) {
      el.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.mode) mode = b.dataset.mode;
        else if (b.dataset.sort) sortKey = b.dataset.sort;
        else if (b.dataset.swap !== undefined) [cmpA, cmpB] = [cmpB, cmpA];
        else return;
        GD.App.refresh();
      });
      el.addEventListener('change', (e) => {
        if (e.target.name === 'cmpA') cmpA = e.target.value;
        if (e.target.name === 'cmpB') cmpB = e.target.value;
        GD.App.refresh();
      });
    },
  };
})(window);
