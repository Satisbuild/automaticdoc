// Lokalt åbningsdatasæt: ECO-kode, dansk navn, træk (SAN, mellemrumsadskilt) og en kort
// forklaring skrevet til GrejsChess. Bruges til åbningsnavne, åbningsudforsker og
// åbningstræning. Alle trækfølger valideres i tests/data-tests.js.
// side: hvilken farve åbningen typisk vælges af (til åbningstræneren).

export const OPENINGS = [
  { eco: 'A00', name: 'Polsk åbning', moves: 'b4', side: 'w', idea: 'Hvid tager plads på dronningefløjen og forbereder Lb2 mod centrum.' },
  { eco: 'A01', name: 'Nimzo-Larsen-angreb', moves: 'b3', side: 'w', idea: 'Løberen sættes på den lange diagonal (Lb2) – opkaldt bl.a. efter danske Bent Larsen.' },
  { eco: 'A02', name: 'Birds åbning', moves: 'f4', side: 'w', idea: 'Hvid kontrollerer e5 og spiller ofte på kongefløjen.' },
  { eco: 'A04', name: 'Rétiåbning', moves: 'Nf3', side: 'w', idea: 'En fleksibel start: springeren udvikles, og hvid venter med at vælge bondestruktur.' },
  { eco: 'A10', name: 'Engelsk åbning', moves: 'c4', side: 'w', idea: 'Hvid kæmper om d5 fra siden og holder mange muligheder åbne.' },
  { eco: 'A20', name: 'Engelsk, omvendt siciliansk', moves: 'c4 e5', side: 'b', idea: 'Sort besætter centrum direkte – som siciliansk med byttede farver.' },
  { eco: 'A80', name: 'Hollandsk forsvar', moves: 'd4 f5', side: 'b', idea: 'Sort kontrollerer e4 og forbereder angreb på kongefløjen.' },
  { eco: 'A45', name: 'Indisk forsvar', moves: 'd4 Nf6', side: 'b', idea: 'Sort udvikler først og bestemmer senere bondestrukturen.' },
  { eco: 'A57', name: 'Benkø-gambit', moves: 'd4 Nf6 c4 c5 d5 b5', side: 'b', idea: 'Sort ofrer en bonde for åbne linjer på dronningefløjen.' },
  { eco: 'A60', name: 'Moderne Benoni', moves: 'd4 Nf6 c4 c5 d5 e6', side: 'b', idea: 'Ubalanceret struktur: sort får flertal på dronningefløjen, hvid i centrum.' },
  { eco: 'B00', name: 'Nimzowitsch-forsvar', moves: 'e4 Nc6', side: 'b', idea: 'Springeren angriber straks centrum – usædvanligt, men sundt.' },
  { eco: 'B01', name: 'Skandinavisk forsvar', moves: 'e4 d5', side: 'b', idea: 'Sort udfordrer e4 med det samme. Populær i Norden og let at lære.' },
  { eco: 'B01', name: 'Skandinavisk, hovedvariant', moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5', side: 'b', idea: 'Dronningen trækker sig til a5, hvor den binder hvids springer.' },
  { eco: 'B02', name: 'Aljechins forsvar', moves: 'e4 Nf6', side: 'b', idea: 'Sort lokker hvids bønder frem for senere at angribe dem.' },
  { eco: 'B06', name: 'Moderne forsvar', moves: 'e4 g6', side: 'b', idea: 'Sort fianchettoerer løberen og angriber centrum senere.' },
  { eco: 'B07', name: 'Pirc-forsvar', moves: 'e4 d6 d4 Nf6 Nc3 g6', side: 'b', idea: 'Hypermoderne: sort lader hvid tage centrum og angriber det bagfra.' },
  { eco: 'B10', name: 'Caro-Kann', moves: 'e4 c6', side: 'b', idea: 'Sort forbereder d5 med en solid bondestruktur.' },
  { eco: 'B12', name: 'Caro-Kann, fremstødsvariant', moves: 'e4 c6 d4 d5 e5', side: 'w', idea: 'Hvid tager plads; sort udvikler ofte løberen til f5 før e6.' },
  { eco: 'B20', name: 'Siciliansk forsvar', moves: 'e4 c5', side: 'b', idea: 'Det mest populære svar på 1.e4: sort kæmper om d4 og får ubalancerede stillinger.' },
  { eco: 'B21', name: 'Smith-Morra-gambit', moves: 'e4 c5 d4 cxd4 c3', side: 'w', idea: 'Hvid ofrer en bonde for hurtig udvikling og åbne linjer.' },
  { eco: 'B22', name: 'Siciliansk, Alapin', moves: 'e4 c5 c3', side: 'w', idea: 'Hvid forbereder d4 for at få et stærkt bondecentrum.' },
  { eco: 'B23', name: 'Lukket siciliansk', moves: 'e4 c5 Nc3', side: 'w', idea: 'Hvid spiller roligt og angriber ofte senere på kongefløjen.' },
  { eco: 'B33', name: 'Siciliansk, Sveshnikov', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5', side: 'b', idea: 'Sort accepterer et hul på d5 for aktivt spil.' },
  { eco: 'B70', name: 'Siciliansk, Dragevarianten', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6', side: 'b', idea: 'Løberen på g7 er "dragen", der spyr ild ned ad den lange diagonal.' },
  { eco: 'B90', name: 'Siciliansk, Najdorf', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', side: 'b', idea: 'Et af de skarpeste og mest analyserede systemer i skak.' },
  { eco: 'C00', name: 'Fransk forsvar', moves: 'e4 e6', side: 'b', idea: 'Sort forbereder d5. Solidt, men løberen på c8 kan blive passiv.' },
  { eco: 'C02', name: 'Fransk, fremstødsvariant', moves: 'e4 e6 d4 d5 e5', side: 'w', idea: 'Hvid låser centrum; sort angriber kæden med c5 og f6.' },
  { eco: 'C11', name: 'Fransk, klassisk', moves: 'e4 e6 d4 d5 Nc3 Nf6', side: 'b', idea: 'Sort angriber e4 og udvikler naturligt.' },
  { eco: 'C15', name: 'Fransk, Winawer', moves: 'e4 e6 d4 d5 Nc3 Bb4', side: 'b', idea: 'Sort binder springeren på c3 og presser e4.' },
  { eco: 'C20', name: 'Kongebondespil', moves: 'e4 e5', side: 'w', idea: 'Det klassiske svar: begge sider har en bonde i centrum.' },
  { eco: 'C21', name: 'Dansk gambit', moves: 'e4 e5 d4 exd4 c3', side: 'w', idea: 'Hvid ofrer bønder for hurtig udvikling og angreb – opkaldt efter danske spillere i 1800-tallet.' },
  { eco: 'C22', name: 'Centrumparti', moves: 'e4 e5 d4 exd4 Qxd4', side: 'w', idea: 'Hvid tager tilbage med dronningen, men den kan blive jaget med Sc6.' },
  { eco: 'C23', name: 'Løberspil', moves: 'e4 e5 Bc4', side: 'w', idea: 'Løberen sigter mod f7 – det svageste felt i sorts lejr.' },
  { eco: 'C25', name: 'Wienerparti', moves: 'e4 e5 Nc3', side: 'w', idea: 'Hvid forbereder f4 med springeren klar til støtte.' },
  { eco: 'C30', name: 'Kongegambit', moves: 'e4 e5 f4', side: 'w', idea: 'En romantisk gambit: hvid ofrer f-bonden for at åbne f-linjen.' },
  { eco: 'C33', name: 'Kongegambit antaget', moves: 'e4 e5 f4 exf4', side: 'b', idea: 'Sort tager bonden og må forsvare sig præcist.' },
  { eco: 'C40', name: 'Lettisk gambit', moves: 'e4 e5 Nf3 f5', side: 'b', idea: 'En risikabel modgambit, hvor sort angriber e4 straks.' },
  { eco: 'C41', name: 'Philidors forsvar', moves: 'e4 e5 Nf3 d6', side: 'b', idea: 'Sort støtter e5 solidt, men lidt passivt.' },
  { eco: 'C42', name: 'Russisk parti (Petrov)', moves: 'e4 e5 Nf3 Nf6', side: 'b', idea: 'Sort modangriber e4 i stedet for at forsvare e5.' },
  { eco: 'C44', name: 'Skotsk gambit', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Bc4', side: 'w', idea: 'Hvid ofrer d-bonden for hurtigt angreb mod f7.' },
  { eco: 'C45', name: 'Skotsk parti', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4', side: 'w', idea: 'Hvid åbner centrum tidligt og får frit spil for brikkerne.' },
  { eco: 'C46', name: 'Firespringerspil', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6', side: 'w', idea: 'Symmetrisk og solidt: begge sider udvikler springerne først.' },
  { eco: 'C50', name: 'Italiensk parti', moves: 'e4 e5 Nf3 Nc6 Bc4', side: 'w', idea: 'Løberen sigter mod f7, og hvid udvikler hurtigt. God åbning for begyndere.' },
  { eco: 'C50', name: 'Giuoco Piano', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5', side: 'w', idea: '"Det stille spil": begge løbere sigter mod den modsatte konges fløj.' },
  { eco: 'C51', name: 'Evans-gambit', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4', side: 'w', idea: 'Hvid ofrer b-bonden for tempo og et stort centrum med c3 og d4.' },
  { eco: 'C54', name: 'Italiensk, hovedvariant med c3', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6', side: 'w', idea: 'Hvid forbereder d4 for at bygge et stærkt centrum.' },
  { eco: 'C55', name: 'To springeres forsvar', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6', side: 'b', idea: 'Sort modangriber e4 og inviterer til skarpt spil.' },
  { eco: 'C57', name: 'Fried Liver-angrebet', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7', side: 'w', idea: 'Hvid ofrer en springer på f7 for at jage sorts konge ud i brættet.' },
  { eco: 'C60', name: 'Spansk parti', moves: 'e4 e5 Nf3 Nc6 Bb5', side: 'w', idea: 'Løberen lægger pres på springeren, der forsvarer e5. En af de ældste og bedste åbninger.' },
  { eco: 'C65', name: 'Spansk, Berlinerforsvar', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6', side: 'b', idea: 'Kendt som "Berlinermuren" – meget solidt for sort.' },
  { eco: 'C68', name: 'Spansk, afbytningsvariant', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6', side: 'w', idea: 'Hvid giver løberparret for at ødelægge sorts bondestruktur.' },
  { eco: 'C84', name: 'Lukket spansk', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7', side: 'b', idea: 'Den klassiske hovedvariant med langsomt manøvrespil.' },
  { eco: 'D00', name: 'Dronningebondespil', moves: 'd4 d5', side: 'w', idea: 'Begge sider besætter centrum med d-bonden.' },
  { eco: 'D02', name: 'Londonsystemet', moves: 'd4 d5 Nf3 Nf6 Bf4', side: 'w', idea: 'Et let lært system: hvid stiller brikkerne op på samme måde næsten hver gang.' },
  { eco: 'D06', name: 'Dronninggambit', moves: 'd4 d5 c4', side: 'w', idea: 'Hvid tilbyder c-bonden for at fjerne sorts centrumbonde.' },
  { eco: 'D07', name: 'Chigorin-forsvar', moves: 'd4 d5 c4 Nc6', side: 'b', idea: 'Sort udvikler aktivt og satser på brikspil frem for struktur.' },
  { eco: 'D08', name: 'Albins modgambit', moves: 'd4 d5 c4 e5', side: 'b', idea: 'Sort svarer igen med en gambit og får en fremskudt bonde på d4.' },
  { eco: 'D10', name: 'Slavisk forsvar', moves: 'd4 d5 c4 c6', side: 'b', idea: 'Sort støtter d5 uden at spærre løberen på c8 inde.' },
  { eco: 'D20', name: 'Dronninggambit antaget', moves: 'd4 d5 c4 dxc4', side: 'b', idea: 'Sort tager bonden, men giver den ofte tilbage for fri udvikling.' },
  { eco: 'D30', name: 'Afslået dronninggambit', moves: 'd4 d5 c4 e6', side: 'b', idea: 'Klassisk og solidt: sort holder d5 med e6.' },
  { eco: 'D43', name: 'Semi-slavisk', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6', side: 'b', idea: 'En kombination af slavisk og afslået dronninggambit.' },
  { eco: 'D80', name: 'Grünfeld-forsvar', moves: 'd4 Nf6 c4 g6 Nc3 d5', side: 'b', idea: 'Sort lader hvid bygge centrum og angriber det med brikkerne.' },
  { eco: 'E00', name: 'Catalansk åbning', moves: 'd4 Nf6 c4 e6 g3', side: 'w', idea: 'Hvids løber på g2 presser den lange diagonal mod b7.' },
  { eco: 'E12', name: 'Dronningindisk forsvar', moves: 'd4 Nf6 c4 e6 Nf3 b6', side: 'b', idea: 'Sort kontrollerer e4 med løberen fra b7.' },
  { eco: 'E20', name: 'Nimzoindisk forsvar', moves: 'd4 Nf6 c4 e6 Nc3 Bb4', side: 'b', idea: 'Løberen binder springeren på c3, så hvid ikke let kan spille e4.' },
  { eco: 'E60', name: 'Kongeindisk forsvar', moves: 'd4 Nf6 c4 g6', side: 'b', idea: 'Sort fianchettoerer og angriber senere centrum med e5 eller c5.' },
  { eco: 'E70', name: 'Kongeindisk, hovedvariant', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6', side: 'b', idea: 'Hvid får et stort centrum; sort angriber ofte på kongefløjen.' },
];

/** Den længste åbning, som trækfølgen (SAN-liste) begynder med. */
export function findOpening(sans) {
  let best = null;
  for (const o of OPENINGS) {
    const seq = o.moves.split(' ');
    if (seq.length > sans.length) continue;
    if (seq.every((m, i) => m === sans[i]) && (!best || seq.length > best.moves.split(' ').length)) best = o;
  }
  return best;
}

/** Åbninger, der fortsætter fra en trækfølge – til åbningsudforskeren. */
export function continuations(sans) {
  const map = new Map();
  for (const o of OPENINGS) {
    const seq = o.moves.split(' ');
    if (seq.length <= sans.length) continue;
    if (!sans.every((m, i) => seq[i] === m)) continue;
    const next = seq[sans.length];
    if (!map.has(next)) map.set(next, []);
    map.get(next).push(o);
  }
  return [...map.entries()].map(([san, list]) => ({ san, openings: list })).sort((a, b) => b.openings.length - a.openings.length);
}
