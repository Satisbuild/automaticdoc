// GrejsSkat – brugerflade: bord, kort, reizning, melding og afregning.

import { h, clear, add } from '../../shared/dom.js';
import {
  suitOf, rankOf, sortHand, legalCards, estimateValues, matadors, nullValue,
  SUIT_NAMES, SUIT_SYMBOL, RANK_LABEL, GAME_NAMES, BASE_VALUE, BID_VALUES,
} from './skat-rules.js';

const RANK_NAME = { A: 'es', 10: 'ti', K: 'konge', Q: 'dame', J: 'bonde', 9: 'ni', 8: 'otte', 7: 'syv' };
const ROLE = { forehand: 'Forhånd', middlehand: 'Mellemhånd', rearhand: 'Baghånd' };

/** Et spillekort som HTML. */
export function cardEl(id, { back = false, small = false, cls = '', onClick = null, label = null } = {}) {
  const size = small ? ' pcard--sm' : '';
  if (back || !id) return h('span', { class: `pcard pcard--back${size} ${cls}`, 'aria-hidden': 'true' });
  const s = suitOf(id);
  const r = rankOf(id);
  const sym = SUIT_SYMBOL[s];
  const face = ['J', 'Q', 'K'].includes(r);
  const tag = onClick ? 'button' : 'span';
  return h(tag, {
    class: `pcard suit-${s}${face ? ' face' : ''}${size} ${cls}`,
    type: onClick ? 'button' : null,
    'aria-label': label || `${SUIT_NAMES[s]} ${RANK_NAME[r]}`,
    onclick: onClick,
  },
  h('span', { class: 'pc-corner' }, h('b', {}, RANK_LABEL[r]), h('i', {}, sym)),
  h('span', { class: 'pc-center' }, face ? h('b', { class: 'pc-face' }, RANK_LABEL[r], h('i', {}, sym)) : sym),
  h('span', { class: 'pc-corner pc-corner--br' }, h('b', {}, RANK_LABEL[r]), h('i', {}, sym)));
}

const gameLabel = (g) => (g === 'grand' || g === 'null' ? GAME_NAMES[g] : `${SUIT_SYMBOL[g]} ${GAME_NAMES[g]}`);

