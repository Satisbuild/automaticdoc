# GrejsRally

3D-rallyspil i Trackmania-stil til GrejsAlley. Ren statisk frontend (ES-moduler + Three.js) –
ingen byggetrin. Backend (konti, leaderboards, ghosts) ligger i `Desktop/Codening/Backend/GrejsRally`.

## Kør lokalt

Server mappen over en hvilken som helst statisk webserver (ES-moduler virker ikke fra `file://`),
fx VS Code Live Server på port 5500, og åbn `grejsalley/GrejsRally/index.html`.
Uden backend kører spillet i gæstetilstand: alt virker, men tider gemmes kun i browseren.

```bash
npm test        # fysik, baner, replay-determinisme og progression (kører også i pre-commit)
```

## Struktur

| Mappe | Indhold |
|---|---|
| `js/core/` | **Delt kerne** (også brugt af serveren): deterministisk fysik (120 Hz), banedefinitioner, løbslogik, replay-format, biler/kosmetik og progression |
| `js/render/` | Three.js: renderer, banegeometri, bilmodeller, kamera, effekter, procedurale teksturer |
| `js/ui/` | Menuer, HUD, pause/resultater |
| `js/game.js` | Selve løbet (fast tidsskridt, input-optagelse, ghost) |
| `js/account.js`, `js/api.js` | Konto, synkronisering og kø af ikke-indsendte løb |
| `vendor/three.min.js` | Three.js r188 (MIT) |

## Vigtige regler

- **Alle biler har identisk fysik.** Der findes ét `PHYSICS`-objekt i `js/core/physics.js`; bilkataloget
  indeholder kun udseende, og testene fejler hvis det ændres.
- Klienten sender ikke en tid, men en komprimeret input-replay. Serveren genberegner løbet med samme kerne.
- Ændres `js/core/` (fysik eller baner):
  1. hæv `SIM_VERSION` i `js/core/version.js`,
  2. kør `node tools/calibrate.mjs` (opdaterer `GOLDEN` i testene og `MEDALS` i `tracks.js`),
  3. kør `npm run sync-core` i backend-mappen.
- Version 2.0 (`SIM_VERSION = 2`): åben verden uden bander, græs/grus/mudder-underlag, smutveje og
  forhindringer (træer, sten, gårde). Rekorder er gemt pr. `SIM_VERSION`, så gamle tider fra version 1
  sammenlignes ikke med de nye baner (leaderboards starter forfra).
- Smutveje (`branches` i `tracks.js`) valideres ved opbygning: de må ikke springe et checkpoint over.
- Mobil: touch-knapper vises automatisk på touch-skærme (Indstillinger > Styring), grafikken står på
  "Auto" (lav på mobil) og opløsningen sænkes dynamisk, hvis billedraten falder.

## Ny bane

Tilføj en definition i `js/core/tracks.js` (segmenter: `straight`/`turn` med `dy`, `width`, `bank`,
`surface`, `gap`, `cp`; samt `branches`, `scenery`, `offroad`/`shoulder` - se kommentaren øverst i filen). Testene kontrollerer automatisk at banen er kørbar og kan gennemføres af autopiloten.

## Backend-adresse

`js/config.js` – `PROD_API` sættes til den hostede backends `/api`-adresse. Lokalt bruges
`http://127.0.0.1:3002/api`. Der ligger ingen hemmeligheder i frontenden.
