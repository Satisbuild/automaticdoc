// Oversigt over alle spil på Brætspil-forsiden.
// `load` henter spilmodulet først, når det skal bruges (dynamisk import).
// Spil med status 'soon' er endnu ikke bygget og kan ikke startes.

const ART = {
  skak: `<svg viewBox="0 0 160 100" aria-hidden="true">
    <g transform="translate(30 8)"><rect width="100" height="84" rx="6" fill="#8c3618"/>
      <g transform="translate(6 6)">
        <rect width="88" height="72" fill="#f2deb7"/>
        <g fill="#a8492a"><rect x="11" width="11" height="12"/><rect x="33" width="11" height="12"/><rect x="55" width="11" height="12"/><rect x="77" width="11" height="12"/>
        <rect y="12" width="11" height="12"/><rect x="22" y="12" width="11" height="12"/><rect x="44" y="12" width="11" height="12"/><rect x="66" y="12" width="11" height="12"/>
        <rect x="11" y="24" width="11" height="12"/><rect x="33" y="24" width="11" height="12"/><rect x="55" y="24" width="11" height="12"/><rect x="77" y="24" width="11" height="12"/>
        <rect y="36" width="11" height="12"/><rect x="22" y="36" width="11" height="12"/><rect x="44" y="36" width="11" height="12"/><rect x="66" y="36" width="11" height="12"/>
        <rect x="11" y="48" width="11" height="12"/><rect x="33" y="48" width="11" height="12"/><rect x="55" y="48" width="11" height="12"/><rect x="77" y="48" width="11" height="12"/>
        <rect y="60" width="11" height="12"/><rect x="22" y="60" width="11" height="12"/><rect x="44" y="60" width="11" height="12"/><rect x="66" y="60" width="11" height="12"/></g>
      </g></g>
    <g stroke-width="1.6" stroke-linejoin="round">
      <path d="M48 78 h20 q0-5-4-6 q2-8 0-14 q6-3 4-10 l-5 2 l-1-5 l-3 4 q-9 2-11 13 q-1 8 2 10 q-3 1-2 6z" fill="#f6e5c3" stroke="#8d6c39"/>
      <path d="M86 78 h22 q0-5-4-6 q-3-10-1-17 h-12 q2 7-1 17 q-4 1-4 6z M90 55 q0-3 8-3 q8 0 8 3z M92 52 q-3-6 6-12 q9 6 6 12z M96 38 h4 v-3 h3 v-3 h-3 v-3 h-4 v3 h-3 v3 h3z" fill="#4a2812" stroke="#140a04"/>
    </g></svg>`,
  skat: `<svg viewBox="0 0 160 100" aria-hidden="true">
    <g transform="translate(80 92)">
      <g transform="rotate(-24)"><rect x="-22" y="-78" width="44" height="64" rx="6" fill="#fbf8f0" stroke="#d8cfbd"/><text x="-14" y="-60" font-size="14" font-weight="700" fill="#1d1d1d">B</text><path d="M0 -50 l7 9 -7 9 -7 -9z" fill="#e5484d"/></g>
      <g transform="rotate(0)"><rect x="-22" y="-82" width="44" height="64" rx="6" fill="#fbf8f0" stroke="#d8cfbd"/><text x="-14" y="-64" font-size="14" font-weight="700" fill="#1d1d1d">E</text><path d="M0 -58 c-9 -9 -15 4 0 14 c15 -10 9 -23 0 -14z" fill="#e5484d"/></g>
      <g transform="rotate(24)"><rect x="-22" y="-78" width="44" height="64" rx="6" fill="#fbf8f0" stroke="#d8cfbd"/><text x="-14" y="-60" font-size="14" font-weight="700" fill="#1d1d1d">K</text><circle cx="-4" cy="-48" r="5" fill="#1d1d1d"/><circle cx="4" cy="-48" r="5" fill="#1d1d1d"/><circle cx="0" cy="-55" r="5" fill="#1d1d1d"/><rect x="-1.5" y="-48" width="3" height="10" fill="#1d1d1d"/></g>
    </g></svg>`,
  ludo: `<svg viewBox="0 0 160 100" aria-hidden="true">
    <g transform="translate(35 5)">
      <rect width="90" height="90" rx="10" fill="#fbf8f0"/>
      <rect x="4" y="4" width="34" height="34" rx="6" fill="#e5484d"/><rect x="52" y="4" width="34" height="34" rx="6" fill="#2fa866"/>
      <rect x="52" y="52" width="34" height="34" rx="6" fill="#efbf2c"/><rect x="4" y="52" width="34" height="34" rx="6" fill="#3e7bfa"/>
      <path d="M38 38 L52 38 L45 45z" fill="#2fa866"/><path d="M52 38 L52 52 L45 45z" fill="#efbf2c"/><path d="M52 52 L38 52 L45 45z" fill="#3e7bfa"/><path d="M38 52 L38 38 L45 45z" fill="#e5484d"/>
      <circle cx="21" cy="21" r="8" fill="#fff" stroke="#8a1f23" stroke-width="2"/><circle cx="69" cy="69" r="8" fill="#fff" stroke="#8a6a10" stroke-width="2"/>
    </g>
    <g transform="translate(128 60) rotate(14)"><rect x="-13" y="-13" width="26" height="26" rx="6" fill="#fff" stroke="#ccc"/><circle cx="-6" cy="-6" r="2.6" fill="#222"/><circle cx="0" cy="0" r="2.6" fill="#222"/><circle cx="6" cy="6" r="2.6" fill="#222"/></g></svg>`,
  hvem: `<svg viewBox="0 0 160 100" aria-hidden="true">
    <g transform="translate(22 12)"><rect width="50" height="70" rx="8" fill="#2c3f5a" stroke="#e5b84b" stroke-width="2"/><circle cx="25" cy="30" r="13" fill="#eebf9c"/><path d="M12 28 q13 -20 26 0 q-6 -7 -13 -6 q-7 -1 -13 6z" fill="#6e4326"/><rect x="15" y="27" width="8" height="6" rx="2" fill="none" stroke="#222" stroke-width="1.5"/><rect x="27" y="27" width="8" height="6" rx="2" fill="none" stroke="#222" stroke-width="1.5"/><path d="M8 70 q2 -18 17 -20 q15 2 17 20z" fill="#2fbf9b"/></g>
    <g transform="translate(88 12)"><rect width="50" height="70" rx="8" fill="#4a3552" stroke="#e5b84b" stroke-width="2"/><text x="25" y="50" font-size="42" font-weight="800" text-anchor="middle" fill="#e5b84b">?</text></g></svg>`,
  matador: `<svg viewBox="0 0 160 100" aria-hidden="true">
    <rect x="18" y="10" width="124" height="80" rx="8" fill="#fbf8f0"/>
    <rect x="18" y="10" width="124" height="14" rx="4" fill="#3e7bfa"/><rect x="18" y="76" width="124" height="14" rx="4" fill="#e5484d"/>
    <path d="M60 64 v-18 l14 -12 l14 12 v18z" fill="#2fa866"/><rect x="69" y="52" width="10" height="12" fill="#fbf8f0"/>
    <path d="M90 64 v-12 l10 -9 l10 9 v12z" fill="#e5b84b"/>
    <circle cx="44" cy="54" r="9" fill="#e5b84b" stroke="#a77f12" stroke-width="2"/><text x="44" y="58" font-size="11" font-weight="800" text-anchor="middle" fill="#7a5a10">G</text></svg>`,
  backgammon: `<svg viewBox="0 0 160 100" aria-hidden="true">
    <rect x="10" y="8" width="140" height="84" rx="8" fill="#5a3a22"/><rect x="16" y="14" width="60" height="72" fill="#1d3b33"/><rect x="84" y="14" width="60" height="72" fill="#1d3b33"/>
    <g fill="#c9a36a"><path d="M16 14 h10 l-5 30z"/><path d="M36 14 h10 l-5 30z"/><path d="M56 14 h10 l-5 30z"/><path d="M94 86 h10 l-5 -30z"/><path d="M114 86 h10 l-5 -30z"/><path d="M134 86 h10 l-5 -30z"/></g>
    <g fill="#2f5d50"><path d="M26 14 h10 l-5 30z"/><path d="M46 14 h10 l-5 30z"/><path d="M84 86 h10 l-5 -30z"/><path d="M104 86 h10 l-5 -30z"/><path d="M124 86 h10 l-5 -30z"/></g>
    <circle cx="21" cy="20" r="5" fill="#f1ece1"/><circle cx="21" cy="30" r="5" fill="#f1ece1"/><circle cx="139" cy="80" r="5" fill="#2b2b2e" stroke="#000"/><circle cx="139" cy="70" r="5" fill="#2b2b2e" stroke="#000"/><circle cx="109" cy="80" r="5" fill="#f1ece1"/></svg>`,
  partners: `<svg viewBox="0 0 160 100" aria-hidden="true">
    <circle cx="80" cy="50" r="38" fill="none" stroke="#fbf8f0" stroke-width="7" stroke-dasharray="6 4"/>
    <circle cx="80" cy="13" r="8" fill="#e5484d" stroke="#fff" stroke-width="2"/><circle cx="117" cy="50" r="8" fill="#2fa866" stroke="#fff" stroke-width="2"/>
    <circle cx="80" cy="87" r="8" fill="#efbf2c" stroke="#fff" stroke-width="2"/><circle cx="43" cy="50" r="8" fill="#3e7bfa" stroke="#fff" stroke-width="2"/>
    <g transform="translate(80 50) rotate(-10)"><rect x="-12" y="-17" width="24" height="34" rx="4" fill="#fbf8f0" stroke="#ccc"/><text x="0" y="6" font-size="16" font-weight="800" text-anchor="middle" fill="#e5484d">7</text></g></svg>`,
};

