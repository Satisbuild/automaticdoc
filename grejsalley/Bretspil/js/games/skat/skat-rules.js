// GrejsSkat – regelmotor for klassisk Skat efter de internationale regler (ISkO).
//
// Kort-id: kulør + værdi, fx 'CJ' (klør bonde), 'H10' (hjerter ti), 'SA' (spar es).
//   Kulører: C = klør ♣, S = spar ♠, H = hjerter ♥, D = ruder ♦
//   Værdier: A, 10, K, Q (dame), J (bonde/knægt), 9, 8, 7
//
// Runde:  uddeling → reizning (bud) → skat (tag op / håndspil) → (læg 2 kort) →
//         meld spil → 10 stik → afregning
//
// Valgt standard (ISkO):
//  - Passer alle tre, er runden død (ingen point) og næste spiller giver.
//  - Kulørspil: grundværdi ♣12 ♠11 ♥10 ♦9, grand 24. Spilværdi = grundværdi ×
//    (matadorer "med/uden" + spil + hånd + schneider + ansagt schneider + schwarz +
//    ansagt schwarz + ouvert).
//  - Null 23, null hånd 35, null ouvert 46, null ouvert hånd 59.
//  - Ansagt schneider/schwarz/ouvert kun ved håndspil (ouvert kræver ansagt schwarz).
//  - Overbud: er spilværdien lavere end buddet, er spillet tabt med den mindste
//    multiplikation af grundværdien, der når buddet.
//  - Vundet: +spilværdi. Tabt: −2 × spilværdi. (Valgfrit: Seeger-Fabian-tillæg.)

import { ok, fail } from '../../shared/validators.js';
import { cloneState } from '../../shared/game-base.js';
import { shuffle } from '../../shared/rng.js';

export const SUITS = ['C', 'S', 'H', 'D'];
export const RANKS = ['A', '10', 'K', 'Q', 'J', '9', '8', '7'];
export const SUIT_NAMES = { C: 'Klør', S: 'Spar', H: 'Hjerter', D: 'Ruder' };
export const SUIT_SYMBOL = { C: '♣', S: '♠', H: '♥', D: '♦' };
export const RANK_LABEL = { A: 'E', 10: '10', K: 'K', Q: 'D', J: 'B', 9: '9', 8: '8', 7: '7' };
export const GAME_NAMES = { C: 'Klør', S: 'Spar', H: 'Hjerter', D: 'Ruder', grand: 'Grand', null: 'Null' };
export const BASE_VALUE = { C: 12, S: 11, H: 10, D: 9, grand: 24 };
export const POINTS = { A: 11, 10: 10, K: 4, Q: 3, J: 2, 9: 0, 8: 0, 7: 0 };
export const BID_VALUES = [18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50, 54, 55, 59, 60, 63, 66, 70, 72, 77, 80, 81, 84, 88, 90, 96, 99, 100, 108, 110, 117, 120, 121, 126, 130, 132, 135, 140, 143, 144, 150, 153, 154, 156, 160, 162, 165, 168, 170, 176, 180, 187, 192, 198, 204, 216, 240, 264];

export const suitOf = (c) => c[0];
export const rankOf = (c) => c.slice(1);
export const cardPoints = (c) => POINTS[rankOf(c)];

export function makeDeck() {
  return SUITS.flatMap((s) => RANKS.map((r) => s + r));
}

export function nullValue(ouvert, hand) {
  if (ouvert) return hand ? 59 : 46;
  return hand ? 35 : 23;
}

/* ---------------- kortrang og stik ---------------- */

const PLAIN_ORDER = ['7', '8', '9', 'Q', 'K', '10', 'A']; // stigende, uden bonde
const NULL_ORDER = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A']; // stigende, naturlig rækkefølge
const JACK_RANK = { D: 1, H: 2, S: 3, C: 4 };

