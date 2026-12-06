# GrejsAlley Brætspil

Online brætspil for vennerne – hver på sin egen computer – direkte i browseren.
Siden ligger under GrejsAlley (`grejsalley/Bretspil/`) og åbnes fra kortet **GrejsAlley Brætspil** på `grejsalley/GREJSALLEY.html`.

Ren statisk side: HTML, CSS og JavaScript-moduler. Ingen backend, ingen database, ingen build.

## Status

| Spil | Status |
|---|---|
| GrejsLudo (2–4) | ✅ Spilbart |
| GrejsSkak (2) | ✅ Spilbart (alle FIDE-regler, dansk notation, flad og 3D-visning) |
| GrejsSkat (3) | ✅ Spilbart (dansk Skat efter ISkO-reglerne, valgfri Seeger-pointtælling) |
| GrejsHvemErHvem (2) | ✅ Spilbart (rødt og blåt bræt – man kan se, hvor mange rammer modstanderen har vendt ned) |
| GrejsBackgammon (2) | ✅ Spilbart (uden doubling cube) |
| GrejsPartners (4) | 🚧 Under udvikling – vises som "Kommer snart" |
| GrejsMatador (2–6) | 🚧 Under udvikling |

## Sådan virker forbindelsen

- **PeerJS 1.5.5** (versionslåst via jsDelivr med SRI-integritetstjek) oven på WebRTC DataChannels.
- **PeerJS Cloud** bruges *kun til signalering*, dvs. til at browserne kan finde hinanden. Spildata sendes derefter direkte mellem browserne – på strenge netværk via et TURN-relæ (PeerJS' offentlige TURN-servere, se `js/config.js`).
- **Lobbykoden er værtens rigtige PeerJS-ID** (fx `GREJS-K7M2-QX4P`), så der er ingen database, der skal oversætte koder. Er et ID optaget, laves et nyt automatisk.
- **Invitationslink:** `…/grejsalley/Bretspil/?room=GREJS-K7M2-QX4P&game=grejsludo`. Gæsten vælger navn og forbinder.
- **Host-authoritative stjernenet:** hver gæst har én forbindelse til værten. Gæster sender kun *anmodninger* (`GAME_ACTION`); værten validerer dem i spillets regelmotor og sender:
  - `GAME_STATE_UPDATE` – offentlig tilstand (samme til alle)
  - `PRIVATE_STATE_UPDATE` – kun det, den enkelte spiller må se (fx den hemmelige figur i Hvem er hvem)
- Alle beskeder har `type`, `roomId`, `playerId`, `seq`, `requestId` og `payload` og valideres ved modtagelse (type, størrelse, afsender). Dubletter og gamle beskeder smides væk.
- **Genforbindelse:** gæster prøver selv at forbinde igen i op til 2 minutter og får den aktuelle tilstand. En gæst, der genindlæser fanen, kommer automatisk ind igen (fane-id i `sessionStorage`).
- **Værten genindlæser:** værtens spil gemmes løbende i `localStorage`. På forsiden kan værten vælge *Gendan spil*, hvorefter samme lobby-ID åbnes igen, og gæsterne kan genforbinde.

> Dette er lavet til spil mellem venner. Værten har hele spiltilstanden i sin browser og *kan* i princippet se alt – det er ikke en snydesikker konkurrenceplatform.

## Lokal lagring

| Nøgle | Indhold |
|---|---|
| `grejsBraetspil_profile_v1` | navn, avatar, farve |
| `grejsBraetspil_settings_v1` | lyd, senest valgte spil |
| `grejsBraetspil_stats_v1` | antal spil og sejre (i alt og pr. spil) |
| `grejsBraetspil_savedGames_v1` | værtens seneste spil (til gendannelse) |
| `grejsBraetspil_client_v1` *(sessionStorage)* | fanens spiller-id |
| `grejsBraetspil_session_v1` *(sessionStorage)* | lobbyen fanen er gæst i |

Ugyldig JSON ignoreres, og data har en versionsnøgle (`v`) til senere migrering. "Nulstil lokale data" på forsiden sletter alt.

## Filstruktur

```text
grejsalley/Bretspil/
├── index.html
├── css/            braetspil.css · lobby.css · games.css · responsive.css
├── assets/icons/   favicon.svg
├── js/
│   ├── app.js            opstart og navigation
│   ├── router.js         visninger og invitationslinks
│   ├── config.js         PeerJS/ICE-opsætning og grænser
│   ├── storage.js        localStorage/sessionStorage
│   ├── profile.js        profildialog
│   ├── audio.js          små lyde via Web Audio
│   ├── network/          peer-manager · connection-manager · lobby-manager · message-protocol · reconnect-manager
│   ├── shared/           game-base · game-ui (spilskal) · chat · dice · turn-manager · player-manager · validators · ui · dom · rng
│   ├── views/            home-view · lobby-view
│   └── games/
│       ├── registry.js   alle spil, illustrationer og status
│       ├── ludo/         ludo.js · ludo-rules.js · ludo-ui.js
│       ├── hvem-er-hvem/ guesswho.js · guesswho-rules.js · guesswho-ui.js · characters.js
│       ├── skat/         skat.js · skat-rules.js · skat-ui.js
│       ├── skak/         skak.js · skak-rules.js · skak-ui.js
│       └── backgammon/   backgammon.js · backgammon-rules.js · backgammon-ui.js
└── tests/
    ├── run-tests.js      regelmotorer, protokol og lobbykoder
    └── network-sim.js    lobby/multiplayer med rigtige sessioner over falske forbindelser
```

Coverbilledet til GrejsAlley-kortet ligger i `grejsalley/img/grejs-braetspil.svg`.

## Tests

Regelmotorerne kender intet til DOM eller netværk og testes direkte i Node (18+): Skakmotoren tjekkes desuden med kendte "perft"-tal (antal lovlige træk i fem standardstillinger), som fanger fejl i rokade, en passant, forvandling og bundne brikker.

```bash
node grejsalley/Bretspil/tests/run-tests.js
node grejsalley/Bretspil/tests/network-sim.js
```

`network-sim.js` kører de rigtige `HostSession`/`GuestSession` over in-memory-forbindelser og tjekker bl.a. join, klar-status, start, afvisning af ulovlige og forfalskede træk, at hemmelige data (figuren i Hvem er hvem, kort og skat i Skat) ikke sendes til modstanderne, kick, genforbindelse og gendannelse af værtens spil.

**Skal stadig testes manuelt i rigtige browsere:** to computere på samme og forskellige netværk, mobilvisning, og Chrome/Edge på Windows.

## Køre lokalt

WebRTC kræver et sikkert miljø: **HTTPS** online, eller `http://localhost` lokalt. Siden kan ikke åbnes direkte som fil (`file://`), fordi den bruger ES-moduler. Start fx en lokal server i repo-roden og åbn `http://localhost:PORT/grejsalley/Bretspil/`. Åbn to faner (eller to browsere) for at teste vært og gæst.

## Tilføj et nyt spil

1. Lav `js/games/<navn>/` med en regelmotor (`setup`, `applyAction`, `getPublicState`, `getPrivateState`, `getResult` – se kontrakten i `js/shared/game-base.js`), en `createUI` og et modul, der samler dem med `rulesHelp`, `statusText`, `turnPlayer` og `playerSummary`.
2. Sæt `status: 'ready'` og `load: () => import(...)` i `js/games/registry.js`.
3. Skriv tests i `tests/run-tests.js`.

Lobby, chat, forbindelse, genforbindelse, turmarkering, regelhjælp og sejrsskærm er fælles og virker automatisk.

## Kendte begrænsninger

- Lukker værten siden, stopper spillet for alle, indtil værten gendanner det fra forsiden.
- Under et spil kan nye spillere ikke komme ind – kun spillere, der allerede var med, kan genforbinde.
- PeerJS Cloud er en gratis offentlig tjeneste uden garanti for oppetid. Ved behov kan en egen PeerServer angives i `js/config.js` (`PEER_OPTIONS`).
- Backgammon er uden doubling cube.
- I Hvem er hvem besvares egne fritekst-spørgsmål af modstanderen selv (på tillid). Hurtigspørgsmålene besvares altid korrekt af værten.
