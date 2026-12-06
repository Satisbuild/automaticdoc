// Slutspilstræning: grundlæggende stillinger, man spiller mod motoren.
// goal: 'mate' (sæt mat inden for limit træk), 'promote' (få en dronning, uden at
// partiet ender remis), 'draw' (hold remis i limit træk eller til partiet ender remis).
// side: den farve, du spiller. Valideres i tests.

export const ENDGAMES = [
  {
    id: 'kq-k', title: 'Dronning og konge mod konge', level: 'Begynder', goal: 'mate', limit: 20, side: 'w',
    fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1',
    tips: ['Brug dronningen til at gøre kongens "kasse" mindre – hold en springerafstand.', 'Pas på pat: modstanderen skal altid have et lovligt træk, indtil du sætter mat.', 'Hent din egen konge op til sidst – dronningen kan ikke sætte mat alene.'],
  },
  {
    id: 'kr-k', title: 'Tårn og konge mod konge', level: 'Begynder', goal: 'mate', limit: 30, side: 'w',
    fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1',
    tips: ['Tårnet afskærer kongen langs en linje eller række.', 'Gå med kongen frem i opposition til den sorte konge, og giv så skak fra siden.', 'Når kongen angriber tårnet, flytter du tårnet langt væk på samme linje.'],
  },
  {
    id: 'two-rooks', title: 'Trappemat med to tårne', level: 'Begynder', goal: 'mate', limit: 15, side: 'w',
    fen: '8/8/8/3k4/8/8/8/R3K2R w - - 0 1',
    tips: ['Tårnene skiftes til at give skak og afskære kongen – som trin på en trappe.', 'Kommer kongen for tæt på et tårn, så flyt tårnet til den anden side af brættet.'],
  },
  {
    id: 'square', title: 'Kvadratreglen', level: 'Let øvet', goal: 'promote', limit: 10, side: 'w',
    fen: '8/8/8/8/k7/8/7P/7K w - - 0 1',
    tips: ['Tegn et kvadrat fra bonden til forvandlingsfeltet. Kan kongen ikke nå ind i kvadratet, løber bonden fra den.', 'Husk at bonden må gå to felter i sit første træk.'],
  },
  {
    id: 'kp-k-win', title: 'Bonde og konge: kongen foran', level: 'Let øvet', goal: 'promote', limit: 25, side: 'w',
    fen: '4k3/8/8/8/8/4K3/4P3/8 w - - 0 1',
    tips: ['Gå med kongen foran bonden – ikke bonden først.', 'Opposition: Står kongerne over for hinanden med ét felt imellem, må den, der skal trække, vige.', 'Når din konge når 6. række foran bonden, vinder du altid (undtagen med a- og h-bonden).'],
  },
  {
    id: 'kp-k-draw', title: 'Forsvar: hold remis mod bonden', level: 'Let øvet', goal: 'draw', limit: 15, side: 'b',
    fen: '4k3/8/4P3/4K3/8/8/8/8 w - - 0 1',
    tips: ['Bliv foran bonden.', 'Når hvid trækker bonden til 7. række med skak, så gå direkte foran den – så ender det ofte i pat.', 'Gå aldrig væk fra bondens linje uden grund.'],
  },
  {
    id: 'lucena', title: 'Lucena-stillingen (byg en bro)', level: 'Øvet', goal: 'promote', limit: 25, side: 'w',
    fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    tips: ['Skub først sorts konge længere væk med et tårnskak.', 'Sæt tårnet på 4. række (fx Td4/Tc4): det bliver "broen", der stopper skakkerne fra siden.', 'Gå derefter med kongen ud og ned mod tårnet.'],
  },
];
