// Kontrakten for et spil.
//
// Hvert spil (fx js/games/ludo/ludo.js) eksporterer et objekt med:
//
//   rules: {
//     minPlayers, maxPlayers,
//     settings: [ { key, label, type: 'select'|'toggle', options?: [{value,label}], default } ],
//     setup(players, settings, rng) -> state
//         players = [{ id, name }] i lobbyens rækkefølge.
//     applyAction(state, playerId, action, rng) -> { ok:true, state, events } | { ok:false, error }
//         Må IKKE ændre det state-objekt, der sendes ind (returnér en ny kopi).
//         `events` er offentlige hændelser (lyd/animation) – må aldrig indeholde hemmeligheder.
//     getPublicState(state) -> det alle spillere må se
//     getPrivateState(state, playerId) -> det kun denne spiller må se (eller null)
//     getResult(state) -> null | { winners: [playerId...], text }
//   }
//   createUI(container, api) -> { update({ pub, priv, events }), destroy() }
//   rulesHelp: HTML-tekst (statisk, skrevet af os) til regelhjælpen
//   playerSummary?(pub, playerId) -> kort tekst under spillerens navn
//   statusText(pub, myId, nameOf) -> tekst til statuslinjen ("Din tur – slå med terningen")
//
// Regelmotoren kender intet til netværk eller DOM og kan testes direkte i Node.

export function cloneState(state) {
  return structuredClone(state);
}

export function defaultSettings(rules) {
  const out = {};
  for (const s of rules.settings || []) out[s.key] = s.default;
  return out;
}

/** Sørger for at værtens indstillinger kun indeholder kendte nøgler og lovlige værdier. */
export function sanitizeSettings(rules, input) {
  const out = defaultSettings(rules);
  if (!input || typeof input !== 'object') return out;
  for (const s of rules.settings || []) {
    const v = input[s.key];
    if (s.type === 'toggle' && typeof v === 'boolean') out[s.key] = v;
    if (s.type === 'select' && s.options.some((o) => o.value === v)) out[s.key] = v;
  }
  return out;
}
