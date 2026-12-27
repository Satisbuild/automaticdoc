// Service worker for automatikhelp.com
//
// - Hele sitet (alle spil og sider) gemmes ved installation, så alt virker offline.
// - Sidens egne filer: network-first, så man altid får nyeste version, når man er online.
// - CDN-biblioteker og Google Fonts: gemmes og bruges fra cachen.
// - Alt andet (fx spillenes servere på *.systematisk.dk) går direkte til nettet og
//   caches ALDRIG - et spil må ikke få en gammel cloud-save serveret, når man er offline.

// <precache> (genereret af tools/update-sw.js - rediger ikke i hånden)
const VERSION = 'f0f5e6a85f';
const PRECACHE = [
  "/",
  "/Automatikteknikker.ico",
  "/DelApps/apps-info.json",
  "/DelApps/apps.json",
  "/DelApps/index.html",
  "/DelApps/",
  "/GrejsOpsparing/css/style.css",
  "/GrejsOpsparing/icon.svg",
  "/GrejsOpsparing/index.html",
  "/GrejsOpsparing/",
  "/GrejsOpsparing/js/calculations.js",
  "/GrejsOpsparing/js/charts.js",
  "/GrejsOpsparing/js/script.js",
  "/GrejsOpsparing/js/storage.js",
  "/GrejsOpsparing/manifest.webmanifest",
  "/GrejsOpsparing/tests/tests.html",
  "/GrejsRadio/css/grejsradio.css",
  "/GrejsRadio/icon.svg",
  "/GrejsRadio/icons/apple-touch-icon.png",
  "/GrejsRadio/icons/icon-192.png",
  "/GrejsRadio/icons/icon-512.png",
  "/GrejsRadio/index.html",
  "/GrejsRadio/",
  "/GrejsRadio/js/app.js",
  "/GrejsRadio/js/media-session.js",
  "/GrejsRadio/js/player.js",
  "/GrejsRadio/js/stations.js",
  "/GrejsRadio/js/storage.js",
  "/GrejsRadio/manifest.webmanifest",
  "/Grejs_Hanball_Build/css/style.css",
  "/Grejs_Hanball_Build/index.html",
  "/Grejs_Hanball_Build/",
  "/Grejs_Hanball_Build/js/app.js",
  "/Grejs_Hanball_Build/js/editor.js",
  "/Grejs_Hanball_Build/js/model.js",
  "/Grejs_Hanball_Build/js/render.js",
  "/Grejs_Hanball_Build/js/storage.js",
  "/Grejs_Hanball_Build/js/templates.js",
  "/Grejs_Hanball_Build/js/ui.js",
  "/Grejs_Hanball_Build/tests/run-tests.js",
  "/Konverter/index.html",
  "/Konverter/",
  "/Konverter/web/konverter.css",
  "/Konverter/web/konverter.js",
  "/Konverter/web/tale-worker.js",
  "/Monster_Energy.html",
  "/PDF_Konverter/kombinere/app.js",
  "/PDF_Konverter/kombinere/index.html",
  "/PDF_Konverter/kombinere/",
  "/PDF_Konverter/kombinere/style.css",
  "/Pressure Drop/index.html",
  "/Pressure Drop/",
  "/assets/home.css",
  "/assets/home.js",
  "/automatikhjælpemidler.html",
  "/filmguide/dc.html",
  "/filmguide/fastfurious.html",
  "/filmguide/harrypotter.html",
  "/filmguide/index.html",
  "/filmguide/",
  "/filmguide/jurassic.html",
  "/filmguide/lotr.html",
  "/filmguide/marvel.html",
  "/filmguide/starwars.html",
  "/filmguide/transformers.html",
  "/grejsalley/Bretspil/assets/icons/favicon.svg",
  "/grejsalley/Bretspil/css/braetspil.css",
  "/grejsalley/Bretspil/css/games.css",
  "/grejsalley/Bretspil/css/lobby.css",
  "/grejsalley/Bretspil/css/responsive.css",
  "/grejsalley/Bretspil/index.html",
  "/grejsalley/Bretspil/",
  "/grejsalley/Bretspil/js/app.js",
  "/grejsalley/Bretspil/js/audio.js",
  "/grejsalley/Bretspil/js/config.js",
  "/grejsalley/Bretspil/js/games/backgammon/backgammon-rules.js",
  "/grejsalley/Bretspil/js/games/backgammon/backgammon-ui.js",
  "/grejsalley/Bretspil/js/games/backgammon/backgammon.js",
  "/grejsalley/Bretspil/js/games/hvem-er-hvem/characters.js",
  "/grejsalley/Bretspil/js/games/hvem-er-hvem/guesswho-rules.js",
  "/grejsalley/Bretspil/js/games/hvem-er-hvem/guesswho-ui.js",
  "/grejsalley/Bretspil/js/games/hvem-er-hvem/guesswho.js",
  "/grejsalley/Bretspil/js/games/ludo/ludo-rules.js",
  "/grejsalley/Bretspil/js/games/ludo/ludo-ui.js",
  "/grejsalley/Bretspil/js/games/ludo/ludo.js",
  "/grejsalley/Bretspil/js/games/registry.js",
  "/grejsalley/Bretspil/js/games/skak/skak-rules.js",
  "/grejsalley/Bretspil/js/games/skak/skak-ui.js",
  "/grejsalley/Bretspil/js/games/skak/skak.js",
  "/grejsalley/Bretspil/js/games/skat/skat-rules.js",
  "/grejsalley/Bretspil/js/games/skat/skat-ui.js",
  "/grejsalley/Bretspil/js/games/skat/skat.js",
  "/grejsalley/Bretspil/js/network/connection-manager.js",
  "/grejsalley/Bretspil/js/network/lobby-manager.js",
  "/grejsalley/Bretspil/js/network/message-protocol.js",
  "/grejsalley/Bretspil/js/network/peer-manager.js",
  "/grejsalley/Bretspil/js/network/reconnect-manager.js",
  "/grejsalley/Bretspil/js/profile.js",
  "/grejsalley/Bretspil/js/router.js",
  "/grejsalley/Bretspil/js/shared/chat.js",
  "/grejsalley/Bretspil/js/shared/dice.js",
  "/grejsalley/Bretspil/js/shared/dom.js",
  "/grejsalley/Bretspil/js/shared/game-base.js",
  "/grejsalley/Bretspil/js/shared/game-ui.js",
  "/grejsalley/Bretspil/js/shared/player-manager.js",
  "/grejsalley/Bretspil/js/shared/rng.js",
  "/grejsalley/Bretspil/js/shared/turn-manager.js",
  "/grejsalley/Bretspil/js/shared/ui.js",
  "/grejsalley/Bretspil/js/shared/validators.js",
  "/grejsalley/Bretspil/js/storage.js",
  "/grejsalley/Bretspil/js/views/home-view.js",
  "/grejsalley/Bretspil/js/views/lobby-view.js",
  "/grejsalley/Bretspil/package.json",
  "/grejsalley/Bretspil/tests/network-sim.js",
  "/grejsalley/Bretspil/tests/run-tests.js",
  "/grejsalley/GREJSALLEY.html",
  "/grejsalley/Grejs-Base-Builder/css/style.css",
  "/grejsalley/Grejs-Base-Builder/index.html",
  "/grejsalley/Grejs-Base-Builder/",
  "/grejsalley/Grejs-Base-Builder/js/art-buildings.js",
  "/grejsalley/Grejs-Base-Builder/js/art-units.js",
  "/grejsalley/Grejs-Base-Builder/js/battle.js",
  "/grejsalley/Grejs-Base-Builder/js/core.js",
  "/grejsalley/Grejs-Base-Builder/js/home.js",
  "/grejsalley/Grejs-Base-Builder/js/render.js",
  "/grejsalley/Grejs-Base-Builder/js/ui.js",
  "/grejsalley/GrejsChess/assets/engine/COPYING-GPL3.txt",
  "/grejsalley/GrejsChess/assets/engine/README-stockfish.js.md",
  "/grejsalley/GrejsChess/assets/engine/stockfish.js",
  "/grejsalley/GrejsChess/assets/engine/stockfish.wasm",
  "/grejsalley/GrejsChess/assets/engine/stockfish.wasm.js",
  "/grejsalley/GrejsChess/assets/icons/logo.svg",
  "/grejsalley/GrejsChess/css/base.css",
  "/grejsalley/GrejsChess/css/board.css",
  "/grejsalley/GrejsChess/css/components.css",
  "/grejsalley/GrejsChess/css/layout.css",
  "/grejsalley/GrejsChess/css/pages.css",
  "/grejsalley/GrejsChess/css/responsive.css",
  "/grejsalley/GrejsChess/css/variables.css",
  "/grejsalley/GrejsChess/index.html",
  "/grejsalley/GrejsChess/",
  "/grejsalley/GrejsChess/js/analysis/classify.js",
  "/grejsalley/GrejsChess/js/analysis/tree.js",
  "/grejsalley/GrejsChess/js/app.js",
  "/grejsalley/GrejsChess/js/chess/active.js",
  "/grejsalley/GrejsChess/js/chess/board-ui.js",
  "/grejsalley/GrejsChess/js/chess/chess-core.js",
  "/grejsalley/GrejsChess/js/chess/clock.js",
  "/grejsalley/GrejsChess/js/chess/game-session.js",
  "/grejsalley/GrejsChess/js/chess/mate-solver.js",
  "/grejsalley/GrejsChess/js/chess/notation.js",
  "/grejsalley/GrejsChess/js/chess/pieces.js",
  "/grejsalley/GrejsChess/js/data/classics.js",
  "/grejsalley/GrejsChess/js/data/endgames.js",
  "/grejsalley/GrejsChess/js/data/lessons.js",
  "/grejsalley/GrejsChess/js/data/openings.js",
  "/grejsalley/GrejsChess/js/data/puzzles.js",
  "/grejsalley/GrejsChess/js/engine/bot-player.js",
  "/grejsalley/GrejsChess/js/engine/bot-profiles.js",
  "/grejsalley/GrejsChess/js/engine/engine-worker.js",
  "/grejsalley/GrejsChess/js/engine/grejs-engine.js",
  "/grejsalley/GrejsChess/js/engine/stockfish-manager.js",
  "/grejsalley/GrejsChess/js/learn/endgame-runner.js",
  "/grejsalley/GrejsChess/js/learn/lesson-player.js",
  "/grejsalley/GrejsChess/js/multiplayer/friend-session.js",
  "/grejsalley/GrejsChess/js/multiplayer/peer.js",
  "/grejsalley/GrejsChess/js/multiplayer/protocol.js",
  "/grejsalley/GrejsChess/js/pages/analysis.js",
  "/grejsalley/GrejsChess/js/pages/bots.js",
  "/grejsalley/GrejsChess/js/pages/friend.js",
  "/grejsalley/GrejsChess/js/pages/game.js",
  "/grejsalley/GrejsChess/js/pages/history.js",
  "/grejsalley/GrejsChess/js/pages/home.js",
  "/grejsalley/GrejsChess/js/pages/learn.js",
  "/grejsalley/GrejsChess/js/pages/licenses.js",
  "/grejsalley/GrejsChess/js/pages/play.js",
  "/grejsalley/GrejsChess/js/pages/practice.js",
  "/grejsalley/GrejsChess/js/pages/puzzles.js",
  "/grejsalley/GrejsChess/js/pages/settings.js",
  "/grejsalley/GrejsChess/js/pages/setup-common.js",
  "/grejsalley/GrejsChess/js/pages/stats.js",
  "/grejsalley/GrejsChess/js/profile/records.js",
  "/grejsalley/GrejsChess/js/puzzles/puzzle-runner.js",
  "/grejsalley/GrejsChess/js/puzzles/puzzle-store.js",
  "/grejsalley/GrejsChess/js/storage.js",
  "/grejsalley/GrejsChess/js/ui/avatars.js",
  "/grejsalley/GrejsChess/js/ui/dom.js",
  "/grejsalley/GrejsChess/js/ui/game-widgets.js",
  "/grejsalley/GrejsChess/js/ui/icons.js",
  "/grejsalley/GrejsChess/js/ui/line-chart.js",
  "/grejsalley/GrejsChess/js/ui/mini-board.js",
  "/grejsalley/GrejsChess/js/ui/sound.js",
  "/grejsalley/GrejsChess/js/ui/ui.js",
  "/grejsalley/GrejsChess/manifest.webmanifest",
  "/grejsalley/GrejsChess/package.json",
  "/grejsalley/GrejsChess/tests/data-tests.js",
  "/grejsalley/GrejsChess/tests/run-tests.js",
  "/grejsalley/GrejsChess/tools/gen-puzzles.js",
  "/grejsalley/GrejsFarm.html",
  "/grejsalley/GrejsFigur.html",
  "/grejsalley/GrejsRally/assets/icon.svg",
  "/grejsalley/GrejsRally/css/rally.css",
  "/grejsalley/GrejsRally/index.html",
  "/grejsalley/GrejsRally/",
  "/grejsalley/GrejsRally/js/account.js",
  "/grejsalley/GrejsRally/js/api.js",
  "/grejsalley/GrejsRally/js/audio.js",
  "/grejsalley/GrejsRally/js/config.js",
  "/grejsalley/GrejsRally/js/core/cars.js",
  "/grejsalley/GrejsRally/js/core/dmath.js",
  "/grejsalley/GrejsRally/js/core/offroad.js",
  "/grejsalley/GrejsRally/js/core/physics.js",
  "/grejsalley/GrejsRally/js/core/progression.js",
  "/grejsalley/GrejsRally/js/core/race.js",
  "/grejsalley/GrejsRally/js/core/replay.js",
  "/grejsalley/GrejsRally/js/core/scenery.js",
  "/grejsalley/GrejsRally/js/core/track.js",
  "/grejsalley/GrejsRally/js/core/tracks.js",
  "/grejsalley/GrejsRally/js/core/version.js",
  "/grejsalley/GrejsRally/js/game.js",
  "/grejsalley/GrejsRally/js/input.js",
  "/grejsalley/GrejsRally/js/main.js",
  "/grejsalley/GrejsRally/js/render/cameraRig.js",
  "/grejsalley/GrejsRally/js/render/carModel.js",
  "/grejsalley/GrejsRally/js/render/effects.js",
  "/grejsalley/GrejsRally/js/render/environments.js",
  "/grejsalley/GrejsRally/js/render/lod.js",
  "/grejsalley/GrejsRally/js/render/props.js",
  "/grejsalley/GrejsRally/js/render/renderer.js",
  "/grejsalley/GrejsRally/js/render/textures.js",
  "/grejsalley/GrejsRally/js/render/trackMesh.js",
  "/grejsalley/GrejsRally/js/scenes.js",
  "/grejsalley/GrejsRally/js/store.js",
  "/grejsalley/GrejsRally/js/ui/dom.js",
  "/grejsalley/GrejsRally/js/ui/hud.js",
  "/grejsalley/GrejsRally/js/ui/icons.js",
  "/grejsalley/GrejsRally/js/ui/raceUi.js",
  "/grejsalley/GrejsRally/js/ui/screens.js",
  "/grejsalley/GrejsRally/js/ui/touch.js",
  "/grejsalley/GrejsRally/js/world.js",
  "/grejsalley/GrejsRally/package.json",
  "/grejsalley/GrejsRally/tests/run-tests.js",
  "/grejsalley/GrejsRally/tools/calibrate.mjs",
  "/grejsalley/GrejsRally/vendor/THREE-LICENSE.txt",
  "/grejsalley/GrejsRally/vendor/three.min.js",
  "/grejsalley/GrejsSpider/assets/icons/logo.svg",
  "/grejsalley/GrejsSpider/css/cards.css",
  "/grejsalley/GrejsSpider/css/responsive.css",
  "/grejsalley/GrejsSpider/css/style.css",
  "/grejsalley/GrejsSpider/index.html",
  "/grejsalley/GrejsSpider/",
  "/grejsalley/GrejsSpider/js/app.js",
  "/grejsalley/GrejsSpider/js/deal-worker.js",
  "/grejsalley/GrejsSpider/js/dealer.js",
  "/grejsalley/GrejsSpider/js/deck.js",
  "/grejsalley/GrejsSpider/js/game.js",
  "/grejsalley/GrejsSpider/js/hints.js",
  "/grejsalley/GrejsSpider/js/rules.js",
  "/grejsalley/GrejsSpider/js/scoring.js",
  "/grejsalley/GrejsSpider/js/settings.js",
  "/grejsalley/GrejsSpider/js/solver-client.js",
  "/grejsalley/GrejsSpider/js/solver.js",
  "/grejsalley/GrejsSpider/js/sound.js",
  "/grejsalley/GrejsSpider/js/statistics.js",
  "/grejsalley/GrejsSpider/js/storage.js",
  "/grejsalley/GrejsSpider/js/ui/board.js",
  "/grejsalley/GrejsSpider/js/ui/dom.js",
  "/grejsalley/GrejsSpider/js/ui/icons.js",
  "/grejsalley/GrejsSpider/js/ui/ui.js",
  "/grejsalley/GrejsSpider/js/views/common.js",
  "/grejsalley/GrejsSpider/js/views/game-view.js",
  "/grejsalley/GrejsSpider/js/views/home.js",
  "/grejsalley/GrejsSpider/js/views/new-game.js",
  "/grejsalley/GrejsSpider/js/views/rules-view.js",
  "/grejsalley/GrejsSpider/js/views/settings-view.js",
  "/grejsalley/GrejsSpider/js/views/stats-view.js",
  "/grejsalley/GrejsSpider/package.json",
  "/grejsalley/GrejsSpider/tests/run-tests.js",
  "/grejsalley/GrejsSpider/tools/solver-bench.mjs",
  "/grejsalley/GrejsSpider/tools/tune.mjs",
  "/grejsalley/GrejsTank/css/style.css",
  "/grejsalley/GrejsTank/index.html",
  "/grejsalley/GrejsTank/",
  "/grejsalley/GrejsTank/js/ai.js",
  "/grejsalley/GrejsTank/js/audio.js",
  "/grejsalley/GrejsTank/js/cloud.js",
  "/grejsalley/GrejsTank/js/game.js",
  "/grejsalley/GrejsTank/js/levels.js",
  "/grejsalley/GrejsTank/js/main.js",
  "/grejsalley/GrejsTank/js/particles.js",
  "/grejsalley/GrejsTank/js/physics.js",
  "/grejsalley/GrejsTank/js/progress.js",
  "/grejsalley/GrejsTank/js/render.js",
  "/grejsalley/GrejsTank/js/save.js",
  "/grejsalley/GrejsTank/js/scenery.js",
  "/grejsalley/GrejsTank/js/tanks.js",
  "/grejsalley/GrejsTank/js/ui.js",
  "/grejsalley/GrejsTank/js/utils.js",
  "/grejsalley/GrejsTank/js/weapons.js",
  "/grejsalley/GrejsTank/js/worlds.js",
  "/grejsalley/GrejsVSZombies/css/style.css",
  "/grejsalley/GrejsVSZombies/index.html",
  "/grejsalley/GrejsVSZombies/",
  "/grejsalley/GrejsVSZombies/js/audio.js",
  "/grejsalley/GrejsVSZombies/js/core.js",
  "/grejsalley/GrejsVSZombies/js/game.js",
  "/grejsalley/GrejsVSZombies/js/main.js",
  "/grejsalley/GrejsVSZombies/js/plants.js",
  "/grejsalley/GrejsVSZombies/js/progression.js",
  "/grejsalley/GrejsVSZombies/js/ui.js",
  "/grejsalley/GrejsVSZombies/js/worlds.js",
  "/grejsalley/GrejsVSZombies/js/zombies.js",
  "/grejsalley/Grejs_Heroes.html",
  "/grejsalley/Lemmings/assets/images/icon.svg",
  "/grejsalley/Lemmings/css/style.css",
  "/grejsalley/Lemmings/index.html",
  "/grejsalley/Lemmings/",
  "/grejsalley/Lemmings/js/abilities.js",
  "/grejsalley/Lemmings/js/audio.js",
  "/grejsalley/Lemmings/js/game.js",
  "/grejsalley/Lemmings/js/input.js",
  "/grejsalley/Lemmings/js/lemming.js",
  "/grejsalley/Lemmings/js/level.js",
  "/grejsalley/Lemmings/js/levels-data.js",
  "/grejsalley/Lemmings/js/main.js",
  "/grejsalley/Lemmings/js/render.js",
  "/grejsalley/Lemmings/js/save.js",
  "/grejsalley/Lemmings/js/themes.js",
  "/grejsalley/Lemmings/js/ui.js",
  "/grejsalley/Lemmings/tools/verify.js",
  "/grejsalley/SuperGrejs/assets/images/icon.svg",
  "/grejsalley/SuperGrejs/css/game.css",
  "/grejsalley/SuperGrejs/css/menu.css",
  "/grejsalley/SuperGrejs/css/style.css",
  "/grejsalley/SuperGrejs/index.html",
  "/grejsalley/SuperGrejs/",
  "/grejsalley/SuperGrejs/js/api.js",
  "/grejsalley/SuperGrejs/js/app.js",
  "/grejsalley/SuperGrejs/js/art.js",
  "/grejsalley/SuperGrejs/js/audio.js",
  "/grejsalley/SuperGrejs/js/auth.js",
  "/grejsalley/SuperGrejs/js/bosses.js",
  "/grejsalley/SuperGrejs/js/characters.js",
  "/grejsalley/SuperGrejs/js/config.js",
  "/grejsalley/SuperGrejs/js/entities.js",
  "/grejsalley/SuperGrejs/js/game.js",
  "/grejsalley/SuperGrejs/js/input.js",
  "/grejsalley/SuperGrejs/js/levels-data.js",
  "/grejsalley/SuperGrejs/js/levels.js",
  "/grejsalley/SuperGrejs/js/physics.js",
  "/grejsalley/SuperGrejs/js/player.js",
  "/grejsalley/SuperGrejs/js/powerups.js",
  "/grejsalley/SuperGrejs/js/renderer.js",
  "/grejsalley/SuperGrejs/js/ui.js",
  "/grejsalley/SuperGrejs/js/util.js",
  "/grejsalley/SuperGrejs/manifest.webmanifest",
  "/grejsalley/cross_grejsworld_3d.html",
  "/grejsalley/dybe-gruber-deluxe.html",
  "/grejsalley/grejs-blasters.html",
  "/grejsalley/grejs-combat.html",
  "/grejsalley/grejs-crush.html",
  "/grejsalley/grejs-factory.html",
  "/grejsalley/grejs-forge.html",
  "/grejsalley/grejs-jetpack.html",
  "/grejsalley/grejs-nights.html",
  "/grejsalley/grejs-rider-3d.html",
  "/grejsalley/grejs-sport.html",
  "/grejsalley/grejsman-2d-kombat.html",
  "/grejsalley/img/grejs-base-builder.jpg",
  "/grejsalley/img/grejs-braetspil.svg",
  "/grejsalley/img/grejs-chess.svg",
  "/grejsalley/img/grejs-lemmings.svg",
  "/grejsalley/img/grejs-rally.jpg",
  "/grejsalley/img/grejs-spider.svg",
  "/grejsalley/img/grejs-tanks-logo-neon.png",
  "/grejsalley/img/grejs-tanks-logo.png",
  "/grejsalley/img/grejs-vs-zombies.jpg",
  "/grejsalley/img/super-grejs.png",
  "/grejsalley/klassisk_neon_tetris.html",
  "/grejsalley/neon_snake.html",
  "/grejsalley/tap_tap_shots.html",
  "/grejsalley/tetris.js",
  "/icons/icon-180.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/index.html",
  "/manifest.webmanifest"
];
// </precache>

