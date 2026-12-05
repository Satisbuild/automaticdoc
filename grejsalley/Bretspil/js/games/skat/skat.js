// GrejsSkat – spilmodul.

import { rules } from './skat-rules.js';
import { createUI } from './skat-ui.js';

const ROLE = { forehand: 'Forhånd', middlehand: 'Mellemhånd', rearhand: 'Baghånd' };
const roleOf = (pub, pid) => ROLE[Object.entries(pub.positions).find(([, v]) => v === pid)?.[0]] || '';

export default {
  id: 'grejsskat',
  rules,
  createUI,

  turnPlayer: (pub) => (pub.phase === 'roundOver' ? null : pub.turn),

  seatColor(pub, pid) {
    return pub.declarer === pid && pub.phase !== 'bidding' ? '#e5b84b' : null;
  },

  playerSummary(pub, pid) {
    const parts = [`${pub.scores[pid]} point`, roleOf(pub, pid)];
    if (pub.declarer === pid && pub.phase !== 'bidding') parts.push('spilfører');
    return parts.join(' · ');
  },

  statusText(pub, myId, nameOf) {
    if (pub.matchOver && pub.phase === 'roundOver') return 'Kampen er slut';
    const mine = pub.turn === myId;
    switch (pub.phase) {
      case 'bidding':
        if (!mine) return `Reizning – ${nameOf(pub.turn)} skal svare`;
        return pub.bid.awaiting === 'answer' ? `Din tur – ${pub.bid.pending}: ja eller pas?` : 'Din tur – byd eller pas';
      case 'skat':
        return mine ? 'Tag skatten op eller spil hånd' : `${nameOf(pub.declarer)} vælger skat eller hånd`;
      case 'discard':
        return mine ? 'Læg to kort i skatten' : `${nameOf(pub.declarer)} lægger skat`;
      case 'declare':
        return mine ? 'Meld dit spil' : `${nameOf(pub.declarer)} melder spil`;
      case 'play':
        return mine ? `Din tur – ${pub.gameName}` : `${nameOf(pub.turn)}s tur – ${pub.gameName}`;
      case 'roundOver':
        return pub.roundResult?.passed ? 'Alle passede' : `Spil ${pub.roundNo} er afgjort`;
      default:
        return '';
    }
  },

  rulesHelp: `
    <h3>Kort og øjne</h3>
    <p>32 kort i fire kulører: ♣ klør, ♠ spar, ♥ hjerter, ♦ ruder (fire farver, så de er lette at skelne). E = es, D = dame, B = bonde (knægt).</p>
    <ul>
      <li>Øjne: es 11, ti 10, konge 4, dame 3, bonde 2, 9/8/7 0 – i alt 120.</li>
      <li>Hver spiller får 10 kort, og 2 kort lægges i <strong>skatten</strong>.</li>
      <li>Forhånd sidder til venstre for giveren, så mellemhånd, og giveren er baghånd. Giveren skifter hvert spil.</li>
    </ul>
    <h3>Reizning (bud)</h3>
    <ul>
      <li>Mellemhånd byder til forhånd: 18, 20, 22, 23, 24, 27, 30 … Forhånd svarer <em>ja</em> (holder) eller <em>pas</em>.</li>
      <li>Derefter byder baghånd til den, der blev tilbage. Vinderen bliver <strong>spilfører</strong> og spiller alene mod de to andre.</li>
      <li>Har ingen budt, kan forhånd spille for 18 – ellers passer alle, og spillet giver ingen point.</li>
      <li>Byd ikke højere end din hånd er værd (se bud-hjælpen i panelet).</li>
    </ul>
    <h3>Skat og melding</h3>
    <ul>
      <li>Spilføreren tager skatten op og lægger to kort tilbage – eller spiller <strong>hånd</strong> uden at se skatten.</li>
      <li>Øjnene i skatten tæller altid for spilføreren.</li>
      <li>Spil: <strong>kulørspil</strong> (♣ 12, ♠ 11, ♥ 10, ♦ 9), <strong>grand</strong> (24, kun bonder er trumf) eller <strong>null</strong> (spilføreren må ikke få et eneste stik).</li>
      <li>Ved håndspil kan man ansage schneider, schwarz eller ouvert (åbne kort). Null kan spilles ouvert med og uden hånd.</li>
    </ul>
    <h3>Trumf og stik</h3>
    <ul>
      <li>Kulørspil: trumf er ♣B, ♠B, ♥B, ♦B og derefter trumfkulørens E, 10, K, D, 9, 8, 7.</li>
      <li>Andre kulører: E, 10, K, D, 9, 8, 7. Bonder hører altid til trumf (ikke null).</li>
      <li>Null: ingen trumf, og rækkefølgen er naturlig: E, K, D, B, 10, 9, 8, 7.</li>
      <li>Man skal bekende kulør. Kan man ikke, må man trumfe eller smide et vilkårligt kort. Forhånd spiller første stik ud.</li>
    </ul>
    <h3>Vinde og værdi</h3>
    <ul>
      <li>Kulør og grand: spilføreren skal have mindst <strong>61 øjne</strong>. 90+ = schneider, alle stik = schwarz.</li>
      <li>Værdi = grundværdi × (matadorer "med/uden" + 1 for spil + 1 for hånd + schneider + schwarz + ansagninger + ouvert).</li>
      <li>Null: 23, null hånd 35, null ouvert 46, null ouvert hånd 59.</li>
      <li>Vundet spil giver spilføreren værdien. Tabt spil koster det <strong>dobbelte</strong>.</li>
      <li>Er værdien lavere end buddet (overbudt), er spillet tabt med den mindste multiplikation af grundværdien, der når buddet.</li>
      <li>Seeger-Fabian (valgfrit): +50 for vundet, −50 for tabt spil, og modspillerne får hver 40, når spilføreren taber.</li>
    </ul>
    <p>Reglerne følger den internationale Skatordning (ISkO). Ramsch og bock-runder er ikke med i denne version.</p>
  `,
};
