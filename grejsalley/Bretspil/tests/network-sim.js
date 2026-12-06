// Simulerer multiplayer i Node: rigtige HostSession/GuestSession, men med
// in-memory "DataConnections" i stedet for PeerJS/WebRTC.
// Kør:  node grejsalley/Bretspil/tests/network-sim.js

import assert from 'node:assert/strict';

// --- minimale browser-stubs ---
globalThis.window = { addEventListener() {}, removeEventListener() {} };
const memStore = new Map();
globalThis.localStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v)),
  removeItem: (k) => memStore.delete(k),
};

const { HostSession, GuestSession } = await import('../js/network/lobby-manager.js');
const { MSG, makeMessage } = await import('../js/network/message-protocol.js');
const ludo = (await import('../js/games/ludo/ludo.js')).default;
const gw = (await import('../js/games/hvem-er-hvem/guesswho.js')).default;
const skat = (await import('../js/games/skat/skat.js')).default;
const skak = (await import('../js/games/skak/skak.js')).default;

const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));

/** Falsk DataConnection-par. Data sendes som JSON, ligesom serialization:'json'. */
function makePair() {
  const mk = () => ({ handlers: {}, open: false, peerConnection: null, other: null });
  const a = mk();
  const b = mk();
  a.other = b;
  b.other = a;
  for (const c of [a, b]) {
    c.on = (ev, cb) => ((c.handlers[ev] ||= []).push(cb));
    c.emit = (ev, arg) => (c.handlers[ev] || []).forEach((cb) => cb(arg));
    c.send = (data) => {
      if (!c.open) return;
      const json = JSON.stringify(data);
      setTimeout(() => c.other.open && c.other.emit('data', JSON.parse(json)), 1);
    };
    c.close = () => {
      if (!c.open) return;
      c.open = false;
      c.emit('close');
      setTimeout(() => {
        if (c.other.open) {
          c.other.open = false;
          c.other.emit('close');
        }
      }, 1);
    };
  }
  return [a, b];
}

const registry = new Map();
class FakePM extends EventTarget {
  constructor(id) {
    super();
    this.id = id;
    this.isOpen = true;
    registry.set(id, this);
  }
  async connect(remoteId) {
    const host = registry.get(remoteId);
    if (!host) throw Object.assign(new Error('Lobbyen blev ikke fundet.'), { type: 'peer-unavailable' });
    const [g, hconn] = makePair();
    host.dispatchEvent(new CustomEvent('connection', { detail: hconn }));
    await tick(2);
    g.open = true;
    hconn.open = true;
    hconn.emit('open');
    return g;
  }
}

let passed = 0;
let failed = 0;
async function test(name, fn) {
  registry.clear();
  try {
    await fn();
    passed++;
  } catch (err) {
    failed++;
    console.error(`✗ ${name}\n   ${err.stack}`);
  }
}

const prof = (name) => ({ name, avatar: '🦊', color: '#2fbf9b' });

async function setupLobby(game, guestNames) {
  const hostPm = new FakePM('GREJS-HOST-0001');
  const host = new HostSession({ pm: hostPm, profile: prof('Vært'), clientId: 'HOSTID000001', game });
  const guests = [];
  for (const [i, n] of guestNames.entries()) {
    const pm = new FakePM(`GREJS-GST${i}-0001`);
    const g = new GuestSession({ pm, profile: prof(n), clientId: `GUEST${i}0000000`.slice(0, 12), roomId: hostPm.id });
    await g.join();
    guests.push(g);
  }
  await tick(20);
  return { host, guests, hostPm };
}

await test('Join, spillerliste og chat', async () => {
  const { host, guests } = await setupLobby(ludo, ['Anna', 'Bo']);
  assert.equal(host.view.players.length, 3);
  assert.equal(guests[0].view.players.length, 3);
  assert.equal(guests[1].view.hostId, 'HOSTID000001');
  guests[0].sendChat('<img src=x onerror=alert(1)> hej');
  await tick(20);
  const last = guests[1].view.chat.at(-1);
  assert.equal(last.name, 'Anna');
  assert.ok(last.text.includes('<img'), 'tekst bevares som ren tekst (vises med textContent)');
});

await test('Klar-status og start kræver alle klar', async () => {
  const { host, guests } = await setupLobby(ludo, ['Anna']);
  assert.equal(host.canStart().ok, false);
  guests[0].setReady(true);
  await tick(20);
  assert.equal(host.canStart().ok, true);
  host.updateSettings({ blockades: false });
  await tick(20);
  assert.equal(host.view.players[1].ready, false, 'ændrede regler nulstiller klar');
  assert.equal(guests[0].view.settings.blockades, false);
  guests[0].setReady(true);
  await tick(20);
  host.startGame();
  await tick(20);
  assert.equal(guests[0].view.phase, 'game');
  assert.ok(guests[0].view.game.pub.seats, 'gæsten fik den offentlige tilstand');
});

