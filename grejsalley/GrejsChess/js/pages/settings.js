// Indstillinger: udseende, bræt, lyd, spil, hjælp under partier, data (eksport/import/sletning) og hjælp.

import { h, mount, clear, download, readFileText } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast, confirmDialog, switchControl, promptDialog } from '../ui/ui.js';
import { settings, DEFAULT_SETTINGS, DEFAULT_PROFILE, exportAll, importAll, deleteAll, isMemoryOnly } from '../storage.js';
import { PIECE_SETS, BOARD_THEMES, pieceURL, boardTheme } from '../chess/pieces.js';
import { TIME_CONTROLS, describeTimeControl } from '../chess/clock.js';
import { engine } from '../engine/stockfish-manager.js';
import { play } from '../ui/sound.js';
import { editProfile, cleanName, NAME_MAX, BIO_MAX } from './stats.js';
import { clearActive } from '../chess/active.js';

export default {
  title: 'Indstillinger',
  render(root, params, { go }) {
    const st = () => settings.get();
    const set = (patch) => settings.set(patch);

    const seg = (options, value, onChange, label) => {
      const el = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
      const render = (cur) => {
        clear(el);
        for (const [v, text] of options) {
          el.append(h('button', {
            type: 'button', role: 'radio', class: v === cur ? 'on' : '', 'aria-checked': String(v === cur),
            onclick: () => {
              onChange(v);
              render(v);
            },
          }, text));
        }
      };
      render(value);
      return el;
    };
    const field = (label, control, hint = null) => h('div', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint ? h('small', { class: 'faint' }, hint) : null);
    const toggle = (key, label, hint) => switchControl({ label, hint, checked: !!st()[key], onChange: (v) => set({ [key]: v }) });

    // ---------------------------------------------------------------- udseende
    const themePreview = h('div', { class: 'theme-preview' });
    const renderPreview = () => {
      const s2 = st();
      const t = boardTheme(s2.boardTheme);
      clear(themePreview);
      const pieces = ['r', 'n', 'b', 'q'];
      for (let i = 0; i < 8; i++) {
        const light = i % 2 === 0;
        const sq = h('div', { style: { background: light ? t.light : t.dark } });
        if (i < 4) sq.append(h('img', { src: pieceURL(s2.pieceSet, 'b', pieces[i]), alt: '' }));
        else sq.append(h('img', { src: pieceURL(s2.pieceSet, 'w', pieces[7 - i]), alt: '' }));
        themePreview.append(sq);
      }
    };
    renderPreview();

    const boardSel = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Brætfarve' });
    const renderBoards = () => {
      clear(boardSel);
      for (const t of BOARD_THEMES) {
        boardSel.append(h('button', {
          type: 'button', role: 'radio', class: `swatch ${st().boardTheme === t.id ? 'on' : ''}`, 'aria-checked': String(st().boardTheme === t.id), title: t.name,
          onclick: () => {
            set({ boardTheme: t.id });
            renderBoards();
            renderPreview();
          },
        }, h('span', { style: { background: `linear-gradient(135deg, ${t.light} 50%, ${t.dark} 50%)` } }), h('small', {}, t.name)));
      }
    };
    renderBoards();
    const pieceSel = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': 'Brikker' });
    const renderPieces = () => {
      clear(pieceSel);
      for (const p of PIECE_SETS) {
        pieceSel.append(h('button', {
          type: 'button', role: 'radio', class: `swatch ${st().pieceSet === p.id ? 'on' : ''}`, 'aria-checked': String(st().pieceSet === p.id), title: p.name,
          onclick: () => {
            set({ pieceSet: p.id });
            renderPieces();
            renderPreview();
          },
        }, h('span', { class: 'swatch-piece' }, h('img', { src: pieceURL(p.id, 'w', 'n'), alt: '' })), h('small', {}, p.name)));
      }
    };
    renderPieces();

    // ---------------------------------------------------------------- spil
    const timeSel = h('select', { class: 'input', 'aria-label': 'Standardtempo', onchange: (e) => set({ defaultTime: e.target.value }) },
      TIME_CONTROLS.map((g) => h('optgroup', { label: g.group }, g.items.map((tc) => h('option', { value: tc, selected: st().defaultTime === tc }, `${tc} · ${describeTimeControl(tc)}`)))),
      h('option', { value: 'none', selected: st().defaultTime === 'none' }, 'Uden ur'));
    const volume = h('input', {
      type: 'range', min: 0, max: 1, step: 0.05, value: st().volume ?? 0.7, class: 'range', 'aria-label': 'Lydstyrke',
      onchange: (e) => {
        set({ volume: Number(e.target.value) });
        play('move');
      },
    });

    // ---------------------------------------------------------------- data
    const exportData = async () => {
      const data = await exportAll();
      download(`grejschess-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 1), 'application/json');
      toast('Sikkerhedskopien er hentet.', 'success');
    };
    const fileInput = h('input', {
      type: 'file', accept: 'application/json,.json', class: 'hidden', 'aria-label': 'Vælg sikkerhedskopi',
      onchange: async () => {
        const f = fileInput.files?.[0];
        fileInput.value = '';
        if (!f) return;
        if (f.size > 25_000_000) return toast('Filen er for stor.', 'error');
        try {
          const data = sanitizeBackup(JSON.parse(await readFileText(f)));
          if (!(await confirmDialog('Importér sikkerhedskopi?', 'Data i filen lægges sammen med dine nuværende data. Poster med samme id overskrives. Indstillinger og profil erstattes.', { ok: 'Importér' }))) return;
          await importAll(data);
          toast('Sikkerhedskopien er importeret.', 'success');
          go('settings');
        } catch (err) {
          toast(`Kunne ikke importere: ${err.message}`, 'error', 6000);
        }
      },
    });
    const wipe = async () => {
      const answer = await promptDialog('Slet alle data', {
        label: 'Skriv SLET for at bekræfte', placeholder: 'SLET', ok: 'Slet alt',
        help: 'Partier, opgavefremskridt, lektioner, gemte stillinger, profil, badges og indstillinger slettes fra denne browser. Det kan ikke fortrydes – hent en sikkerhedskopi først, hvis du vil beholde noget.',
      });
      if (answer == null) return;
      if (answer.trim().toUpperCase() !== 'SLET') return toast('Intet blev slettet.');
      clearActive();
      try {
        sessionStorage.clear();
      } catch {
        /* ignorér */
      }
      await deleteAll();
      toast('Alle data er slettet.', 'success');
      setTimeout(() => location.reload(), 600);
    };
    const resetSettings = async () => {
      if (!(await confirmDialog('Nulstil indstillinger?', 'Alle indstillinger sættes tilbage til standard. Partier, profil og fremskridt bevares.', { ok: 'Nulstil' }))) return;
      settings.set({ ...DEFAULT_SETTINGS });
      go('settings');
    };

    // ---------------------------------------------------------------- motor
    const engineInfo = h('p', { class: 'small muted' });
    const em = engine('analysis');
    const renderEngine = () => {
      engineInfo.textContent = em.kind
        ? `Aktiv motor: ${em.label}. ${em.kind === 'grejs' ? 'Stockfish kunne ikke startes i denne browser, så GrejsChess bruger sin egen, svagere motor.' : 'Kører lokalt i en Web Worker.'}`
        : 'Motoren startes, første gang den skal bruges.';
    };
    renderEngine();

    const faq = [
      ['Hvor gemmes mine data?', 'Kun i denne browser (localStorage og IndexedDB). Der er ingen konto, ingen adgangskode og ingen server. Rydder du browserens data, forsvinder de – brug "Hent sikkerhedskopi" for at gemme dem.'],
      ['Er min rating officiel?', 'Nej. Ratingen beregnes lokalt ud fra partier mod GrejsBots og er kun en pejling af dit niveau.'],
      ['Hvordan spiller jeg mod en ven?', 'Vælg "Spil mod en ven", opret et rum og send koden eller linket. Forbindelsen går direkte mellem jeres browsere (WebRTC via PeerJS). På nogle netværk kan forbindelsen ikke oprettes – se forklaringen på siden.'],
      ['Hvorfor er motoren langsom?', 'Analyse kører på din egen enhed. På ældre telefoner tænker motoren kortere og spiller lidt svagere.'],
      ['Kan jeg bruge appen offline?', 'Ja, når siden har været åbnet én gang, kan det meste bruges uden net. Spil mod en ven kræver forbindelse.'],
      ['Tastaturgenveje', '← → bladrer i trækkene, Home/End går til start/slut. På brættet flytter piletasterne markøren, og Enter vælger og flytter.'],
    ];

    mount(root,
      h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Indstillinger'), h('p', {}, 'Ændringer gemmes med det samme.'))),
      isMemoryOnly() ? h('p', { class: 'notice warn' }, icon('info'), 'Browseren tillader ikke lokal lagring. Dine data forsvinder, når siden lukkes.') : null,

      h('section', { class: 'card section stack' }, h('h2', {}, 'Profil'),
        h('p', { class: 'small muted' }, `Navn (maks. ${NAME_MAX} tegn), avatar og en kort beskrivelse (maks. ${BIO_MAX} tegn). Kun lokalt.`),
        h('div', { class: 'row' },
          h('button', { class: 'btn', type: 'button', onclick: () => editProfile() }, icon('edit', { size: 18 }), 'Redigér profil'),
          h('a', { class: 'btn btn-ghost', href: '#/stats' }, icon('chart', { size: 18 }), 'Se statistik'))),

      h('section', { class: 'card section stack' }, h('h2', {}, 'Udseende'),
        field('Tema', seg([['dark', 'Mørkt'], ['light', 'Lyst'], ['system', 'Følg systemet']], st().theme, (v) => set({ theme: v }), 'Tema')),
        h('div', { class: 'grid grid-2' },
          h('div', { class: 'stack' }, field('Brætfarve', boardSel), field('Brikker', pieceSel)),
          field('Forhåndsvisning', themePreview)),
        field('Notation', seg([['figurine', '♘f3'], ['english', 'Nf3 (engelsk)'], ['danish', 'Sf3 (dansk)']], st().notation, (v) => set({ notation: v }), 'Notation')),
        toggle('animations', 'Animationer', 'Brikkerne glider. Slås automatisk fra, hvis systemet beder om reduceret bevægelse.'),
        toggle('coords', 'Koordinater på brættet'),
        toggle('showLegal', 'Vis lovlige træk', 'Prikker på de felter, den valgte brik kan flytte til.'),
        toggle('showLast', 'Fremhæv sidste træk'),
        toggle('showCaptures', 'Vis slåede brikker og materiale')),

      h('section', { class: 'card section stack' }, h('h2', {}, 'Spil'),
        field('Standardtempo', timeSel),
        field('Foretrukken farve', seg([['random', 'Tilfældig'], ['w', 'Hvid'], ['b', 'Sort']], st().preferredColor, (v) => set({ preferredColor: v }), 'Farve')),
        toggle('autoQueen', 'Forvandl altid til dronning', 'Ellers vælger du brik ved bondeforvandling.'),
        toggle('confirmResign', 'Bekræft før opgivelse'),
        toggle('autoFlip', 'Vend brættet automatisk', 'Gælder for to spillere på samme enhed.'),
        toggle('autosave', 'Gem igangværende parti', 'Partiet kan fortsættes efter genindlæsning.'),
        toggle('botComments', 'Bot-kommentarer', 'GrejsBots siger små replikker under partiet.')),

      h('section', { class: 'card section stack' }, h('h2', {}, 'Hjælp mod computeren (standard)'),
        h('p', { class: 'small muted' }, 'Kan også ændres for hvert parti. Ratede partier tæller stadig – hjælpen er til læring.'),
        ...[['evalBar', 'Evalueringsbjælke'], ['hints', 'Tip-knap'], ['threats', 'Vis trusler'], ['feedback', 'Trækfeedback'], ['takebacks', 'Tillad fortryd']].map(([k, label]) =>
          switchControl({ label, checked: !!st().botAssist[k], onChange: (v) => set({ botAssist: { ...st().botAssist, [k]: v } }) }))),

      h('section', { class: 'card section stack' }, h('h2', {}, 'Lyd'),
        toggle('sound', 'Lydeffekter'),
        field('Lydstyrke', volume)),

      h('section', { class: 'card section stack' }, h('h2', {}, 'Skakmotor'), engineInfo,
        h('div', { class: 'row' },
          h('button', {
            class: 'btn', type: 'button', onclick: async () => {
              engineInfo.textContent = 'Starter motoren …';
              try {
                await em.init();
              } catch (err) {
                engineInfo.textContent = `Motoren kunne ikke startes: ${err.message}`;
                return;
              }
              renderEngine();
            },
          }, icon('bolt', { size: 18 }), 'Test motoren'),
          h('a', { class: 'btn btn-ghost', href: '#/licenses' }, icon('info', { size: 18 }), 'Licenser og open source'))),

      h('section', { class: 'card section stack' }, h('h2', {}, 'Data og privatliv'),
        h('p', { class: 'small muted' }, 'Alt gemmes kun i denne browser. Hent en sikkerhedskopi for at flytte dine data til en anden enhed.'),
        h('div', { class: 'row wrap' },
          h('button', { class: 'btn', type: 'button', onclick: exportData }, icon('download', { size: 18 }), 'Hent sikkerhedskopi'),
          h('button', { class: 'btn', type: 'button', onclick: () => fileInput.click() }, icon('upload', { size: 18 }), 'Importér sikkerhedskopi'), fileInput,
          h('a', { class: 'btn', href: '#/history' }, icon('list', { size: 18 }), 'Eksportér partier (PGN)'),
          h('button', { class: 'btn', type: 'button', onclick: resetSettings }, icon('undo', { size: 18 }), 'Nulstil indstillinger'),
          h('button', { class: 'btn btn-danger', type: 'button', onclick: wipe }, icon('trash', { size: 18 }), 'Slet alle data'))),

      h('section', { class: 'card section stack' }, h('h2', {}, 'Hjælp'),
        ...faq.map(([q, a]) => h('details', { class: 'more' }, h('summary', {}, q), h('p', { class: 'small' }, a))),
        h('p', { class: 'small faint' }, 'GrejsChess er et selvstændigt hobbyprojekt under GrejsAlley og har ingen forbindelse til andre skaksider.')));
    return null;
  },
};

/** Rens en sikkerhedskopi, før den importeres: kun kendte felter og typer. */
export function sanitizeBackup(data) {
  if (!data || typeof data !== 'object' || data.app !== 'GrejsChess' || !data.stores || typeof data.stores !== 'object') {
    throw new Error('Filen er ikke en GrejsChess-sikkerhedskopi.');
  }
  const out = { app: 'GrejsChess', version: 1, stores: {} };
  // Indstillinger: kun kendte nøgler med samme type som standarden.
  if (data.settings && typeof data.settings === 'object') {
    const s2 = {};
    for (const [k, def] of Object.entries(DEFAULT_SETTINGS)) {
      const v = data.settings[k];
      if (v == null || typeof v !== typeof def) continue;
      if (k === 'botAssist') {
        s2.botAssist = {};
        for (const [bk, bdef] of Object.entries(def)) if (typeof v[bk] === typeof bdef) s2.botAssist[bk] = v[bk];
      } else s2[k] = v;
    }
    out.settings = s2;
  }
  if (data.profile && typeof data.profile === 'object') {
    const p = data.profile;
    const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d);
    out.profile = {
      name: cleanName(p.name) || DEFAULT_PROFILE.name,
      bio: typeof p.bio === 'string' ? p.bio.replace(/[\u0000-\u001f]/g, ' ').slice(0, BIO_MAX) : '',
      avatar: typeof p.avatar === 'string' ? p.avatar.slice(0, 30) : DEFAULT_PROFILE.avatar,
      avatarImage: typeof p.avatarImage === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(p.avatarImage) && p.avatarImage.length < 300_000 ? p.avatarImage : null,
      rating: num(p.rating, 100, 3200, DEFAULT_PROFILE.rating),
      ratingGames: num(p.ratingGames, 0, 1e6, 0),
      puzzleRating: num(p.puzzleRating, 100, 3500, DEFAULT_PROFILE.puzzleRating),
      puzzleGames: num(p.puzzleGames, 0, 1e6, 0),
      createdAt: Number.isFinite(p.createdAt) ? p.createdAt : null,
    };
  }
  const MAX_ROWS = { games: 20000, puzzles: 50000, lessons: 1000, positions: 2000, meta: 200 };
  for (const [name, max] of Object.entries(MAX_ROWS)) {
    const rows = data.stores[name];
    if (!Array.isArray(rows)) continue;
    out.stores[name] = rows.filter((r) => r && typeof r === 'object' && !Array.isArray(r)).slice(0, max).filter((r) => {
      const key = name === 'meta' ? r.key : r.id;
      return typeof key === 'string' && key.length <= 100;
    });
  }
  return out;
}
