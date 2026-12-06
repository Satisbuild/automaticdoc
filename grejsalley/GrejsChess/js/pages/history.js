// Partier: historik med filtre, åbn i analyse, slet, eksport og import af PGN/FEN.

import { h, mount, clear, debounce, fmtDate, fmtDuration, download, uid } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { toast, openModal, confirmDialog, copyText, emptyState } from '../ui/ui.js';
import { db } from '../storage.js';
import { parsePGN, splitPGN, parseFEN, PgnError } from '../chess/chess-core.js';
import { findOpening } from '../data/openings.js';
import { miniBoard } from '../ui/mini-board.js';

const MODE = { bot: 'Mod computer', friend: 'Mod en ven', local: 'Samme enhed', practice: 'Træning', import: 'Importeret' };
const PAGE = 40;
const MAX_IMPORT = 200;

export function outcomeOf(g) {
  if (g.score === 1) return 'won';
  if (g.score === 0) return 'lost';
  if (g.score === 0.5) return 'draw';
  return null;
}
const OUTCOME_LABEL = { won: 'Sejr', lost: 'Tab', draw: 'Remis' };

export default {
  title: 'Partier',
  async render(root, params, { go }) {
    let all = [];
    const load = async () => {
      all = (await db.getAll('games')).sort((a, b) => (b.date || 0) - (a.date || 0));
    };
    await load();

    const search = h('input', { class: 'input', type: 'search', placeholder: 'Søg spiller eller åbning …', 'aria-label': 'Søg i partier' });
    const modeSel = h('select', { class: 'input', 'aria-label': 'Spilform' }, h('option', { value: '' }, 'Alle spilformer'), Object.entries(MODE).map(([k, v]) => h('option', { value: k }, v)));
    const resSel = h('select', { class: 'input', 'aria-label': 'Resultat' }, h('option', { value: '' }, 'Alle resultater'), Object.entries(OUTCOME_LABEL).map(([k, v]) => h('option', { value: k }, v)));
    const catSel = h('select', { class: 'input', 'aria-label': 'Tempo' }, h('option', { value: '' }, 'Alle tempi'), ['Bullet', 'Blitz', 'Rapid', 'Klassisk', 'Uden ur', 'Import'].map((c) => h('option', { value: c }, c)));
    if (params.mode && MODE[params.mode]) modeSel.value = params.mode;
    const listEl = h('div', { class: 'game-list' });
    const countEl = h('p', { class: 'muted' });
    let shown = PAGE;

    const filtered = () => {
      const q = search.value.trim().toLowerCase();
      return all.filter((g) => {
        if (modeSel.value && g.mode !== modeSel.value) return false;
        if (resSel.value && outcomeOf(g) !== resSel.value) return false;
        if (catSel.value && g.category !== catSel.value) return false;
        if (q && !`${g.white} ${g.black} ${g.opening || ''} ${g.title || ''}`.toLowerCase().includes(q)) return false;
        return true;
      });
    };

    const row = (g) => {
      const out = outcomeOf(g);
      const delta = g.ratingAfter != null && g.ratingBefore != null ? g.ratingAfter - g.ratingBefore : null;
      const fen = lastFen(g);
      return h('div', { class: 'game-row card' },
        fen ? h('a', { href: `#/analysis?game=${encodeURIComponent(g.id)}`, 'aria-label': 'Åbn i analyse', class: 'game-thumb' }, miniBoard(fen, { size: 84, orientation: g.myColor || 'w' })) : null,
        h('div', { class: 'grow stack-sm' },
          h('div', { class: 'row wrap' },
            h('b', {}, `${g.white} – ${g.black}`),
            h('span', { class: 'chip' }, g.resultTag || '*'),
            out ? h('span', { class: `chip ${out === 'won' ? 'green' : out === 'lost' ? 'red' : ''}` }, OUTCOME_LABEL[out]) : null,
            delta != null ? h('span', { class: `rating-change ${delta >= 0 ? 'up' : 'down'}` }, `${delta >= 0 ? '+' : ''}${delta}`) : null),
          h('div', { class: 'small muted' }, [fmtDate(g.date), MODE[g.mode] || g.mode, g.category, g.plies != null ? `${Math.ceil(g.plies / 2)} træk` : null, g.duration ? fmtDuration(g.duration) : null].filter(Boolean).join(' · ')),
          g.opening ? h('div', { class: 'small faint' }, g.opening) : null),
        h('div', { class: 'row game-actions' },
          h('a', { class: 'btn btn-sm btn-primary', href: `#/analysis?game=${encodeURIComponent(g.id)}` }, icon('analysis', { size: 16 }), 'Analysér'),
          h('a', { class: 'btn btn-sm', href: `#/analysis?game=${encodeURIComponent(g.id)}&review=1&tab=review`, title: 'Partigennemgang' }, icon('chart', { size: 16 }), g.review ? 'Gennemgang' : 'Gennemgå'),
          h('button', { class: 'icon-btn', type: 'button', title: 'Kopiér PGN', 'aria-label': 'Kopiér PGN', onclick: () => copyText(g.pgn, 'PGN') }, icon('copy', { size: 18 })),
          h('button', {
            class: 'icon-btn', type: 'button', title: 'Slet parti', 'aria-label': 'Slet parti', onclick: async () => {
              if (!(await confirmDialog('Slet parti?', `${g.white} – ${g.black} (${fmtDate(g.date)}) slettes fra denne enhed. Ratingen ændres ikke.`, { ok: 'Slet', danger: true }))) return;
              await db.delete('games', g.id);
              await load();
              render();
            },
          }, icon('trash', { size: 18 }))));
    };

    const render = () => {
      const list = filtered();
      clear(listEl);
      countEl.textContent = all.length ? `${list.length} af ${all.length} partier – gemt lokalt på denne enhed.` : '';
      if (!all.length) {
        listEl.append(emptyState('list', 'Ingen partier endnu', 'Spil et parti, eller importér en PGN-fil. Afsluttede partier gemmes automatisk her.',
          h('a', { class: 'btn btn-primary', href: '#/play' }, icon('play'), 'Spil et parti')));
        return;
      }
      if (!list.length) {
        listEl.append(h('p', { class: 'muted' }, 'Ingen partier matcher filtrene.'));
        return;
      }
      list.slice(0, shown).forEach((g) => listEl.append(row(g)));
      if (list.length > shown) {
        listEl.append(h('button', {
          class: 'btn btn-block', type: 'button', onclick: () => {
            shown += PAGE;
            render();
          },
        }, `Vis flere (${list.length - shown} tilbage)`));
      }
    };
    for (const el of [modeSel, resSel, catSel]) el.addEventListener('change', () => {
      shown = PAGE;
      render();
    });
    search.addEventListener('input', debounce(() => {
      shown = PAGE;
      render();
    }, 150));

    const exportAllPgn = () => {
      const list = filtered();
      if (!list.length) return toast('Der er ingen partier at eksportere.', 'error');
      download(`grejschess-partier-${new Date().toISOString().slice(0, 10)}.pgn`, list.map((g) => g.pgn.trim()).join('\n\n') + '\n', 'application/x-chess-pgn');
      toast(`${list.length} partier eksporteret.`, 'success');
    };
    const deleteAllGames = async () => {
      if (!all.length) return;
      if (!(await confirmDialog('Slet alle partier?', `Alle ${all.length} partier slettes fra denne enhed. Det kan ikke fortrydes. Ratinghistorikken bevares.`, { ok: 'Slet alle', danger: true }))) return;
      await db.clear('games');
      await load();
      render();
      toast('Alle partier er slettet.');
    };

    const importDialog = () => {
      const area = h('textarea', { class: 'input mono', rows: 9, maxlength: 2_000_000, placeholder: '[Event "…"]\n\n1. e4 e5 2. Nf3 …', 'aria-label': 'PGN-tekst' });
      const file = h('input', {
        type: 'file', accept: '.pgn,.txt,text/plain', class: 'input', 'aria-label': 'Vælg PGN-fil',
        onchange: async () => {
          const f = file.files?.[0];
          if (!f) return;
          if (f.size > 5_000_000) return toast('Filen er for stor (maks. 5 MB).', 'error');
          area.value = await f.text();
        },
      });
      openModal({
        title: 'Importér PGN',
        content: h('div', { class: 'stack' }, h('p', { class: 'small muted' }, `Indsæt et eller flere partier i PGN-format, eller vælg en fil. Højst ${MAX_IMPORT} partier ad gangen. Alt gemmes kun lokalt.`), area, file),
        actions: [
          { label: 'Annullér' },
          {
            label: 'Importér', kind: 'primary', onClick: async () => {
              const n = await importPGN(area.value);
              if (!n) return false;
              await load();
              render();
              return true;
            },
          },
        ],
      });
    };

    const fenDialog = () => {
      const input = h('input', { class: 'input mono', placeholder: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 'aria-label': 'FEN' });
      const err = h('p', { class: 'small', style: { color: 'var(--red)' } });
      openModal({
        title: 'Importér stilling (FEN)',
        content: h('div', { class: 'stack' }, h('p', { class: 'small muted' }, 'Åbn en stilling i analysebrættet.'), input, err),
        actions: [
          { label: 'Annullér' },
          {
            label: 'Åbn i analyse', kind: 'primary', onClick: () => {
              const fen = input.value.trim();
              try {
                parseFEN(fen);
              } catch (e) {
                err.textContent = `Ugyldig FEN: ${e.message}`;
                return false;
              }
              go(`analysis?fen=${encodeURIComponent(fen)}`);
              return true;
            },
          },
        ],
      });
    };

    mount(root,
      h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Partier'), countEl),
        h('div', { class: 'row wrap' },
          h('button', { class: 'btn', type: 'button', onclick: importDialog }, icon('upload', { size: 18 }), 'Importér PGN'),
          h('button', { class: 'btn', type: 'button', onclick: fenDialog }, icon('board', { size: 18 }), 'Importér FEN'),
          h('button', { class: 'btn', type: 'button', onclick: exportAllPgn }, icon('download', { size: 18 }), 'Eksportér PGN'),
          h('button', { class: 'btn btn-danger', type: 'button', onclick: deleteAllGames }, icon('trash', { size: 18 }), 'Slet alle'))),
      h('div', { class: 'grid grid-4 lib-filters', style: { marginBottom: '14px' } }, search, modeSel, resSel, catSel),
      listEl);
    render();
    return null;
  },
};

