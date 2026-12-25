// Selve kampen: scoretavle, tastatur, fortryd, ret kast, historik og fælles tavlevisning.
(function (root) {
  'use strict';
  const GD = root.GD;
  const { esc, num1, num2, pct } = GD.util;
  const UI = GD.UI;
  const S = GD.Store;
  const D = GD.Darts;

  let el = null, match = null, st = null, keypad = null;
  let boardMode = false;
  let lastAction = null; // { player, kind } til animation af det seneste kort

  const MARK = ['', '<i class="mk m1"></i>', '<i class="mk m2"></i>', '<i class="mk m3"></i>'];

  function lastTurnOf(p) {
    const t = st.leg.turns;
    for (let i = t.length - 1; i >= 0; i--) if (t[i].player === p) return t[i];
    return null;
  }

  function turnText(t) {
    if (!t) return '';
    if (st.game.id === 'x01') return t.bust ? '<span class="bust">BUST</span> (' + esc(GD.Match.turnLabel(t)) + ')' : esc(t.input.type === 'total' ? String(t.points) : GD.Match.turnLabel(t) + ' = ' + t.points);
    if (st.game.id === 'cricket') return esc(GD.Match.turnLabel(t)) + (t.points ? ' · +' + t.points : '');
    return esc(GD.Match.turnLabel(t));
  }

  function avgText(p) {
    const a = st.game.average(st.stats[p]);
    if (st.game.id === 'cricket') return 'MPR ' + num2(a);
    if (st.game.id === 'clock') return pct(a) + ' træf';
    return 'Gns. ' + num1(a);
  }

  function legsBadge(p) {
    const c = match.config;
    if (c.setsToWin > 1) return '<span class="ls" title="Sets · legs">S <b>' + st.setsWon[p] + '</b> · L <b>' + st.legsWon[p] + '</b></span>';
    if (c.legsToWin > 1) return '<span class="ls"><b>' + st.legsWon[p] + '</b> legs</span>';
    return '';
  }

  function statusLine() {
    const c = match.config;
    const bits = [];
    if (c.setsToWin > 1) bits.push('Set ' + st.setNo);
    if (c.legsToWin > 1 || c.setsToWin > 1) bits.push('Leg ' + st.leg.legNo);
    bits.push('Runde ' + st.round);
    return bits.join(' · ');
  }

  // ---------- Scoretavle ----------
  function playerCard(p, compact) {
    const pl = match.players[p];
    const active = st.current === p;
    const lead = st.leader === p;
    const last = lastTurnOf(p);
    const value = st.game.value(st.leg.state, p);
    let co = '';
    if (active && st.game.id === 'x01' && S.settings.checkout) {
      const route = GD.Checkout.suggest(value, match.config.out, 3);
      if (route) co = '<div class="pc-co">' + UI.icon('target', 'mini') + esc(GD.Checkout.format(route)) + '</div>';
    }
    let extra = '';
    if (st.game.id === 'clock') {
      const seq = st.leg.state.seq;
      extra = '<div class="progress"><i style="width:' + (st.leg.state.pos[p] / seq.length * 100).toFixed(1) + '%"></i></div>';
    }
    const anim = lastAction && lastAction.player === p ? ' anim-' + lastAction.kind : '';
    return '<div class="pcard' + (active ? ' active' : '') + (lead ? ' leader' : '') + (compact ? ' compact' : '') + anim + '" data-p="' + p + '">' +
      '<div class="pc-top">' + UI.matchAvatar(pl, compact ? 30 : 34) +
        '<span class="pc-name">' + esc(pl.name) + '</span>' +
        (lead ? '<span class="crown" title="Fører">' + UI.icon('crown') + '</span>' : '') +
        legsBadge(p) +
      '</div>' +
      '<div class="pc-score">' + (st.game.id === 'clock' ? '<small>Felt</small>' : '') + esc(value) + '</div>' +
      co + extra +
      '<div class="pc-meta"><span>' + avgText(p) + '</span>' + (last ? '<span class="pc-last">' + turnText(last) + '</span>' : '<span class="pc-last muted">–</span>') + '</div>' +
      (active ? '<span class="throwing">Kaster</span>' : '') +
      '</div>';
  }

  function cricketBoard() {
    const nums = st.game.NUMBERS;
    const n = st.n;
    let head = '<div class="ck-cell ck-corner">' + esc(statusLine()) + '</div>';
    for (let p = 0; p < n; p++) {
      const pl = match.players[p];
      head += '<div class="ck-cell ck-player' + (st.current === p ? ' active' : '') + (st.leader === p ? ' leader' : '') + '">' +
        UI.matchAvatar(pl, 26) + '<span class="ck-name">' + esc(pl.name) + '</span>' +
        '<b class="ck-pts">' + st.leg.state.points[p] + '</b>' + legsBadge(p) + '</div>';
    }
    let rows = '';
    for (const x of nums) {
      const closedAll = st.leg.state.marks.every((m) => m[x] >= 3);
      rows += '<div class="ck-cell ck-num' + (closedAll ? ' dead' : '') + '">' + (x === 25 ? 'Bull' : x) + '</div>';
      for (let p = 0; p < n; p++) {
        rows += '<div class="ck-cell ck-mark' + (st.current === p ? ' active' : '') + (closedAll ? ' dead' : '') + '">' + MARK[Math.min(3, st.leg.state.marks[p][x])] + '</div>';
      }
    }
    const lastAll = st.leg.turns.length ? st.leg.turns[st.leg.turns.length - 1] : null;
    return '<div class="cricket" style="--cols:' + n + '">' + head + rows + '</div>' +
      (lastAll ? '' : '');
  }

  function boardHTML() {
    if (st.game.id === 'cricket') return cricketBoard();
    const n = st.n;
    const compact = n > 2;
    const order = [...Array(n).keys()];
    return '<div class="board ' + (n === 1 ? 'n1' : n === 2 ? 'n2' : 'many') + '">' + order.map((p) => playerCard(p, compact)).join('') + '</div>';
  }

  function tickerHTML() {
    const t = st.lastTurn;
    if (!t) return '<button type="button" class="ticker" data-history>' + UI.icon('list', 'mini') + '<span class="muted">' + esc(match.players[st.current].name) + ' starter' + (st.n > 1 ? ' · ' + esc(statusLine()) : '') + '</span></button>';
    return '<button type="button" class="ticker" data-history>' + UI.icon('list', 'mini') +
      '<span><b>' + esc(match.players[t.player].name) + ':</b> ' + turnText(t) + '</span><span class="ticker-more">Historik</span></button>';
  }

  // ---------- Fælles tavle (stor visning) ----------
  function tavleHTML() {
    const n = st.n;
    const rank = GD.Match.ranking(st);
    const t = st.lastTurn;
    const leaderName = st.leader !== null ? match.players[st.leader].name : null;
    const cells = [...Array(n).keys()].map((p) => {
      const pl = match.players[p];
      return '<div class="tv-cell' + (st.current === p ? ' active' : '') + (st.leader === p ? ' leader' : '') + '">' +
        '<div class="tv-name">' + UI.matchAvatar(pl, 28) + '<span>' + esc(pl.name) + '</span>' + legsBadge(p) + '</div>' +
        '<div class="tv-score">' + esc(st.game.value(st.leg.state, p)) + '</div>' +
        '<div class="tv-rank">#' + (rank.indexOf(p) + 1) + '</div>' +
        '</div>';
    }).join('');
    return '<div class="tavle n' + Math.min(n, 9) + '">' +
      '<div class="tv-top">' + (leaderName ? UI.icon('crown', 'mini') + ' <b>' + esc(leaderName) + '</b> fører' : 'Lige stilling') + ' · ' + esc(statusLine()) + '</div>' +
      '<div class="tv-grid">' + cells + '</div>' +
      '<div class="tv-last">' + (t ? 'Seneste: <b>' + esc(match.players[t.player].name) + '</b> ' + turnText(t) : 'Ingen kast endnu') + '</div>' +
      '<div class="tv-actions"><button type="button" class="btn primary" data-board>' + UI.icon('keypad') + '<span>Indtast score</span></button></div>' +
      '</div>';
  }

  // ---------- Opbygning ----------
  function topbar() {
    const game = st.game;
    return '<header class="play-top">' +
      '<button type="button" class="icon-btn" data-exit aria-label="Afslut eller sæt kampen på pause">' + UI.icon('close') + '</button>' +
      '<div class="play-title"><b>' + esc(game.describe(match.config)) + '</b><span>' + esc(statusLine()) + '</span></div>' +
      '<button type="button" class="icon-btn" data-history aria-label="Kamphistorik">' + UI.icon('list') + '</button>' +
      '<button type="button" class="icon-btn' + (boardMode ? ' on' : '') + '" data-board aria-label="Skift til ' + (boardMode ? 'kampvisning' : 'fælles tavle') + '">' + UI.icon(boardMode ? 'keypad' : 'board') + '</button>' +
      '</header>';
  }

  function paint() {
    if (boardMode) {
      el.innerHTML = '<div class="play tavle-mode">' + topbar() + tavleHTML() + '</div>';
      if (keypad) { keypad.destroy(); keypad = null; }
      return;
    }
    const needKeypad = !keypad || !el.querySelector('.play-keys');
    if (needKeypad) {
      if (keypad) { keypad.destroy(); keypad = null; }
      el.innerHTML = '<div class="play">' +
        '<div class="play-top-wrap"></div>' +
        '<div class="play-main"><div class="play-board"></div><div class="play-ticker"></div></div>' +
        '<div class="play-keys"></div></div>';
      keypad = new GD.Keypad(el.querySelector('.play-keys'), {
        mode: st.game.input,
        quickScores: S.settings.quickScores,
        info: (d, b, m) => GD.TurnEditor.infoFor(match, st)(d, b, m),
        clockTarget: (d) => GD.TurnEditor.clockTargetFor(match, st)(d),
        canUndo: () => match.turns.length > 0,
        onUndo: undo,
        onSubmit: submit,
      });
    }
    el.querySelector('.play-top-wrap').innerHTML = topbar();
    el.querySelector('.play-board').innerHTML = boardHTML();
    el.querySelector('.play-ticker').innerHTML = tickerHTML();
    keypad.update();
    // Hold den aktive spiller synlig, når der er mange spillere.
    const active = el.querySelector('.pcard.active, .ck-player.active');
    if (active && st.n > 2) active.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
    lastAction = null;
  }

  function pop(text, kind) {
    const p = document.createElement('div');
    p.className = 'pop pop-' + (kind || 'score');
    p.textContent = text;
    el.appendChild(p);
    setTimeout(() => p.remove(), 1300);
  }

  function save() {
    S.setCurrent(match);
  }

  async function submit(input) {
    if (st.finished) return;
    const fin = await GD.TurnEditor.finalize(match, st, input);
    if (!fin) { keypad.update(); return; }
    const p = st.current;
    const prevLegs = st.legs.length;
    st = GD.Match.addTurn(match, fin);
    save();
    const leg = st.finished ? st.legs[st.legs.length - 1] : st.legs[prevLegs - 1];
    const t = leg.turns[leg.turns.length - 1];
    feedback(p, t);
    if (st.finished) return finish();
    if (t.won) {
      // Leg vundet, men kampen fortsætter.
      const name = match.players[p].name;
      UI.sound('checkout');
      setTimeout(() => pop(name + ' vinder leg!', 'leg'), 150);
      UI.say(name + ' vinder leg');
    }
    paint();
  }

  function feedback(p, t) {
    const game = st.game.id;
    if (game === 'x01') {
      if (t.bust) {
        lastAction = { player: p, kind: 'bust' };
        UI.sound('bust'); UI.haptic(60); UI.say('Bust');
        pop('BUST', 'bust');
      } else if (t.won) {
        lastAction = { player: p, kind: 'win' };
        pop('Checkout ' + t.checkout, 'win');
        UI.say('Checkout ' + t.checkout);
      } else if (t.points === 180) {
        lastAction = { player: p, kind: 'max' };
        UI.sound('high'); UI.haptic(40); UI.say('Et hundrede og firs!');
        pop('180!', 'max');
      } else {
        lastAction = { player: p, kind: 'score' };
        UI.sound(t.points >= 100 ? 'high' : 'submit');
        UI.say(t.points === 0 ? 'Ingen score' : t.points);
        if (t.points >= 100) pop(String(t.points), 'ton');
      }
    } else {
      lastAction = { player: p, kind: 'score' };
      UI.sound('submit');
      if (game === 'cricket' && t.points) UI.say(t.points + ' point');
    }
  }

  function finish() {
    UI.keepAwake(false);
    const m = S.finishCurrent(st);
    UI.sound('win');
    UI.say(m.players[st.winner].name + ' vinder');
    GD.App.go('result/' + m.id, true);
  }

  function undo() {
    if (!match.turns.length) return UI.toast('Intet at fortryde');
    const prev = st;
    const r = GD.Match.undo(match);
    st = r.state;
    save();
    const p = st.current;
    UI.sound('tap');
    UI.toast('Fortrudt: ' + match.players[p].name + ' ' + (prev.game.id === 'x01' && r.removed ? GD.Match.turnLabel({ input: r.removed.input }) : ''));
    paint();
  }

  async function showHistory() {
    const body = '<div class="turns">' + GD.TurnEditor.turnsTable(match, st, { editable: true }) + '</div>' +
      '<p class="hint">Tryk på en tur for at rette den. Kampen regnes igennem igen bagefter.</p>';
    const pick = await UI.sheet({
      title: 'Kampens kast',
      className: 'history-sheet',
      body,
      onMount(sh, close) {
        sh.addEventListener('click', (e) => {
          const b = e.target.closest('[data-turn]');
          if (b) close({ turn: Number(b.dataset.turn) });
        });
      },
    });
    if (!pick) return;
    const input = await GD.TurnEditor.editTurn(match, pick.turn);
    if (!input) return showHistory();
    const r = GD.Match.editTurn(match, pick.turn, input);
    st = r.state;
    save();
    if (r.dropped.length) UI.toast('Rettet – ' + r.dropped.length + ' senere ' + (r.dropped.length === 1 ? 'tur' : 'ture') + ' fjernet, da kampen nu var slut');
    else UI.toast('Turen er rettet');
    if (st.finished) return finish();
    paint();
  }

  async function exit() {
    const v = await UI.sheet({
      title: 'Forlad kampen?',
      body: '<p class="sheet-text">Kampen gemmes, så du kan fortsætte fra forsiden.</p>',
      actions: [
        { label: 'Sæt på pause', kind: 'primary', value: 'pause' },
        { label: 'Afbryd og slet kampen', kind: 'danger-ghost', value: 'abort' },
        { label: 'Fortsæt kampen', kind: 'ghost', value: null },
      ],
    });
    if (v === 'pause') GD.App.go('');
    if (v === 'abort') {
      const ok = await UI.confirm('Slet kampen?', 'Kampen og dens kast slettes og tæller ikke med i statistikken.', { ok: 'Slet kampen', danger: true });
      if (!ok) return;
      S.setCurrent(null);
      GD.App.go('');
    }
  }

  GD.Views.play = {
    tab: 'home',
    full: true,
    title: 'Kamp',
    render() {
      match = S.current;
      if (!match) return '<div class="page">' + UI.empty('target', 'Ingen kamp i gang', 'Start et nyt spil for at registrere point.', '<a class="btn primary" href="#/setup">Start nyt spil</a>') + '</div>';
      st = GD.Match.replay(match);
      return '';
    },
    mount(root) {
      el = root;
      if (!match) return;
      keypad = null;
      if (st.finished) { finish(); return; }
      paint();
      UI.keepAwake(true);
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-exit]')) exit();
        else if (e.target.closest('[data-history]')) showHistory();
        else if (e.target.closest('[data-board]')) { boardMode = !boardMode; UI.haptic(8); if (!boardMode) keypad = null; paint(); }
      });
    },
    unmount() {
      if (keypad) keypad.destroy();
      keypad = null;
      UI.keepAwake(false);
    },
  };
})(window);
