// GrejsSpider – kort, kulører og blanding.
//
// Et spil bruger altid 104 kort (to almindelige kortspil uden jokere).
// Ved 1 og 2 kulører gentages kulørerne, så der stadig er 8 hele sæt á 13 kort.

export const SUITS = {
  S: { symbol: '♠', name: 'Spar', color: 'black' },
  H: { symbol: '♥', name: 'Hjerter', color: 'red' },
  D: { symbol: '♦', name: 'Ruder', color: 'red' },
  C: { symbol: '♣', name: 'Klør', color: 'black' },
};

/** Hvilke kulører der bruges ved hhv. 1, 2 og 4 kulører. */
export const SUITS_FOR = {
  1: ['S'],
  2: ['S', 'H'],
  4: ['S', 'H', 'D', 'C'],
};

export const DIFFICULTIES = [
  { suits: 1, label: 'Let', short: '1 kulør', desc: 'Alle kort har samme kulør. God til begyndere.' },
  { suits: 2, label: 'Mellem', short: '2 kulører', desc: 'To forskellige kulører. Mere strategisk.' },
  { suits: 4, label: 'Svær', short: '4 kulører', desc: 'Alle fire kulører. Den klassiske svære udgave.' },
];

export const RANK_LABELS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const RANK_NAMES = ['Es', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Knægt', 'Dame', 'Konge'];

export const TOTAL_CARDS = 104;
export const SETS_TO_WIN = 8;

export function difficultyOf(suits) {
  return DIFFICULTIES.find((d) => d.suits === suits) || DIFFICULTIES[0];
}

/** Kort tekst som "7♠" eller "K♥". */
export function cardText(card) {
  return RANK_LABELS[card.rank - 1] + SUITS[card.suit].symbol;
}

/** Oplæsningsvenligt navn som "Spar 7" eller "Hjerter Konge". */
export function cardName(card) {
  return `${SUITS[card.suit].name} ${RANK_NAMES[card.rank - 1]}`;
}

/**
 * Laver 104 kort til det valgte antal kulører. Alle kort vender nedad.
 * Hvert kort får et unikt id 0–103.
 */
export function createDeck(suitCount) {
  const suits = SUITS_FOR[suitCount];
  if (!suits) throw new Error(`Ugyldigt antal kulører: ${suitCount}`);
  const setsPerSuit = SETS_TO_WIN / suits.length;
  const cards = [];
  let id = 0;
  for (const suit of suits) {
    for (let s = 0; s < setsPerSuit; s++) {
      for (let rank = 1; rank <= 13; rank++) cards.push({ id: id++, rank, suit, up: false });
    }
  }
  return cards;
}

/** Tilfældigt tal i [0, 1) – bruger crypto, når det findes. */
export function secureRandom() {
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    c.getRandomValues(buf);
    return buf[0] / 4294967296;
  }
  return Math.random();
}

/** Deterministisk generator (mulberry32) – bruges i tests. */
export function seededRandom(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher–Yates-blanding. Returnerer et nyt array; originalen røres ikke. */
export function shuffle(list, rng = secureRandom) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = a[i];
    a[i] = a[j];
    a[j] = tmp;
  }
  return a;
}
