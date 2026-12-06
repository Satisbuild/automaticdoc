// Lille, statisk bræt til kort og lister (fx dagens opgave, gemte stillinger).

import { h } from './dom.js';
import { parseFEN, fileOf, rankOf } from '../chess/chess-core.js';
import { pieceURL, boardTheme } from '../chess/pieces.js';
import { settings } from '../storage.js';

export function miniBoard(fen, { orientation = null, size = 160, lastMove = null } = {}) {
  const st = settings.get();
  const theme = boardTheme(st.boardTheme);
  let pos;
  try {
    pos = parseFEN(fen, { strict: false });
  } catch {
    return h('div', { class: 'mini-board', style: { width: `${size}px`, height: `${size}px` } });
  }
  const orient = orientation || pos.turn;
  const el = h('div', { class: 'mini-board', style: { width: `${size}px`, height: `${size}px` }, role: 'img', 'aria-label': 'Skakstilling' });
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const sq = orient === 'w' ? (7 - row) * 8 + col : row * 8 + (7 - col);
      const light = (fileOf(sq) + rankOf(sq)) % 2 === 1;
      const p = pos.board[sq];
      const hl = lastMove && (lastMove.from === sq || lastMove.to === sq);
      const cell = h('div', { style: { background: light ? theme.light : theme.dark } });
      if (hl) cell.style.boxShadow = 'inset 0 0 0 100px rgba(255,255,51,.4)';
      if (p) cell.style.backgroundImage = `url("${pieceURL(st.pieceSet, p === p.toUpperCase() ? 'w' : 'b', p.toLowerCase())}")`;
      el.append(cell);
    }
  }
  return el;
}
