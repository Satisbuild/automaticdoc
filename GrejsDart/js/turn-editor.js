// Fælles dialoger til pointregistrering:
//  - checkout-dialog, når en samlet score rammer 0 (antal pile + afsluttet korrekt?)
//  - ret en tidligere tur (under kampen eller i kamphistorikken)
//  - liste over alle kampens kast
(function (root) {
  'use strict';
  const GD = root.GD;
  const { esc } = GD.util;
  const UI = GD.UI;
  const D = GD.Darts;

  /** Spillerens resterende point før turen (X01). */
  function remainingBefore(st) {
    return st.leg.state.remaining[st.current];
  }

  /**
   * Hvis en samlet score afslutter et X01-leg, spørges der om antal pile og
   * (ved double/master out) om afslutningen var gyldig. Returnerer input eller null ved annullering.
   */
  function finalize(match, st, input) {
    if (st.game.id !== 'x01' || input.type !== 'total') return Promise.resolve(input);
    const before = remainingBefore(st);
    if (before - input.total !== 0) return Promise.resolve(input);
    const out = match.config.out;
    const min = Math.max(1, GD.Checkout.minDarts(before, out) || (out === 'straight' ? 1 : 3));
    const name = match.players[st.current].name;
    const rule = out === 'double' ? 'en double' : out === 'master' ? 'en double eller triple' : '';
    const actions = [1, 2, 3].filter((n) => n >= min).map((n) => ({
      label: n + (n === 1 ? ' pil' : ' pile'), kind: 'primary', value: n, block: false,
    }));
    if (out !== 'straight') actions.push({ label: 'Ikke på ' + (out === 'double' ? 'double' : 'double/triple') + ' – bust', kind: 'danger-ghost', value: 'bust' });
    actions.push({ label: 'Annullér', kind: 'ghost', value: null });
    return UI.sheet({
      title: 'Checkout ' + before + '!',
      className: 'checkout-sheet',
      body: '<p class="sheet-text">' + esc(name) + ' gik ud på ' + before + '. Hvor mange pile blev brugt' + (rule ? ', og blev der afsluttet på ' + rule : '') + '?</p>',
      actions,
    }).then((v) => {
      if (v === null) return null;
      if (v === 'bust') return Object.assign({}, input, { finish: false });
      return Object.assign({}, input, { finish: true, checkoutDarts: v });
    });
  }

  /** Forhåndsvisning til tastaturets infolinje. */
  function infoFor(match, st, opts) {
    opts = opts || {};
    const game = st.game;
    const p = st.current;
    const name = esc(match.players[p].name);
    return (darts, buf, mod) => {
      if (game.id === 'x01') {
        const before = st.leg.state.remaining[p];
        let line = '<span class="who">' + name + '</span> ';
        let after = before, bust = false, won = false;
        if (darts.length) {
          const pr = GD.Match.preview(match, st, darts).res;
          bust = pr.bust; won = pr.won; after = pr.after;
        } else if (buf !== '' && mod === 1) {
          after = before - Number(buf);
          bust = after < 0 || (after === 1 && match.config.out !== 'straight');
          won = after === 0;
        }
        if (bust) line += before + ' → <b class="bust">BUST</b>';
        else if (won) line += '<b class="win">CHECKOUT ' + before + '</b>';
        else if (after !== before) line += before + ' → <b>' + after + '</b>';
        else line += '<b>' + before + '</b> tilbage';
        if (GD.Store.settings.checkout && !bust && !won && !opts.noCheckout) {
          const left = 3 - darts.length;
          const route = left > 0 ? GD.Checkout.suggest(after, match.config.out, left) : null;
          if (route) line += '<span class="co-hint">' + UI.icon('target', 'mini') + esc(GD.Checkout.format(route)) + '</span>';
        }
        return line;
      }
      if (game.id === 'cricket') {
        if (!darts.length) return '<span class="who">' + name + '</span> vælg felt – Dobbelt/Triple først';
        const pr = GD.Match.preview(match, st, darts).res;
        return '<span class="who">' + name + '</span> ' + pr.marks + ' mærker' + (pr.points ? ' · <b>+' + pr.points + '</b> point' : '') + (pr.won ? ' · <b class="win">VINDER</b>' : '');
      }
      if (game.id === 'clock') {
        const pr = GD.Match.preview(match, st, darts);
        const t = game.target(pr.leg, p);
        return '<span class="who">' + name + '</span> ' + (t === null ? '<b class="win">I MÅL!</b>' : 'skal ramme <b class="big-target">' + (t === 25 ? 'Bull' : t) + '</b>');
      }
      return '';
    };
  }

  function clockTargetFor(match, st) {
    return (darts) => {
      const pr = GD.Match.preview(match, st, darts);
      return st.game.target(pr.leg, st.current);
    };
  }

  /**
   * Dialog til at rette tur nr. i. Returnerer det nye input eller null.
   */
  function editTurn(match, i) {
    const game = GD.Games.get(match.config.game);
    // Tilstanden lige før turen, så forhåndsvisning og checkout passer.
    const before = GD.Match.replay(Object.assign({}, match, { turns: match.turns.slice(0, i) }));
    const old = match.turns[i];
    const name = match.players[before.current].name;
    let keypad = null;
    let result = null;
    return UI.sheet({
      title: 'Ret ' + name + 's tur',
      className: 'edit-sheet',
      body: '<p class="sheet-text small">Registreret: <b>' + esc(GD.Match.turnLabel(old)) + '</b>' +
        (game.id === 'x01' ? ' · ' + (old.input.type === 'total' ? old.input.total : D.sum(old.input.darts)) + ' point' : '') +
        '. Indtast turen igen.</p><div class="edit-keypad"></div>',
      onMount(el, close) {
        keypad = new GD.Keypad(el.querySelector('.edit-keypad'), {
          mode: game.input,
          editMode: true,
          quickScores: false,
          placeholder: game.id === 'x01' ? 'Ny score' : 'Nye pile',
          info: infoFor(match, before, { noCheckout: true }),
          clockTarget: clockTargetFor(match, before),
          canUndo: () => false,
          onUndo() {},
          onSubmit: async (input) => {
            const fin = await finalize(match, before, input);
            if (!fin) return;
            result = fin;
            close('ok');
          },
        });
      },
    }).then(() => {
      if (keypad) keypad.destroy();
      return result;
    });
  }

  /** Tabel over alle registrerede kast, grupperet pr. leg. Tryk på en tur for at rette den. */
  function turnsTable(match, st, opts) {
    opts = opts || {};
    const game = st.game;
    if (!st.legs.some((l) => l.turns.length)) return '<p class="muted center">Ingen kast registreret endnu.</p>';
    const multiSet = match.config.setsToWin > 1;
    return st.legs.slice().reverse().map((leg) => {
      if (!leg.turns.length) return '';
      const title = (multiSet ? 'Set ' + leg.setNo + ' · ' : '') + 'Leg ' + leg.legNo +
        (leg.winner !== null ? ' — ' + esc(match.players[leg.winner].name) + ' vandt' : ' — i gang');
      const rows = leg.turns.slice().reverse().map((t) => {
        let score;
        if (game.id === 'x01') score = t.bust ? '<span class="bust">BUST</span>' : String(t.points);
        else if (game.id === 'cricket') score = t.marks + ' m' + (t.points ? ' +' + t.points : '');
        else score = t.hits + ' ✓';
        const rest = game.id === 'x01' ? '<span class="t-rest">' + t.after + '</span>' : '';
        return '<' + (opts.editable ? 'button type="button"' : 'div') + ' class="turn-row' + (t.bust ? ' is-bust' : '') + (t.won ? ' is-win' : '') + '" data-turn="' + t.index + '">' +
          '<span class="t-round">' + t.round + '</span>' +
          '<span class="t-name">' + esc(match.players[t.player].name) + '</span>' +
          '<span class="t-darts">' + esc(GD.Match.turnLabel(t)) + (match.turns[t.index] && match.turns[t.index].edited ? ' <i class="edited">rettet</i>' : '') + '</span>' +
          '<span class="t-score">' + score + '</span>' + rest +
          (opts.editable ? UI.icon('edit', 'mini t-edit') : '') +
          '</' + (opts.editable ? 'button' : 'div') + '>';
      }).join('');
      return '<div class="leg-block"><h3>' + title + '</h3>' +
        '<div class="turn-head"><span>Rd</span><span>Spiller</span><span>Kast</span><span>Score</span>' + (game.id === 'x01' ? '<span>Rest</span>' : '') + (opts.editable ? '<span></span>' : '') + '</div>' +
        rows + '</div>';
    }).join('');
  }

  GD.TurnEditor = { finalize, editTurn, infoFor, clockTargetFor, turnsTable };
})(window);
