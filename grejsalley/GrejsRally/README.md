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
  2. opdater `GOLDEN` i `tests/run-tests.js` (og evt. `MEDALS` i `tracks.js`),
  3. kør `npm run sync-core` i backend-mappen.

## Ny bane

Tilføj en definition i `js/core/tracks.js` (segmenter: `straight`/`turn` med `dy`, `width`, `bank`,
`surface`, `gap`, `cp`). Testene kontrollerer automatisk at banen er kørbar og kan gennemføres af autopiloten.

## Backend-adresse

`js/config.js` – `PROD_API` sættes til den hostede backends `/api`-adresse. Lokalt bruges
`http://127.0.0.1:3002/api`. Der ligger ingen hemmeligheder i frontenden.