export function isTrump(card, game) {
  if (game === 'null') return false;
  if (rankOf(card) === 'J') return true;
  return game !== 'grand' && suitOf(card) === game;
}

/** Den "kulør" kortet tilhører i spillet ('T' = trumf). */
export function effSuit(card, game) {
  return isTrump(card, game) ? 'T' : suitOf(card);
}

function power(card, game, led) {
  if (game === 'null') return suitOf(card) === led ? NULL_ORDER.indexOf(rankOf(card)) : -1;
  if (rankOf(card) === 'J') return 100 + JACK_RANK[suitOf(card)];
  if (isTrump(card, game)) return 50 + PLAIN_ORDER.indexOf(rankOf(card));
  return suitOf(card) === led ? PLAIN_ORDER.indexOf(rankOf(card)) : -1;
}

/** Index (0-2) for det kort i stikket, der vinder. */
export function trickWinnerIndex(cards, game) {
  const led = effSuit(cards[0], game);
  let best = 0;
  for (let i = 1; i < cards.length; i++) {
    if (power(cards[i], game, led) > power(cards[best], game, led)) best = i;
  }
  return best;
}

/** Kort man må spille: man skal bekende (trumf tæller som egen "kulør"). */
export function legalCards(hand, trickCards, game) {
  if (!trickCards.length) return hand.slice();
  const led = effSuit(trickCards[0], game);
  const follow = hand.filter((c) => effSuit(c, game) === led);
  return follow.length ? follow : hand.slice();
}

/** Matadorer "med" eller "uden" ud fra spillerens 12 kort (hånd + skat). */
export function matadors(cards, game) {
  const order = ['CJ', 'SJ', 'HJ', 'DJ'];
  if (game !== 'grand') for (const r of ['A', '10', 'K', 'Q', '9', '8', '7']) order.push(game + r);
  const withTop = cards.includes(order[0]);
  let count = 0;
  for (const c of order) {
    if (cards.includes(c) === withTop) count++;
    else break;
  }
  return { with: withTop, count };
}

/** Sorterer en hånd pænt efter spiltype (bruges af brugerfladen). */
export function sortHand(cards, game = null) {
  const g = game || 'grand';
  const suitOrder = g === 'null' || g === 'grand' ? SUITS : [g, ...SUITS.filter((s) => s !== g)];
  const rankOrder = g === 'null' ? ['A', 'K', 'Q', 'J', '10', '9', '8', '7'] : ['A', '10', 'K', 'Q', '9', '8', '7'];
  const key = (c) => {
    if (g !== 'null' && rankOf(c) === 'J') return [0, 4 - JACK_RANK[suitOf(c)]];
    return [1 + suitOrder.indexOf(suitOf(c)), rankOrder.indexOf(rankOf(c))];
  };
  return cards.slice().sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    return ka[0] - kb[0] || ka[1] - kb[1];
  });
}

/** Hvad en hånd mindst er værd i hvert spil (uden at kende skatten) – til bud-hjælpen. */
export function estimateValues(hand) {
  const out = {};
  for (const g of ['C', 'S', 'H', 'D', 'grand']) out[g] = BASE_VALUE[g] * (matadors(hand, g).count + 1);
  out.null = 23;
  return out;
}

/* ---------------- indstillinger og opstart ---------------- */

export const settings = [
  {
    key: 'rounds',
    label: 'Antal spil',
    type: 'select',
    default: '6',
    options: [
      { value: '3', label: '3 spil' },
      { value: '6', label: '6 spil' },
      { value: '9', label: '9 spil' },
      { value: '12', label: '12 spil' },
      { value: '18', label: '18 spil' },
    ],
  },
  {
    key: 'scoring',
    label: 'Pointregning',
    type: 'select',
    default: 'standard',
    options: [
      { value: 'standard', label: 'Standard (spilværdi)' },
      { value: 'seeger', label: 'Seeger-Fabian (+50 / −50, +40 til modspil)' },
    ],
  },
  { key: 'randomStart', label: 'Tilfældig første kortgiver', type: 'toggle', default: true },
];