export const GAMES = [
  {
    id: 'grejsskak',
    name: 'GrejsSkak',
    type: 'Strategisk brætspil',
    players: '2',
    desc: 'Klassisk skak med alle regler: rokade, en passant, forvandling, skakmat, pat og remis. Træk brikkerne – flad eller 3D-visning.',
    art: ART.skak,
    accent: '#b4562d',
    status: 'ready',
    load: () => import('./skak/skak.js'),
  },
  {
    id: 'grejsludo',
    name: 'GrejsLudo',
    type: 'Brætspil',
    players: '2–4',
    desc: 'Klassisk Ludo med terning, blokader og fredede startfelter. Slå dine venner hjem og få alle fire brikker i mål.',
    art: ART.ludo,
    accent: '#e5484d',
    status: 'ready',
    load: () => import('./ludo/ludo.js'),
  },
  {
    id: 'grejshvemerhvem',
    name: 'GrejsHvemErHvem',
    type: 'Gætte- og selskabsspil',
    players: '2',
    desc: 'Vælg en hemmelig figur blandt 24 originale Grejs-ansigter, og stil ja/nej-spørgsmål for at afsløre modstanderens.',
    art: ART.hvem,
    accent: '#a26bfa',
    status: 'ready',
    load: () => import('./hvem-er-hvem/guesswho.js'),
  },
  {
    id: 'grejsbackgammon',
    name: 'GrejsBackgammon',
    type: 'Strategisk brætspil',
    players: '2',
    desc: 'Komplet Backgammon med bar, bear off, gammon og kamp til flere point. Lovlige træk vises tydeligt.',
    art: ART.backgammon,
    accent: '#c9a36a',
    status: 'ready',
    load: () => import('./backgammon/backgammon.js'),
  },
  {
    id: 'grejspartners',
    name: 'GrejsPartners',
    type: 'Holdspil med kort og bræt',
    players: '4',
    desc: 'To mod to med kort i stedet for terning. Byt kort med din makker, og få begge hold-spilleres brikker i mål.',
    art: ART.partners,
    accent: '#3e7bfa',
    status: 'soon',
  },
  {
    id: 'grejsskat',
    name: 'GrejsSkat',
    type: 'Kortspil',
    players: '3',
    desc: 'Klassisk Skat for tre med reizning, hånd og skat, kulør, grand og null – efter de internationale regler. Dine kort ser kun du.',
    art: ART.skat,
    accent: '#2fbf9b',
    status: 'ready',
    load: () => import('./skat/skat.js'),
  },
  {
    id: 'grejsmatador',
    name: 'GrejsMatador',
    type: 'Økonomi- og strategispil',
    players: '2–6',
    desc: 'Køb grunde i Grejs-byen, byg huse og hoteller, og driv dine venner til konkurs.',
    art: ART.matador,
    accent: '#e5b84b',
    status: 'soon',
  },
];

export const gameById = (id) => GAMES.find((g) => g.id === id) || null;

const loaded = new Map();
export async function loadGame(id) {
  const meta = gameById(id);
  if (!meta || meta.status !== 'ready') throw new Error('Spillet findes ikke eller er ikke klar endnu.');
  if (!loaded.has(id)) loaded.set(id, meta.load().then((m) => m.default));
  return loaded.get(id);
}