await test('Træk valideres hos værten; ulovlige afvises', async () => {
  const { host, guests } = await setupLobby(ludo, ['Anna']);
  guests[0].setReady(true);
  await tick(20);
  host.updateSettings({ randomStart: false });
  guests[0].setReady(true);
  await tick(20);
  host.startGame();
  await tick(20);
  // Værten starter (randomStart=false). Gæsten prøver at slå uden at have tur.
  let rejected = null;
  guests[0].addEventListener('toast', (e) => (rejected = e.detail.text));
  guests[0].act({ type: 'roll' });
  await tick(20);
  assert.equal(rejected, 'Det er ikke din tur.');
  const before = host.view.game.version;
  host.act({ type: 'roll' });
  await tick(20);
  assert.equal(guests[0].view.game.version, before + 1, 'gæsten fik opdateringen');
  // Forfalsket afsender: gæsten sender en besked med værtens playerId.
  const forged = makeMessage(MSG.GAME_ACTION, { roomId: host.view.roomId, playerId: 'HOSTID000001', payload: { action: { type: 'roll' } }, requestId: 'X1' });
  const v = host.version;
  guests[0].link.send(forged);
  await tick(20);
  assert.equal(host.version, v, 'beskeder med falsk afsender ignoreres');
});

await test('Private data sendes kun til den rette spiller', async () => {
  const { host, guests } = await setupLobby(gw, ['Anna']);
  const seen = [];
  const origSend = guests[0].link.conn.other.send; // værtens side af forbindelsen
  guests[0].link.conn.other.send = (data) => {
    seen.push(JSON.stringify(data));
    origSend(data);
  };
  guests[0].setReady(true);
  await tick(20);
  host.startGame();
  await tick(20);
  host.act({ type: 'choose', charId: 17 });
  guests[0].act({ type: 'choose', charId: 4 });
  await tick(30);
  assert.equal(guests[0].view.game.priv.secret, 4);
  assert.equal(host.view.game.priv.secret, 17);
  const leaked = seen.some((s) => /"secret":17/.test(s) || /"secrets"/.test(s));
  assert.equal(leaked, false, 'værtens hemmelige figur blev aldrig sendt til gæsten');
});

await test('Skat: ingen modtager andres kort eller skatten', async () => {
  const { host, guests } = await setupLobby(skat, ['Anna', 'Bo']);
  const seen = [];
  const hostSide = guests[0].link.conn.other;
  const orig = hostSide.send;
  hostSide.send = (data) => {
    seen.push(JSON.stringify(data));
    orig(data);
  };
  guests.forEach((g) => g.setReady(true));
  await tick(20);
  host.startGame();
  await tick(30);
  const me = guests[0].view.myId;
  const st = host.state;
  assert.deepEqual(guests[0].view.game.priv.hand.sort(), st.hands[me].slice().sort());
  const others = [...st.players.filter((p) => p !== me).flatMap((p) => st.hands[p]), ...st.skat];
  const leaked = others.filter((c) => seen.some((s) => s.includes(`"${c}"`)));
  assert.deepEqual(leaked, [], 'fremmede kort/skat blev aldrig sendt til gæsten');
});

await test('Skak: træk over netværket, ulovlige afvises, remis giver uafgjort', async () => {
  const { host, guests } = await setupLobby(skak, ['Anna']);
  host.updateSettings({ colors: 'guest' });
  guests[0].setReady(true);
  await tick(20);
  host.startGame();
  await tick(30);
  const g = guests[0];
  assert.equal(g.view.game.pub.players[0], g.view.myId, 'gæsten spiller hvid');
  let rejected = null;
  g.addEventListener('toast', (e) => (rejected = e.detail.text));
  g.act({ type: 'move', from: 12, to: 36 }); // e2–e5 er ulovligt
  await tick(20);
  assert.equal(rejected, 'Det træk er ikke lovligt.');
  g.act({ type: 'move', from: 12, to: 28 }); // e4
  await tick(20);
  assert.equal(host.view.game.pub.history[0].san, 'e4');
  host.act({ type: 'offerDraw' });
  await tick(20);
  assert.equal(g.view.game.pub.drawOffer, 'b');
  g.act({ type: 'acceptDraw' });
  await tick(30);
  assert.deepEqual(g.view.result.winners, []);
  assert.match(g.view.result.text, /Remis efter aftale/);
});

