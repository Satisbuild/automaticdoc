// Klassiske partier (offentligt kendte partier fra 1800-tallet og 1900-tallet; trækkene
// er historiske fakta). Beskrivelserne er skrevet til GrejsChess. Valideres i tests.

export const CLASSICS = [
  {
    id: 'opera',
    title: 'Operapartiet',
    white: 'Paul Morphy', black: 'Hertugen af Braunschweig og grev Isouard', year: 1858, place: 'Paris',
    result: '1-0',
    pgn: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
    lesson: 'Udvikling før alt: Morphy fik alle brikker i spil, mens sorts brikker stod passivt. Læg mærke til bindingerne på d7 og det smukke dronningeoffer til sidst.',
  },
  {
    id: 'reti-tartakower',
    title: 'Den lynhurtige fælde',
    white: 'Richard Réti', black: 'Savielly Tartakower', year: 1910, place: 'Wien',
    result: '1-0',
    pgn: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+ Kxd8 Bg5+ Kc7 Bd8#',
    lesson: 'Et af de mest berømte miniaturepartier: dronningeoffer på d8 efterfulgt af dobbeltskak. Når kongen står i centrum, kan åbne linjer være dødelige.',
  },
  {
    id: 'immortal',
    title: 'Det udødelige parti',
    white: 'Adolf Anderssen', black: 'Lionel Kieseritzky', year: 1851, place: 'London',
    result: '1-0',
    pgn: 'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#',
    lesson: 'Hvid ofrer en løber, begge tårne og til sidst dronningen – og sætter mat med de små brikker. Et skoleeksempel på romantisk angrebsskak.',
  },
  {
    id: 'evergreen',
    title: 'Det evigt grønne parti',
    white: 'Adolf Anderssen', black: 'Jean Dufresne', year: 1852, place: 'Berlin',
    result: '1-0',
    pgn: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6 Re1 Nge7 Ba3 b5 Qxb5 Rb8 Qa4 Bb6 Nbd2 Bb7 Ne4 Qf5 Bxd3 Qh5 Nf6+ gxf6 exf6 Rg8 Rad1 Qxf3 Rxe7+ Nxe7 Qxd7+ Kxd7 Bf5+ Ke8 Bd7+ Kf8 Bxe7#',
    lesson: 'Evans-gambitten i praksis: hvid ofrer for udvikling og åbner linjer mod den sorte konge. Slutkombinationen med dobbeltskak er klassisk.',
  },
  {
    id: 'game-of-century',
    title: 'Århundredets parti',
    white: 'Donald Byrne', black: 'Robert James Fischer', year: 1956, place: 'New York',
    result: '0-1',
    pgn: 'Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1 Be6 Bxb6 Bxc4+ Kg1 Ne2+ Kf1 Nxd4+ Kg1 Ne2+ Kf1 Nc3+ Kg1 axb6 Qb4 Ra4 Qxb6 Nxd1 h3 Rxa2 Kh2 Nxf2 Re1 Rxe1 Qd8+ Bf8 Nxe1 Bd5 Nf3 Ne4 Qb8 b5 h4 h5 Ne5 Kg7 Kg1 Bc5+ Kf1 Ng3+ Ke1 Bb4+ Kd1 Bb3+ Kc1 Ne2+ Kb1 Nc3+ Kc1 Rc2#',
    lesson: 'Den 13-årige Fischer ofrer dronningen (17...Be6!) og får to løbere, et tårn og en springer for den. Til sidst jager de små brikker hvids konge til mat.',
  },
];