/** Slutstillingen fra PGN (til miniaturebrættet). Fejl ignoreres. */
const fenCache = new Map();
function lastFen(g) {
  if (fenCache.has(g.id)) return fenCache.get(g.id);
  let fen = null;
  try {
    fen = parsePGN(g.pgn).game.fen;
  } catch {
    fen = g.startFen || null;
  }
  fenCache.set(g.id, fen);
  return fen;
}

/** Importerer PGN-tekst. Returnerer antal importerede partier. */
export async function importPGN(text) {
  const parts = splitPGN(String(text || '')).slice(0, MAX_IMPORT + 1);
  if (!parts.length) {
    toast('Ingen partier fundet i teksten.', 'error');
    return 0;
  }
  if (parts.length > MAX_IMPORT) toast(`Kun de første ${MAX_IMPORT} partier importeres.`);
  let ok = 0;
  const errors = [];
  for (const [i, pgn] of parts.slice(0, MAX_IMPORT).entries()) {
    try {
      const { game, headers, result } = parsePGN(pgn);
      const clip = (v, d) => String(v || d).replace(/[\u0000-\u001f]/g, '').slice(0, 40);
      const res = result === '1-0' ? { winner: 'w', reason: 'resign' } : result === '0-1' ? { winner: 'b', reason: 'resign' } : result === '1/2-1/2' ? { winner: null, reason: 'agreement' } : null;
      const date = parseDate(headers.Date);
      await db.put('games', {
        id: uid('imp'), date: date || Date.now(), mode: 'import', title: clip(headers.Event, 'Importeret parti'),
        white: clip(headers.White, 'Hvid'), black: clip(headers.Black, 'Sort'),
        myColor: null, opponent: null, score: null, result: game.result || res, resultTag: result,
        plies: game.ply, timeControl: 'none', category: 'Import', startFen: game.startFen,
        opening: (headers.Opening ? clip(headers.Opening, '') : null) || findOpening(game.history.map((e) => e.san))?.name || null,
        pgn: pgn.trim().slice(0, 200_000),
      });
      ok++;
    } catch (err) {
      errors.push(`Parti ${i + 1}: ${err instanceof PgnError ? err.message : 'kunne ikke læses'}`);
    }
  }
  if (ok) toast(`${ok} ${ok === 1 ? 'parti' : 'partier'} importeret.`, 'success');
  if (errors.length) toast(`${errors.length} kunne ikke importeres. ${errors[0]}`, 'error', 7000);
  return ok;
}

function parseDate(s) {
  const m = String(s || '').match(/^(\d{4})\.(\d{2})\.(\d{2})$/);
  if (!m) return null;
  const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12).getTime();
  return Number.isFinite(t) && t < Date.now() + 864e5 ? t : null;
}