const at = (state, offset) => state.players[(state.dealer + offset) % 3];
export const positions = (state) => ({ forehand: at(state, 1), middlehand: at(state, 2), rearhand: at(state, 0) });
const nextPlayer = (state, pid) => state.players[(state.players.indexOf(pid) + 1) % 3];

function log(state, text) {
  state.log.push(text);
  if (state.log.length > 30) state.log.shift();
}

function deal(state, rng) {
  const deck = shuffle(makeDeck(), rng);
  state.hands = {};
  state.players.forEach((p, i) => (state.hands[p] = deck.slice(i * 10, i * 10 + 10)));
  state.skat = deck.slice(30, 32);
  const pos = positions(state);
  state.phase = 'bidding';
  state.bid = { stage: 1, bidder: pos.middlehand, listener: pos.forehand, awaiting: 'bid', value: 0, pending: null, history: [] };
  state.declarer = null;
  state.bidValue = 0;
  state.handGame = false;
  state.game = null;
  state.announce = { schneider: false, schwarz: false, ouvert: false };
  state.gameCards = null;
  state.trick = [];
  state.trickLeader = null;
  state.lastTrick = null;
  state.won = Object.fromEntries(state.players.map((p) => [p, []]));
  state.trickCount = Object.fromEntries(state.players.map((p) => [p, 0]));
  state.roundResult = null;
  state.turn = pos.middlehand;
}

export function setup(players, opts, rng) {
  if (players.length !== 3) throw new Error('Skat kræver 3 spillere');
  const ids = players.map((p) => p.id);
  const state = {
    settings: { ...opts },
    players: ids,
    rounds: Number(opts.rounds) || 6,
    roundNo: 1,
    dealer: opts.randomStart ? rng(3) : 0,
    scores: Object.fromEntries(ids.map((p) => [p, 0])),
    matchOver: false,
    log: [],
  };
  deal(state, rng);
  return state;
}

/* ---------------- reizning ---------------- */

function endBidStage(state, winner) {
  const b = state.bid;
  if (b.stage === 1) {
    b.stage = 2;
    b.bidder = positions(state).rearhand;
    b.listener = winner;
    b.awaiting = 'bid';
    b.pending = null;
    state.turn = b.bidder;
    return;
  }
  if (b.stage === 2 && b.value === 0) {
    // Ingen har budt: den tilbageværende (forhånd) må selv spille for 18 – eller passe.
    b.stage = 3;
    b.bidder = winner;
    b.listener = null;
    b.awaiting = 'bid';
    state.turn = winner;
    return;
  }
  state.declarer = winner;
  state.bidValue = b.value;
  state.phase = 'skat';
  state.turn = winner;
}

function allPassed(state) {
  log(state, 'Alle passede – runden giver ingen point.');
  state.phase = 'roundOver';
  state.roundResult = { passed: true, skat: state.skat.slice() };
  state.turn = null;
  if (state.roundNo >= state.rounds) state.matchOver = true;
}

/* ---------------- afregning ---------------- */

