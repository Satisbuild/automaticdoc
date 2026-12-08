// GrejsSpider – rene regelfunktioner. Ingen af dem ændrer tilstanden.

import { SETS_TO_WIN } from './deck.js';

export const COLUMNS = 10;

/** Øverste kort i en kolonne (eller undefined). */
export function topCard(column) {
  return column[column.length - 1];
}

/**
 * Kan kortene fra `index` og op i kolonnen løftes samlet?
 * Kræver at alle er åbne og danner en faldende række i samme kulør.
 */
export function isMovableFrom(column, index) {
  if (index < 0 || index >= column.length) return false;
  if (!column[index].up) return false;
  for (let i = index + 1; i < column.length; i++) {
    const a = column[i - 1];
    const b = column[i];
    if (!b.up || b.suit !== a.suit || b.rank !== a.rank - 1) return false;
  }
  return true;
}

/** Laveste index, hvorfra kolonnen kan løftes (længste flytbare sekvens), eller -1. */
export function movableBase(column) {
  if (!column.length || !topCard(column).up) return -1;
  let i = column.length - 1;
  while (i > 0) {
    const below = column[i - 1];
    const cur = column[i];
    if (below.up && below.suit === cur.suit && below.rank === cur.rank + 1) i--;
    else break;
  }
  return i;
}

/** Må kortet `card` lægges på kolonnen `target`? */
export function canPlaceOn(card, target) {
  if (!target.length) return true;
  const top = topCard(target);
  return top.up && top.rank === card.rank + 1;
}

/** Validerer et træk uden at udføre det. Returnerer { ok, reason }. */
export function checkMove(state, from, index, to) {
  const cols = state.columns;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= COLUMNS || to >= COLUMNS) {
    return { ok: false, reason: 'Ugyldig kolonne.' };
  }
  if (from === to) return { ok: false, reason: 'Kortene ligger allerede i den kolonne.' };
  const src = cols[from];
  if (!Number.isInteger(index) || index < 0 || index >= src.length) return { ok: false, reason: 'Der er intet kort at flytte.' };
  if (!src[index].up) return { ok: false, reason: 'Kortet vender nedad og kan ikke flyttes.' };
  if (!isMovableFrom(src, index)) {
    return { ok: false, reason: 'Kun en faldende række i samme kulør kan flyttes samlet.' };
  }
  if (!canPlaceOn(src[index], cols[to])) {
    return { ok: false, reason: 'Kortet skal lægges på et kort, der er præcis én højere.' };
  }
  return { ok: true };
}

/** Må der deles ud fra bunken? Returnerer { ok, reason }. */
export function checkDeal(state) {
  if (!state.stock.length) return { ok: false, reason: 'Der er ikke flere kort i bunken.' };
  if (state.columns.some((c) => c.length === 0)) {
    return { ok: false, reason: 'Alle kolonner skal have mindst ét kort, før der kan deles ud.' };
  }
  return { ok: true };
}

/** Ligger der en komplet K–A i samme kulør øverst i kolonnen? */
export function hasCompleteSet(column) {
  if (column.length < 13) return false;
  const start = column.length - 13;
  if (column[start].rank !== 13) return false;
  return isMovableFrom(column, start);
}

/** Alle lovlige træk i stillingen: [{ from, index, to }]. */
export function legalMoves(state) {
  const moves = [];
  const cols = state.columns;
  for (let from = 0; from < COLUMNS; from++) {
    const src = cols[from];
    const base = movableBase(src);
    if (base < 0) continue;
    for (let index = base; index < src.length; index++) {
      for (let to = 0; to < COLUMNS; to++) {
        if (to !== from && canPlaceOn(src[index], cols[to])) moves.push({ from, index, to });
      }
    }
  }
  return moves;
}

export function isWon(state) {
  return state.completed.length >= SETS_TO_WIN;
}