const CACHE = 'automatikhelp-' + VERSION;
const RUNTIME = 'automatikhelp-runtime';

const CDN = [
  'https://cdn.tailwindcss.com',
  'https://cdnjs.cloudflare.com/ajax/libs/matter-js/0.19.0/matter.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
  // Konverter og PDF Konverter
  'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js',
  // GrejsOpsparing
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js',
];
const CDN_HOSTS = ['cdn.tailwindcss.com', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const NETWORK_TIMEOUT = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Én fil, der fejler, må ikke stoppe resten.
    await Promise.allSettled(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
    const runtime = await caches.open(RUNTIME);
    await Promise.allSettled(CDN.map(async (url) => {
      if (await runtime.match(url)) return;
      const res = await fetch(new Request(url, { mode: 'no-cors' }));
      await runtime.put(url, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE && k !== RUNTIME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    event.respondWith(networkFirst(event, req));
  } else if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(event, req));
  }
  // Alt andet (API-kald osv.) håndteres ikke her og går direkte til nettet.
});

async function networkFirst(event, req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await withTimeout(fetch(req), NETWORK_TIMEOUT);
    if (res.ok) event.waitUntil(cache.put(req, res.clone()));
    return res;
  } catch (e) {
    // ignoreSearch: filer med ?v=... (cache-busting) findes i precachen uden query
    const cached = await cache.match(req, { ignoreSearch: true })
      || await caches.match(req, { ignoreSearch: true });
    if (cached) return cached;
    if (req.mode === 'navigate') {
      const home = await cache.match('/');
      if (home) return home;
    }
    return Response.error();
  }
}

async function staleWhileRevalidate(event, req) {
  const cache = await caches.open(RUNTIME);
  const cached = await cache.match(req);
  const update = fetch(req).then((res) => {
    if (res.ok || res.type === 'opaque') return cache.put(req, res.clone()).then(() => res);
    return res;
  });
  if (cached) {
    event.waitUntil(update.catch(() => {}));
    return cached;
  }
  return update;
}

// Hvis nettet "hænger" (dårlig wifi), skal vi hurtigt falde tilbage til cachen.
function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}