function scoreRound(state) {
  const d = state.declarer;
  const opps = state.players.filter((p) => p !== d);
  const declarerTricks = state.trickCount[d];
  const declarerPoints = [...state.won[d], ...state.skat].reduce((s, c) => s + cardPoints(c), 0);
  const g = state.game;
  const r = {
    passed: false,
    declarer: d,
    game: g,
    handGame: state.handGame,
    announce: { ...state.announce },
    bid: state.bidValue,
    declarerPoints,
    declarerTricks,
    skat: state.skat.slice(),
    overbid: false,
    parts: [],
  };

  if (g === 'null') {
    r.won = declarerTricks === 0;
    r.value = nullValue(state.announce.ouvert, state.handGame);
    r.parts.push(`${GAME_NAMES.null}${state.announce.ouvert ? ' ouvert' : ''}${state.handGame ? ' hånd' : ''} = ${r.value}`);
  } else {
    const m = matadors(state.gameCards, g);
    const schneider = declarerPoints >= 90 || declarerPoints <= 30;
    const schwarz = declarerTricks === 10 || declarerTricks === 0;
    const a = state.announce;
    let mult = m.count + 1;
    r.parts.push(`${m.with ? 'Med' : 'Uden'} ${m.count}`, 'Spil 1');
    if (state.handGame) { mult++; r.parts.push('Hånd 1'); }
    if (schneider || a.schneider) { mult++; r.parts.push('Schneider 1'); }
    if (a.schneider) { mult++; r.parts.push('Schneider ansagt 1'); }
    if (schwarz || a.schwarz) { mult++; r.parts.push('Schwarz 1'); }
    if (a.schwarz) { mult++; r.parts.push('Schwarz ansagt 1'); }
    if (a.ouvert) { mult++; r.parts.push('Ouvert 1'); }
    r.matadors = m;
    r.multiplier = mult;
    r.value = BASE_VALUE[g] * mult;
    r.won = declarerPoints >= 61 && (!a.schneider || declarerPoints >= 90) && (!a.schwarz || declarerTricks === 10);
    if (r.value < state.bidValue) {
      // Overbudt: tabt, og værdien hæves til et multiplum af grundværdien, der når buddet.
      r.overbid = true;
      r.won = false;
      r.value = BASE_VALUE[g] * Math.ceil(state.bidValue / BASE_VALUE[g]);
    }
    r.parts.push(`× ${BASE_VALUE[g]} = ${r.value}`);
  }

  const seeger = state.settings.scoring === 'seeger';
  r.deltas = Object.fromEntries(state.players.map((p) => [p, 0]));
  if (r.won) r.deltas[d] = r.value + (seeger ? 50 : 0);
  else {
    r.deltas[d] = -2 * r.value - (seeger ? 50 : 0);
    if (seeger) for (const o of opps) r.deltas[o] = 40;
  }
  for (const p of state.players) state.scores[p] += r.deltas[p];

  state.roundResult = r;
  state.phase = 'roundOver';
  state.turn = null;
  if (state.roundNo >= state.rounds) state.matchOver = true;
}

/* ---------------- handlinger ---------------- */

