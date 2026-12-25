// Afslutningsskærm, kamphistorik og detaljer for en enkelt kamp.
(function (root) {
  'use strict';
  const GD = root.GD;
  const { esc, num1, num2, pct, orDash } = GD.util;
  const UI = GD.UI;
  const S = GD.Store;

  /** Statistiktabel for alle spillere i en kamp. */
  function summaryTable(m, st) {
    const sum = GD.Statistics.matchSummary(m, st);
    const game = m.config.game;
    const useSets = m.config.setsToWin > 1;
    let cols;
    if (game === 'x01') {
      cols = [
        ['Gns.', (r) => num1(r.avg)],
        ['Høj', (r) => orDash(r.stats.high)],
        ['180', (r) => r.stats.s180],
        ['100+', (r) => r.stats.s100 + r.stats.s140],
        ['C/O', (r) => orDash(r.stats.highCheckout)],
      ];
    } else if (game === 'cricket') {
      cols = [['MPR', (r) => num2(r.avg)], ['Mærker', (r) => r.stats.marks], ['Point', (r) => r.stats.points], ['Pile', (r) => r.stats.darts]];
    } else {
      cols = [['Træf', (r) => pct(r.avg)], ['Træffere', (r) => r.stats.hits], ['Pile', (r) => r.stats.darts]];
    }
    if (m.config.legsToWin > 1 || useSets) cols.unshift([useSets ? 'Sets' : 'Legs', (r) => useSets ? r.sets : r.legs]);
    const order = GD.Match.ranking(st);
    return '<div class="table-wrap"><table class="stat-table"><thead><tr><th>Spiller</th>' + cols.map((c) => '<th>' + c[0] + '</th>').join('') + '</tr></thead><tbody>' +
      order.map((i) => {
        const r = sum[i];
        return '<tr' + (r.winner ? ' class="win"' : '') + '><td><span class="cell-player">' + UI.matchAvatar(m.players[i], 24) + esc(r.name) + (r.winner ? UI.icon('trophy', 'mini gold') : '') + '</span></td>' +
          cols.map((c) => '<td>' + c[1](r) + '</td>').join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }

  // ---------- Afslutningsskærm ----------
  let stopConfetti = null;

  GD.Views.result = {
    tab: 'home',
    full: true,
    title: 'Vinder',
    render(id) {
      const m = S.match(id);
      if (!m) return '<div class="page">' + UI.empty('trophy', 'Kampen findes ikke') + '<a class="btn primary block" href="#/">Til forsiden</a></div>';
      const st = GD.Statistics.replay(m);
      const w = st.winner;
      const winner = m.players[w];
      const s = st.stats[w];
      const game = st.game;
      let hl;
      if (game.id === 'x01') {
        hl = [['Gennemsnit', num1(game.average(s))], ['Højeste score', orDash(s.high)], ['180\'ere', s.s180], ['Højeste checkout', orDash(s.highCheckout)]];
      } else if (game.id === 'cricket') {
        hl = [['MPR', num2(game.average(s))], ['Mærker', s.marks], ['Point', s.points], ['Pile', s.darts]];
      } else {
        hl = [['Træfprocent', pct(game.average(s))], ['Træffere', s.hits], ['Pile', s.darts], ['Bedste leg', s.bestLeg ? s.bestLeg + ' pile' : '–']];
      }
      return '<div class="result">' +
        '<div class="result-glow"></div>' +
        '<div class="result-trophy">' + UI.icon('trophy') + '</div>' +
        '<div class="result-avatar">' + UI.matchAvatar(winner, 96) + '</div>' +
        '<h1 class="result-title">' + esc(winner.name) + ' vinder!</h1>' +
        '<p class="result-sub">' + esc(game.describe(m.config)) + (GD.Match.resultText(m, st) ? ' · <b>' + esc(GD.Match.resultText(m, st)) + '</b>' : '') + '</p>' +
        '<div class="result-hl">' + hl.map(([l, v]) => '<div><b>' + v + '</b><span>' + l + '</span></div>').join('') + '</div>' +
        (m.players.length > 1 ? summaryTable(m, st) : '') +
        '<div class="result-actions">' +
          '<button type="button" class="btn start-btn" data-again>' + UI.icon('reset') + '<span>Spil igen</span></button>' +
          '<a class="btn ghost block" href="#/">' + UI.icon('home') + '<span>Tilbage til forsiden</span></a>' +
          '<div class="result-links"><a href="#/history/' + esc(m.id) + '">Se alle kast</a><button type="button" class="link-btn" data-undo>' + UI.icon('undo', 'mini') + ' Fortryd sidste kast</button></div>' +
        '</div></div>';
    },
    mount(el, id) {
      const m = S.match(id);
      if (!m) return;
      stopConfetti = UI.confetti(4000);
      el.addEventListener('click', async (e) => {
        if (e.target.closest('[data-again]')) {
          if (S.current) {
            const ok = await UI.confirm('Der er en kamp i gang', 'Den igangværende kamp bliver slettet, hvis du starter en ny.', { ok: 'Start ny kamp', danger: true });
            if (!ok) return;
          }
          const cfg = Object.assign({}, m.config, { starter: (m.config.starter + 1) % m.players.length });
          const players = m.players.map((p) => S.player(p.id) || p);
          S.setCurrent(GD.Match.create(cfg, players));
          UI.sound('submit');
          GD.App.go('play');
        } else if (e.target.closest('[data-undo]')) {
          if (S.current) return UI.toast('Afslut eller slet den igangværende kamp først', 'warn');
          const re = S.reopen(id);
          if (!re) return;
          GD.Match.undo(re);
          S.setCurrent(re);
          UI.toast('Sidste kast er fortrudt');
          GD.App.go('play', true);
        }
      });
    },
    unmount() {
      if (stopConfetti) stopConfetti();
      stopConfetti = null;
    },
  };

  // ---------- Kamphistorik ----------
  GD.Views.history = {
    tab: 'history',
    title: 'Kamphistorik',
    render() {
      const matches = S.matches();
      if (!matches.length) {
        return '<div class="page">' + GD.App.header('Kamphistorik') +
          UI.empty('history', 'Ingen kampe endnu', 'Afsluttede kampe gemmes automatisk her med alle kast og statistik.', '<a class="btn primary" href="#/setup">' + UI.icon('target') + '<span>Start nyt spil</span></a>') + '</div>';
      }
      let lastDay = '';
      let html = '';
      for (const m of matches) {
        const day = new Date(m.finished || m.created).toLocaleDateString('da-DK', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
        if (day !== lastDay) {
          if (lastDay) html += '</div>';
          html += '<h2 class="section-title cap">' + esc(day) + '</h2><div class="list">';
          lastDay = day;
        }
        const st = GD.Statistics.replay(m);
        const game = GD.Games.get(m.config.game);
        const winner = m.players[st.winner];
        html += '<a class="row match-row" href="#/history/' + esc(m.id) + '">' +
          '<span class="game-badge">' + esc(game.title(m.config)) + '</span>' +
          '<span class="row-main"><span class="row-title">' + m.players.map((p, i) => i === st.winner ? '<b>' + esc(p.name) + '</b>' : esc(p.name)).join(' · ') + '</span>' +
          '<span class="row-sub">' + UI.icon('trophy', 'mini gold') + esc(winner ? winner.name : '–') + (GD.Match.resultText(m, st) ? ' · ' + esc(GD.Match.resultText(m, st)) : '') + ' · ' +
          new Date(m.finished || m.created).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' }) + '</span></span>' +
          UI.icon('chevron', 'row-chev') + '</a>';
      }
      html += '</div>';
      return '<div class="page">' + GD.App.header('Kamphistorik', { sub: GD.util.plural(matches.length, 'afsluttet kamp', 'afsluttede kampe') }) + html + '</div>';
    },
  };

  // ---------- Kampdetaljer ----------
  GD.Views.match = {
    tab: 'history',
    title: 'Kamp',
    render(id) {
      const m = S.match(id);
      if (!m) return '<div class="page">' + GD.App.header('Kamp', { back: 'history', backLabel: 'Historik' }) + UI.empty('history', 'Kampen findes ikke') + '</div>';
      const st = GD.Statistics.replay(m);
      const game = st.game;
      const winner = m.players[st.winner];
      const action = '<button type="button" class="icon-btn" data-delete aria-label="Slet kamp">' + UI.icon('trash') + '</button>';
      return '<div class="page">' + GD.App.header(game.describe(m.config), { back: 'history', backLabel: 'Historik', action }) +
        '<div class="card match-hero">' +
          '<div class="mh-winner">' + UI.matchAvatar(winner, 56) + '<div><span class="eyebrow">Vinder</span><b>' + esc(winner.name) + '</b>' +
          (GD.Match.resultText(m, st) ? '<span class="muted">' + esc(GD.Match.resultText(m, st)) + '</span>' : '') + '</div></div>' +
          '<div class="mh-meta"><span>' + esc(GD.util.dateTime(m.finished || m.created)) + '</span><span>' + GD.util.plural(m.players.length, 'spiller', 'spillere') + '</span>' +
          '<span>' + GD.util.plural(st.legs.length, 'leg', 'legs') + '</span>' +
          (m.config.legsToWin > 1 || m.config.setsToWin > 1 ? '<span>Først til ' + (m.config.setsToWin > 1 ? m.config.setsToWin + ' sets à ' : '') + m.config.legsToWin + ' legs</span>' : '') + '</div>' +
        '</div>' +
        '<h2 class="section-title">Statistik</h2>' + summaryTable(m, st) +
        '<h2 class="section-title">Alle kast</h2><div class="turns card flush">' + GD.TurnEditor.turnsTable(m, st, { editable: true }) + '</div>' +
        '<p class="hint">Tryk på en tur for at rette en forkert indtastning. Statistikken regnes igennem igen.</p>' +
        '<button type="button" class="btn ghost block" data-again>' + UI.icon('reset') + '<span>Spil igen med samme opsætning</span></button>' +
        '</div>';
    },
    mount(el, id) {
      el.addEventListener('click', async (e) => {
        const m = S.match(id);
        if (!m) return;
        if (e.target.closest('[data-delete]')) {
          const ok = await UI.confirm('Slet kampen?', 'Kampen fjernes fra historikken, og spillernes statistik regnes igennem uden den.', { ok: 'Slet kamp', danger: true });
          if (!ok) return;
          S.removeMatch(id);
          UI.toast('Kampen er slettet');
          GD.App.go('history', true);
        } else if (e.target.closest('[data-again]')) {
          if (S.current) {
            const ok = await UI.confirm('Der er en kamp i gang', 'Den igangværende kamp bliver slettet, hvis du starter en ny.', { ok: 'Start ny kamp', danger: true });
            if (!ok) return;
          }
          const players = m.players.map((p) => S.player(p.id) || p);
          S.setCurrent(GD.Match.create(Object.assign({}, m.config), players));
          GD.App.go('play');
        } else {
          const b = e.target.closest('[data-turn]');
          if (!b) return;
          const i = Number(b.dataset.turn);
          const input = await GD.TurnEditor.editTurn(m, i);
          if (!input) return;
          const copy = GD.util.clone(m);
          const r = GD.Match.editTurn(copy, i, input);
          if (!r.state.finished) {
            if (S.current) return UI.toast('Rettelsen gør kampen uafgjort igen. Afslut den igangværende kamp først.', 'warn');
            const ok = await UI.confirm('Kampen er ikke længere afgjort', 'Med rettelsen har ingen vundet endnu. Vil du genoptage kampen og spille den færdig?', { ok: 'Genoptag kampen' });
            if (!ok) return;
            const re = S.reopen(id);
            re.turns = copy.turns;
            re.edited = copy.edited;
            S.setCurrent(re);
            GD.App.go('play');
            return;
          }
          copy.winner = copy.players[r.state.winner].id;
          S.replaceMatch(copy);
          UI.toast(r.dropped.length ? 'Rettet – kampen sluttede nu tidligere' : 'Turen er rettet');
          GD.App.refresh();
        }
      });
    },
  };

  GD.History = { summaryTable };
})(window);
