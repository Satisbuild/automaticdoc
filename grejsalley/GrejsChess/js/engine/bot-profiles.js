// GrejsBots – originale computerpersonligheder.
//
// Styrken styres af `rating` (omtrentligt niveau, ikke en officiel rating), som
// oversættes til søgedybde, tid, antal kandidattræk og tilfældighed i bot-player.js.
// `style` giver bonusser til bestemte slags træk, så botterne spiller forskelligt.
// `book` er foretrukne åbningstræk (SAN) i de første træk.

export const CATEGORIES = [
  { id: 'new', name: 'Helt ny', range: '100–400', desc: 'Meget lette modstandere til dig, der lige har lært reglerne.' },
  { id: 'beginner', name: 'Begynder', range: '400–800', desc: 'Lærer grundlæggende spil og simple taktikker.' },
  { id: 'casual', name: 'Let øvet', range: '800–1200', desc: 'Udfordrer spillere, der kender reglerne godt.' },
  { id: 'intermediate', name: 'Øvet', range: '1200–1600', desc: 'Mere konsekvent spil og taktiske trusler.' },
  { id: 'strong', name: 'Stærk', range: '1600–2000', desc: 'Krævende modstandere, der straffer fejl.' },
  { id: 'expert', name: 'Ekspert', range: '2000–2400', desc: 'Meget stærke modstandere.' },
  { id: 'master', name: 'Mester', range: '2400+', desc: 'Motoren for fuld kraft. Held og lykke!' },
  { id: 'adaptive', name: 'Adaptiv', range: 'Varierer', desc: 'Tilpasser styrken efter dine resultater.' },
];

// Stilvægte i centibønder pr. egenskab ved et træk (se bot-player.js).
const STYLES = {
  random: { label: 'Uforudsigelig', capture: 0, check: 0, castle: 0, advance: 0, develop: 0, kingHunt: 0, sacrifice: 0, trade: 0, queenOut: 30 },
  careful: { label: 'Forsigtig', capture: 5, check: 0, castle: 40, advance: -5, develop: 20, kingHunt: 0, sacrifice: -60, trade: 10, queenOut: -20 },
  aggressive: { label: 'Angriber', capture: 25, check: 45, castle: 5, advance: 10, develop: 15, kingHunt: 18, sacrifice: 20, trade: -15, queenOut: 10 },
  gambit: { label: 'Gambitspiller', capture: 10, check: 25, castle: 10, advance: 15, develop: 30, kingHunt: 12, sacrifice: 45, trade: -20, queenOut: 0 },
  defensive: { label: 'Forsvarer', capture: 5, check: 0, castle: 60, advance: -10, develop: 15, kingHunt: -5, sacrifice: -80, trade: 25, queenOut: -25 },
  positional: { label: 'Tålmodig', capture: 0, check: -5, castle: 35, advance: 5, develop: 30, kingHunt: 0, sacrifice: -40, trade: 5, queenOut: -20 },
  tactical: { label: 'Taktiker', capture: 20, check: 30, castle: 10, advance: 5, develop: 15, kingHunt: 10, sacrifice: 10, trade: -5, queenOut: 0 },
  solid: { label: 'Solid', capture: 5, check: 5, castle: 30, advance: 0, develop: 20, kingHunt: 0, sacrifice: -30, trade: 15, queenOut: -15 },
  engine: { label: 'Motor', capture: 0, check: 0, castle: 0, advance: 0, develop: 0, kingHunt: 0, sacrifice: 0, trade: 0, queenOut: 0 },
};