export function applyAction(prev, pid, action, rng) {
  if (!prev.players.includes(pid)) return fail('Du er ikke med i spillet.');
  if (prev.matchOver) return fail('Spillet er slut.');
  const state = cloneState(prev);
  const b = state.bid;

  switch (action.type) {
    case 'bid': {
      if (state.phase !== 'bidding' || b.awaiting !== 'bid' || b.bidder !== pid) return fail('Det er ikke din tur til at byde.');
      if (b.stage === 3) {
        if (action.value !== 18) return fail('Du kan kun spille for 18.');
        b.value = 18;
        b.history.push({ by: pid, text: '18' });
        log(state, 'Forhånd spiller for 18.');
        state.declarer = pid;
        state.bidValue = 18;
        state.phase = 'skat';
        state.turn = pid;
        return ok(state, [{ kind: 'bid', by: pid }]);
      }
      if (!BID_VALUES.includes(action.value) || action.value <= b.value) return fail('Ugyldigt bud.');
      b.pending = action.value;
      b.awaiting = 'answer';
      b.history.push({ by: pid, text: String(action.value) });
      state.turn = b.listener;
      return ok(state, [{ kind: 'bid', by: pid }]);
    }

    case 'hold': {
      if (state.phase !== 'bidding' || b.awaiting !== 'answer' || b.listener !== pid) return fail('Du skal ikke svare nu.');
      b.value = b.pending;
      b.pending = null;
      b.awaiting = 'bid';
      b.history.push({ by: pid, text: 'Ja' });
      state.turn = b.bidder;
      return ok(state, [{ kind: 'bid', by: pid }]);
    }

    case 'pass': {
      if (state.phase !== 'bidding' || state.turn !== pid) return fail('Det er ikke din tur.');
      b.history.push({ by: pid, text: 'Pas' });
      if (b.stage === 3) {
        allPassed(state);
        return ok(state, [{ kind: 'allpass' }]);
      }
      if (b.awaiting === 'bid') {
        endBidStage(state, b.listener);
      } else {
        b.value = b.pending;
        b.pending = null;
        endBidStage(state, b.bidder);
      }
      return ok(state, [{ kind: 'pass', by: pid }]);
    }

    case 'pickup': {
      if (state.phase !== 'skat' || state.declarer !== pid) return fail('Det er ikke dig, der skal tage skatten.');
      state.hands[pid].push(...state.skat);
      state.skat = [];
      state.phase = 'discard';
      log(state, 'Spilføreren tager skatten op.');
      return ok(state, [{ kind: 'pickup', by: pid }]);
    }

    case 'hand': {
      if (state.phase !== 'skat' || state.declarer !== pid) return fail('Det er ikke dig, der skal vælge.');
      state.handGame = true;
      state.phase = 'declare';
      log(state, 'Spilføreren spiller håndspil.');
      return ok(state, [{ kind: 'handgame', by: pid }]);
    }

    case 'discard': {
      if (state.phase !== 'discard' || state.declarer !== pid) return fail('Du kan ikke lægge kort nu.');
      const cards = action.cards;
      if (!Array.isArray(cards) || cards.length !== 2 || cards[0] === cards[1]) return fail('Vælg præcis to kort.');
      const hand = state.hands[pid];
      if (!cards.every((c) => hand.includes(c))) return fail('Du har ikke de kort.');
      state.hands[pid] = hand.filter((c) => !cards.includes(c));
      state.skat = cards.slice();
      state.phase = 'declare';
      return ok(state, [{ kind: 'discard', by: pid }]);
    }

    case 'declare': {
      if (state.phase !== 'declare' || state.declarer !== pid) return fail('Det er ikke dig, der skal melde spil.');
      const g = action.game;
      if (!['C', 'S', 'H', 'D', 'grand', 'null'].includes(g)) return fail('Ukendt spil.');
      let schneider = action.schneider === true;
      let schwarz = action.schwarz === true;
      const ouvert = action.ouvert === true;
      if (g === 'null') {
        if (schneider || schwarz) return fail('Null kan ikke ansages schneider eller schwarz.');
        const v = nullValue(ouvert, state.handGame);
        if (v < state.bidValue) return fail(`Overbudt: dette null-spil er kun ${v} værd, og du har budt ${state.bidValue}.`);
      } else {
        if ((schneider || schwarz || ouvert) && !state.handGame) return fail('Schneider, schwarz og ouvert kan kun ansages ved håndspil.');
        if (ouvert) schwarz = true;
        if (schwarz) schneider = true;
      }
      state.game = g;
      state.announce = { schneider, schwarz, ouvert };
      state.gameCards = [...state.hands[pid], ...state.skat];
      state.phase = 'play';
      const fh = positions(state).forehand;
      state.turn = fh;
      state.trickLeader = fh;
      log(state, `Spillet er ${describeGame(state)}.`);
      return ok(state, [{ kind: 'declare', by: pid }]);
    }

    case 'play': {
      if (state.phase !== 'play') return fail('Der spilles ikke kort nu.');
      if (state.turn !== pid) return fail('Det er ikke din tur.');
      const hand = state.hands[pid];
      const card = action.card;
      if (typeof card !== 'string' || !hand.includes(card)) return fail('Du har ikke det kort.');
      if (!legalCards(hand, state.trick.map((t) => t.card), state.game).includes(card)) {
        return fail('Du skal bekende kulør' + (state.game !== 'null' ? ' (bonder er trumf)' : '') + '.');
      }
      state.hands[pid] = hand.filter((c) => c !== card);
      state.trick.push({ player: pid, card });
      const events = [{ kind: 'card', by: pid, card }];
      if (state.trick.length < 3) {
        state.turn = nextPlayer(state, pid);
        return ok(state, events);
      }
      const cards = state.trick.map((t) => t.card);
      const winner = state.trick[trickWinnerIndex(cards, state.game)].player;
      state.won[winner].push(...cards);
      state.trickCount[winner] += 1;
      state.lastTrick = { cards: state.trick.slice(), winner };
      state.trick = [];
      state.turn = winner;
      state.trickLeader = winner;
      events.push({ kind: 'trick', winner });
      const done = state.players.every((p) => state.hands[p].length === 0);
      // Null er tabt, så snart spilføreren får et stik.
      if (done || (state.game === 'null' && winner === state.declarer)) {
        scoreRound(state);
        events.push({ kind: 'round', won: state.roundResult.won });
      }
      return ok(state, events);
    }

    case 'nextRound': {
      if (state.phase !== 'roundOver') return fail('Runden er ikke slut.');
      state.roundNo += 1;
      state.dealer = (state.dealer + 1) % 3;
      deal(state, rng);
      return ok(state, [{ kind: 'deal' }]);
    }

    default:
      return fail('Ukendt handling.');
  }
}