export function createUI(root, api) {
  let pub = null;
  let priv = null;
  let discardSel = [];
  const decl = { game: 'C', schneider: false, schwarz: false, ouvert: false };
  let showLast = false;
  let collectTimer = null;
  let collecting = null; // sidste stik vises et øjeblik, før det samles ind

  const seatLeft = h('div', { class: 'skat-seat skat-seat--left' });
  const seatRight = h('div', { class: 'skat-seat skat-seat--right' });
  const center = h('div', { class: 'skat-center' });
  const meBar = h('div', { class: 'skat-me' });
  const openHand = h('div', { class: 'skat-open' });
  const handEl = h('div', { class: 'skat-hand', role: 'group', 'aria-label': 'Dine kort' });
  const table = h('div', { class: 'skat-table' }, seatLeft, center, seatRight, openHand, meBar, handEl);
  const panel = h('div', { class: 'action-panel skat-panel' });
  root.append(h('div', { class: 'board-wrap skat-wrap' }, table), panel);

  const order = () => {
    const i = pub.players.indexOf(api.myId);
    const me = i >= 0 ? i : 0;
    return { me: pub.players[me], left: pub.players[(me + 1) % 3], right: pub.players[(me + 2) % 3] };
  };
  const roleOf = (pid) => Object.entries(pub.positions).find(([, v]) => v === pid)?.[0];
  const isMe = (pid) => pid === api.myId;
  const myTurn = () => pub.turn === api.myId;
  const iDeclare = () => pub.declarer === api.myId;

  function lastBidOf(pid) {
    if (pub.phase !== 'bidding') return null;
    const hist = pub.bid.history.filter((x) => x.by === pid);
    return hist.length ? hist[hist.length - 1].text : null;
  }

  function seatInfo(pid) {
    const role = roleOf(pid);
    const bidText = lastBidOf(pid);
    return [
      h('div', { class: `skat-name${pub.turn === pid ? ' is-turn' : ''}` },
        h('b', {}, api.nameOf(pid)), isMe(pid) ? h('span', { class: 'muted' }, ' (dig)') : null),
      h('div', { class: 'skat-tags' },
        h('span', { class: 'tag' }, ROLE[role]),
        role === 'rearhand' ? h('span', { class: 'tag' }, 'Giver') : null,
        pub.declarer === pid && pub.phase !== 'bidding' ? h('span', { class: 'tag tag-gold' }, 'Spilfører') : null,
        pub.phase === 'play' || pub.phase === 'roundOver' ? h('span', { class: 'tag' }, `${pub.trickCount[pid]} stik`) : null),
      bidText ? h('div', { class: `bid-bubble${bidText === 'Pas' ? ' pass' : ''}` }, bidText) : null,
    ];
  }

  function renderSeat(el, pid) {
    clear(el);
    const n = pub.handSizes[pid];
    add(el, ...seatInfo(pid),
      h('div', { class: 'skat-backs', 'aria-label': `${n} kort` }, Array.from({ length: n }, () => cardEl(null, { small: true }))));
  }

  function renderCenter() {
    clear(center);
    const o = order();
    const slotOf = (pid) => (pid === o.me ? 'bottom' : pid === o.left ? 'left' : 'right');
    const trick = collecting ? collecting.cards : pub.trick;
    const slots = h('div', { class: `trick-slots${collecting ? ' collecting' : ''}`, dataset: collecting ? { winner: slotOf(collecting.winner) } : {} });
    for (const t of trick) slots.append(h('div', { class: `trick-slot slot-${slotOf(t.player)}` }, cardEl(t.card)));
    center.append(slots);

    if (pub.skatSize) {
      center.append(h('div', { class: 'skat-pile', title: 'Skatten' }, cardEl(null, { small: true }), cardEl(null, { small: true }), h('small', {}, 'Skat')));
    }
    if (pub.game && pub.phase !== 'roundOver') {
      center.append(h('div', { class: 'game-badge' }, h('b', {}, pub.gameName), h('small', {}, `${api.nameOf(pub.declarer)} · bud ${pub.bidValue}`)));
    } else if (pub.phase === 'bidding') {
      const b = pub.bid;
      center.append(h('div', { class: 'game-badge' }, h('b', {}, b.value ? `Bud: ${b.value}` : 'Reizning'), h('small', {}, `Spil ${pub.roundNo} af ${pub.rounds}`)));
    }
  }

  function renderOpenHand() {
    clear(openHand);
    if (!pub.openHand || iDeclare()) return;
    add(openHand, h('small', {}, `${api.nameOf(pub.declarer)}s åbne kort`),
      h('div', { class: 'skat-open-cards' }, sortHand(pub.openHand, pub.game).map((c) => cardEl(c, { small: true }))));
  }

  function renderHand() {
    clear(handEl);
    clear(meBar);
    const me = order().me;
    if (pub.players.includes(api.myId)) add(meBar, ...seatInfo(me));
    if (!priv) return;
    const previewGame = pub.phase === 'declare' && iDeclare() ? decl.game : pub.game;
    const cards = sortHand(priv.hand, previewGame);
    const canPlay = pub.phase === 'play' && myTurn();
    const legal = canPlay ? new Set(legalCards(priv.hand, pub.trick.map((t) => t.card), pub.game)) : null;
    const discarding = pub.phase === 'discard' && iDeclare();
    handEl.style.setProperty('--n', cards.length);
    for (const c of cards) {
      let cls = '';
      let onClick = null;
      if (canPlay) {
        if (legal.has(c)) {
          cls = 'playable';
          onClick = () => api.act({ type: 'play', card: c });
        } else cls = 'dim';
      } else if (discarding) {
        cls = discardSel.includes(c) ? 'selected' : 'selectable';
        onClick = () => {
          if (discardSel.includes(c)) discardSel = discardSel.filter((x) => x !== c);
          else if (discardSel.length < 2) discardSel.push(c);
          else discardSel = [discardSel[1], c];
          api.sound('card');
          renderHand();
          renderPanel();
        };
      }
      handEl.append(cardEl(c, { cls, onClick }));
    }
  }

  /* ---------------- handlingspanel ---------------- */

  function scoreTable() {
    return h('table', { class: 'skat-scores' },
      h('tbody', {}, pub.players.map((p) => h('tr', { class: isMe(p) ? 'me' : '' },
        h('td', {}, api.nameOf(p)),
        h('td', { class: 'num' }, String(pub.scores[p]))))));
  }

  function biddingPanel() {
    const b = pub.bid;
    const out = [];
    const stageText = b.stage === 3
      ? `${api.nameOf(b.bidder)} kan spille for 18 eller passe`
      : `${api.nameOf(b.bidder)} byder til ${api.nameOf(b.listener)}`;
    out.push(h('p', { class: 'action-hint' }, `Reizning: ${stageText}. ${b.value ? `Højeste bud: ${b.value}.` : ''}`));

    if (myTurn() && b.awaiting === 'bid' && b.stage !== 3) {
      const options = BID_VALUES.filter((v) => v > b.value);
      const next = options[0];
      const sel = h('select', { class: 'input input-sm', 'aria-label': 'Vælg bud' }, options.slice(0, 30).map((v) => h('option', { value: v }, String(v))));
      out.push(
        h('button', { class: 'btn btn-gold btn-lg', type: 'button', onclick: () => api.act({ type: 'bid', value: next }) }, `Byd ${next}`),
        h('div', { class: 'input-row' }, sel, h('button', { class: 'btn', type: 'button', onclick: () => api.act({ type: 'bid', value: Number(sel.value) }) }, 'Byd'),
          h('button', { class: 'btn btn-ghost', type: 'button', onclick: () => api.act({ type: 'pass' }) }, 'Pas')));
    } else if (myTurn() && b.stage === 3) {
      out.push(h('div', { class: 'btn-row' },
        h('button', { class: 'btn btn-gold', type: 'button', onclick: () => api.act({ type: 'bid', value: 18 }) }, 'Spil for 18'),
        h('button', { class: 'btn', type: 'button', onclick: () => api.act({ type: 'pass' }) }, 'Pas (ingen spiller)')));
    } else if (myTurn() && b.awaiting === 'answer') {
      out.push(h('div', { class: 'skat-ask' }, h('small', {}, `${api.nameOf(b.bidder)} byder`), h('strong', {}, String(b.pending))),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn btn-gold', type: 'button', onclick: () => api.act({ type: 'hold' }) }, 'Ja (hold)'),
          h('button', { class: 'btn', type: 'button', onclick: () => api.act({ type: 'pass' }) }, 'Pas')));
    } else {
      out.push(h('p', { class: 'action-hint' }, `Venter på ${api.nameOf(pub.turn)}…`));
    }

    if (priv) {
      const est = estimateValues(priv.hand);
      out.push(h('details', { class: 'skat-help' },
        h('summary', {}, 'Bud-hjælp: hvad er min hånd værd?'),
        h('ul', {}, ['C', 'S', 'H', 'D', 'grand'].map((g) => h('li', {}, `${gameLabel(g)}: mindst ${est[g]}`)),
          h('li', {}, 'Null: 23 (hånd 35, ouvert 46, ouvert hånd 59)')),
        h('p', { class: 'muted small' }, 'Beregnet med matadorer på din hånd uden skat, uden hånd og schneider. Skatten kan ændre matadorerne.')));
    }
    return out;
  }

  function declarePanel() {
    const out = [h('p', { class: 'action-hint' }, `Du har vundet reizningen for ${pub.bidValue}${pub.handGame ? ' og spiller hånd' : ''}. Meld dit spil:`)];
    const games = ['C', 'S', 'H', 'D', 'grand', 'null'];
    out.push(h('div', { class: 'game-choice' }, games.map((g) => h('button', {
      class: `btn btn-sm game-opt suit-${g}${decl.game === g ? ' active' : ''}`, type: 'button',
      onclick: () => {
        decl.game = g;
        if (g === 'null') decl.schneider = decl.schwarz = false;
        renderHand();
        renderPanel();
      },
    }, gameLabel(g), h('small', {}, g === 'null' ? String(nullValue(decl.ouvert, pub.handGame)) : String(BASE_VALUE[g]))))));

    const isNull = decl.game === 'null';
    const toggle = (key, label, enabled) => h('label', { class: `skat-toggle${enabled ? '' : ' disabled'}` },
      h('input', {
        type: 'checkbox', checked: decl[key], disabled: !enabled,
        onchange: (e) => {
          decl[key] = e.target.checked;
          if (key === 'ouvert' && decl.ouvert && !isNull) decl.schneider = decl.schwarz = true;
          if (key === 'schwarz' && decl.schwarz) decl.schneider = true;
          if (key === 'schneider' && !decl.schneider) decl.schwarz = decl.ouvert = isNull ? decl.ouvert : false;
          if (key === 'schwarz' && !decl.schwarz && !isNull) decl.ouvert = false;
          renderPanel();
        },
      }), label);
    out.push(h('div', { class: 'skat-toggles' },
      toggle('schneider', 'Schneider ansagt', pub.handGame && !isNull),
      toggle('schwarz', 'Schwarz ansagt', pub.handGame && !isNull),
      toggle('ouvert', 'Ouvert (åbne kort)', isNull || pub.handGame)));
    if (!pub.handGame && !isNull) out.push(h('p', { class: 'muted small' }, 'Ansagninger kræver håndspil.'));

    // Værdi-overslag
    const cards = [...priv.hand, ...(priv.ownSkat || [])];
    let est;
    if (isNull) est = nullValue(decl.ouvert, pub.handGame);
    else {
      const m = matadors(cards, decl.game).count;
      const extra = 1 + (pub.handGame ? 1 : 0) + (decl.schneider ? 2 : 0) + (decl.schwarz ? 2 : 0) + (decl.ouvert ? 1 : 0);
      est = BASE_VALUE[decl.game] * (m + extra);
    }
    const over = est < pub.bidValue;
    out.push(h('p', { class: `skat-estimate${over ? ' warn' : ''}` },
      isNull ? `Spillet er værd ${est}.` : `Mindst ${est} værd${pub.handGame ? ' (skatten tælles med til sidst)' : ''}.`,
      over ? (isNull ? ' For lavt – vælg et andet spil.' : ' Under dit bud – du skal vinde schneider eller mere for ikke at være overbudt.') : ''));
    out.push(h('button', {
      class: 'btn btn-gold btn-lg', type: 'button', disabled: isNull && over,
      onclick: () => api.act({ type: 'declare', game: decl.game, schneider: decl.schneider, schwarz: decl.schwarz, ouvert: decl.ouvert }),
    }, `Meld ${gameLabel(decl.game)}`));
    return out;
  }

  function resultPanel() {
    const r = pub.roundResult;
    const out = [];
    if (r.passed) {
      out.push(h('div', { class: 'skat-result' }, h('strong', {}, 'Alle passede'), h('p', {}, 'Runden giver ingen point.'),
        h('div', { class: 'skat-result-cards' }, h('small', {}, 'Skatten var'), r.skat.map((c) => cardEl(c, { small: true })))));
    } else {
      const name = api.nameOf(r.declarer);
      const gName = [GAME_NAMES[r.game], r.handGame ? 'hånd' : '', r.announce.ouvert ? 'ouvert' : ''].filter(Boolean).join(' ');
      out.push(h('div', { class: `skat-result ${r.won ? 'won' : 'lost'}` },
        h('strong', {}, `${name} ${r.won ? 'vandt' : 'tabte'} ${gName}`),
        r.game === 'null'
          ? h('p', {}, `${r.declarerTricks} stik til spilføreren`)
          : h('p', {}, `${r.declarerPoints} øjne af 120 · ${r.declarerTricks} stik`),
        r.overbid ? h('p', { class: 'warn' }, `Overbudt (bud ${r.bid})`) : null,
        h('p', { class: 'muted small' }, r.parts.join(' · ')),
        h('div', { class: 'skat-deltas' }, pub.players.map((p) => h('span', { class: r.deltas[p] > 0 ? 'pos' : r.deltas[p] < 0 ? 'neg' : '' },
          `${api.nameOf(p)} ${r.deltas[p] > 0 ? '+' : ''}${r.deltas[p]}`))),
        h('div', { class: 'skat-result-cards' }, h('small', {}, 'Skatten'), r.skat.map((c) => cardEl(c, { small: true })))));
    }
    if (!pub.matchOver) {
      out.push(h('button', { class: 'btn btn-gold btn-lg', type: 'button', onclick: () => api.act({ type: 'nextRound' }) }, 'Næste spil'));
    }
    return out;
  }

  function renderPanel() {
    clear(panel);
    add(panel,
      h('div', { class: 'skat-head' }, h('span', {}, `Spil ${pub.roundNo} af ${pub.rounds}`), h('span', { class: 'muted' }, `Giver: ${api.nameOf(pub.positions.rearhand)}`)),
      scoreTable());

    const ph = pub.phase;
    if (ph === 'bidding') add(panel, ...biddingPanel());
    else if (ph === 'skat') {
      if (iDeclare()) {
        add(panel, h('p', { class: 'action-hint' }, `Du vandt reizningen for ${pub.bidValue}. Vil du tage skatten op eller spille hånd?`),
          h('button', { class: 'btn btn-gold btn-lg', type: 'button', onclick: () => api.act({ type: 'pickup' }) }, 'Tag skatten op'),
          h('button', { class: 'btn btn-block', type: 'button', onclick: () => api.act({ type: 'hand' }) }, 'Spil håndspil'));
      } else add(panel, h('p', { class: 'action-hint' }, `${api.nameOf(pub.declarer)} vandt reizningen for ${pub.bidValue} og vælger skat eller hånd…`));
    } else if (ph === 'discard') {
      if (iDeclare()) {
        add(panel, h('p', { class: 'action-hint' }, `Vælg to kort, der skal lægges i skatten (${discardSel.length}/2). Øjnene i skatten tæller for dig.`),
          h('button', {
            class: 'btn btn-gold btn-lg', type: 'button', disabled: discardSel.length !== 2,
            onclick: () => {
              api.act({ type: 'discard', cards: discardSel.slice() });
              discardSel = [];
            },
          }, 'Læg i skat'));
      } else add(panel, h('p', { class: 'action-hint' }, `${api.nameOf(pub.declarer)} har taget skatten og lægger to kort…`));
    } else if (ph === 'declare') {
      if (iDeclare() && priv) add(panel, ...declarePanel());
      else add(panel, h('p', { class: 'action-hint' }, `${api.nameOf(pub.declarer)} melder spil…`));
    } else if (ph === 'play') {
      add(panel,
        h('p', { class: 'action-hint' }, `${api.nameOf(pub.declarer)} spiller ${pub.gameName} (bud ${pub.bidValue}).`),
        h('p', { class: `action-hint${myTurn() ? ' warn' : ''}` }, myTurn()
          ? (pub.trick.length ? 'Din tur – bekend kulør hvis du kan.' : 'Din tur – spil ud.')
          : `Venter på ${api.nameOf(pub.turn)}…`),
        priv?.ownSkat ? h('div', { class: 'skat-result-cards' }, h('small', {}, 'Din skat'), priv.ownSkat.map((c) => cardEl(c, { small: true }))) : null,
        pub.lastTrick ? h('button', { class: 'btn btn-sm btn-ghost', type: 'button', onclick: () => { showLast = !showLast; renderPanel(); } }, showLast ? 'Skjul sidste stik' : 'Vis sidste stik') : null,
        showLast && pub.lastTrick ? h('div', { class: 'skat-result-cards' }, h('small', {}, `Taget af ${api.nameOf(pub.lastTrick.winner)}`), pub.lastTrick.cards.map((t) => cardEl(t.card, { small: true }))) : null);
    } else if (ph === 'roundOver') add(panel, ...resultPanel());

    const ol = h('ol', { class: 'game-log' }, [...pub.log].reverse().slice(0, 6).map((l) => h('li', {}, l)));
    add(panel, h('h4', { class: 'panel-title' }, 'Seneste'), ol);
  }

  function render() {
    const o = order();
    renderSeat(seatLeft, o.left);
    renderSeat(seatRight, o.right);
    renderCenter();
    renderOpenHand();
    renderHand();
    renderPanel();
  }

  return {
    update({ pub: p, priv: pr, events }) {
      const prevPhase = pub?.phase;
      pub = p;
      priv = pr;
      if (pub.phase !== 'discard') discardSel = [];
      if (pub.phase === 'declare' && prevPhase !== 'declare') Object.assign(decl, { game: 'C', schneider: false, schwarz: false, ouvert: false });
      if (pub.phase !== 'play') showLast = false;

      if (events.some((e) => e.kind === 'card' || e.kind === 'pickup' || e.kind === 'deal')) api.sound('card');
      if (events.some((e) => e.kind === 'trick')) {
        // Vis det færdige stik et øjeblik, før det samles ind.
        clearTimeout(collectTimer);
        collecting = pub.lastTrick;
        collectTimer = setTimeout(() => {
          collecting = null;
          if (pub) renderCenter();
        }, 1300);
      } else if (pub.trick.length) {
        clearTimeout(collectTimer);
        collecting = null;
      }
      render();
    },
    destroy() {
      clearTimeout(collectTimer);
    },
  };
}
