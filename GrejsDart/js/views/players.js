// Spillere: liste, opret/ret (navn, avatar, farve, foto) og spillerprofil med statistik.
(function (root) {
  'use strict';
  const GD = root.GD;
  const { esc, num1, pct, orDash, plural } = GD.util;
  const UI = GD.UI;
  const S = GD.Store;

  const EMOJIS = ['', '🎯', '🦊', '🐻', '🦁', '🐯', '🐺', '🦅', '🐉', '🔥', '⚡', '👑', '🍺', '🚀', '💀', '🤠', '😎', '🍀'];

  function resizePhoto(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const size = 160;
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const g = c.getContext('2d');
        const s = Math.min(img.width, img.height);
        g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Billedet kunne ikke læses')); };
      img.src = url;
    });
  }

  /** Dialog til at oprette eller rette en spiller. Returnerer spilleren eller null. */
  function openEditor(existing) {
    const draft = existing
      ? { name: existing.name, emoji: existing.emoji, color: existing.color, photo: existing.photo }
      : { name: '', emoji: '', color: S.AVATAR_COLORS[S.data.players.length % S.AVATAR_COLORS.length], photo: '' };

    const body =
      '<div class="editor">' +
        '<div class="editor-preview"></div>' +
        '<label class="field"><span>Navn</span><input type="text" class="input" name="name" maxlength="24" autocomplete="off" autocapitalize="words" enterkeyhint="done" placeholder="Fx Andreas" value="' + esc(draft.name) + '"' + (existing ? '' : ' autofocus') + '></label>' +
        '<div class="field"><span>Avatar</span><div class="emoji-grid">' +
          EMOJIS.map((e) => '<button type="button" class="emoji-btn" data-emoji="' + esc(e) + '" aria-label="' + (e ? 'Emoji ' + esc(e) : 'Initialer') + '">' + (e || 'Aa') + '</button>').join('') +
        '</div></div>' +
        '<div class="field"><span>Farve</span><div class="color-grid">' +
          S.AVATAR_COLORS.map((c) => '<button type="button" class="color-btn" data-color="' + c + '" style="--c:' + c + '" aria-label="Farve ' + c + '"></button>').join('') +
        '</div></div>' +
        '<div class="photo-row">' +
          '<label class="btn ghost small">' + UI.icon('camera') + '<span>Vælg foto</span><input type="file" accept="image/*" class="sr-only" name="photo"></label>' +
          '<button type="button" class="btn ghost small" data-remove-photo' + (draft.photo ? '' : ' hidden') + '>Fjern foto</button>' +
        '</div>' +
        '<p class="field-error" hidden></p>' +
      '</div>';

    return UI.sheet({
      title: existing ? 'Ret spiller' : 'Ny spiller',
      body,
      actions: [
        { label: existing ? 'Gem' : 'Opret spiller', kind: 'primary', value: 'save', onClick: (wrap) => {
          const name = wrap.querySelector('[name=name]').value.trim();
          const err = wrap.querySelector('.field-error');
          if (!name) { err.textContent = 'Skriv et navn'; err.hidden = false; return false; }
          if (S.nameTaken(name, existing && existing.id)) { err.textContent = 'Der findes allerede en spiller med det navn'; err.hidden = false; return false; }
          draft.name = name;
          return true;
        } },
        { label: 'Annullér', kind: 'ghost', value: null },
      ],
      onMount(el) {
        const prev = el.querySelector('.editor-preview');
        const input = el.querySelector('[name=name]');
        const paint = () => {
          prev.innerHTML = UI.avatar({ name: input.value || '?', emoji: draft.emoji, color: draft.color, photo: draft.photo }, 84);
          el.querySelectorAll('.emoji-btn').forEach((b) => b.classList.toggle('on', b.dataset.emoji === draft.emoji && !draft.photo));
          el.querySelectorAll('.color-btn').forEach((b) => b.classList.toggle('on', b.dataset.color === draft.color));
          el.querySelector('[data-remove-photo]').hidden = !draft.photo;
        };
        input.addEventListener('input', paint);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); el.querySelector('[data-act="0"]').click(); } });
        el.addEventListener('click', (e) => {
          const em = e.target.closest('[data-emoji]');
          if (em) { draft.emoji = em.dataset.emoji; draft.photo = ''; paint(); }
          const co = e.target.closest('[data-color]');
          if (co) { draft.color = co.dataset.color; paint(); }
          if (e.target.closest('[data-remove-photo]')) { draft.photo = ''; paint(); }
        });
        el.querySelector('[name=photo]').addEventListener('change', async (e) => {
          const f = e.target.files && e.target.files[0];
          if (!f) return;
          try { draft.photo = await resizePhoto(f); paint(); } catch (err) { UI.toast(err.message, 'warn'); }
        });
        paint();
      },
    }).then((v) => {
      if (v !== 'save') return null;
      return existing ? S.updatePlayer(existing.id, draft) : S.addPlayer(draft);
    });
  }

  GD.PlayerEditor = { open: openEditor };

  GD.Views.players = {
    tab: 'players',
    title: 'Spillere',
    render() {
      const players = S.players();
      const matches = S.matches();
      const action = '<button type="button" class="icon-btn accent" data-add aria-label="Ny spiller">' + UI.icon('plus') + '</button>';
      const list = players.length
        ? '<div class="list">' + players.map((p) => {
            const s = GD.Statistics.forPlayer(p.id, matches);
            const sub = s.played
              ? plural(s.played, 'kamp', 'kampe') + ' · ' + pct(s.winPct) + ' sejre' + (Number.isFinite(s.avg) ? ' · gns. ' + num1(s.avg) : '')
              : 'Ingen kampe endnu';
            return '<a class="row" href="#/players/' + esc(p.id) + '">' + UI.avatar(p, 44) +
              '<span class="row-main"><span class="row-title">' + esc(p.name) + '</span><span class="row-sub">' + sub + '</span></span>' +
              UI.icon('chevron', 'row-chev') + '</a>';
          }).join('') + '</div>'
        : UI.empty('users', 'Ingen spillere endnu', 'Opret spillerne én gang – så kan de vælges igen i hver kamp, og statistikken samles automatisk.',
          '<button type="button" class="btn primary" data-add>' + UI.icon('plus') + '<span>Opret spiller</span></button>');
      return '<div class="page">' + GD.App.header('Spillere', { action }) + list + '</div>';
    },
    mount(el) {
      el.addEventListener('click', async (e) => {
        if (!e.target.closest('[data-add]')) return;
        const p = await openEditor(null);
        if (p) { UI.toast(p.name + ' er oprettet'); GD.App.refresh(); }
      });
    },
  };

  function statGrid(items) {
    return '<div class="stat-grid">' + items.map(([label, value, hl]) =>
      '<div class="stat' + (hl ? ' hl' : '') + '"><b>' + value + '</b><span>' + esc(label) + '</span></div>').join('') + '</div>';
  }

  GD.Views.player = {
    tab: 'players',
    title(id) { const p = S.player(id); return p ? p.name : 'Spiller'; },
    render(id) {
      const p = S.player(id);
      if (!p) return '<div class="page">' + GD.App.header('Spiller', { back: 'players', backLabel: 'Spillere' }) + UI.empty('users', 'Spilleren findes ikke') + '</div>';
      const matches = S.matches();
      const s = GD.Statistics.forPlayer(id, matches);
      const form = s.form.length
        ? '<div class="form-dots" aria-label="Seneste resultater">' + s.form.map((w) => '<span class="' + (w ? 'w' : 'l') + '">' + (w ? 'S' : 'T') + '</span>').join('') + '</div>'
        : '';
      const action = '<button type="button" class="icon-btn" data-edit aria-label="Ret spiller">' + UI.icon('edit') + '</button>';

      let body = '<div class="profile-head">' + UI.avatar(p, 92) + '<h1>' + esc(p.name) + '</h1>' +
        '<p class="muted">' + (s.played ? plural(s.played, 'kamp', 'kampe') + ' spillet' : 'Har ikke spillet endnu') + '</p>' + form + '</div>';

      body += '<h2 class="section-title">Resultater</h2>' + statGrid([
        ['Kampe', s.played], ['Sejre', s.won, true], ['Nederlag', s.lost], ['Sejrsprocent', pct(s.winPct), true],
        ['Legs vundet', s.legsWon], ['Legs spillet', s.legsPlayed],
      ]);
      body += '<h2 class="section-title">X01</h2>' + (s.x01Matches ? statGrid([
        ['Gennemsnit', num1(s.avg), true], ['Første 9 gns.', num1(s.first9)], ['Højeste score', orDash(s.high), true], ['Bedste kampgns.', num1(s.bestMatchAvg)],
        ['180\'ere', s.s180, true], ['140+', s.s140], ['100+', s.s100], ['Afslutninger', s.checkouts],
        ['Højeste checkout', orDash(s.highCheckout), true], ['Bedste leg', s.bestLeg ? s.bestLeg + ' pile' : '–'], ['Pile kastet', s.darts], ['Busts', s.busts],
      ]) : '<div class="card muted-card">Ingen X01-kampe endnu.</div>');
      if (s.cricketMatches) body += '<h2 class="section-title">Cricket</h2>' + statGrid([['Kampe', s.cricketMatches], ['Mærker pr. runde', num2(s.mpr), true], ['Mærker i alt', s.cricketMarks]]);
      if (s.clockMatches) body += '<h2 class="section-title">Around the Clock</h2>' + statGrid([['Kampe', s.clockMatches], ['Træfprocent', pct(s.clockPct), true], ['Træffere', s.clockHits]]);

      const theirs = S.matchesFor(id).slice(0, 5);
      if (theirs.length) {
        body += '<h2 class="section-title">Seneste kampe</h2><div class="list">' + theirs.map((m) => {
          const st = GD.Statistics.replay(m);
          const pi = m.players.findIndex((x) => x.id === id);
          const won = st.winner === pi;
          return '<a class="row" href="#/history/' + esc(m.id) + '"><span class="result-pill ' + (won ? 'w' : 'l') + '">' + (won ? 'Sejr' : 'Tab') + '</span>' +
            '<span class="row-main"><span class="row-title">' + esc(GD.Games.get(m.config.game).describe(m.config)) + '</span>' +
            '<span class="row-sub">' + m.players.filter((x) => x.id !== id).map((x) => 'mod ' + esc(x.name)).join(', ').replace(/, mod /g, ', ') + ' · ' + esc(GD.util.relDate(m.finished)) + '</span></span>' +
            UI.icon('chevron', 'row-chev') + '</a>';
        }).join('') + '</div>';
      }
      body += '<button type="button" class="btn danger-ghost block" data-delete>' + UI.icon('trash') + '<span>Slet spiller</span></button>';
      return '<div class="page">' + GD.App.header('', { back: 'players', backLabel: 'Spillere', action }) + body + '</div>';
    },
    mount(el, id) {
      el.addEventListener('click', async (e) => {
        const p = S.player(id);
        if (!p) return;
        if (e.target.closest('[data-edit]')) {
          if (await openEditor(p)) GD.App.refresh();
        } else if (e.target.closest('[data-delete]')) {
          const n = S.matchesFor(id).length;
          if (S.current && S.current.players.some((x) => x.id === id)) return UI.toast(p.name + ' er med i kampen, der er i gang', 'warn');
          const ok = await UI.confirm('Slet ' + p.name + '?',
            n ? 'Spillerens ' + plural(n, 'kamp', 'kampe') + ' bliver i kamphistorikken, men profilen og statistiksiden forsvinder.' : 'Profilen slettes.',
            { ok: 'Slet spiller', danger: true });
          if (!ok) return;
          S.removePlayer(id);
          UI.toast(p.name + ' er slettet');
          GD.App.go('players', true);
        }
      });
    },
  };

  function num2(n) { return GD.util.num2(n); }
})(window);