export function describeGame(state) {
  const g = state.game;
  if (!g) return '';
  const parts = [GAME_NAMES[g]];
  if (state.handGame) parts.push('hånd');
  const a = state.announce;
  if (g === 'null') {
    if (a.ouvert) parts.push('ouvert');
  } else if (a.ouvert) parts.push('ouvert');
  else if (a.schwarz) parts.push('schwarz ansagt');
  else if (a.schneider) parts.push('schneider ansagt');
  return parts.join(' ');
}

/* ---------------- synlighed ---------------- */

export function getPublicState(state) {
  const showOpen = state.phase === 'play' && state.announce?.ouvert;
  return {
    settings: state.settings,
    players: state.players,
    rounds: state.rounds,
    roundNo: state.roundNo,
    dealer: state.dealer,
    positions: positions(state),
    scores: state.scores,
    phase: state.phase,
    turn: state.turn,
    bid: state.bid,
    declarer: state.declarer,
    bidValue: state.bidValue,
    handGame: state.handGame,
    game: state.game,
    gameName: describeGame(state),
    announce: state.announce,
    handSizes: Object.fromEntries(state.players.map((p) => [p, state.hands[p].length])),
    skatSize: state.phase === 'bidding' || state.phase === 'skat' ? 2 : 0,
    trick: state.trick,
    trickLeader: state.trickLeader,
    lastTrick: state.lastTrick,
    trickCount: state.trickCount,
    // Ouvert: spilførerens kort ligger åbent på bordet.
    openHand: showOpen ? state.hands[state.declarer].slice() : null,
    roundResult: state.roundResult,
    matchOver: state.matchOver,
    log: state.log,
  };
}

export function getPrivateState(state, pid) {
  if (!state.players.includes(pid)) return null;
  const isDecl = pid === state.declarer;
  return {
    hand: state.hands[pid].slice(),
    // Spilføreren ved, hvilke to kort han har lagt (ikke ved håndspil).
    ownSkat: isDecl && !state.handGame && ['declare', 'play'].includes(state.phase) ? state.skat.slice() : null,
  };
}

export function getResult(state) {
  if (!state.matchOver) return null;
  const best = Math.max(...state.players.map((p) => state.scores[p]));
  const winners = state.players.filter((p) => state.scores[p] === best);
  return { winners, text: `Slutstilling efter ${state.rounds} spil: ${best} point til vinderen.` };
}

export const rules = {
  minPlayers: 3,
  maxPlayers: 3,
  settings,
  setup,
  applyAction,
  getPublicState,
  getPrivateState,
  getResult,
};
