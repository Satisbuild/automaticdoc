// Forside: start nyt spil, fortsæt kamp, seneste kampe, spillere og samlet statistik.
(function (root) {
  'use strict';
  const GD = root.GD;
  const { esc, plural } = GD.util;
  const UI = GD.UI;
  const S = GD.Store;

  function matchRow(m) {
    const st = GD.Statistics.replay(m);
    const game = GD.Games.get(m.config.game);
    const winner = m.players[st.winner];
    return '<a class="row match-row" href="#/history/' + esc(m.id) + '">' +
      '<span class="game-badge">' + esc(game.title(m.config)) + '</span>' +
      '<span class="row-main"><span class="row-title">' + m.players.map((p) => esc(p.name)).join(' · ') + '</span>' +
      '<span class="row-sub">' + UI.icon('trophy', 'mini') + esc(winner ? winner.name : '–') + ' · ' + esc(GD.Match.resultText(m, st) || game.describe(m.config)) + ' · ' + esc(GD.util.relDate(m.finished || m.created)) + '</span></span>' +
      UI.icon('chevron', 'row-chev') + '</a>';
  }

  GD.Views.home = {
    tab: 'home',
    render() {
      const cur = S.current;
      const matches = S.matches();
      const players = S.players();
      const totals = GD.Statistics.totals(matches);

      let resume = '';
      if (cur) {
        const st = GD.Match.replay(cur);
        const game = GD.Games.get(cur.config.game);
        resume = '<a class="card resume-card" href="#/play">' +
          '<span class="pulse-dot"></span>' +
          '<span class="row-main"><span class="eyebrow">Kamp i gang</span>' +
          '<span class="row-title">' + esc(game.describe(cur.config)) + '</span>' +
          '<span class="row-sub">' + cur.players.map((p) => esc(p.name)).join(' · ') + (st.current !== null ? ' — ' + esc(cur.players[st.current].name) + ' kaster' : '') + '</span></span>' +
          '<span class="btn primary small">Fortsæt</span></a>';
      }

      const stats = '<div class="stat-tiles">' +
        '<div class="tile"><b>' + totals.matches + '</b><span>Kampe</span></div>' +
        '<div class="tile"><b>' + players.length + '</b><span>Spillere</span></div>' +
        '<div class="tile"><b>' + totals.s180 + '</b><span>180\'ere</span></div>' +
        '<div class="tile"><b>' + (totals.highCheckout || '–') + '</b><span>Højeste checkout</span></div>' +
        '</div>';

      const recent = matches.length
        ? '<div class="list">' + matches.slice(0, 3).map(matchRow).join('') + '</div>' +
          (matches.length > 3 ? '<a class="link-more" href="#/history">Se alle ' + matches.length + ' kampe' + UI.icon('chevron', 'mini') + '</a>' : '')
        : '<div class="card muted-card">Ingen kampe endnu. Start dit første spil – resultatet gemmes automatisk.</div>';

      const quickPlayers = players.length
        ? '<div class="avatar-strip">' + players.slice(0, 12).map((p) =>
            '<a class="avatar-chip" href="#/players/' + esc(p.id) + '">' + UI.avatar(p, 52) + '<span>' + esc(p.name) + '</span></a>').join('') +
          '<a class="avatar-chip add" href="#/players">' + '<span class="avatar add-av">' + UI.icon('plus') + '</span><span>Ny</span></a></div>'
        : '<a class="card muted-card link-card" href="#/players">' + UI.icon('plus', 'mini') + ' Opret dine spillere én gang – og vælg dem igen i hver kamp</a>';

      return '<div class="page home">' +
        '<section class="hero">' +
          '<div class="hero-board">' + UI.dartboard(260) + '</div>' +
          '<div class="hero-text"><div class="brand">Grejs<span>Dart</span></div>' +
          '<p>' + (totals.matches ? plural(totals.matches, 'kamp', 'kampe') + ' spillet' : 'Klar til første kast') + '</p></div>' +
        '</section>' +
        resume +
        '<a class="btn start-btn" href="#/setup">' + UI.icon('target') + '<span>Start nyt spil</span></a>' +
        stats +
        '<h2 class="section-title">Spillere</h2>' + quickPlayers +
        '<h2 class="section-title">Seneste kampe</h2>' + recent +
        '</div>';
    },
  };
})(window);
