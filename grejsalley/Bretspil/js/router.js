// Visninger (forside / lobby / spil) og invitationslinks i URL'en.

import { $$ } from './shared/dom.js';

export function showView(name) {
  for (const v of $$('.view')) v.hidden = v.id !== `view-${name}`;
  document.body.dataset.view = name;
  window.scrollTo({ top: 0 });
}

/** Læser ?room=...&game=... fra adressen. */
export function readInvite() {
  const p = new URLSearchParams(location.search);
  return { room: p.get('room') || '', game: p.get('game') || '' };
}

/** Basisadressen til siden (uden parametre). */
export function baseUrl() {
  return `${location.origin}${location.pathname}`;
}

export function inviteLink(roomId, gameId) {
  const u = new URL(baseUrl());
  u.searchParams.set('room', roomId);
  if (gameId) u.searchParams.set('game', gameId);
  return u.toString();
}

/** Opdaterer adressen uden at genindlæse (gæster beholder lobbyen i URL'en). */
export function setInviteInUrl(roomId, gameId) {
  const url = roomId ? inviteLink(roomId, gameId) : baseUrl();
  if (url !== location.href) history.replaceState(null, '', url);
}
