// Visning af notation: figurer (♘f3), engelsk (Nf3) eller dansk (Sf3).
// Internt og i PGN bruges altid engelsk SAN.

import { settings } from '../storage.js';

const DK = { K: 'K', Q: 'D', R: 'T', B: 'L', N: 'S' };
const FIG = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
export const PIECE_NAME = { k: 'konge', q: 'dronning', r: 'tårn', b: 'løber', n: 'springer', p: 'bonde' };
export const PIECE_NAME_DEF = { k: 'kongen', q: 'dronningen', r: 'tårnet', b: 'løberen', n: 'springeren', p: 'bonden' };

export function displaySAN(san, mode = settings.get().notation) {
  if (!san || mode === 'english') return san;
  const map = mode === 'danish' ? DK : FIG;
  return san.replace(/^[KQRBN]/, (c) => map[c]).replace(/=([QRBN])/, (_, c) => `=${map[c]}`);
}

/** Træk-par til en trækliste: [{ num, white: {san, ply}, black: {san, ply} }] */
export function movePairs(history, startTurn = 'w', startNum = 1) {
  const rows = [];
  let num = startNum;
  let i = 0;
  if (startTurn === 'b' && history.length) {
    rows.push({ num, white: null, black: { san: history[0].san, ply: 1 } });
    i = 1;
    num++;
  }
  for (; i < history.length; i += 2) {
    rows.push({
      num,
      white: { san: history[i].san, ply: i + 1 },
      black: history[i + 1] ? { san: history[i + 1].san, ply: i + 2 } : null,
    });
    num++;
  }
  return rows;
}