export const BOTS = [
  {
    id: 'grejs-mini', name: 'GrejsMini', category: 'new', rating: 150, style: 'random',
    bio: 'En lille robot, der lige har lært, hvordan brikkerne flytter. Den glemmer tit, at brikker kan blive slået.',
    avatar: { bg: '#5bc0eb', skin: '#c9d6df', hair: 'antenna', mouth: 'smile', eyes: 'robot', accent: '#fde74c' },
    comments: {
      hello: ['Bip bup! Jeg er klar til at lære skak!', 'Hej! Hvilken vej går springeren nu igen?'],
      playerGood: ['Wow, hvordan gjorde du det?', 'Bip! Det var smart!'],
      playerBlunder: ['Uh, må jeg tage den?', 'Bip? Det ser ud til, at brikken er ledig…'],
      check: ['Av, min konge!', 'Skak? Hvor skal kongen hen?'],
      win: ['Bip bup! Jeg vandt? Det havde jeg ikke regnet med!'],
      lose: ['Godt spillet! Jeg øver mig til næste gang.'],
      draw: ['Uafgjort! Det er næsten som at vinde.'],
    },
  },
  {
    id: 'grejs-kaos', name: 'GrejsKaos', category: 'new', rating: 350, style: 'random',
    bio: 'Spiller helt uforudsigeligt. Nogle gange genialt, oftest bare mærkeligt. Elsker at hive dronningen ud tidligt.',
    avatar: { bg: '#f15bb5', skin: '#f6c8a8', hair: 'wild', hairColor: '#9b5de5', mouth: 'grin', eyes: 'spiral', accent: '#00f5d4' },
    comments: {
      hello: ['KAOS! Lad os se, hvad der sker!', 'Plan? Jeg har aldrig haft en plan.'],
      playerGood: ['Hov, det var faktisk godt!'],
      playerBlunder: ['Ha! Gratis brik til Kaos!'],
      check: ['Skak? Sjovt!'],
      win: ['Kaos vinder! Ingen forstår hvordan.'],
      lose: ['Ordenen vandt denne gang…'],
      draw: ['Remis? Hvor kedeligt – men okay.'],
    },
  },
  {
    id: 'grejs-begynder', name: 'GrejsBegynder', category: 'beginner', rating: 550, style: 'careful',
    bio: 'Spiller forsigtigt og prøver at følge de gode råd: centrum, udvikling og rokade. Laver stadig simple fejl.',
    avatar: { bg: '#90be6d', skin: '#f1c27d', hair: 'short', hairColor: '#6b4226', mouth: 'smile', eyes: 'round', accent: '#277da1' },
    book: ['e4', 'Nf3', 'Bc4', 'O-O'],
    comments: {
      hello: ['Hej! Jeg prøver at huske: centrum, udvikling, rokade.', 'Klar til et hyggeligt parti?'],
      playerGood: ['Det træk havde jeg ikke set!', 'Fint spillet!'],
      playerBlunder: ['Hmm, står den brik ikke ubeskyttet?'],
      check: ['Ups, skak! Lad mig tænke…'],
      win: ['Jeg vandt! Godt parti alligevel.'],
      lose: ['Du var bedre i dag. Tillykke!'],
      draw: ['Remis – fair nok!'],
    },
  },
  {
    id: 'grejs-angriber', name: 'GrejsAngriber', category: 'beginner', rating: 750, style: 'aggressive',
    bio: 'Går direkte efter kongen. Elsker skak, slag og angreb – og glemmer af og til at forsvare sig.',
    avatar: { bg: '#e63946', skin: '#e0ac69', hair: 'mohawk', hairColor: '#1d3557', mouth: 'grin', eyes: 'angry', accent: '#ffb703' },
    book: ['e4', 'Nf3', 'Bc4', 'Ng5'],
    comments: {
      hello: ['Angreb er det bedste forsvar!', 'Din konge skal passe på i dag.'],
      playerGood: ['Okay, okay – du kan også angribe.'],
      playerBlunder: ['Tak! Nu går jeg til angreb!'],
      check: ['Skak?! Jeg slår igen!'],
      win: ['Angrebet lykkedes!'],
      lose: ['Du stoppede mit angreb. Respekt!'],
      draw: ['Remis? Der var ellers angreb nok.'],
    },
  },
  {
    id: 'grejs-gambit', name: 'GrejsGambit', category: 'casual', rating: 1000, style: 'gambit',
    bio: 'Ofrer gerne en bonde eller to for hurtig udvikling og initiativ. Kongegambit er hans livret.',
    avatar: { bg: '#f8961e', skin: '#c68642', hair: 'curly', hairColor: '#2b2d42', mouth: 'smile', eyes: 'wink', accent: '#43aa8b' },
    book: ['e4', 'f4', 'Nf3', 'Bc4', 'd4', 'c3'],
    comments: {
      hello: ['En bonde? Tag den bare – jeg får udvikling for den.', 'Lad os spille åbent og vildt!'],
      playerGood: ['Du tog imod udfordringen. Flot!'],
      playerBlunder: ['Initiativet er mit!'],
      check: ['Skak! Men initiativet er stadig mit.'],
      win: ['Gambitten virkede!'],
      lose: ['Gambitten holdt ikke i dag. Godt forsvaret!'],
      draw: ['Remis – en god kamp.'],
    },
  },
  {
    id: 'grejs-forsvarer', name: 'GrejsForsvarer', category: 'casual', rating: 1150, style: 'defensive',
    bio: 'Beskytter kongen, bytter gerne brikker og tager ingen unødige chancer. Svær at slå i et langt parti.',
    avatar: { bg: '#4d908e', skin: '#ffdbac', hair: 'helmet', hairColor: '#adb5bd', mouth: 'flat', eyes: 'round', accent: '#f9c74f' },
    book: ['d4', 'Nf3', 'e3', 'Be2', 'O-O'],
    comments: {
      hello: ['Først sikkerhed, så resten.', 'Min konge er godt beskyttet. Prøv bare.'],
      playerGood: ['Et godt træk – men jeg holder stand.'],
      playerBlunder: ['Den tager jeg roligt imod.'],
      check: ['Skak. Jeg har set det komme.'],
      win: ['Tålmodigt forsvar betaler sig.'],
      lose: ['Du brød igennem. Flot!'],
      draw: ['Remis – fæstningen holdt.'],
    },
  },
  {
    id: 'grejs-taalmodig', name: 'GrejsTålmodig', category: 'intermediate', rating: 1350, style: 'positional',
    bio: 'Spiller roligt, forbedrer sine brikker ét træk ad gangen og venter på, at du laver en fejl.',
    avatar: { bg: '#577590', skin: '#f1c27d', hair: 'bun', hairColor: '#e9c46a', mouth: 'smile', eyes: 'calm', accent: '#90be6d' },
    book: ['d4', 'c4', 'Nc3', 'Nf3', 'e3'],
    comments: {
      hello: ['Lad os tage den med ro.', 'Skak er en maraton, ikke en sprint.'],
      playerGood: ['Elegant. Det kan jeg lide.'],
      playerBlunder: ['Tålmodighed bliver belønnet.'],
      check: ['Hm, skak. Ingen panik.'],
      win: ['Lidt efter lidt. Tak for et godt parti.'],
      lose: ['Du var mere tålmodig end mig i dag.'],
      draw: ['Et balanceret parti. Remis er fortjent.'],
    },
  },
  {
    id: 'grejs-taktiker', name: 'GrejsTaktiker', category: 'intermediate', rating: 1550, style: 'tactical',
    bio: 'Ser gafler, bindinger og spyd overalt. Holder du ikke øje med dine brikker, bliver de væk.',
    avatar: { bg: '#3a0ca3', skin: '#e0ac69', hair: 'short', hairColor: '#111', mouth: 'grin', eyes: 'glasses', accent: '#4cc9f0' },
    book: ['e4', 'Nf3', 'd4', 'Nxd4'],
    comments: {
      hello: ['Hold godt øje med dine brikker.', 'Klar til lidt taktik?'],
      playerGood: ['Pæn kombination!'],
      playerBlunder: ['Gaffel? Binding? Jeg ser noget…'],
      check: ['Skak – også taktik.'],
      win: ['Taktik vinder partier.'],
      lose: ['Du var skarpere end mig. Flot!'],
      draw: ['Remis efter et skarpt parti.'],
    },
  },
  {
    id: 'grejs-strateg', name: 'GrejsStrateg', category: 'strong', rating: 1750, style: 'solid',
    bio: 'Tænker i bondestrukturer og svage felter. Laver sjældent fejl og udnytter dine.',
    avatar: { bg: '#264653', skin: '#ffdbac', hair: 'side', hairColor: '#8d5524', mouth: 'flat', eyes: 'glasses', accent: '#e9c46a' },
    book: ['d4', 'Nf3', 'c4', 'g3', 'Bg2'],
    comments: {
      hello: ['Struktur først, taktik bagefter.', 'Lad os se, hvem der har den bedste plan.'],
      playerGood: ['Et strategisk stærkt træk.'],
      playerBlunder: ['Den svækkelse noterer jeg mig.'],
      check: ['Skak ændrer ikke på strukturen.'],
      win: ['Planen holdt hele vejen.'],
      lose: ['Godt spillet – du havde den bedste plan.'],
      draw: ['Remis. Strukturen var symmetrisk.'],
    },
  },
  {
    id: 'grejs-lynet', name: 'GrejsLynet', category: 'strong', rating: 1950, style: 'aggressive',
    bio: 'Hurtig, skarp og farlig. Spiller angrebsskak på et højt niveau.',
    avatar: { bg: '#ffbe0b', skin: '#c68642', hair: 'spiky', hairColor: '#fb5607', mouth: 'grin', eyes: 'angry', accent: '#3a86ff' },
    book: ['e4', 'Nf3', 'd4'],
    comments: {
      hello: ['Lad os komme i gang – hurtigt!', 'Jeg slår ned som et lyn.'],
      playerGood: ['Hurtigt og godt. Respekt.'],
      playerBlunder: ['Zap!'],
      check: ['Skak! Det går stærkt nu.'],
      win: ['Lynhurtig sejr!'],
      lose: ['Du var hurtigere end lynet i dag.'],
      draw: ['Remis i højt tempo.'],
    },
  },
  {
    id: 'grejs-professor', name: 'GrejsProfessor', category: 'expert', rating: 2150, style: 'positional',
    bio: 'Har læst alle skakbøgerne – to gange. Spiller præcist og forklarer gerne bagefter.',
    avatar: { bg: '#6d597a', skin: '#f1c27d', hair: 'bald', hairColor: '#ccc', mouth: 'flat', eyes: 'glasses', beard: true, accent: '#b56576' },
    book: ['d4', 'c4', 'Nc3', 'e3'],
    comments: {
      hello: ['Lad os få et lærerigt parti.', 'Husk: den, der laver den næstsidste fejl, vinder.'],
      playerGood: ['Det træk står i lærebøgerne. Fremragende.'],
      playerBlunder: ['En klassisk fejl. Den skal vi lære af.'],
      check: ['Skak. Interessant.'],
      win: ['Et lærerigt parti. Kig gerne på det i analysen.'],
      lose: ['Imponerende. Du har lært meget.'],
      draw: ['Et korrekt spillet parti ender ofte remis.'],
    },
  },
  {
    id: 'grejs-jernhaand', name: 'GrejsJernhånd', category: 'expert', rating: 2350, style: 'solid',
    bio: 'Kold, præcis og ubarmhjertig i slutspillet. Giver aldrig noget gratis.',
    avatar: { bg: '#495057', skin: '#adb5bd', hair: 'helmet', hairColor: '#212529', mouth: 'flat', eyes: 'robot', accent: '#e63946' },
    book: ['d4', 'Nf3', 'c4'],
    comments: {
      hello: ['Ingen fejl. Ingen nåde.'],
      playerGood: ['Præcist.'],
      playerBlunder: ['Fejl registreret.'],
      check: ['Skak. Beregnet.'],
      win: ['Som forventet.'],
      lose: ['Uventet. Godt spillet.'],
      draw: ['Remis. Balancen holdt.'],
    },
  },
  {
    id: 'grejs-mester', name: 'GrejsMester', category: 'master', rating: 2600, style: 'solid',
    bio: 'En meget stærk modstander, der spiller tæt på motorens fulde styrke. Kan du slå GrejsMester?',
    avatar: { bg: '#1b1b1e', skin: '#e0ac69', hair: 'crown', hairColor: '#ffd166', mouth: 'smile', eyes: 'calm', accent: '#ffd166' },
    book: ['e4', 'd4', 'c4', 'Nf3'],
    comments: {
      hello: ['Velkommen. Vis mig, hvad du kan.'],
      playerGood: ['Et mesterligt træk!'],
      playerBlunder: ['Det kan desværre ikke betale sig.'],
      check: ['Skak. Jeg har det under kontrol.'],
      win: ['Godt kæmpet. Prøv igen!'],
      lose: ['Utroligt! Du slog GrejsMester!'],
      draw: ['Remis mod mig er en flot præstation.'],
    },
  },
  {
    id: 'grejs-maskinen', name: 'GrejsMaskinen', category: 'master', rating: 3000, style: 'engine',
    bio: 'Ingen personlighed, ingen nåde – bare motoren for fuld kraft. Kun for de modigste.',
    avatar: { bg: '#0b090a', skin: '#6c757d', hair: 'antenna', hairColor: '#e5383b', mouth: 'flat', eyes: 'robot', accent: '#e5383b' },
    comments: {
      hello: ['INITIALISERER. SPIL.'],
      playerGood: ['UVENTET TRÆK REGISTRERET.'],
      playerBlunder: ['FEJL. UDNYTTER.'],
      check: ['SKAK MODTAGET. BEREGNER.'],
      win: ['PARTI AFSLUTTET. RESULTAT: SEJR.'],
      lose: ['FEJL I SYSTEMET?! TILLYKKE.'],
      draw: ['REMIS. LIGEVÆGT.'],
    },
  },
  {
    id: 'grejs-coach', name: 'GrejsCoach', category: 'adaptive', rating: null, adaptive: 'coach', style: 'solid',
    bio: 'Spiller lidt over dit eget niveau og fortæller dig, når et træk var godt – eller hvad du skulle have set.',
    avatar: { bg: '#2a9d8f', skin: '#f1c27d', hair: 'cap', hairColor: '#e76f51', mouth: 'smile', eyes: 'round', accent: '#e9c46a' },
    coach: true,
    comments: {
      hello: ['Hej! Jeg spiller på dit niveau og giver dig tips undervejs.'],
      playerGood: ['Rigtig godt træk!', 'Præcis – det var det bedste.'],
      playerBlunder: ['Hov – det træk giver mig en chance. Kan du se hvad?'],
      check: ['Godt set med skakken!'],
      win: ['Godt kæmpet! Gennemgå partiet, så finder vi dine vendepunkter.'],
      lose: ['Flot sejr! Jeg skruer lidt op til næste gang.'],
      draw: ['Remis – fint parti!'],
    },
  },
  {
    id: 'grejs-kamaeleon', name: 'GrejsKamæleon', category: 'adaptive', rating: null, adaptive: 'adaptive', style: 'tactical',
    bio: 'Skifter farve efter dit niveau: vinder du, bliver den stærkere – taber du, bliver den mildere.',
    avatar: { bg: '#80b918', skin: '#aacc00', hair: 'none', mouth: 'smile', eyes: 'big', accent: '#ff7b00' },
    comments: {
      hello: ['Jeg tilpasser mig dig. Lad os se, hvor vi lander.'],
      playerGood: ['Godt! Det husker jeg.'],
      playerBlunder: ['Den tager jeg.'],
      check: ['Skak? Jeg skifter farve af forskrækkelse.'],
      win: ['Jeg bliver lidt mildere næste gang.'],
      lose: ['Tillykke! Næste gang bliver jeg stærkere.'],
      draw: ['Lige stærke – præcis som det skal være.'],
    },
  },
];

