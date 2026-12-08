# GrejsSpider – Spider Solitaire

GrejsSpider er et komplet Spider Solitaire for én spiller i GrejsAlley. Det har ingen multiplayer, ingen server og ingen login. Spil, indstillinger og statistik gemmes kun lokalt i browseren (`localStorage`).

Åbn `index.html` via en webserver (ES-moduler virker ikke fra `file://`). Fra GrejsAlley startes spillet via kortet **GrejsSpider** i `GREJSALLEY.html`.

## Funktioner

- 1, 2 eller 4 kulører (altid 104 kort), korrekt opstilling med 4×6 + 6×5 kort og 50 kort i bunken.
- Træk-og-slip med mus og touch, tryk-for-at-vælge, dobbeltklik for automatisk flytning og fuld tastaturstyring.
- Fortryd uden grænse (op til 400 trin), også efter genindlæsning.
- **Kun vindbare spil** (standard): hvert nyt spil spilles igennem af en løser i en baggrundstråd, før det deles ud. Blandingen er stadig Fisher–Yates; der vælges blot kun blandt blandinger, der beviseligt kan vindes. Et spil er et 32-bit frø (`createGame(suits, seededRandom(frø))`).
- Tip spørger løseren om det bedste træk fra den aktuelle stilling. Findes der ikke noget, falder det tilbage til heuristiske, lovlige forslag.
- Pause, der skjuler bordet. Uret stopper også, når fanen er skjult.
- Automatisk gemning efter hvert træk, med "Fortsæt spil" på forsiden.
- Statistik og rekorder pr. sværhedsgrad. Spil, der bare forlades, tæller ikke. Kun sejre og spil, der eksplicit opgives, tæller.
- Mørkt/lyst tema, fem bordfarver, fire kortbagsider, to kortdesigns, lyd (Web Audio, ingen filer), animationer og reduceret bevægelse.

## Struktur

```text
GrejsSpider/
├── index.html
├── css/        style.css (layout, sider) · cards.css (bord og kort) · responsive.css
├── js/
│   ├── app.js          router, fælles session, gemning
│   ├── deck.js         kort, kulører, Fisher–Yates-blanding
│   ├── rules.js        rene regelfunktioner (validering, lovlige træk)
│   ├── game.js         spilmotor: applyAction (eneste sted kortdata ændres),
│   │                   kodning/validering af gemte data, GameSession (fortryd + tid)
│   ├── scoring.js      alle pointregler samlet
│   ├── hints.js        tips og "gået i stå"-analyse
│   ├── solver.js       best-first-løser (kompakt talrepræsentation)
│   ├── dealer.js       find et vindbart frø inden for en tidsgrænse
│   ├── deal-worker.js  Web Worker, der kører løseren
│   ├── solver-client.js  kald til workeren (med reserve uden Worker)
│   ├── storage.js      sikker, versioneret localStorage
│   ├── settings.js     indstillinger
│   ├── statistics.js   statistik og rekorder
│   ├── sound.js        syntetiserede lydeffekter
│   ├── ui/             dom-hjælpere, ikoner, dialoger, board.js (bordet)
│   └── views/          forside, spil, statistik, regler, indstillinger
├── assets/icons/logo.svg
├── tools/          solver-bench.mjs og tune.mjs (måling og tuning af løseren)
└── tests/run-tests.js
```

Brugerfladen ændrer aldrig kortdata direkte. Alle handlinger går gennem `applyAction(state, { type: 'move' | 'deal', … })` i `game.js`, som validerer, udfører og returnerer en ny tilstand.

## Lokal lagring

| Nøgle | Indhold |
|---|---|
| `grejsSpider_save_v1` | Igangværende spil + fortryd-historik |
| `grejsSpider_stats_v1` | Statistik og seneste 30 resultater |
| `grejsSpider_settings_v1` | Indstillinger |

Alle værdier ligger i `{ v: 1, savedAt, data }`. Beskadigede data eller data fra en ukendt version bliver opdaget. Spilleren får en forståelig besked og kan slette dem, uden at spillet crasher.

## Point

Point starter på 500. Hvert træk giver −1, hver uddeling −1, og hver færdig sekvens giver +100. Fortryd gendanner den tidligere score. Scoren vises ikke negativ, medmindre det er slået til i indstillingerne. Pointreglerne ligger alle i `js/scoring.js`.

## Test

```bash
node grejsalley/GrejsSpider/tests/run-tests.js
```

Testene kører i Node uden browser og dækker:

- kortfordeling og blanding
- opstilling
- lovlige og ulovlige træk
- tomme kolonner og uddeling
- færdige sekvenser og sejr
- fortryd og gemning
- beskadigede data
- tips, point, statistik og indstillinger
- en stresstest med 300 tilfældige spil
- et tjek af, at 1-kulørs spil kan vindes ved kun at følge tippene
- løseren: hver løsning spilles igennem med den rigtige spilmotor og skal ende i sejr

Løserens resultater (`node tools/solver-bench.mjs`): den løser ca. 95–100 % af tilfældige 1-kulørs spil, ca. 75–85 % med 2 kulører og ca. 25–30 % med 4 kulører. Hvert forsøg tager 0,03–0,5 sek.
