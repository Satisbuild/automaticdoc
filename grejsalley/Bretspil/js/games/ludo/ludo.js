// GrejsLudo – spilmodul (samler regler, brugerflade og regelhjælp).

import { rules, GOAL, COLOR_NAMES } from './ludo-rules.js';
import { createUI, HEX } from './ludo-ui.js';

const seatOf = (pub, pid) => pub.seats.find((s) => s.id === pid);

export default {
  id: 'grejsludo',
  rules,
  createUI,

  turnPlayer: (pub) => (pub.phase === 'over' ? null : pub.turn),

  seatColor(pub, pid) {
    const seat = seatOf(pub, pid);
    return seat ? HEX[seat.color] : null;
  },

  playerSummary(pub, pid) {
    const seat = seatOf(pub, pid);
    if (!seat) return '';
    const done = pub.pieces[pid].filter((p) => p === GOAL).length;
    const out = pub.pieces[pid].filter((p) => p >= 0 && p < GOAL).length;
    return `${COLOR_NAMES[seat.color]} · ${done}/4 i mål · ${out} ude`;
  },

  statusText(pub, myId, nameOf) {
    if (pub.phase === 'over') return `${nameOf(pub.winner)} har vundet!`;
    if (pub.turn !== myId) return `${nameOf(pub.turn)}s tur`;
    return pub.phase === 'roll' ? 'Din tur – slå med terningen' : `Din tur – du slog ${pub.dice}, vælg en brik`;
  },

  rulesHelp: `
    <h3>Formål</h3>
    <p>Få alle fire brikker hele vejen rundt om brættet og ind i midten, før dine modstandere.</p>
    <h3>Tur</h3>
    <ul>
      <li>Slå med terningen. Du skal slå en <strong>6'er</strong> for at flytte en brik ud på dit startfelt.</li>
      <li>Har du ingen brikker ude, får du <strong>tre forsøg</strong> på at slå en 6'er (kan slås fra).</li>
      <li>Slår du en 6'er, får du et <strong>ekstra slag</strong> efter dit træk.</li>
      <li>Kan du ikke flytte, går turen videre. Har du kun ét muligt træk, flyttes brikken automatisk.</li>
    </ul>
    <h3>Slå hjem</h3>
    <ul>
      <li>Lander du på et felt med én modstanderbrik, sendes den hjem i gården.</li>
      <li>Startfelterne (med stjerne) er <strong>fredede</strong> – her kan ingen slås hjem.</li>
      <li><strong>Blokade:</strong> to brikker af samme farve på samme felt kan hverken passeres eller landes på af modstandere (kan slås fra).</li>
    </ul>
    <h3>Mål</h3>
    <ul>
      <li>Efter en hel runde går brikken ind i sin egen farvede målsøjle, hvor ingen kan slå den.</li>
      <li>Standard: du skal slå <strong>præcist</strong> det antal, der mangler. Alternativt kan værten vælge at man tæller tilbage fra mål.</li>
      <li>Første spiller med alle fire brikker i mål vinder.</li>
    </ul>
    <h3>Betjening</h3>
    <p>Tryk på terningen (eller mellemrum) for at slå. Lysende brikker kan flyttes – klik på dem eller tast 1–4. Hold musen over en brik for at se, hvor den lander.</p>
  `,
};
