// GrejsHvemErHvem – regelmotor.
//
// Faser:  'choose'    begge spillere vælger en hemmelig figur
//         'play'      spillerne skiftes til at spørge eller gætte
//         'roundOver' runden er afgjort – hemmelighederne vises
//
// Den hemmelige figur er PRIVAT og sendes kun til den spiller, der har valgt den.
// Offentligt er spørgsmål, svar, hvilke rammer hver spiller har vendt ned (det kan
// man også se på det fysiske bræt) og – efter runden – begge hemmeligheder.
//
// Spørgsmål kan stilles på to måder:
//   - Hurtigspørgsmål (fx "Har personen briller?") besvares automatisk og ærligt
//     af værten ud fra figurens kendetegn.
//   - Fritekst-spørgsmål besvares med Ja/Nej af modstanderen selv.

import { ok, fail, isInt, cleanText } from '../../shared/validators.js';
import { cloneState } from '../../shared/game-base.js';
import { pickFirst } from '../../shared/turn-manager.js';
import { CHARACTERS, QUESTIONS } from './characters.js';

export const settings = [
  { key: 'randomStart', label: 'Tilfældig startspiller', type: 'toggle', default: true },
  {
    key: 'wrongGuess',
    label: 'Ved forkert gæt',
    type: 'select',
    default: 'lose',
    options: [
      { value: 'lose', label: 'Taber man runden' },
      { value: 'skip', label: 'Mister man turen' },
    ],
  },
  {
    key: 'target',
    label: 'Kampens længde',
    type: 'select',
    default: '2',
    options: [
      { value: '1', label: 'Én runde' },
      { value: '2', label: 'Bedst af 3' },
      { value: '3', label: 'Bedst af 5' },
    ],
  },
];

const QUESTION_TEXT_MAX = 120;

export function setup(players, opts, rng) {
  if (players.length !== 2) throw new Error('Hvem er hvem kræver 2 spillere');
  const ids = players.map((p) => p.id);
  const first = pickFirst(ids, opts.randomStart, rng);
  return {
    settings: { ...opts },
    players: ids,
    target: Number(opts.target) || 2,
    scores: { [ids[0]]: 0, [ids[1]]: 0 },
    round: 1,
    starter: first,
    phase: 'choose',
    turn: first,
    secrets: { [ids[0]]: null, [ids[1]]: null },
    eliminated: { [ids[0]]: [], [ids[1]]: [] },
    pending: null,
    log: [],
    roundResult: null,
    matchWinner: null,
  };
}

const other = (state, pid) => state.players.find((p) => p !== pid);

function pushLog(state, entry) {
  state.log.push(entry);
  if (state.log.length > 40) state.log.shift();
}

function endRound(state, winner, reason) {
  state.scores[winner] += 1;
  state.phase = 'roundOver';
  state.pending = null;
  state.roundResult = { winner, reason, secrets: { ...state.secrets } };
  if (state.scores[winner] >= state.target) state.matchWinner = winner;
}

