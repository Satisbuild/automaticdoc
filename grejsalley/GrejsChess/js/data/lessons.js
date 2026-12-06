// Lektioner skrevet til GrejsChess. Alle stillinger og træk valideres i tests/data-tests.js.
//
// Trintyper:
//   text   { text, fen?, arrows?: ['e2e4'], marks?: { e4: 'green' } }
//   move   { fen, text, goal, success, wrong?: { uci: forklaring }, wrongText?, pre?: uci }
//          goal: { moves: [uci] } | { mate: true } | { check: true } | { capture: true } |
//                { castle: true } | { promo: 'q' } | { any: true } | { defend: true }
//   clicks { fen, text, targets: ['e4'] }                  – klik på felter
//   collect{ fen, text, stars: ['e5', ...], limit }        – saml stjerner med én brik
//   seq    { fen, text, line: [uci, uci, uci], success }   – fast trækfølge (modstanderens træk spilles automatisk)
//   mate   { fen, text, n }                                 – sæt mat i n træk (alle forsvar tæller)
//   line   { opening: moves (SAN), side, text }            – spil åbningens træk for din side
//   play   { endgame: id, text }                            – spil en slutspilsstilling mod motoren
//   puzzle { theme, count, text }                           – løs opgaver fra opgavesamlingen
//   quiz   { q, options: [], answer: index, explain }
// FEN uden konger er tilladt i lektioner (bruges til at vise én brik ad gangen).

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const LEVELS = [
  { id: 1, name: 'Helt ny til skak', desc: 'Brikkerne, brættet og reglerne.' },
  { id: 2, name: 'Begynder', desc: 'Gode vaner og de første taktiske tricks.' },
  { id: 3, name: 'Let øvet', desc: 'Skjulte våben, mat i flere træk og simple slutspil.' },
  { id: 4, name: 'Øvet', desc: 'Strategi og et åbningsrepertoire.' },
  { id: 5, name: 'Avanceret', desc: 'Tårnslutspil og klassiske teoretiske stillinger.' },
];

export const COURSES = [
  { id: 'basics', level: 1, topic: 'Regler', title: 'Lær at spille skak', desc: 'Alt hvad du skal vide for at spille dit første parti.' },
  { id: 'principles', level: 2, topic: 'Strategi', title: 'Gode vaner i åbningen', desc: 'Centrum, udvikling og kongesikkerhed.' },
  { id: 'tactics1', level: 2, topic: 'Taktik', title: 'Taktik 1: Dobbeltangreb og bindinger', desc: 'Gaffel, dobbeltangreb, binding og spyd.' },
  { id: 'tactics2', level: 3, topic: 'Taktik', title: 'Taktik 2: Skjulte våben', desc: 'Aftrækkerangreb, afledning, mellemskak og mattrusler.' },
  { id: 'endgame1', level: 3, topic: 'Slutspil', title: 'Slutspil 1: Det grundlæggende', desc: 'Opposition, bondeslutspil og de vigtigste mat.' },
  { id: 'strategy', level: 4, topic: 'Strategi', title: 'Strategi', desc: 'Linjer, svage felter, bondestruktur, aktivitet og afbytninger.' },
  { id: 'openings', level: 4, topic: 'Åbninger', title: 'Åbningsrepertoire', desc: 'Otte populære åbninger og ideerne bag dem.' },
  { id: 'endgame2', level: 5, topic: 'Slutspil', title: 'Slutspil 2: Tårnslutspil', desc: 'Principper, Lucena og Philidor.' },
];

const L = (id, course, title, minutes, steps) => ({ id, course, title, minutes, steps });

