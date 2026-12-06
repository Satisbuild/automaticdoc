// GrejsSkak – spilmodul.

import { rules, COLOR_NAMES, WHITE, colorOfPlayer, playerOfColor, PIECE_VALUE, typeOf, colorOf } from './skak-rules.js';
import { createUI } from './skak-ui.js';

function material(pub, color) {
  return pub.board.reduce((n, p) => n + (p && colorOf(p) === color ? PIECE_VALUE[typeOf(p)] : 0), 0);
}

export default {
  id: 'grejsskak',
  rules,
  createUI,

  turnPlayer: (pub) => (pub.status === 'play' ? playerOfColor(pub, pub.turn) : null),

  seatColor(pub, pid) {
    const c = colorOfPlayer(pub, pid);
    return c === WHITE ? '#f1dca9' : c ? '#4a2812' : null;
  },

  playerSummary(pub, pid) {
    const c = colorOfPlayer(pub, pid);
    if (!c) return '';
    const diff = material(pub, c) - material(pub, c === WHITE ? 'b' : 'w');
    return `${COLOR_NAMES[c]}${diff > 0 ? ` · +${diff}` : ''}${pub.check === c ? ' · i skak' : ''}`;
  },

  statusText(pub, myId, nameOf) {
    if (pub.status === 'over') {
      const { winner, reason } = pub.result;
      if (!winner) return 'Remis';
      return `${nameOf(playerOfColor(pub, winner))} vinder${reason === 'mate' ? ' – skakmat!' : reason === 'resign' ? ' – modstanderen opgav' : ''}`;
    }
    const turnId = playerOfColor(pub, pub.turn);
    if (turnId === myId) return pub.check === pub.turn ? 'Skak! Din tur' : 'Din tur';
    return `${nameOf(turnId)}s tur${pub.check === pub.turn ? ' (skak)' : ''}`;
  },

  rulesHelp: `
    <h3>Formål</h3>
    <p>Sæt modstanderens konge <strong>skakmat</strong>: kongen er angrebet, og der findes intet træk, der redder den.</p>
    <h3>Brikkerne</h3>
    <ul>
      <li><strong>Konge (K)</strong> – ét felt i alle retninger. Må aldrig stå i skak.</li>
      <li><strong>Dronning (D)</strong> – så langt den vil vandret, lodret og diagonalt.</li>
      <li><strong>Tårn (T)</strong> – så langt det vil vandret og lodret.</li>
      <li><strong>Løber (L)</strong> – så langt den vil diagonalt.</li>
      <li><strong>Springer (S)</strong> – i et "L": to felter den ene vej og ét til siden. Kan springe over brikker.</li>
      <li><strong>Bonde</strong> – ét felt frem (to fra startfeltet) og slår skråt fremad.</li>
    </ul>
    <h3>Særlige træk</h3>
    <ul>
      <li><strong>Rokade</strong>: kongen flytter to felter mod et tårn, og tårnet hopper over. Kun hvis ingen af dem har flyttet, der ikke står noget imellem, og kongen hverken står i, passerer eller ender i skak. Træk kongen to felter for at rokere.</li>
      <li><strong>En passant</strong>: har en bonde lige flyttet to felter og står ved siden af din bonde, må du slå den, som om den kun var gået ét felt – men kun i det næste træk.</li>
      <li><strong>Forvandling</strong>: når en bonde når sidste række, vælger du en dronning, et tårn, en løber eller en springer.</li>
    </ul>
    <h3>Remis</h3>
    <ul>
      <li><strong>Pat</strong>: spilleren i trækket har ingen lovlige træk, men står ikke i skak.</li>
      <li>Samme stilling tre gange, 50 træk i træk uden slag eller bondetræk, eller hvis ingen af jer kan sætte mat (fx konge mod konge). Det afgøres automatisk.</li>
      <li>Du kan tilbyde remis. Modstanderen kan tage imod eller afslå – at spille et træk afslår også.</li>
    </ul>
    <h3>Betjening</h3>
    <p>Klik på en brik og derefter på et markeret felt – eller træk brikken derhen. Prikker viser mulige træk, ringe viser slag. Med tastaturet: Tab til et felt og tryk Enter. Esc fortryder et valg.</p>
    <p><em>3D-visning</em> vipper brættet og rejser brikkerne op; <em>Flad visning</em> er nemmest på små skærme. Notationen bruger danske bogstaver (K, D, T, L, S).</p>
  `,
};
