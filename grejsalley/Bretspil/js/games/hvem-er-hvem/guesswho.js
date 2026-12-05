// GrejsHvemErHvem – spilmodul.

import { rules } from './guesswho-rules.js';
import { createUI } from './guesswho-ui.js';

export default {
  id: 'grejshvemerhvem',
  rules,
  createUI,

  // Venter et spørgsmål på svar, er det den svarende spiller, der skal handle.
  turnPlayer(pub) {
    if (pub.phase !== 'play') return null;
    if (pub.pending) return pub.players.find((p) => p !== pub.pending.from);
    return pub.turn;
  },

  playerSummary(pub, pid) {
    return `${pub.scores[pid] ?? 0} point · ${pub.remaining[pid]} figurer tilbage`;
  },

  statusText(pub, myId, nameOf) {
    if (pub.matchWinner) return `${nameOf(pub.matchWinner)} vinder kampen!`;
    if (pub.phase === 'choose') return pub.chosen[myId] ? 'Venter på modstanderens valg' : 'Vælg din hemmelige figur';
    if (pub.phase === 'roundOver') return `${nameOf(pub.roundResult.winner)} vandt runde ${pub.round}`;
    if (pub.pending) return pub.pending.from === myId ? 'Venter på svar' : 'Svar på spørgsmålet';
    return pub.turn === myId ? 'Din tur – spørg eller gæt' : `${nameOf(pub.turn)}s tur`;
  },

  rulesHelp: `
    <h3>Formål</h3>
    <p>Gæt hvilken figur din modstander har valgt – før modstanderen gætter din.</p>
    <h3>Sådan spiller I</h3>
    <ul>
      <li>Begge spillere vælger hemmeligt én af de 24 figurer. Kun du kan se din egen figur.</li>
      <li>I skiftes til at stille ét ja/nej-spørgsmål pr. tur.</li>
      <li><strong>Hurtigspørgsmål</strong> (briller, hårfarve, hat …) besvares automatisk og altid korrekt.</li>
      <li><strong>Egne spørgsmål</strong> besvares af modstanderen med Ja eller Nej – svar ærligt!</li>
      <li>Klik på figurer for at vende dem ned, når svaret udelukker dem. Modstanderen kan se, hvilke af dine rammer der er vendt ned – men ikke hvilke figurer det er.</li>
    </ul>
    <h3>Gæt</h3>
    <ul>
      <li>I stedet for at spørge kan du bruge din tur på at gætte figuren.</li>
      <li>Rigtigt gæt vinder runden. Forkert gæt taber runden (eller koster turen, hvis værten har valgt det).</li>
      <li>Kampen spilles som én runde, bedst af 3 eller bedst af 5. I skiftes til at starte.</li>
    </ul>
    <h3>Om kendetegn</h3>
    <p>Et fuldskæg tæller også som overskæg. "Lyst hår" betyder blond. Skaldede figurer har hverken langt hår eller en hårfarve.</p>
  `,
};