export const styleOf = (bot) => STYLES[bot.style] || STYLES.solid;
export const botById = (id) => BOTS.find((b) => b.id === id) || null;

/** Den aktuelle styrke for en bot (adaptive botter følger spillerens lokale rating). */
export function botRating(bot, { playerRating = 800, adaptiveRating = null } = {}) {
  if (bot.adaptive === 'coach') return Math.max(150, Math.min(2400, Math.round(playerRating + 75)));
  if (bot.adaptive === 'adaptive') return Math.max(150, Math.min(2800, Math.round(adaptiveRating ?? playerRating)));
  return bot.rating;
}

/**
 * Søgeparametre ud fra styrke. Lineær interpolation mellem ankerpunkter.
 * depth/movetime: motorens søgning · multipv: antal kandidater · tolerance: hvor langt
 * under det bedste træk (cp) der må vælges · random: chance for et helt tilfældigt træk ·
 * blunder: chance for bevidst at vælge et dårligere træk · temp: "temperatur" i valget.
 */
const ANCHORS = [
  { r: 100, depth: 1, movetime: 80, multipv: 14, tolerance: 600, random: 0.5, blunder: 0.25, temp: 200 },
  { r: 400, depth: 1, movetime: 100, multipv: 12, tolerance: 350, random: 0.28, blunder: 0.18, temp: 120 },
  { r: 800, depth: 2, movetime: 150, multipv: 8, tolerance: 200, random: 0.08, blunder: 0.12, temp: 70 },
  { r: 1200, depth: 4, movetime: 250, multipv: 6, tolerance: 110, random: 0.02, blunder: 0.06, temp: 40 },
  { r: 1600, depth: 7, movetime: 450, multipv: 4, tolerance: 55, random: 0, blunder: 0.025, temp: 22 },
  { r: 2000, depth: 10, movetime: 700, multipv: 3, tolerance: 28, random: 0, blunder: 0.008, temp: 10 },
  { r: 2400, depth: 14, movetime: 1100, multipv: 2, tolerance: 12, random: 0, blunder: 0, temp: 5 },
  { r: 3000, depth: 22, movetime: 2000, multipv: 1, tolerance: 0, random: 0, blunder: 0, temp: 1 },
];

export function paramsForRating(rating) {
  const r = Math.max(ANCHORS[0].r, Math.min(ANCHORS.at(-1).r, rating));
  let i = 0;
  while (i < ANCHORS.length - 2 && ANCHORS[i + 1].r < r) i++;
  const a = ANCHORS[i];
  const b = ANCHORS[i + 1];
  const t = (r - a.r) / (b.r - a.r);
  const lerp = (k) => a[k] + (b[k] - a[k]) * t;
  return {
    depth: Math.round(lerp('depth')),
    movetime: Math.round(lerp('movetime')),
    multipv: Math.round(lerp('multipv')),
    tolerance: lerp('tolerance'),
    random: lerp('random'),
    blunder: lerp('blunder'),
    temp: Math.max(1, lerp('temp')),
  };
}