export function applyAction(prev, pid, action) {
  if (!prev.players.includes(pid)) return fail('Du er ikke med i spillet.');
  if (prev.matchWinner) return fail('Kampen er slut.');
  const state = cloneState(prev);
  const opp = other(state, pid);

  switch (action.type) {
    case 'choose': {
      if (state.phase !== 'choose') return fail('Du kan kun vælge figur i starten af runden.');
      if (state.secrets[pid] !== null) return fail('Du har allerede valgt din figur.');
      if (!isInt(action.charId, 0, CHARACTERS.length - 1)) return fail('Ugyldig figur.');
      state.secrets[pid] = action.charId;
      const events = [{ kind: 'chosen', by: pid }];
      if (state.secrets[opp] !== null) {
        state.phase = 'play';
        state.turn = state.starter;
        events.push({ kind: 'play' });
      }
      return ok(state, events);
    }

    case 'ask': {
      if (state.phase !== 'play') return fail('Runden er ikke i gang.');
      if (state.turn !== pid) return fail('Det er ikke din tur.');
      if (state.pending) return fail('Vent på svar på dit spørgsmål.');
      if (typeof action.questionId === 'string') {
        const q = QUESTIONS.find((x) => x.id === action.questionId);
        if (!q) return fail('Ukendt spørgsmål.');
        const answer = !!q.test(CHARACTERS[state.secrets[opp]]);
        pushLog(state, { kind: 'q', by: pid, text: q.text, answer, auto: true });
        state.turn = opp;
        return ok(state, [{ kind: 'answer', by: pid, answer }]);
      }
      const text = cleanText(action.text, QUESTION_TEXT_MAX);
      if (text.length < 3) return fail('Skriv et spørgsmål.');
      state.pending = { from: pid, text };
      pushLog(state, { kind: 'q', by: pid, text, answer: null, auto: false });
      return ok(state, [{ kind: 'ask', by: pid }]);
    }

    case 'answer': {
      if (state.phase !== 'play' || !state.pending) return fail('Der er intet spørgsmål at svare på.');
      if (state.pending.from === pid) return fail('Du kan ikke svare på dit eget spørgsmål.');
      if (typeof action.yes !== 'boolean') return fail('Svar ja eller nej.');
      const entry = [...state.log].reverse().find((e) => e.kind === 'q' && e.answer === null);
      if (entry) entry.answer = action.yes;
      state.pending = null;
      state.turn = pid; // nu er det den svarendes tur
      return ok(state, [{ kind: 'answer', by: pid, answer: action.yes }]);
    }

    case 'toggle': {
      if (state.phase === 'choose') return fail('Vælg først din hemmelige figur.');
      if (!isInt(action.charId, 0, CHARACTERS.length - 1)) return fail('Ugyldig figur.');
      const list = state.eliminated[pid];
      const i = list.indexOf(action.charId);
      if (i >= 0) list.splice(i, 1);
      else list.push(action.charId);
      return ok(state, [{ kind: 'flip', by: pid }]);
    }

    case 'guess': {
      if (state.phase !== 'play') return fail('Runden er ikke i gang.');
      if (state.turn !== pid) return fail('Det er ikke din tur.');
      if (state.pending) return fail('Vent på svar på dit spørgsmål først.');
      if (!isInt(action.charId, 0, CHARACTERS.length - 1)) return fail('Ugyldig figur.');
      const name = CHARACTERS[action.charId].name;
      if (state.secrets[opp] === action.charId) {
        pushLog(state, { kind: 'guess', by: pid, text: `Er det ${name}?`, answer: true });
        endRound(state, pid, 'guess');
        return ok(state, [{ kind: 'guess-right', by: pid }]);
      }
      pushLog(state, { kind: 'guess', by: pid, text: `Er det ${name}?`, answer: false });
      if (state.settings.wrongGuess === 'skip') {
        if (!state.eliminated[pid].includes(action.charId)) state.eliminated[pid].push(action.charId);
        state.turn = opp;
        return ok(state, [{ kind: 'guess-wrong', by: pid }]);
      }
      endRound(state, opp, 'wrong-guess');
      return ok(state, [{ kind: 'guess-wrong', by: pid }]);
    }

    case 'nextRound': {
      if (state.phase !== 'roundOver') return fail('Runden er ikke slut endnu.');
      state.round += 1;
      state.starter = other(state, state.starter); // skiftes til at starte
      state.turn = state.starter;
      state.phase = 'choose';
      state.secrets = { [state.players[0]]: null, [state.players[1]]: null };
      state.eliminated = { [state.players[0]]: [], [state.players[1]]: [] };
      state.pending = null;
      state.log = [];
      state.roundResult = null;
      return ok(state, [{ kind: 'round' }]);
    }

    default:
      return fail('Ukendt handling.');
  }
}

export function getPublicState(state) {
  return {
    players: state.players,
    target: state.target,
    scores: state.scores,
    round: state.round,
    phase: state.phase,
    turn: state.turn,
    pending: state.pending,
    log: state.log,
    settings: state.settings,
    chosen: Object.fromEntries(state.players.map((p) => [p, state.secrets[p] !== null])),
    remaining: Object.fromEntries(state.players.map((p) => [p, CHARACTERS.length - state.eliminated[p].length])),
    // Som på det fysiske bræt kan man se, hvilke rammer modstanderen har vendt ned.
    boards: Object.fromEntries(state.players.map((p) => [p, state.eliminated[p].slice()])),
    // Hemmelighederne er først offentlige, når runden er afgjort.
    roundResult: state.roundResult,
    matchWinner: state.matchWinner,
  };
}

export function getPrivateState(state, pid) {
  if (!state.players.includes(pid)) return null;
  return { secret: state.secrets[pid], eliminated: state.eliminated[pid] };
}

export function getResult(state) {
  if (!state.matchWinner) return null;
  const w = state.matchWinner;
  const l = other(state, w);
  return { winners: [w], text: `Kampen endte ${state.scores[w]}–${state.scores[l]}.` };
}

export const rules = {
  minPlayers: 2,
  maxPlayers: 2,
  settings,
  setup,
  applyAction,
  getPublicState,
  getPrivateState,
  getResult,
};
