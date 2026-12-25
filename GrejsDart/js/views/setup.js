// Opret nyt spil: spiltype, regler, legs/sets, spillere (rækkefølge) og hvem der starter.
(function (root) {
  'use strict';
  const GD = root.GD;
  const { esc } = GD.util;
  const UI = GD.UI;
  const S = GD.Store;

  const PRESETS = [
    { key: '301', game: 'x01', start: 301, label: '301' },
    { key: '401', game: 'x01', start: 401, label: '401' },
    { key: '501', game: 'x01', start: 501, label: '501' },
    { key: '701', game: 'x01', start: 701, label: '701' },
    { key: '1001', game: 'x01', start: 1001, label: '1001' },
    { key: 'custom', game: 'x01', label: 'Egen', sub: 'Vælg point' },
    { key: 'cricket', game: 'cricket', label: 'Cricket', sub: '15–20 + bull' },
    { key: 'clock', game: 'clock', label: 'Around the Clock', sub: '1 → 20' },
  ];
  const OUTS = [
    ['double', 'Double Out', 'Afslut på en double'],
    ['straight', 'Straight Out', 'Afslut på alle felter'],
    ['master', 'Master Out', 'Afslut på double eller triple'],
  ];

  let draft = null;
  let pendingPlayer = null; // spiller, der skal med i næste opsætning (fx fra en profil)

  function defaults() {
    const last = S.settings.lastConfig;
    const d = { preset: '501', start: 501, customStart: 1001, out: 'double', legsToWin: 1, setsToWin: 1, starter: 0, players: [], clockBull: true, clockMulti: false };
    if (last && typeof last === 'object') Object.assign(d, last);
    d.players = (d.players || []).filter((id) => S.player(id));
    if (!PRESETS.some((p) => p.key === d.preset)) d.preset = '501';
    return d;
  }

  function stepper(key, label, value, min, max, hint) {
    return '<div class="row stepper-row"><span class="row-main"><span class="row-title">' + esc(label) + '</span>' +
      (hint ? '<span class="row-sub">' + esc(hint) + '</span>' : '') + '</span>' +
      '<div class="stepper"><button type="button" class="step" data-step="' + key + '" data-d="-1" aria-label="Færre"' + (value <= min ? ' disabled' : '') + '>−</button>' +
      '<b>' + value + '</b>' +
      '<button type="button" class="step" data-step="' + key + '" data-d="1" aria-label="Flere"' + (value >= max ? ' disabled' : '') + '>+</button></div></div>';
  }

  function render() {
    if (!draft) draft = defaults();
    if (pendingPlayer && S.player(pendingPlayer) && !draft.players.includes(pendingPlayer)) draft.players.push(pendingPlayer);
    pendingPlayer = null;
    const preset = PRESETS.find((p) => p.key === draft.preset);
    const isX01 = preset.game === 'x01';
    const all = S.players();
    const selected = draft.players.map((id) => S.player(id)).filter(Boolean);
    const available = all.filter((p) => !draft.players.includes(p.id));
    if (draft.starter !== 'random' && draft.starter >= selected.length) draft.starter = 0;

    let html = '<div class="page setup">' + GD.App.header('Nyt spil', { back: '', backLabel: 'Forside' });

    html += '<h2 class="section-title">Spiltype</h2><div class="preset-grid">' + PRESETS.map((p) =>
      '<button type="button" class="preset' + (p.key === draft.preset ? ' on' : '') + (p.game !== 'x01' ? ' wide' : '') + '" data-preset="' + p.key + '">' +
      '<b>' + esc(p.label) + '</b>' + (p.sub ? '<span>' + esc(p.sub) + '</span>' : '') + '</button>').join('') + '</div>';

    if (draft.preset === 'custom') {
      html += '<div class="card"><label class="row"><span class="row-main"><span class="row-title">Startpoint</span><span class="row-sub">Mellem 2 og 9999</span></span>' +
        '<input type="number" inputmode="numeric" class="input num-input" name="customStart" min="2" max="9999" value="' + esc(draft.customStart) + '"></label></div>';
    }

    if (isX01) {
      html += '<h2 class="section-title">Afslutning</h2><div class="segmented col3" role="radiogroup">' + OUTS.map(([k, l, s]) =>
        '<button type="button" role="radio" aria-checked="' + (draft.out === k) + '" class="seg' + (draft.out === k ? ' on' : '') + '" data-out="' + k + '"><b>' + l + '</b><span>' + s + '</span></button>').join('') + '</div>';
    }
    if (preset.game === 'clock') {
      html += '<h2 class="section-title">Regler</h2><div class="card list-card">' +
        '<label class="row toggle-row"><span class="row-main"><span class="row-title">Slut med bull</span><span class="row-sub">Bull skal rammes efter 20</span></span><input type="checkbox" class="switch" name="clockBull"' + (draft.clockBull ? ' checked' : '') + '></label>' +
        '<label class="row toggle-row"><span class="row-main"><span class="row-title">Double/triple springer frem</span><span class="row-sub">D rykker 2 felter, T rykker 3</span></span><input type="checkbox" class="switch" name="clockMulti"' + (draft.clockMulti ? ' checked' : '') + '></label></div>';
    }

    html += '<h2 class="section-title">Format</h2><div class="card list-card">' +
      stepper('legsToWin', 'Legs', draft.legsToWin, 1, 21, draft.setsToWin > 1 ? 'Først til ' + draft.legsToWin + ' vinder et set' : 'Først til ' + draft.legsToWin + ' vinder kampen') +
      stepper('setsToWin', 'Sets', draft.setsToWin, 1, 13, draft.setsToWin > 1 ? 'Først til ' + draft.setsToWin + ' sets vinder kampen' : 'Ingen sets') +
      '</div>';

    html += '<h2 class="section-title">Spillere <span class="count">' + selected.length + '</span></h2>';
    if (selected.length) {
      html += '<div class="list sel-list">' + selected.map((p, i) =>
        '<div class="row sel-row">' +
          '<span class="order">' + (i + 1) + '</span>' + UI.avatar(p, 38) +
          '<span class="row-main"><span class="row-title">' + esc(p.name) + '</span></span>' +
          '<button type="button" class="icon-btn" data-move="' + i + '" data-d="-1" aria-label="Flyt ' + esc(p.name) + ' op"' + (i === 0 ? ' disabled' : '') + '>' + UI.icon('up') + '</button>' +
          '<button type="button" class="icon-btn" data-move="' + i + '" data-d="1" aria-label="Flyt ' + esc(p.name) + ' ned"' + (i === selected.length - 1 ? ' disabled' : '') + '>' + UI.icon('down') + '</button>' +
          '<button type="button" class="icon-btn" data-remove="' + esc(p.id) + '" aria-label="Fjern ' + esc(p.name) + '">' + UI.icon('close') + '</button>' +
        '</div>').join('') + '</div>';
      if (selected.length > 1) html += '<button type="button" class="link-btn" data-shuffle>' + UI.icon('random', 'mini') + ' Bland rækkefølgen</button>';
    } else {
      html += '<div class="card muted-card">Vælg spillere herunder, eller opret en ny.</div>';
    }
    html += '<div class="pick-grid">' + available.map((p) =>
      '<button type="button" class="pick" data-pick="' + esc(p.id) + '">' + UI.avatar(p, 30) + '<span>' + esc(p.name) + '</span>' + UI.icon('plus', 'mini') + '</button>').join('') +
      '<button type="button" class="pick new" data-new>' + UI.icon('plus') + '<span>Ny spiller</span></button></div>';

    if (selected.length > 1) {
      html += '<h2 class="section-title">Hvem starter?</h2><div class="chip-row">' +
        selected.map((p, i) => '<button type="button" class="chip' + (draft.starter === i ? ' on' : '') + '" data-starter="' + i + '">' + esc(p.name) + '</button>').join('') +
        '<button type="button" class="chip' + (draft.starter === 'random' ? ' on' : '') + '" data-starter="random">' + UI.icon('random', 'mini') + ' Tilfældig</button></div>' +
        '<p class="hint">Den, der starter, skifter for hvert leg.</p>';
    }

    html += '<div class="sticky-cta"><button type="button" class="btn start-btn" data-start' + (selected.length ? '' : ' disabled') + '>' + UI.icon('play') +
      '<span>' + (selected.length ? 'Start ' + esc(preset.key === 'custom' ? draft.customStart : preset.label) : 'Vælg spillere') + '</span></button></div>';
    return html + '</div>';
  }

  function rerender(el) {
    const y = window.scrollY;
    el.innerHTML = render();
    window.scrollTo(0, y);
  }

  async function start() {
    const preset = PRESETS.find((p) => p.key === draft.preset);
    const players = draft.players.map((id) => S.player(id)).filter(Boolean);
    if (!players.length) return UI.toast('Vælg mindst én spiller', 'warn');
    if (draft.preset === 'custom') {
      const v = Math.round(Number(draft.customStart));
      if (!(v >= 2 && v <= 9999)) return UI.toast('Startpoint skal være mellem 2 og 9999', 'warn');
      draft.customStart = v;
    }
    if (S.current) {
      const ok = await UI.confirm('Der er en kamp i gang', 'Hvis du starter et nyt spil, bliver den igangværende kamp slettet.', { ok: 'Start nyt spil', danger: true });
      if (!ok) return;
    }
    const starter = draft.starter === 'random' ? Math.floor(Math.random() * players.length) : draft.starter;
    const config = {
      game: preset.game,
      start: draft.preset === 'custom' ? draft.customStart : preset.start,
      out: draft.out,
      legsToWin: draft.legsToWin,
      setsToWin: draft.setsToWin,
      starter,
      clockBull: draft.clockBull,
      clockMulti: draft.clockMulti,
    };
    const match = GD.Match.create(config, players);
    S.data.settings.lastConfig = Object.assign({}, draft);
    S.setCurrent(match);
    UI.sound('submit');
    GD.App.go('play');
  }

  GD.Views.setup = {
    tab: 'home',
    title: 'Nyt spil',
    render() {
      draft = defaults();
      return render();
    },
    mount(el) {
      el.addEventListener('click', async (e) => {
        const t = e.target.closest('button');
        if (!t || t.disabled) return;
        const d = t.dataset;
        if (d.preset) {
          draft.preset = d.preset;
          const p = PRESETS.find((x) => x.key === d.preset);
          if (p.start) draft.start = p.start;
        } else if (d.out) draft.out = d.out;
        else if (d.step) draft[d.step] = Math.max(1, draft[d.step] + Number(d.d));
        else if (d.pick) draft.players.push(d.pick);
        else if (d.remove) draft.players = draft.players.filter((id) => id !== d.remove);
        else if (d.move) {
          const i = Number(d.move), j = i + Number(d.d);
          if (j < 0 || j >= draft.players.length) return;
          [draft.players[i], draft.players[j]] = [draft.players[j], draft.players[i]];
          if (draft.starter === i) draft.starter = j; else if (draft.starter === j) draft.starter = i;
        } else if (d.shuffle !== undefined) {
          for (let i = draft.players.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [draft.players[i], draft.players[j]] = [draft.players[j], draft.players[i]];
          }
        } else if (d.starter !== undefined) draft.starter = d.starter === 'random' ? 'random' : Number(d.starter);
        else if (d.new !== undefined) {
          const p = await GD.PlayerEditor.open(null);
          if (p) draft.players.push(p.id);
        } else if (d.start !== undefined) return start();
        else return;
        UI.haptic(6);
        rerender(el);
      });
      el.addEventListener('change', (e) => {
        const t = e.target;
        if (t.name === 'customStart') { draft.customStart = t.value; rerender(el); }
        if (t.name === 'clockBull' || t.name === 'clockMulti') draft[t.name] = t.checked;
      });
    },
    /** Lægger en spiller klar til næste opsætning. */
    preselect(id) { pendingPlayer = id; },
    PRESETS,
  };
})(window);
