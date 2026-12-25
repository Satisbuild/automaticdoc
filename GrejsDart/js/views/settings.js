// Indstillinger: spil, lyd, backup (eksport/import), nulstilling og installation.
(function (root) {
  'use strict';
  const GD = root.GD;
  const { esc } = GD.util;
  const UI = GD.UI;
  const S = GD.Store;

  const VERSION = '1.0';

  function standalone() {
    return (root.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  }

  function download(name, text) {
    const blob = new Blob([text], { type: 'application/json' });
    const file = typeof File === 'function' ? new File([blob], name, { type: 'application/json' }) : null;
    // På iPhone giver delingsarket mulighed for at gemme i Filer, sende på AirDrop osv.
    if (file && navigator.canShare && navigator.canShare({ files: [file] }) && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
      return navigator.share({ files: [file], title: 'Grejs Dart backup' }).catch((e) => { if (e.name !== 'AbortError') save(); });
    }
    save();
    function save() {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    }
    return Promise.resolve();
  }

  GD.Views.settings = {
    tab: 'settings',
    title: 'Indstillinger',
    render() {
      const d = S.data;
      const size = new Blob([JSON.stringify(d)]).size;
      const install = standalone() ? '' :
        '<h2 class="section-title">Installér på iPhone</h2><div class="card install-card">' +
        '<ol><li>Tryk på <b>Del</b>-knappen ' + UI.icon('share', 'mini') + ' i Safari.</li><li>Vælg <b>Føj til hjemmeskærm</b>.</li><li>Åbn Grejs Dart fra hjemmeskærmen – i fuld skærm og uden internet.</li></ol>' +
        '<p class="hint">Som installeret app beholder iPhone dine data, også selvom appen ikke bruges i lang tid. Tag alligevel en backup en gang imellem.</p></div>';
      return '<div class="page">' + GD.App.header('Indstillinger') +
        '<h2 class="section-title">Kamp</h2><div class="card list-card">' +
          UI.toggle('checkout', 'Checkout-forslag', 'Vis hvordan den resterende score kan afsluttes') +
          UI.toggle('quickScores', 'Hurtige scorer', 'Række med de mest brugte scorer over tastaturet') +
          UI.toggle('autoEnter', 'Registrér efter 3 pile', 'Ingen Enter nødvendig, når tredje pil er indtastet') +
          UI.toggle('keepAwake', 'Hold skærmen tændt', 'Skærmen slukker ikke under en kamp') +
        '</div>' +
        '<h2 class="section-title">Lyd og feedback</h2><div class="card list-card">' +
          UI.toggle('sound', 'Lydeffekter', '180, checkout, bust og vinder') +
          UI.toggle('caller', 'Opråb af score', 'Scoren læses højt efter hver tur') +
          UI.toggle('haptics', 'Vibration', 'Hvor enheden understøtter det') +
        '</div>' +
        '<h2 class="section-title">Backup og data</h2><div class="card list-card">' +
          '<button type="button" class="row action-row" data-export>' + UI.icon('download', 'row-ico') + '<span class="row-main"><span class="row-title">Eksportér backup</span><span class="row-sub">Alle spillere, kampe og indstillinger som JSON-fil</span></span>' + UI.icon('chevron', 'row-chev') + '</button>' +
          '<label class="row action-row">' + UI.icon('upload', 'row-ico') + '<span class="row-main"><span class="row-title">Importér backup</span><span class="row-sub">Erstatter de nuværende data</span></span>' + UI.icon('chevron', 'row-chev') + '<input type="file" accept="application/json,.json" class="sr-only" data-import></label>' +
          '<button type="button" class="row action-row danger" data-reset>' + UI.icon('reset', 'row-ico') + '<span class="row-main"><span class="row-title">Nulstil appen</span><span class="row-sub">Sletter alle spillere, kampe og statistik</span></span>' + UI.icon('chevron', 'row-chev') + '</button>' +
        '</div>' +
        '<p class="hint">' + d.players.length + ' spillere · ' + d.matches.length + ' kampe · ' + (size / 1024).toFixed(1).replace('.', ',') + ' kB gemt lokalt på denne enhed.</p>' +
        install +
        '<div class="about">' + UI.dartboard(44) + '<div><b>Grejs Dart</b><span>Version ' + VERSION + ' · Virker uden internet</span></div></div>' +
        '</div>';
    },
    mount(el) {
      el.addEventListener('click', async (e) => {
        if (e.target.closest('[data-export]')) {
          const name = 'grejs-dart-backup-' + new Date().toISOString().slice(0, 10) + '.json';
          await download(name, S.exportJSON());
          UI.toast('Backup oprettet');
        } else if (e.target.closest('[data-reset]')) {
          const ok = await UI.confirm('Nulstil Grejs Dart?', 'Alle spillere, kampe og statistikker slettes permanent. Eksportér en backup først, hvis du vil kunne få dem tilbage.', { ok: 'Slet alt', danger: true });
          if (!ok) return;
          const sure = await UI.confirm('Er du helt sikker?', 'Denne handling kan ikke fortrydes.', { ok: 'Ja, nulstil', danger: true });
          if (!sure) return;
          S.reset();
          UI.toast('Appen er nulstillet');
          GD.App.refresh();
        }
      });
      el.querySelector('[data-import]').addEventListener('change', async (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!f) return;
        let parsed;
        try {
          parsed = S.parseBackup(await f.text());
        } catch (err) {
          return UI.sheet({ title: 'Kunne ikke importere', body: '<p class="sheet-text">' + esc(err.message) + '</p>', actions: [{ label: 'OK', kind: 'primary', value: true }] });
        }
        const ok = await UI.confirm('Importér backup?',
          'Filen indeholder <b>' + parsed.players + '</b> spillere og <b>' + parsed.matches + '</b> kampe' +
          (parsed.skipped > 0 ? ' (' + parsed.skipped + ' ugyldige kampe springes over)' : '') +
          '. Dine nuværende data bliver erstattet.', { ok: 'Importér', danger: true });
        if (!ok) return;
        S.importBackup(parsed.data);
        UI.toast('Backup importeret');
        GD.App.refresh();
      });
    },
  };
})(window);