export const LESSONS = [
  // ------------------------------------------------------------------ Lær at spille skak
  L('b01', 'basics', 'Hvad er skak?', 3, [
    { t: 'text', fen: START, text: 'Skak spilles af to spillere: hvid og sort. Hver spiller har 16 brikker – 1 konge, 1 dronning, 2 tårne, 2 løbere, 2 springere og 8 bønder. Hvid trækker altid først, og så skiftes man.' },
    { t: 'text', fen: 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', arrows: ['h4e1'], text: 'Målet er at sætte modstanderens konge skakmat: kongen er angrebet og kan ikke undslippe. Her har sort sat hvid mat på kun to træk!' },
    { t: 'move', fen: START, text: 'Nu er det din tur. Flyt bonden fra e2 til e4 – et af de mest populære første træk.', goal: { moves: ['e2e4'] }, wrongText: 'Prøv bonden foran kongen: fra e2 til e4.', success: 'Flot! Bonden står nu midt på brættet, hvor den kontrollerer vigtige felter.' },
    { t: 'quiz', q: 'Hvem trækker først i et skakparti?', options: ['Sort', 'Hvid', 'Den yngste spiller'], answer: 1, explain: 'Hvid trækker altid først.' },
    { t: 'quiz', q: 'Hvor mange brikker har hver spiller fra start?', options: ['8', '16', '32'], answer: 1, explain: 'Hver spiller har 16 brikker – i alt 32 på brættet.' },
  ]),
  L('b02', 'basics', 'Skakbrættet og felternes navne', 4, [
    { t: 'text', fen: '8/8/8/8/8/8/8/8 w - - 0 1', marks: { e4: 'yellow' }, text: 'Brættet har 64 felter. De lodrette linjer hedder a–h, og de vandrette rækker hedder 1–8. Hvert felt får sit navn fra linje og række – det markerede felt er e4.' },
    { t: 'text', fen: START, marks: { h1: 'yellow' }, text: 'Husk: Brættet skal vende, så hver spiller har et lyst felt i nederste højre hjørne ("lys til højre"). Hvid starter på række 1 og 2, sort på række 7 og 8.' },
    { t: 'clicks', fen: '8/8/8/8/8/8/8/8 w - - 0 1', text: 'Klik på feltet e4.', targets: ['e4'] },
    { t: 'clicks', fen: '8/8/8/8/8/8/8/8 w - - 0 1', text: 'Klik på feltet a8.', targets: ['a8'] },
    { t: 'clicks', fen: '8/8/8/8/8/8/8/8 w - - 0 1', text: 'Klik på feltet d5.', targets: ['d5'] },
    { t: 'clicks', fen: '8/8/8/8/8/8/8/8 w - - 0 1', text: 'Klik på feltet g2.', targets: ['g2'] },
    { t: 'quiz', q: 'Hvilken farve har feltet h1?', options: ['Lyst', 'Mørkt'], answer: 0, explain: '"Lys til højre": h1 er altid et lyst felt.' },
  ]),
  L('b03', 'basics', 'Kongen', 4, [
    { t: 'text', fen: '8/8/8/8/3K4/8/8/8 w - - 0 1', marks: { c3: 'green', c4: 'green', c5: 'green', d3: 'green', d5: 'green', e3: 'green', e4: 'green', e5: 'green' }, text: 'Kongen er den vigtigste brik. Den går ét felt ad gangen – lige eller skråt i alle retninger.' },
    { t: 'collect', fen: '8/8/8/8/3K4/8/8/8 w - - 0 1', stars: ['e5', 'f6', 'g6'], limit: 6, text: 'Gå med kongen hen og saml alle stjernerne.' },
    { t: 'text', fen: '8/8/8/8/8/8/r7/4K3 w - - 0 1', marks: { d2: 'red', e2: 'red', f2: 'red' }, text: 'Kongen må aldrig gå hen på et felt, hvor den kan blive slået. Det sorte tårn angriber hele 2. række.' },
    { t: 'move', fen: '8/8/8/8/8/8/r7/4K3 w - - 0 1', text: 'Flyt kongen et sikkert sted hen.', goal: { any: true }, success: 'Rigtigt! Kongen kan kun gå til d1 eller f1 – felterne på 2. række er angrebet af tårnet.' },
    { t: 'quiz', q: 'Hvor langt kan kongen gå i ét træk?', options: ['Ét felt', 'To felter', 'Så langt den vil'], answer: 0, explain: 'Kongen går kun ét felt ad gangen (undtagen ved rokade).' },
  ]),
  L('b04', 'basics', 'Dronningen', 4, [
    { t: 'text', fen: '8/8/8/8/3Q4/8/8/8 w - - 0 1', arrows: ['d4d8', 'd4h8', 'd4h4', 'd4g1', 'd4d1', 'd4a1', 'd4a4', 'd4a7'], text: 'Dronningen er den stærkeste brik. Den går så langt den vil – lige og skråt – men kan ikke springe over andre brikker.' },
    { t: 'collect', fen: '8/8/8/8/3Q4/8/8/8 w - - 0 1', stars: ['d8', 'h8', 'a1'], limit: 5, text: 'Saml stjernerne med dronningen. Det kan gøres på tre træk!' },
    { t: 'move', fen: '8/8/1p6/8/3Q4/8/5n2/8 w - - 0 1', text: 'Slå den sorte springer.', goal: { moves: ['d4f2'] }, wrong: { d4b6: 'Det var bonden. Springeren er mere værd – den står på f2.' }, wrongText: 'Find springeren på f2 – dronningen kan nå den skråt.', success: 'Godt! Dronningen gik skråt ned til f2 og slog springeren.' },
    { t: 'quiz', q: 'Hvilken brik er mest værd (kongen fraregnet)?', options: ['Tårnet', 'Dronningen', 'Springeren'], answer: 1, explain: 'Dronningen er ca. 9 bønder værd, tårnet ca. 5 og springeren ca. 3.' },
  ]),
  L('b05', 'basics', 'Tårnet', 4, [
    { t: 'text', fen: '8/8/8/8/8/8/8/R7 w - - 0 1', arrows: ['a1a8', 'a1h1'], text: 'Tårnet går lige frem, tilbage og til siden – så langt det vil. Det går ikke skråt.' },
    { t: 'collect', fen: '8/8/8/8/8/8/8/R7 w - - 0 1', stars: ['a8', 'h8', 'h1'], limit: 5, text: 'Kør tårnet rundt og saml stjernerne.' },
    { t: 'move', fen: 'p7/8/8/R1P4p/8/8/8/8 w - - 0 1', text: 'Tårnet kan ikke springe over brikker. Slå en sort bonde.', goal: { moves: ['a5a8'] }, wrongText: 'Din egen bonde på c5 står i vejen mod h5. Prøv opad.', success: 'Rigtigt! Bonden på h5 kunne tårnet ikke nå, fordi din egen bonde på c5 spærrer.' },
    { t: 'quiz', q: 'Hvad er et tårn cirka værd?', options: ['3 bønder', '5 bønder', '9 bønder'], answer: 1, explain: 'Et tårn er ca. 5 bønder værd.' },
  ]),
  L('b06', 'basics', 'Løberen', 4, [
    { t: 'text', fen: '8/8/8/8/3B4/8/8/8 w - - 0 1', arrows: ['d4h8', 'd4a7', 'd4a1', 'd4g1'], text: 'Løberen går skråt – så langt den vil. En løber bliver altid på sin egen farve: denne løber står på mørke felter og kommer aldrig på et lyst felt.' },
    { t: 'collect', fen: '8/8/8/8/3B4/8/8/8 w - - 0 1', stars: ['g7', 'b6', 'a7'], limit: 5, text: 'Saml stjernerne med løberen. Læg mærke til, at de alle står på mørke felter.' },
    { t: 'move', fen: '8/8/6r1/8/4B3/8/8/8 w - - 0 1', text: 'Slå tårnet med løberen.', goal: { moves: ['e4g6'] }, wrongText: 'Tårnet står på g6 – skråt op til højre fra løberen.', success: 'Flot! En løber (3) for et tårn (5) er en god handel.' },
    { t: 'quiz', q: 'Kan en løber på et lyst felt nogensinde komme over på et mørkt felt?', options: ['Ja', 'Nej'], answer: 1, explain: 'Løberen går kun skråt og bliver derfor altid på samme farve.' },
  ]),
  L('b07', 'basics', 'Springeren', 5, [
    { t: 'text', fen: '8/8/8/8/3N4/8/8/8 w - - 0 1', marks: { b3: 'green', b5: 'green', c2: 'green', c6: 'green', e2: 'green', e6: 'green', f3: 'green', f5: 'green' }, text: 'Springeren går i et "L": to felter i én retning og ét felt til siden. Den er den eneste brik, der kan springe over andre brikker.' },
    { t: 'move', fen: START, text: 'Flyt springeren fra g1 til f3.', goal: { moves: ['g1f3'] }, wrong: { g1h3: 'Springeren på h3 står på kanten og kontrollerer færre felter. Prøv f3.', b1c3: 'Godt træk – men opgaven var springeren på g1.', b1a3: 'Det var den anden springer, og a3 er et kantfelt.' }, success: 'Godt! Springeren sprang over bønderne og står nu fint mod centrum.' },
    { t: 'collect', fen: '8/8/8/8/8/8/8/1N6 w - - 0 1', stars: ['c3', 'd5', 'f6'], limit: 6, text: 'Hop rundt og saml stjernerne.' },
    { t: 'quiz', q: 'Hvilken brik kan springe over andre brikker?', options: ['Løberen', 'Springeren', 'Dronningen'], answer: 1, explain: 'Kun springeren kan springe over brikker.' },
  ]),
  L('b08', 'basics', 'Bonden', 5, [
    { t: 'text', fen: '8/8/8/8/8/8/4P3/8 w - - 0 1', arrows: ['e2e4'], text: 'Bonden går ét felt lige frem. Fra sit startfelt må den gå to felter. Bønder går aldrig baglæns.' },
    { t: 'move', fen: '8/8/8/8/8/8/4P3/8 w - - 0 1', text: 'Flyt bonden to felter frem.', goal: { moves: ['e2e4'] }, wrong: { e2e3: 'Det er lovligt, men prøv at bruge muligheden for at gå to felter fra startfeltet.' }, success: 'Rigtigt – fra startfeltet må bonden gå to felter.' },
    { t: 'move', fen: '8/8/8/3n1p2/4P3/8/8/8 w - - 0 1', text: 'Bonden slår skråt fremad. Slå den mest værdifulde brik.', goal: { moves: ['e4d5'] }, wrong: { e4f5: 'Du slog en bonde – men springeren på d5 er mere værd.', e4e5: 'Bonden går lige frem, men slår skråt. Prøv at slå.' }, success: 'Flot! Springeren (3) er mere værd end bonden (1).' },
    { t: 'quiz', q: 'Hvordan slår en bonde?', options: ['Lige frem', 'Skråt fremad', 'Baglæns'], answer: 1, explain: 'Bonden går lige frem, men slår ét felt skråt fremad.' },
  ]),
  L('b09', 'basics', 'At slå modstanderens brikker', 5, [
    { t: 'text', fen: START, text: 'Man slår en brik ved at flytte sin egen brik hen på dens felt. Brikkernes cirka-værdi: bonde 1, springer 3, løber 3, tårn 5, dronning 9. Kongen kan ikke slås – den sættes mat.' },
    { t: 'move', fen: '8/3q4/8/8/8/8/8/n2R4 w - - 0 1', text: 'Slå den brik, der er mest værd.', goal: { moves: ['d1d7'] }, wrong: { d1a1: 'Springeren er 3 værd – dronningen er 9!' }, success: 'Rigtigt! Dronningen er den mest værdifulde brik.' },
    { t: 'move', fen: '8/8/4p3/3n3b/8/8/8/3Q4 w - - 0 1', text: 'Pas på: Slå den brik, der IKKE er beskyttet.', goal: { moves: ['d1h5'] }, wrong: { d1d5: 'Springeren er beskyttet af bonden på e6 – så ville du miste dronningen.' }, wrongText: 'Kig efter en brik, som ingen sort brik forsvarer.', success: 'Godt set! Løberen var ubeskyttet, så du vandt den gratis.' },
    { t: 'quiz', q: 'Hvad er mest værd: et tårn eller en løber og en bonde?', options: ['Tårnet', 'Løber og bonde'], answer: 0, explain: 'Tårnet er ca. 5 værd, løber og bonde tilsammen ca. 4.' },
  ]),
  L('b10', 'basics', 'Skak og skakmat', 6, [
    { t: 'text', fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', text: 'Når kongen er angrebet, står den i "skak". Den, der står i skak, skal straks redde kongen: flytte den, sætte en brik imellem eller slå den angribende brik.' },
    { t: 'move', fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', text: 'Giv skak med tårnet.', goal: { check: true }, success: 'Skak! Den sorte konge er angrebet og skal flytte.' },
    { t: 'text', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', text: 'Skakmat betyder, at kongen står i skak og ikke kan reddes. Så er partiet slut. Se på den sorte konge: dens egne bønder spærrer vejen.' },
    { t: 'move', fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', text: 'Sæt mat i ét træk!', goal: { mate: true }, wrongText: 'Det er ikke mat. Kig på den bageste række.', success: 'Skakmat! Det kaldes "baglinjemat".' },
    { t: 'move', fen: '7k/8/6K1/8/8/8/8/1Q6 w - - 0 1', text: 'Sæt mat med dronningen.', goal: { mate: true }, wrongText: 'Ikke helt. Hvilke felter kan den sorte konge flygte til?', success: 'Mat! Din konge dækker felterne g7 og h7, og dronningen klarer resten.' },
    { t: 'quiz', q: 'Hvad betyder skakmat?', options: ['Kongen er angrebet og kan ikke reddes', 'Kongen er angrebet', 'Dronningen er slået'], answer: 0, explain: 'Mat = skak, som ikke kan pareres. Så har man vundet.' },
  ]),
  L('b11', 'basics', 'Pat og remis', 5, [
    { t: 'text', fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', text: 'Pat: Sort er i trækket, står IKKE i skak, men har ingen lovlige træk. Så ender partiet uafgjort (remis) – selv om hvid har en dronning ekstra!' },
    { t: 'move', fen: '7k/8/6K1/5Q2/8/8/8/8 w - - 0 1', text: 'Undgå pat – sæt mat i stedet.', goal: { mate: true }, wrong: { f5f7: 'Det er pat! Sort har intet lovligt træk og står ikke i skak – så er det remis.' }, wrongText: 'Ikke mat endnu. Find et træk, der giver skak og tager alle flugtfelter.', success: 'Flot! Mat i stedet for pat.' },
    { t: 'text', fen: '8/8/4k3/8/8/4K3/8/8 w - - 0 1', text: 'Andre måder at få remis på: for lidt materiale (fx konge mod konge), samme stilling tre gange, 50 træk uden slag eller bondetræk – eller hvis begge spillere bliver enige.' },
    { t: 'quiz', q: 'Sort har ingen lovlige træk og står ikke i skak. Hvad sker der?', options: ['Hvid vinder', 'Remis (pat)', 'Sort springer over sit træk'], answer: 1, explain: 'Det kaldes pat, og det er remis.' },
  ]),
  L('b12', 'basics', 'Rokade', 5, [
    { t: 'text', fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', text: 'Rokade er et særligt træk med konge og tårn: kongen går to felter mod tårnet, og tårnet hopper over på den anden side af kongen. Det bringer kongen i sikkerhed og tårnet i spil.' },
    { t: 'move', fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', text: 'Rokér kort: flyt kongen to felter mod højre (til g1).', goal: { moves: ['e1g1'] }, wrong: { e1c1: 'Det var lang rokade. Prøv mod højre.' }, success: 'Kort rokade! Tårnet sprang til f1.' },
    { t: 'move', fen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', text: 'Rokér nu langt: kongen to felter mod venstre (til c1).', goal: { moves: ['e1c1'] }, wrong: { e1g1: 'Det var kort rokade. Prøv mod venstre.' }, success: 'Lang rokade! Tårnet står nu på d1.' },
    { t: 'text', fen: 'r3k2r/pppppppp/8/8/2b5/8/PPPP1PPP/R3K2R w KQkq - 0 1', marks: { f1: 'red' }, text: 'Man må ikke rokere, hvis kongen står i skak, skal gå over et angrebet felt eller ender i skak. Her angriber løberen f1 – så kort rokade er forbudt.' },
    { t: 'move', fen: 'r3k2r/pppppppp/8/8/2b5/8/PPPP1PPP/R3K2R w KQkq - 0 1', text: 'Rokér til den side, hvor det er tilladt.', goal: { moves: ['e1c1'] }, success: 'Rigtigt! Lang rokade er tilladt, fordi c1 og d1 ikke er angrebet.' },
    { t: 'quiz', q: 'Må man rokere, når man står i skak?', options: ['Ja', 'Nej'], answer: 1, explain: 'Nej – først skal man ud af skakken.' },
  ]),
  L('b13', 'basics', 'En passant', 4, [
    { t: 'text', fen: '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', text: 'En passant ("i forbifarten"): Hvis en bonde går to felter frem og lander lige ved siden af din bonde, må du slå den, som om den kun var gået ét felt. Det skal ske i det samme træk – ellers er chancen væk.' },
    { t: 'move', fen: '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', pre: 'd7d5', text: 'Sort gik d7-d5 forbi din bonde. Slå en passant!', goal: { moves: ['e5d6'] }, wrongText: 'Slå skråt til d6 – bag den sorte bonde.', success: 'En passant! Din bonde landede på d6, og den sorte bonde forsvandt.' },
    { t: 'quiz', q: 'Hvornår må man slå en passant?', options: ['Når som helst', 'Kun i trækket lige efter modstanderens dobbelttræk'], answer: 1, explain: 'Muligheden gælder kun i det træk, der kommer lige efter.' },
  ]),
  L('b14', 'basics', 'Bondeforvandling', 5, [
    { t: 'text', fen: '8/4P3/8/8/8/k7/8/K7 w - - 0 1', text: 'Når en bonde når den sidste række, forvandles den til en dronning, et tårn, en løber eller en springer. Næsten altid vælger man en dronning.' },
    { t: 'move', fen: '8/4P3/8/8/8/k7/8/K7 w - - 0 1', text: 'Før bonden frem og forvandl den til en dronning.', goal: { promo: 'q' }, wrongText: 'Vælg dronningen, når du forvandler.', success: 'Ny dronning! Nu har hvid en kæmpe fordel.' },
    { t: 'move', fen: '8/2P1k3/1q6/8/8/8/8/7K w - - 0 1', text: 'Nogle gange er en springer bedst ("underforvandling"). Forvandl, så du giver skak og angriber dronningen samtidig!', goal: { moves: ['c7c8n'] }, wrong: { c7c8q: 'En dronning er normalt bedst – men en springer på c8 giver skak OG angriber dronningen på b6.' }, wrongText: 'Prøv at forvandle til en springer.', success: 'Gaffel! Efter kongen flytter, slår du dronningen.' },
    { t: 'quiz', q: 'Hvad kan en bonde blive til?', options: ['Kun en dronning', 'Dronning, tårn, løber eller springer', 'Hvilken som helst brik, også en konge'], answer: 1, explain: 'Alt undtagen en konge (og en bonde).' },
  ]),
  L('b15', 'basics', 'Grundlæggende spilstrategi', 6, [
    { t: 'text', fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', text: 'Tre gode råd i åbningen: 1) Tag kontrol over centrum (felterne e4, d4, e5, d5). 2) Udvikl springere og løbere. 3) Rokér, så kongen står sikkert.' },
    { t: 'move', fen: START, text: 'Tag kontrol over centrum med en bonde.', goal: { moves: ['e2e4', 'd2d4'] }, wrong: { a2a4: 'Kantbønder hjælper ikke i kampen om centrum.', h2h4: 'Kantbønder hjælper ikke i kampen om centrum.' }, wrongText: 'Brug e- eller d-bonden.', success: 'Godt! Bonden kontrollerer nu centrumfelter.' },
    { t: 'move', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', text: 'Udvikl en springer mod centrum.', goal: { moves: ['g1f3', 'b1c3'] }, wrong: { g1h3: 'Springere på kanten er svage. Prøv f3 eller c3.', b1a3: 'Springere på kanten er svage. Prøv f3 eller c3.', d1h5: 'Dronningen tidligt ud kan blive jaget af modstanderens brikker.' }, success: 'Flot udvikling!' },
    { t: 'move', fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', text: 'Få kongen i sikkerhed.', goal: { moves: ['e1g1'] }, wrongText: 'Prøv at rokere.', success: 'Kongen står sikkert, og tårnet er klar til at komme i spil.' },
    { t: 'quiz', q: 'Hvad er en god plan i åbningen?', options: ['Flyt dronningen tidligt ud', 'Kontrollér centrum, udvikl brikkerne og rokér', 'Flyt kantbønderne frem'], answer: 1, explain: 'Centrum, udvikling og kongesikkerhed – så er du godt på vej.' },
  ]),
  L('b16', 'basics', 'Hvordan man vinder et parti', 6, [
    { t: 'text', fen: START, text: 'Man vinder ved at sætte mat, når modstanderen opgiver, eller når modstanderens tid løber ud (hvis man selv har materiale nok til at kunne sætte mat).' },
    { t: 'text', fen: '4k3/8/8/8/8/1n6/8/3QK3 w - - 0 1', text: 'Det vigtigste spørgsmål efter hvert træk: "Hvad truer min modstander – og står nogle af brikkerne ubeskyttet?" Mange partier vindes ved at samle gratis brikker op.' },
    { t: 'move', fen: '4k3/8/8/8/8/1n6/8/3QK3 w - - 0 1', text: 'Vind materiale: slå den ubeskyttede brik.', goal: { moves: ['d1b3'] }, success: 'Gratis springer! Er du foran i materiale, så byt brikker af – så bliver fordelen større.' },
    { t: 'move', fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', text: 'Sort har lige lavet en fejl. Sæt mat!', goal: { mate: true }, wrongText: 'Kig på f7 – det felt forsvares kun af kongen.', success: 'Skakmat! Det kaldes "skolemat". Husk at forsvare f7 (og f2), når du selv spiller.' },
    { t: 'quiz', q: 'Hvad bør du spørge dig selv om efter hvert træk fra modstanderen?', options: ['Hvad truer min modstander?', 'Hvor lang tid har vi brugt?'], answer: 0, explain: 'Find truslen – og led så efter dine egne muligheder.' },
  ]),

  // ------------------------------------------------------------------ Gode vaner i åbningen
  L('p01', 'principles', 'Kontrol over centrum', 5, [
    { t: 'text', fen: 'rnbqkbnr/pppp1ppp/8/4p3/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2', marks: { d4: 'green', e4: 'green', d5: 'yellow', e5: 'yellow' }, text: 'De fire centrumfelter (d4, e4, d5, e5) er de vigtigste på brættet. Brikker i centrum kontrollerer mange felter og kan hurtigt nå begge fløje.' },
    { t: 'move', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', text: 'Som sort: Forsvar din centrumbonde på e5 med en udviklende brik.', goal: { moves: ['b8c6', 'd7d6'] }, wrong: { f7f6: 'f6 forsvarer e5, men svækker kongen og tager springerens bedste felt.', d8f6: 'Dronningen kommer for tidligt ud og tager springerens felt.', d8e7: 'Dronningen forsvarer, men den blokerer løberen. Prøv en springer.' }, success: 'Godt! Springeren på c6 forsvarer e5 og udvikler samtidig.' },
    { t: 'quiz', q: 'Hvorfor er centrum vigtigt?', options: ['Brikker i centrum kontrollerer flere felter', 'Det er reglen, at man skal starte der', 'Kongen skal stå i centrum'], answer: 0, explain: 'En springer i centrum har 8 felter – i et hjørne kun 2.' },
  ]),
  L('p02', 'principles', 'Udvikling af brikker', 5, [
    { t: 'text', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', text: 'Udvikling betyder at få springere og løbere væk fra bagerste række. Flyt så vidt muligt hver brik én gang, før du flytter den igen – og vent med dronningen.' },
    { t: 'move', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', text: 'Udvikl en løber til et aktivt felt.', goal: { moves: ['f1c4', 'f1b5'] }, wrong: { f1e2: 'Lovligt, men løberen er mere aktiv på c4 eller b5.', f1d3: 'Løberen spærrer d-bonden. Prøv c4 eller b5.' }, success: 'Godt! Løberen er udviklet og presser sorts stilling.' },
    { t: 'move', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', text: 'Nu er du sort. Udvikl en brik.', goal: { moves: ['g8f6', 'f8c5', 'f8e7'] }, wrong: { d8h4: 'Dronningen kan blive jaget. Udvikl hellere springere og løbere.', a7a6: 'Et bondetræk på kanten udvikler ikke en brik.', h7h6: 'Et bondetræk på kanten udvikler ikke en brik.' }, success: 'Flot – du udvikler og forbereder rokade.' },
    { t: 'quiz', q: 'Hvilke brikker bør du typisk udvikle først?', options: ['Dronningen og tårnene', 'Springere og løbere', 'Kantbønderne'], answer: 1, explain: 'De lette brikker (springere og løbere) først, så rokade, så tårne.' },
  ]),
  L('p03', 'principles', 'Kongesikkerhed', 5, [
    { t: 'text', fen: 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQ - 1 6', text: 'En konge i midten er sårbar, når linjerne åbnes. Rokér tidligt, og lad bønderne foran kongen stå, hvis du kan.' },
    { t: 'move', fen: 'r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQ - 1 6', text: 'Bring kongen i sikkerhed.', goal: { moves: ['e1g1'] }, success: 'Godt! Nu står begge konger trygt.' },
    { t: 'text', fen: 'rnbqkbnr/ppppp2p/5p2/6p1/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3', text: 'Her har sort svækket sin konge ved at flytte f- og g-bonden. Diagonalen fra h5 til e8 er helt åben…' },
    { t: 'move', fen: 'rnbqkbnr/ppppp2p/5p2/6p1/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3', text: 'Straf svækkelsen: sæt mat!', goal: { mate: true }, success: 'Mat! Lad være med at flytte bønderne foran din egen konge uden grund.' },
    { t: 'quiz', q: 'Hvornår bør du typisk rokere?', options: ['Så tidligt det giver mening – i åbningen', 'Først i slutspillet', 'Aldrig'], answer: 0, explain: 'Tidlig rokade gør kongen sikker og bringer tårnet i spil.' },
  ]),

  // ------------------------------------------------------------------ Taktik 1
  L('t01', 'tactics1', 'Gaffel', 5, [
    { t: 'text', fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', text: 'En gaffel er, når én brik angriber to (eller flere) brikker på én gang. Modstanderen kan kun redde den ene. Springere er især gode til gafler.' },
    { t: 'move', fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1', text: 'Find springergaflen.', goal: { moves: ['b5c7'] }, success: 'Gaffel! Springeren giver skak og angriber tårnet. Næste træk slår du tårnet.' },
    { t: 'move', fen: '4k3/8/2n1b3/8/3PP3/8/8/4K3 w - - 0 1', text: 'Bønder kan også give gaffel. Angrib to brikker på én gang.', goal: { moves: ['d4d5'] }, wrongText: 'Find det bondetræk, der angriber både springeren og løberen.', success: 'Bondegaffel! Bonden er beskyttet af e4, og sort mister en brik.' },
    { t: 'puzzle', theme: 'fork', count: 2, text: 'Løs to opgaver med en gaffel.' },
    { t: 'quiz', q: 'Hvad er en gaffel?', options: ['En brik angriber to eller flere brikker på én gang', 'To brikker angriber den samme brik'], answer: 0, explain: 'Gaflen udnytter, at modstanderen kun kan flytte én brik ad gangen.' },
  ]),
  L('t02', 'tactics1', 'Dobbeltangreb', 4, [
    { t: 'text', fen: 'r3k3/8/8/8/8/8/8/3QK3 w - - 0 1', text: 'Dronningen kan angribe i mange retninger på én gang. En skak, der samtidig angriber en ubeskyttet brik, er et stærkt dobbeltangreb.' },
    { t: 'move', fen: 'r3k3/8/8/8/8/8/8/3QK3 w - - 0 1', text: 'Giv skak og angrib tårnet samtidig.', goal: { moves: ['d1a4'] }, wrongText: 'Find et skak, hvor dronningen også ser tårnet på a8.', success: 'Dobbeltangreb! Efter kongen flytter, slår du tårnet.' },
    { t: 'quiz', q: 'Hvorfor er en skak godt i et dobbeltangreb?', options: ['Modstanderen SKAL reagere på skakken', 'Skak giver ekstra point'], answer: 0, explain: 'Modstanderen har ikke tid til at redde den anden brik.' },
  ]),
  L('t03', 'tactics1', 'Binding', 5, [
    { t: 'text', fen: '4k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1', arrows: ['b5e8'], text: 'En binding: en brik kan ikke (eller bør ikke) flytte, fordi en vigtigere brik står bag den. Her kan springeren ikke flytte – så ville kongen stå i skak.' },
    { t: 'move', fen: '4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1', text: 'Bind springeren til kongen.', goal: { moves: ['f1b5'] }, success: 'Bundet! Springeren må ikke flytte, fordi kongen står bagved.' },
    { t: 'move', fen: '4k3/8/2n5/1B6/3P4/8/8/4K3 w - - 0 1', text: 'Udnyt bindingen: angrib den bundne brik.', goal: { moves: ['d4d5'] }, wrongText: 'Angrib springeren med en brik, der er mindre værd.', success: 'Springeren kan ikke flygte – sort mister den.' },
    { t: 'quiz', q: 'Hvilke brikker kan binde?', options: ['Løber, tårn og dronning', 'Kun springeren', 'Kun bonden'], answer: 0, explain: 'De langtrækkende brikker kan binde.' },
  ]),
  L('t04', 'tactics1', 'Spyd', 4, [
    { t: 'text', fen: '4q3/8/8/4k3/8/8/8/R5K1 w - - 0 1', text: 'Et spyd er en "omvendt binding": den vigtigste brik står forrest og skal flytte – så kan du slå brikken bagved.' },
    { t: 'move', fen: '4q3/8/8/4k3/8/8/8/R5K1 w - - 0 1', text: 'Spid kongen og dronningen!', goal: { moves: ['a1e1'] }, wrongText: 'Giv skak på e-linjen, så kongen og dronningen står på samme linje.', success: 'Spyd! Kongen skal flytte, og så slår tårnet dronningen.' },
    { t: 'quiz', q: 'Hvad er forskellen på binding og spyd?', options: ['Ved spyd står den vigtigste brik forrest', 'Der er ingen forskel'], answer: 0, explain: 'Binding: vigtigste brik bagved. Spyd: vigtigste brik forrest.' },
  ]),

  // ------------------------------------------------------------------ Taktik 2
  L('x01', 'tactics2', 'Aftrækkerangreb', 5, [
    { t: 'text', fen: 'q3k3/8/8/8/4B3/8/8/4R1K1 w - - 0 1', arrows: ['e1e8'], text: 'Aftrækkerangreb: én brik flytter og "trækker gardinet fra", så en anden brik angriber. Her spærrer løberen for tårnet. Flytter løberen, står sort i skak.' },
    { t: 'move', fen: 'q3k3/8/8/8/4B3/8/8/4R1K1 w - - 0 1', text: 'Flyt løberen med aftrækkerskak – og vind noget stort.', goal: { moves: ['e4a8'] }, wrongText: 'Hvor kan løberen flytte hen og samtidig slå noget?', success: 'Aftrækkerskak! Tårnet giver skak, og løberen slog dronningen.' },
    { t: 'quiz', q: 'Hvorfor er aftrækkerskak så stærk?', options: ['Den flyttede brik kan gøre næsten hvad som helst, mens modstanderen skal klare skakken', 'Den giver dobbelt så mange point'], answer: 0, explain: 'Modstanderen har ikke tid til at redde andet.' },
  ]),
  L('x02', 'tactics2', 'Afledning', 5, [
    { t: 'text', fen: '3r2k1/5ppp/8/8/Q7/8/5PPP/4R1K1 w - - 0 1', text: 'Afledning: Du tvinger en forsvarende brik væk fra en vigtig opgave. Her er tårnet på d8 sorts eneste forsvarer af bageste række.' },
    { t: 'seq', fen: '3r2k1/5ppp/8/8/Q7/8/5PPP/4R1K1 w - - 0 1', line: ['e1e8', 'd8e8', 'a4e8'], text: 'Aflæd tårnet og sæt mat (to træk).', success: 'Tårnet blev lokket til e8, og dronningen satte mat.' },
    { t: 'quiz', q: 'Hvad er en afledning?', options: ['At tvinge en forsvarer væk fra det, den forsvarer', 'At trække sin konge tilbage'], answer: 0, explain: 'Afledning fjerner forsvareren, så angrebet kan lykkes.' },
  ]),
  L('x03', 'tactics2', 'Mellemskak', 5, [
    { t: 'text', fen: 'r5k1/5ppp/8/6N1/2B5/8/5PPP/3q1RK1 w - - 0 1', text: 'Sort har lige slået din dronning på d1. Det naturlige er at slå tilbage med tårnet – men først kan du give et "mellemskak", der vinder mere.' },
    { t: 'seq', fen: 'r5k1/5ppp/8/6N1/2B5/8/5PPP/3q1RK1 w - - 0 1', line: ['c4f7', 'g8h8', 'f1d1'], text: 'Giv mellemskak – og slå så dronningen tilbage.', success: 'Du vandt en ekstra bonde med skak, før du slog tilbage. Kongen kunne ikke slå løberen, fordi springeren dækker f7.' },
    { t: 'quiz', q: 'Hvad er et mellemskak?', options: ['Et truende træk (ofte skak), der indskydes før det forventede træk', 'En skak i midten af brættet'], answer: 0, explain: 'Tjek altid skakker og trusler, før du slår tilbage automatisk.' },
  ]),
  L('x04', 'tactics2', 'Mattrusler', 5, [
    { t: 'text', fen: '6k1/5ppp/3b4/8/7q/8/3N1PPP/3Q1RK1 w - - 0 1', arrows: ['h4h2', 'd6h2'], text: 'Sort truer Dxh2 mat: dronningen og løberen sigter begge mod h2. Når modstanderen truer mat, skal du stoppe det først!' },
    { t: 'move', fen: '6k1/5ppp/3b4/8/7q/8/3N1PPP/3Q1RK1 w - - 0 1', text: 'Forhindr matten.', goal: { defend: true }, wrongText: 'Det stopper ikke Dxh2 mat. Bloker løberen eller dæk h2.', success: 'Godt forsvaret! Matten er stoppet.' },
    { t: 'quiz', q: 'Hvad gør du først, når modstanderen truer mat?', options: ['Forsvarer mod matten', 'Angriber selv videre'], answer: 0, explain: 'Kun hvis du selv kan sætte mat først, må du ignorere en mattrussel.' },
  ]),
  L('x05', 'tactics2', 'Mat i 1, 2 og 3 træk', 8, [
    { t: 'text', fen: '7k/8/8/8/8/8/1R6/R3K3 w - - 0 1', text: 'Matkombinationer: Tænk i forcerende træk – skak, slag og trusler. Med to tårne kan man lave "trappemat": tårnene skiftes til at afskære kongen.' },
    { t: 'mate', fen: '7k/8/8/8/8/8/1R6/R3K3 w - - 0 1', n: 2, text: 'Sæt mat i 2 træk.' },
    { t: 'puzzle', theme: 'mateIn1', count: 2, text: 'Mat i 1 fra opgavesamlingen.' },
    { t: 'puzzle', theme: 'mateIn2', count: 2, text: 'Mat i 2 fra opgavesamlingen.' },
    { t: 'puzzle', theme: 'mateIn3', count: 1, text: 'Og til sidst: mat i 3.' },
  ]),

  // ------------------------------------------------------------------ Slutspil 1
  L('e01', 'endgame1', 'Opposition', 5, [
    { t: 'text', fen: '8/8/8/4k3/8/4K3/8/8 b - - 0 1', text: 'Opposition: Står kongerne over for hinanden med ét felt imellem, og modstanderen er i trækket, har du "oppositionen". Modstanderens konge må vige til siden.' },
    { t: 'move', fen: '8/8/8/4k3/8/8/4K3/8 w - - 0 1', text: 'Tag oppositionen.', goal: { moves: ['e2e3'] }, wrongText: 'Stil din konge lige over for den sorte med ét felt imellem.', success: 'Du har oppositionen! Sort må vige, og din konge kan gå frem.' },
    { t: 'quiz', q: 'Hvem har oppositionen, når kongerne står over for hinanden med ét felt imellem?', options: ['Den, der IKKE er i trækket', 'Den, der er i trækket'], answer: 0, explain: 'Den der skal trække, må vige.' },
  ]),
  L('e02', 'endgame1', 'Konge og bonde mod konge', 8, [
    { t: 'text', fen: '4k3/8/8/8/8/4K3/4P3/8 w - - 0 1', text: 'Med konge og bonde mod konge: Gå med kongen foran bonden, ikke bonden først. Når din konge når 6. række foran bonden, vinder du (undtagen med a- og h-bønder).' },
    { t: 'play', endgame: 'kp-k-win', text: 'Spil mod motoren og få en ny dronning.' },
    { t: 'play', endgame: 'kp-k-draw', text: 'Nu forsvarer du som sort: hold remis!' },
  ]),
  L('e03', 'endgame1', 'Mat med dronning', 6, [
    { t: 'text', fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', text: 'Dronning og konge mod konge: Brug dronningen til at gøre kongens område mindre (gerne en springerafstand væk). Når kongen er på kanten, kommer din konge til hjælp. Pas på pat!' },
    { t: 'play', endgame: 'kq-k', text: 'Sæt mat mod motoren.' },
  ]),
  L('e04', 'endgame1', 'Mat med tårn', 8, [
    { t: 'text', fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', text: 'Tårn og konge mod konge: Tårnet afskærer kongen langs en linje. Din konge går frem i opposition, og så giver tårnet skak fra siden. Gentag, til kongen står på kanten.' },
    { t: 'play', endgame: 'two-rooks', text: 'Først en opvarmning: trappemat med to tårne.' },
    { t: 'play', endgame: 'kr-k', text: 'Nu med ét tårn og kongen.' },
  ]),

  // ------------------------------------------------------------------ Strategi
  L('s01', 'strategy', 'Åbne og halvåbne linjer', 5, [
    { t: 'text', fen: 'r4rk1/pp3ppp/2p5/8/8/2P5/PP3PPP/R4RK1 w - - 0 1', text: 'En åben linje har ingen bønder. Et tårn på en åben linje kan trænge ind i modstanderens stilling. En halvåben linje har kun modstanderens bønder.' },
    { t: 'move', fen: 'r4rk1/pp3ppp/2p5/8/8/2P5/PP3PPP/R4RK1 w - - 0 1', text: 'Sæt et tårn på en åben linje.', goal: { moves: ['a1d1', 'f1d1', 'a1e1', 'f1e1'] }, wrongText: 'd- og e-linjen er åbne. Flyt et tårn derhen.', success: 'Godt! Tårnet er aktivt og kan trænge ind på 7. række.' },
    { t: 'quiz', q: 'Hvad er en halvåben linje (set fra hvid)?', options: ['En linje uden hvide bønder, men med en sort bonde', 'En linje uden bønder overhovedet'], answer: 0, explain: 'Hvids tårn kan presse den sorte bonde på linjen.' },
  ]),
  L('s02', 'strategy', 'Svage felter og forposter', 5, [
    { t: 'text', fen: 'r4rk1/pp3ppp/3p4/8/4PN2/8/PP3PPP/R4RK1 w - - 0 1', marks: { d5: 'green' }, text: 'Et svagt felt er et felt, som modstanderens bønder ikke længere kan angribe. En springer på sådan et felt ("forpost") er ofte stærkere end et tårn.' },
    { t: 'move', fen: 'r4rk1/pp3ppp/3p4/8/4PN2/8/PP3PPP/R4RK1 w - - 0 1', text: 'Placér springeren på forposten.', goal: { moves: ['f4d5'] }, success: 'Springeren på d5 er beskyttet af e4 og kan aldrig jages væk af en bonde.' },
    { t: 'quiz', q: 'Hvorfor er en forpost stærk?', options: ['Brikken kan ikke jages væk af bønder', 'Brikken bliver dobbelt så meget værd'], answer: 0, explain: 'Den står stabilt og kontrollerer felter dybt i modstanderens lejr.' },
  ]),
  L('s03', 'strategy', 'Bondestruktur', 5, [
    { t: 'text', fen: '6k1/p4ppp/1p6/3P4/8/2P2P2/P1P3PP/6K1 w - - 0 1', text: 'Dobbeltbønder (to bønder på samme linje) og isolerede bønder (ingen nabobønder) er ofte svage. En fribonde – uden modstanderbønder foran sig eller på nabolinjerne – er en stor styrke.' },
    { t: 'move', fen: '6k1/5ppp/8/3P4/8/8/5PPP/6K1 w - - 0 1', text: 'Skub fribonden!', goal: { moves: ['d5d6'] }, success: 'Fribønder skal skubbes – de binder modstanderens brikker.' },
    { t: 'quiz', q: 'Hvad er en fribonde?', options: ['En bonde uden modstanderbønder foran sig eller på nabolinjerne', 'En bonde, der er blevet slået'], answer: 0, explain: 'Ingen bonde kan stoppe den – kun brikker.' },
  ]),
  L('s04', 'strategy', 'Aktivitet og plads', 5, [
    { t: 'text', fen: 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/N4N2/PP2BPPP/R1BQ1RK1 w - - 0 1', text: 'Aktive brikker kontrollerer mange felter. Find din dårligste brik og forbedr den. Springeren på a3 står på kanten – "en springer på kanten er en skam".' },
    { t: 'move', fen: 'r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/N4N2/PP2BPPP/R1BQ1RK1 w - - 0 1', text: 'Forbedr den dårligste brik.', goal: { moves: ['a3c2', 'a3b5'] }, wrongText: 'Kig på springeren på a3.', success: 'Bedre! Springeren er på vej mod centrum.' },
    { t: 'quiz', q: 'Hvad er en god tommelfingerregel?', options: ['Forbedr din dårligste brik', 'Flyt den samme brik hele tiden'], answer: 0, explain: 'Et parti vindes ofte af den side, hvis brikker samarbejder bedst.' },
  ]),
  L('s05', 'strategy', 'Hvornår man skal bytte brikker', 5, [
    { t: 'text', fen: '3r2k1/5pp1/7p/8/8/2N5/5PPP/3R2K1 w - - 0 1', text: 'Er du foran i materiale, så byt brikker (ikke bønder): jo færre brikker, jo tydeligere bliver fordelen. Er du bagud, så undgå afbytninger. Byt også dine dårlige brikker mod modstanderens gode.' },
    { t: 'move', fen: '3r2k1/5pp1/7p/8/8/2N5/5PPP/3R2K1 w - - 0 1', text: 'Du har en springer ekstra. Byt tårnene af!', goal: { moves: ['d1d8'] }, success: 'Efter afbytningen har sort ingen brikker tilbage, og din springer afgør partiet.' },
    { t: 'quiz', q: 'Du er en brik foran. Hvad skal du bytte?', options: ['Brikker', 'Bønder'], answer: 0, explain: 'Bønder skal du gemme – de kan blive til dronninger.' },
  ]),

  // ------------------------------------------------------------------ Åbninger
  L('o01', 'openings', 'Italiensk parti', 5, [
    { t: 'text', fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', text: 'Italiensk parti (1.e4 e5 2.Sf3 Sc6 3.Lc4): løberen sigter mod f7. Hvid planlægger c3 og d4 for at bygge et stærkt centrum.' },
    { t: 'line', opening: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4', side: 'w', text: 'Spil hvids træk i hovedvarianten.' },
    { t: 'quiz', q: 'Hvilket felt sigter løberen på c4 mod?', options: ['f7', 'a7', 'h7'], answer: 0, explain: 'f7 er kun forsvaret af kongen i starten.' },
  ]),
  L('o02', 'openings', 'Spansk parti', 5, [
    { t: 'text', fen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', text: 'Spansk parti (3.Lb5): løberen presser springeren, der forsvarer e5. Ofte svarer sort 3...a6 og 4...Sf6.' },
    { t: 'line', opening: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7', side: 'w', text: 'Spil hvids træk i lukket spansk.' },
    { t: 'quiz', q: 'Hvorfor angriber hvid springeren på c6?', options: ['Den forsvarer bonden på e5', 'Den kan ikke flytte'], answer: 0, explain: 'Uden springeren mister e5 sin forsvarer.' },
  ]),
  L('o03', 'openings', 'Siciliansk forsvar', 5, [
    { t: 'text', fen: 'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', text: 'Siciliansk (1.e4 c5): sort kæmper om d4 fra siden og får en ubalanceret stilling med chancer for begge.' },
    { t: 'line', opening: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', side: 'b', text: 'Spil sorts træk i Najdorf-varianten.' },
    { t: 'quiz', q: 'Hvad er ideen med 1...c5?', options: ['Kæmpe om d4 uden at spejle hvid', 'Forberede rokade på dronningefløjen'], answer: 0, explain: 'Sort skaber ubalance og får halvåben c-linje.' },
  ]),
  L('o04', 'openings', 'Fransk forsvar', 5, [
    { t: 'text', fen: 'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', text: 'Fransk (1.e4 e6): sort forbereder d5 og får en solid stilling. Svagheden er ofte løberen på c8.' },
    { t: 'line', opening: 'e4 e6 d4 d5 Nc3 Nf6', side: 'b', text: 'Spil sorts træk i den klassiske variant.' },
    { t: 'quiz', q: 'Hvilken brik bliver ofte et problem for sort i fransk?', options: ['Løberen på c8', 'Springeren på g8'], answer: 0, explain: 'Bønderne på e6 og d5 spærrer den.' },
  ]),
  L('o05', 'openings', 'Caro-Kann', 5, [
    { t: 'text', fen: 'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', text: 'Caro-Kann (1.e4 c6): som fransk forbereder sort d5 – men løberen på c8 kan komme ud før e6.' },
    { t: 'line', opening: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', side: 'b', text: 'Spil sorts træk i den klassiske variant.' },
    { t: 'quiz', q: 'Hvorfor er 4...Lf5 vigtigt i Caro-Kann?', options: ['Løberen kommer ud før e6 spærrer den', 'Den sætter mat'], answer: 0, explain: 'Det er en af de store fordele ved Caro-Kann.' },
  ]),
  L('o06', 'openings', 'Dronninggambit', 5, [
    { t: 'text', fen: 'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2', text: 'Dronninggambit (1.d4 d5 2.c4): hvid tilbyder c-bonden for at fjerne sorts centrumbonde. Afslås gambitten med 2...e6, får man en klassisk, solid stilling.' },
    { t: 'line', opening: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7', side: 'w', text: 'Spil hvids træk mod afslået dronninggambit.' },
    { t: 'quiz', q: 'Er dronninggambitten en "rigtig" gambit?', options: ['Ikke rigtigt – hvid får næsten altid bonden tilbage', 'Ja, hvid mister altid en bonde'], answer: 0, explain: 'Tager sort på c4, kan hvid som regel vinde den tilbage.' },
  ]),
  L('o07', 'openings', 'Londonsystemet', 5, [
    { t: 'text', fen: 'rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/5N2/PPP1PPPP/RN1QKB1R b KQkq - 3 3', text: 'Londonsystemet: hvid spiller d4, Sf3, Lf4, e3 og c3 – næsten uanset hvad sort gør. Let at lære og solidt.' },
    { t: 'line', opening: 'd4 d5 Nf3 Nf6 Bf4 e6 e3 c5 c3 Nc6 Nbd2', side: 'w', text: 'Byg Londonsystemet op.' },
    { t: 'quiz', q: 'Hvorfor kommer løberen til f4 før e3?', options: ['Ellers ville e3-bonden spærre den inde', 'Det er en regel'], answer: 0, explain: 'Først løberen ud, så bonden til e3.' },
  ]),
  L('o08', 'openings', 'Kongeindisk forsvar', 5, [
    { t: 'text', fen: 'rnbqkb1r/pppppp1p/5np1/8/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3', text: 'Kongeindisk (1.d4 Sf6 2.c4 g6): sort lader hvid tage centrum og slår senere igen med e5 eller c5. Ofte angriber sort på kongefløjen.' },
    { t: 'line', opening: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5', side: 'b', text: 'Spil sorts træk i hovedvarianten.' },
    { t: 'quiz', q: 'Hvad er sorts typiske modstød i kongeindisk?', options: ['e5 eller c5', 'a5 og h5'], answer: 0, explain: 'Sort angriber hvids centrum med bønderne.' },
  ]),

  // ------------------------------------------------------------------ Slutspil 2
  L('r01', 'endgame2', 'Tårnslutspil: principper', 5, [
    { t: 'text', fen: '6k1/5ppp/8/P7/8/8/5PPP/R5K1 w - - 0 1', text: 'Tre vigtige regler: 1) Tårnet hører til BAG fribonden. 2) Et aktivt tårn er en halv bonde værd. 3) Kongen skal med i kampen.' },
    { t: 'move', fen: '6k1/5ppp/8/P7/8/8/5PPP/1R4K1 w - - 0 1', text: 'Placér tårnet bag fribonden.', goal: { moves: ['b1a1'] }, wrongText: 'Fribonden står på a5. Tårnet skal stå bag den – på a-linjen.', success: 'Tårnet støtter bonden hele vejen frem.' },
    { t: 'quiz', q: 'Hvor står tårnet bedst i forhold til en fribonde?', options: ['Bag bonden', 'Foran bonden'], answer: 0, explain: 'Bag bonden bliver tårnet mere aktivt, jo længere bonden går frem.' },
  ]),
  L('r02', 'endgame2', 'Lucena-stillingen', 8, [
    { t: 'text', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', text: 'Lucena: Hvid har bonde på 7. række og kongen foran den. Vinderteknikken hedder "at bygge en bro": tårnet går til 4. række og skærmer kongen mod skakker fra siden.' },
    { t: 'play', endgame: 'lucena', text: 'Vind Lucena-stillingen mod motoren.' },
  ]),
  L('r03', 'endgame2', 'Philidor-stillingen', 6, [
    { t: 'text', fen: '4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1', text: 'Philidor: Forsvareren holder tårnet på 6. række (set fra sig selv: 3. række), så hvids konge ikke kan komme frem. Når bonden går til 6. række, går tårnet bagud og giver skak bagfra.' },
    { t: 'move', fen: '4k3/7R/r7/3KP3/8/8/8/8 b - - 0 1', text: 'Hold tårnet på 6. række, så hvids konge ikke kan gå frem.', goal: { moves: ['a6b6', 'a6g6'] }, wrong: { a6c6: 'Kongen på d5 kan slå tårnet på c6.', a6f6: 'Bonden på e5 slår på f6.', a6h6: 'Tårnet på h7 slår på h6.', a6a5: 'Nu kan hvids konge gå til 6. række.' }, wrongText: 'Bliv på 6. række – men på et sikkert felt.', success: 'Rigtigt! Så længe tårnet holder 6. række, kommer kongen ikke frem.' },
    { t: 'quiz', q: 'Hvad gør forsvareren, når bonden går til 6. række?', options: ['Giver skak bagfra med tårnet', 'Flytter kongen væk'], answer: 0, explain: 'Hvids konge har så intet skjul for skakkerne.' },
  ]),
];

export const lessonById = (id) => LESSONS.find((l) => l.id === id) || null;
export const courseById = (id) => COURSES.find((c) => c.id === id) || null;
export const lessonsOf = (courseId) => LESSONS.filter((l) => l.course === courseId);