await test('Fuld lobby og spil i gang afviser nye spillere', async () => {
  const { hostPm } = await setupLobby(gw, ['Anna']);
  const pm = new FakePM('GREJS-LATE-0001');
  const late = new GuestSession({ pm, profile: prof('Sen'), clientId: 'LATECOMER001', roomId: hostPm.id });
  await assert.rejects(late.join(), /fuld/);
});

await test('Kick fjerner spilleren og afslutter gæstens session', async () => {
  const { host, guests } = await setupLobby(ludo, ['Anna', 'Bo']);
  let ended = null;
  guests[1].addEventListener('ended', (e) => (ended = e.detail.message));
  host.kick(guests[1].view.myId);
  await tick(400);
  assert.equal(host.view.players.length, 2);
  assert.match(ended, /fjernet/);
});

await test('Genforbindelse under spil får den aktuelle tilstand', async () => {
  const { host, guests } = await setupLobby(ludo, ['Anna']);
  guests[0].setReady(true);
  await tick(20);
  host.startGame();
  await tick(20);
  let sawReconnecting = false;
  guests[0].addEventListener('change', () => {
    if (guests[0].view.connection === 'reconnecting') sawReconnecting = true;
  });
  // Forbindelsen ryger, og værtens spil går videre imens.
  guests[0].link.conn.close();
  host.act({ type: 'roll' });
  await tick(60);
  assert.ok(sawReconnecting, 'gæsten viste "genopretter forbindelse"');
  assert.ok(host.view.chat.some((c) => c.system && /mistede forbindelsen/.test(c.text)), 'værten så at gæsten var væk');
  assert.equal(guests[0].view.connection, 'connected');
  assert.equal(host.view.players[1].connected, true);
  assert.equal(guests[0].view.game.version, host.view.game.version, 'gæsten har den nyeste tilstand');
});

await test('Værten gendanner et gemt spil, og gæsten kommer ind igen', async () => {
  const { host, guests, hostPm } = await setupLobby(ludo, ['Anna']);
  guests[0].setReady(true);
  await tick(20);
  host.startGame();
  await tick(20);
  host.act({ type: 'roll' });
  await tick(20);
  const saved = {
    roomId: hostPm.id,
    gameId: 'grejsludo',
    hostId: host.view.hostId,
    savedAt: Date.now(),
    players: host.view.players.map(({ id, name, avatar, color, isHost }) => ({ id, name, avatar, color, isHost })),
    settings: host.view.settings,
    state: host.state,
    version: host.version,
  };
  const guestId = guests[0].view.myId;
  host.dispose();
  guests[0].dispose();
  registry.clear();
  // "Genindlæst" vært med samme lobby-ID – men et NYT fane-id (sessionStorage tabt).
  const pm2 = new FakePM(saved.roomId);
  const restored = new HostSession({ pm: pm2, profile: prof('Vært'), clientId: 'NEWTABID0001', game: ludo, restore: saved });
  assert.equal(restored.view.myId, saved.hostId, 'værten beholder sit spiller-id');
  assert.equal(restored.view.phase, 'game');
  assert.equal(restored.player(guestId).connected, false);
  const g2 = new GuestSession({ pm: new FakePM('GREJS-GST0-0002'), profile: prof('Anna'), clientId: guestId, roomId: saved.roomId });
  await g2.join();
  await tick(30);
  assert.equal(g2.view.phase, 'game');
  assert.deepEqual(g2.view.game.pub.pieces, saved.state.pieces, 'gæsten fik den gendannede stilling');
  assert.equal(restored.player(guestId).connected, true);
});

await test('Værten forlader lobbyen → gæsterne får besked', async () => {
  const { host, guests } = await setupLobby(ludo, ['Anna']);
  let ended = null;
  guests[0].addEventListener('ended', (e) => (ended = e.detail.message));
  host.leave();
  await tick(400);
  assert.match(ended, /lukket/);
});

await test('Forkert lobbykode giver en forståelig fejl', async () => {
  const pm = new FakePM('GREJS-GUES-0009');
  const g = new GuestSession({ pm, profile: prof('X'), clientId: 'NOBODY000001', roomId: 'GREJS-NONE-0000' });
  await assert.rejects(g.join(), /ikke fundet/);
  g.dispose();
});

console.log(`\n${passed} bestået, ${failed} fejlet`);
process.exit(failed ? 1 : 0);
