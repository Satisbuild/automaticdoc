// Fælles konfiguration for GrejsAlley Brætspil.
//
// PeerJS indlæses fra jsDelivr i en fast, versionslåst udgave (se index.html).
// PeerJS Cloud (0.peerjs.com) bruges KUN til signalering – dvs. til at to browsere
// kan finde hinanden og forhandle WebRTC-forbindelsen. Spildata sendes derefter
// over WebRTC DataChannels direkte mellem browserne (eller via TURN-relæ, hvis
// netværket kræver det).

export const PEERJS_VERSION = '1.5.5';

// STUN finder spillerens offentlige adresse. TURN er et relæ, der bruges når en
// direkte forbindelse er umulig (fx strenge firma-/mobilnetværk). TURN-serverne
// herunder er PeerJS' egne offentlige standardservere – brugernavn/kode er
// offentligt kendte standardværdier fra PeerJS-biblioteket, ikke en hemmelighed.
// Har du din egen TURN-server, så tilføj den her.
export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  {
    urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'],
    username: 'peerjs',
    credential: 'peerjsp',
  },
];

export const PEER_OPTIONS = {
  debug: 1, // 0 = intet, 1 = fejl, 2 = advarsler, 3 = alt
  config: { iceServers: ICE_SERVERS },
};

export const NET = {
  heartbeatMs: 4000,       // hvor tit der sendes PING
  timeoutMs: 15000,        // hvor længe uden beskeder før forbindelsen regnes som tabt
  joinTimeoutMs: 12000,    // hvor længe en gæst venter på svar fra værten
  reconnectIntervalMs: 3000,
  reconnectMaxMs: 120000,  // gæster prøver at genforbinde i op til 2 minutter
  maxMessageBytes: 64 * 1024,
};

export const LIMITS = {
  nameLength: 20,
  chatLength: 300,
  chatHistory: 60,
  chatRatePer5s: 6,
};

export const STORAGE_KEYS = {
  settings: 'grejsBraetspil_settings_v1',
  profile: 'grejsBraetspil_profile_v1',
  stats: 'grejsBraetspil_stats_v1',
  savedGames: 'grejsBraetspil_savedGames_v1',
  // sessionStorage (pr. fane): hvem er jeg, og hvilken lobby var jeg i
  client: 'grejsBraetspil_client_v1',
  session: 'grejsBraetspil_session_v1',
};
