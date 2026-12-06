# GrejsChess

En skakplatform under GrejsAlley: spil mod GrejsBots, en ven eller en anden ved samme
skærm, lær skak fra bunden, løs opgaver, træn og analysér dine partier.

Den er lavet i ren HTML, CSS og JavaScript (ES-moduler) og har ingen server og ingen konti.
Alt gemmes lokalt i browseren: indstillinger og profil i `localStorage`, partier, opgaver og
lektioner i IndexedDB.

## Kør lokalt

Moduler og Web Workers kræver en webserver; `file://` virker ikke. Fra mappen `automaticdoc`:

```
npx serve .            # eller: python -m http.server
```

Åbn derefter `http://localhost:3000/grejsalley/GrejsChess/`. Brug den port, som serveren skriver.

## Funktioner

| Område | Indhold |
|---|---|
| Spil | Mod computer (16 GrejsBots i 5 kategorier og stilarter), mod en ven (PeerJS), to spillere på samme enhed, egen startstilling (FEN), tidskontrol, fortryd, remis, opgiv, PGN/FEN, resultatskærm, og partier overlever en genindlæsning |
| Lær skak | 5 niveauer, 8 kurser og 48 interaktive lektioner. Kurset "Lær at spille skak" har 16 lektioner. Lektionsbibliotek med søgning og filtre |
| Opgaver | Dagens opgave, ratede opgaver, temaer, mat i 1/2/3, tip, favoritter og Puzzle Rush (3 min, 5 min, overlevelse) |
| Træning | Åbningstræner, slutspil mod motoren, klassiske partier med "gæt trækket" og en stillingseditor, hvor man kan spille fra en stilling |
| Analyse | Motorlinjer (MultiPV), evalueringsbjælke, pile, varianter og noter. Partigennemgang med præcision, klassifikation, graf, nøgleøjeblikke, "prøv igen" og træningsanbefaling. Åbningsudforsker |
| Partier | Historik med filtre, åbn i analyse, import og eksport af PGN, import af FEN, sletning |
| Statistik | Lokal profil (navn, avatar, billede, bio), ratinggrafer, resultater, mod bots, badges og aktivitet |
| Indstillinger | Tema (mørkt/lyst/system), bræt, brikker, notation, lyd, hjælp mod computeren, sikkerhedskopi (eksport/import), slet alle data, hjælp og licenser |

Global matchmaking, ranglister og klubber er **ikke** bygget. De står som "Fremtidig funktion"
på siden "Spil".

## Motorer

- **Stockfish 10** (`assets/engine/`, stockfish.js 10.0.2, GPL-3.0) kører i en Web Worker
  fra GrejsChess' egen mappe og ikke fra en CDN. Licensen og kildehenvisningerne findes på
  siden *Licenser* (`#/licenses`) og i `assets/engine/COPYING-GPL3.txt`.
- **GrejsEngine** (`js/engine/grejs-engine.js`) er en egen alfa-beta-motor (0x88). Den bruges
  automatisk, hvis Stockfish ikke kan starte, og den genererer opgaverne.

`engine('play')` bruges til botterne og `engine('analysis')` til hjælp og analyse, så de
ikke afbryder hinanden.

## Spil mod en ven

PeerJS 1.5.5 hentes først, når man opretter eller tilslutter et rum. Det hentes fra jsDelivr
med fast version og SRI. Værten er autoritativ for ur og regler. Hver besked valideres i
`js/multiplayer/protocol.js`, både type, længde, UCI og ply. Chat er begrænset til 200 tegn og
vises kun som tekst.

Forbindelsen bruger offentlige STUN-servere og PeerJS' offentlige TURN-server. På meget
lukkede netværk kan forbindelsen fejle, og det forklares på siden.

## Opgaver

Opgaverne i `js/data/puzzles.js` er genereret af `tools/gen-puzzles.js`. Værktøjet lader
GrejsEngine spille mod sig selv og verificerer derefter løsningen: unik mat i n, eller en
klar taktisk gevinst. Intet er kopieret fra andre opgavedatabaser.

```
node tools/gen-puzzles.js [antal] [seed] [maks-minutter]
```

## Tests

```
node tests/run-tests.js          # alt
node tests/run-tests.js --quick  # hurtigere
```

Testene dækker regler (perft), FEN/SAN/PGN, motoren, alle åbninger, klassiske partier,
slutspil, lektionstrin og opgaver. Hvert lektionstræk skal være lovligt, og mat-i-n skal
kunne bevises. Protokollen til spil mod en ven og analysetræet (varianter og PGN) testes også.

## Struktur

```
index.html, manifest.webmanifest
css/        variables, base, layout, components, board, pages, responsive
js/app.js   router (#/side?x=y) og skal
js/pages/   én fil pr. side
js/chess/   regler, bræt, ur, parti-controller, matsøger
js/engine/  Stockfish-manager, GrejsEngine, bots
js/analysis klassifikation og variant-træ
js/learn/   lektions- og slutspilsafspiller
js/puzzles/ opgaveafspiller og lager
js/multiplayer/ PeerJS, protokol og vennesession
js/data/    åbninger, klassikere, slutspil, lektioner, opgaver
tests/, tools/
```

## Sikkerhed og privatliv

- Der er ingen adgangskoder, konti eller hemmelige nøgler.
- Brugertekst (navn, chat, noter og importerede filer) vises altid som tekstnoder og aldrig
  som HTML.
- Data fra modstanderen og importerede sikkerhedskopier valideres og renses, før de bruges.
- Modstanderen ser kun dit visningsnavn og din lokale rating.
