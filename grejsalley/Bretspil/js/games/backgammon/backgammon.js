// GrejsBackgammon – spilmodul.

import { rules, COLOR_NAMES, colorOfPlayer } from './backgammon-rules.js';
import { createUI } from './backgammon-ui.js';

export default {
  id: 'grejsbackgammon',
  rules,
  createUI,

  turnPlayer: (pub) => (pub.phase === 'gameOver' || pub.matchWinner !== null ? null : pub.players[pub.turn]),

  seatColor(pub, pid) {
    const c = colorOfPlayer(pub, pid);
    return c === 0 ? '#efe7d6' : c === 1 ? '#2b2b2e' : null;
  },

  playerSummary(pub, pid) {
    const c = colorOfPlayer(pub, pid);
    if (c < 0) return '';
    return `${COLOR_NAMES[c]} · ${pub.score[c]} point · ${pub.off[c]}/15 af`;
  },

  statusText(pub, myId, nameOf) {
    if (pub.matchWinner !== null) return `${nameOf(pub.players[pub.matchWinner])} vinder kampen!`;
    if (pub.phase === 'gameOver') return `${nameOf(pub.players[pub.gameResult.winner])} vandt spil ${pub.gameNo}`;
    const turnId = pub.players[pub.turn];
    if (turnId !== myId) return `${nameOf(turnId)}s tur`;
    return pub.phase === 'roll' ? 'Din tur – slå med terningerne' : 'Din tur – flyt dine brikker';
  },

  rulesHelp: `
    <h3>Formål</h3>
    <p>Flyt alle dine 15 brikker rundt og ind i dit hjemmebræt, og tag dem derefter af brættet før modstanderen.</p>
    <h3>Bevægelse</h3>
    <ul>
      <li>Hvid flytter fra point 24 mod 1, sort den modsatte vej. Brættet vises altid, så dit hjemmebræt er nederst til højre.</li>
      <li>Hver terning er et separat træk. Dobbeltslag giver <strong>fire</strong> træk.</li>
      <li>Du må ikke lande på et point med to eller flere modstanderbrikker.</li>
      <li>Du <strong>skal</strong> bruge så mange terninger som muligt. Kan du kun bruge én af to, skal du bruge den største, hvis det kan lade sig gøre.</li>
    </ul>
    <h3>Slå ud og baren</h3>
    <ul>
      <li>Lander du på en enkelt modstanderbrik (en <em>blot</em>), ryger den op på baren.</li>
      <li>Har du brikker på baren, skal de ind i modstanderens hjemmebræt, før du må flytte andre brikker.</li>
    </ul>
    <h3>Tage af (bear off)</h3>
    <ul>
      <li>Når alle 15 brikker er i dit hjemmebræt, må du tage brikker af med præcist slag.</li>
      <li>Et højere slag må bruges på din fjerneste brik, hvis der ikke står brikker længere væk.</li>
    </ul>
    <h3>Point</h3>
    <ul>
      <li>Almindelig sejr: 1 point. <strong>Gammon</strong> (taberen har ikke taget nogen af): 2 point. <strong>Backgammon</strong> (taberen har desuden brikker på baren eller i vinderens hjemmebræt): 3 point.</li>
      <li>Første spil starter med, at hver spiller slår én terning – højeste slag starter med begge tal.</li>
      <li>Doubling cube er ikke med i denne version.</li>
    </ul>
    <h3>Betjening</h3>
    <p>Klik på en lysende brik og derefter på et markeret felt. Er der kun én mulig brik, vælges den automatisk. Når dine træk er brugt, trykker du <em>Afslut tur</em> – indtil da kan du fortryde.</p>
  `,
};
