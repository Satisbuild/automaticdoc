// PeerJS: indlæsning, lobbykoder og fejltekster.
//
// PeerJS Cloud (0.peerjs.com) bruges KUN til signalering – til at to browsere kan
// finde hinanden. Selve partiet sendes derefter direkte mellem browserne over en
// WebRTC-datakanal (eller via et TURN-relæ, hvis netværket kræver det).
//
// Begrænsninger: Den gratis PeerJS Cloud har ingen garanti for oppetid. På nogle
// firma-, skole- og mobilnetværk kan en direkte forbindelse være umulig; så kræves
// en TURN-server. GrejsChess bruger PeerJS' offentlige TURN-servere, som kan være
// overbelastede. Har man sin egen TURN-server, kan den tilføjes i ICE_SERVERS.

export const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
export const PEERJS_SRI = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';

// PeerJS' egne offentlige standardservere (brugernavn/kode er offentligt kendte
// standardværdier fra PeerJS-biblioteket – ikke en hemmelighed).
export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
];

const ID_PREFIX = 'grejschess-v1-';
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // uden 0/O og 1/I/L
export const CODE_RE = /^[A-HJKMNP-Z2-9]{6}$/;

export function makeCode() {
  const a = new Uint32Array(6);
  crypto.getRandomValues(a);
  return [...a].map((n) => ALPHABET[n % ALPHABET.length]).join('');
}

/** Accepterer en kode eller et helt invitationslink. Returnerer koden eller null. */
export function normalizeCode(input) {
  let v = String(input || '').trim();
  const m = v.match(/[?&#](?:room|join)=([A-Za-z0-9-]+)/);
  if (m) v = m[1];
  v = v.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return CODE_RE.test(v) ? v : null;
}

export const peerIdFor = (code) => `${ID_PREFIX}${code}`;

export function inviteLink(code) {
  const url = new URL(location.href);
  url.search = '';
  url.hash = `#/friend?join=${code}`;
  return url.toString();
}

let loading = null;
/** Indlæser PeerJS fra jsDelivr i en fast version med integritetstjek (SRI). */
export function loadPeerJS() {
  if (window.Peer) return Promise.resolve(window.Peer);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = PEERJS_URL;
      sc.integrity = PEERJS_SRI;
      sc.crossOrigin = 'anonymous';
      sc.onload = () => (window.Peer ? resolve(window.Peer) : reject(new Error('PeerJS blev ikke indlæst.')));
      sc.onerror = () => {
        loading = null;
        sc.remove();
        reject(new Error('PeerJS kunne ikke hentes. Spil mod en ven kræver internetforbindelse.'));
      };
      document.head.append(sc);
    });
  }
  return loading;
}

export function describePeerError(err) {
  const map = {
    'browser-incompatible': 'Din browser understøtter ikke WebRTC. Brug en nyere Chrome, Edge, Firefox eller Safari.',
    network: 'Kunne ikke nå signaleringsserveren (PeerJS Cloud). Tjek din internetforbindelse.',
    'server-error': 'Signaleringsserveren svarede med en fejl. Prøv igen om lidt.',
    'socket-error': 'Forbindelsen til signaleringsserveren fejlede.',
    'socket-closed': 'Forbindelsen til signaleringsserveren blev lukket.',
    'ssl-unavailable': 'Siden skal åbnes via HTTPS, for at spil mod en ven virker.',
    'unavailable-id': 'Lobbykoden er optaget.',
    'peer-unavailable': 'Lobbyen blev ikke fundet. Tjek koden, og om din ven stadig har lobbyen åben.',
    webrtc: 'WebRTC-fejl under oprettelse af forbindelsen.',
    timeout: 'Signaleringsserveren svarede ikke i tide.',
  };
  return map[err?.type] || err?.message || 'Ukendt forbindelsesfejl.';
}

/** Åbn en PeerJS-peer (med bestemt id eller tilfældigt). */
export function openPeer(id = null, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const Peer = window.Peer;
    const opts = { debug: 1, config: { iceServers: ICE_SERVERS } };
    const peer = id ? new Peer(id, opts) : new Peer(opts);
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      peer.destroy();
      reject(Object.assign(new Error('timeout'), { type: 'timeout' }));
    }, timeoutMs);
    peer.on('open', () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(peer);
    });
    peer.on('error', (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      peer.destroy();
      reject(err);
    });
  });
}

/** Kort, deterministisk hash af en FEN (FNV-1a, 32 bit) til synkroniseringstjek. */
export function fenHash(fen) {
  let x = 0x811c9dc5;
  for (let i = 0; i < fen.length; i++) {
    x ^= fen.charCodeAt(i);
    x = Math.imul(x, 0x01000193) >>> 0;
  }
  return x.toString(36);
}
