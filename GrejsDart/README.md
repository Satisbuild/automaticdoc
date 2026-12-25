# Grejs Dart

Dart-app til iPhone, lavet i almindelig HTML, CSS og JavaScript. Den virker uden server og uden internet efter første besøg (PWA). Alle data ligger i `localStorage` på telefonen.

## Funktioner

- **Spil:** 301, 401, 501, 701, 1001, egen startscore, Cricket og Around the Clock
- **Regler:** Double Out, Straight Out og Master Out med korrekt bust (under 0, 1 tilbage, 0 uden double). Legs og sets, hvor den startende spiller skifter hvert leg.
- **Pointregistrering:** samlet score (`45 ENTER`), enkelte pile (`15 + 10 + 20 ENTER`) og felter (`20 DOBBELT`, `T 2 0`, Bull, Bullseye, Miss). Metoderne kan kombineres i samme tur. Der er også hurtigknapper til de mest brugte scorer.
- **Fortryd og ret:** Fortryd fjerner sidste tur. Tidligere ture kan rettes fra historikken, både under kampen og i kamphistorikken, og kampen regnes igennem igen bagefter.
- **Checkout-forslag** efter den valgte afslutningsregel. Forslagene opdateres for hver pil, du indtaster.
- **Fælles tavle:** stor scorevisning, som alle omkring skiven kan se
- **Spillerprofiler** med avatar, farve eller foto. Statistik: kampe, sejre, sejrsprocent, gennemsnit, første 9, højeste score, 180/140+/100+, afslutninger, højeste checkout og bedste leg.
- **Statistik og sammenligning** med rekorder, rangliste og indbyrdes opgør
- **Kamphistorik** med alle kast og mulighed for at slette en kamp
- **Backup:** eksport og import af JSON samt nulstilling, altid med bekræftelse
- **PWA:** kan tilføjes til hjemmeskærmen, viser fuld skærm, holder skærmen tændt under en kamp og virker offline

## Opbygning

```
GrejsDart/
├── index.html, manifest.webmanifest, service-worker.js
├── assets/icons/            appikoner (PNG genereres af scripts/make-icons.js)
├── css/style.css            design
├── css/responsive.css       små skærme, liggende format, tablet
├── js/util.js               hjælpefunktioner
├── js/darts.js              pile: værdi, gyldighed, etiketter
├── js/checkout.js           checkout-forslag (beregnes, ingen tabel)
├── js/games/registry.js     register over spil
├── js/games/x01.js          301/501/… med bust-regler
├── js/games/cricket.js
├── js/games/around-clock.js
├── js/match.js              kamp = opsætning + liste af ture; alt andet afspilles
├── js/statistics.js         statistik beregnet ud fra gemte kampe
├── js/storage.js            localStorage, backup og gendannelse
├── js/ui.js                 dialoger, toasts, avatarer, lyd, konfetti
├── js/keypad.js             tastaturet
├── js/turn-editor.js        checkout-dialog, ret tur, kastliste
├── js/views/*.js            siderne (forside, opsætning, kamp, spillere, statistik, historik, indstillinger)
├── js/app.js                router, bundnavigation, service worker
└── scripts/                 tests, versionering og ikoner
```

**Event sourcing:** En kamp gemmes som opsætning plus de ture, der er indtastet. Resterende point, hvem der kaster, legs, sets, vinder og statistik beregnes ved at afspille turene forfra (`GD.Match.replay`). Derfor kan man fortryde og rette ture uden at ødelægge resten af kampen, og statistikken er altid i overensstemmelse med de gemte kampe.

## Tilføj et nyt spil (fx Killer, Shanghai, Halve-It)

1. Lav `js/games/mit-spil.js`, der kalder `GD.Games.register({...})` med `id`, `name`, `input`, `normalize`, `describe`, `newLeg`, `applyTurn`, `value`, `compare`, `emptyStats`, `addStats` og `average`. Se kommentaren i `js/games/registry.js` og brug `cricket.js` som skabelon.
2. Indlæs filen i `index.html`.
3. Tilføj spillet til `PRESETS` i `js/views/setup.js`.

Tastaturet findes i tre udgaver: `score`, `cricket` og `clock`. Et nyt spil kan genbruge en af dem.

## Udvikling

```
node GrejsDart/scripts/run-tests.js             # tester spillogikken
node GrejsDart/scripts/stamp-service-worker.js  # versionerer filer til offline-cache
node GrejsDart/scripts/make-icons.js            # tegner PNG-ikonerne igen
```

Pre-commit-hooken (`.githooks/pre-commit`) kører testene og versioneringen automatisk.

## iPhone

Åbn siden i Safari, tryk på **Del** og vælg **Føj til hjemmeskærm**. Som installeret app beholder iPhone dataene, selvom appen ikke bruges i lang tid. I almindelig Safari kan iOS slette data fra sider, der ikke har været besøgt i en periode. Tag derfor en backup en gang imellem under Indstillinger.
