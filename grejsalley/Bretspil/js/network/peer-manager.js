// PeerManager: én PeerJS-forbindelse pr. side.
//
// Peer-ID'et ER lobbykoden (fx GREJS-K7M2-QX4P). Der findes ingen database, der
// oversætter korte koder, så koden skal være det rigtige PeerJS-ID. Hvis PeerJS
// siger at ID'et er optaget ("unavailable-id"), laves et nyt, og vi prøver igen.
//
// Hændelser (EventTarget):
//   status           { status: 'offline'|'connecting'|'ready'|'reconnecting'|'error', message? }
//   connection       DataConnection fra en gæst
//   peer-unavailable fejl, når et ID vi prøver at forbinde til ikke findes
//   peer-error       andre fejl

import { PEER_OPTIONS } from '../config.js';
import { randomId } from '../shared/rng.js';

const ROOM_PATTERN = /^GREJS-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

export function makeRoomId() {
  return `GREJS-${randomId(4)}-${randomId(4)}`;
}

/** Accepterer både en ren kode og et helt invitationslink. */
export function normalizeRoomId(input) {
  let v = String(input || '').trim();
  const m = v.match(/[?&]room=([^&#\s]+)/i);
  if (m) v = decodeURIComponent(m[1]);
  v = v.toUpperCase().replace(/\s+/g, '').replace(/[^A-Z0-9-]/g, '');
  // Tillad at koden skrives uden bindestreger: GREJSK7M2QX4P
  const bare = v.replace(/-/g, '');
  if (/^GREJS[A-Z0-9]{8}$/.test(bare)) v = `GREJS-${bare.slice(5, 9)}-${bare.slice(9)}`;
  return v;
}

export function isValidRoomId(id) {
  return ROOM_PATTERN.test(id);
}

export function describePeerError(err) {
  const type = err?.type || '';
  const map = {
    'browser-incompatible': 'Din browser understøtter ikke WebRTC. Brug en nyere Chrome, Edge eller Firefox.',
    network: 'Kunne ikke nå signaleringsserveren (PeerJS Cloud). Tjek din internetforbindelse.',
    'server-error': 'PeerJS-serveren svarede med en fejl. Prøv igen om lidt.',
    'socket-error': 'Forbindelsen til signaleringsserveren fejlede.',
    'socket-closed': 'Forbindelsen til signaleringsserveren blev lukket.',
    'ssl-unavailable': 'Siden skal åbnes via HTTPS for at onlinespil virker.',
    'unavailable-id': 'Lobby-ID er optaget.',
    'peer-unavailable': 'Lobbyen blev ikke fundet. Tjek koden, eller om værten stadig er online.',
    webrtc: 'WebRTC-fejl under oprettelse af forbindelsen.',
    timeout: 'Signaleringsserveren svarede ikke i tide.',
  };
  return map[type] || err?.message || 'Ukendt forbindelsesfejl.';
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class PeerManager extends EventTarget {
  constructor() {
    super();
    this.peer = null;
    this.id = null;
    this.status = 'offline';
    this.lastError = null;
    this._reconnTimer = null;
    this._destroyed = false;
  }

  _setStatus(status, message) {
    this.status = status;
    if (status === 'error') this.lastError = message;
    this.dispatchEvent(new CustomEvent('status', { detail: { status, message } }));
  }

  get isOpen() {
    return !!(this.peer && this.peer.open && !this.peer.destroyed);
  }

  available() {
    return typeof window !== 'undefined' && typeof window.Peer === 'function';
  }

  /**
   * Åbn en peer. Uden `id` laves et tilfældigt lobby-ID (nyt forsøg hvis optaget).
   * Med `id` (gendannelse af værtens spil) prøves samme ID flere gange, fordi
   * PeerJS Cloud kan holde det gamle ID reserveret et øjeblik efter en genindlæsning.
   */
  async open({ id = null, attempts = 6, retryDelay = 0 } = {}) {
    if (!this.available()) {
      const msg = 'PeerJS kunne ikke indlæses. Tjek din internetforbindelse og genindlæs siden.';
      this._setStatus('error', msg);
      throw new Error(msg);
    }
    this.destroy();
    this._destroyed = false;
    let lastErr = null;
    for (let i = 0; i < attempts; i++) {
      const tryId = id || makeRoomId();
      this._setStatus('connecting');
      try {
        await this._openOnce(tryId);
        return this.id;
      } catch (err) {
        lastErr = err;
        if (err.type === 'unavailable-id') {
          if (retryDelay) await sleep(retryDelay);
          continue;
        }
        if (['network', 'server-error', 'socket-error', 'timeout'].includes(err.type) && i < attempts - 1) {
          await sleep(1500 * (i + 1));
          continue;
        }
        break;
      }
    }
    const msg = lastErr?.type === 'unavailable-id' ? 'Kunne ikke få et ledigt lobby-ID. Prøv igen.' : describePeerError(lastErr);
    this._setStatus('error', msg);
    throw Object.assign(new Error(msg), { type: lastErr?.type });
  }

  _openOnce(id) {
    return new Promise((resolve, reject) => {
      const peer = new window.Peer(id, PEER_OPTIONS);
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        peer.destroy();
        reject(Object.assign(new Error('timeout'), { type: 'timeout' }));
      }, 15000);
      peer.on('open', (pid) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.peer = peer;
        this.id = pid;
        this._wire(peer);
        this._setStatus('ready');
        resolve(pid);
      });
      peer.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        peer.destroy();
        reject(err);
      });
    });
  }

  _wire(peer) {
    peer.on('connection', (conn) => this.dispatchEvent(new CustomEvent('connection', { detail: conn })));
    peer.on('disconnected', () => {
      // Mistet forbindelsen til signaleringsserveren. Eksisterende DataConnections
      // kan stadig virke, men nye gæster kan ikke finde os, før vi er tilbage.
      if (this._destroyed || peer.destroyed) return;
      this._setStatus('reconnecting');
      this._scheduleReconnect(1500);
    });
    peer.on('error', (err) => {
      if (this._destroyed) return;
      if (err.type === 'peer-unavailable') {
        this.dispatchEvent(new CustomEvent('peer-unavailable', { detail: err }));
        return;
      }
      if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type)) {
        this._setStatus('reconnecting');
        this._scheduleReconnect(2500);
        return;
      }
      this.dispatchEvent(new CustomEvent('peer-error', { detail: err }));
    });
    peer.on('close', () => {
      if (!this._destroyed) this._setStatus('offline');
    });
  }

  _scheduleReconnect(delay) {
    clearTimeout(this._reconnTimer);
    this._reconnTimer = setTimeout(() => {
      const p = this.peer;
      if (!p || p.destroyed || this._destroyed) return;
      if (p.open) {
        this._setStatus('ready');
        return;
      }
      if (p.disconnected) {
        try {
          p.reconnect();
        } catch {
          /* prøver igen nedenfor */
        }
      }
      setTimeout(() => {
        if (this._destroyed || !this.peer) return;
        if (this.peer.open) this._setStatus('ready');
        else this._scheduleReconnect(Math.min(delay * 1.6, 15000));
      }, 3000);
    }, delay);
  }

  /** Forbind som gæst til en vært. Løser med en åben DataConnection. */
  connect(remoteId, { timeout = 12000 } = {}) {
    return new Promise((resolve, reject) => {
      if (!this.isOpen) {
        reject(Object.assign(new Error('Du er ikke online endnu. Vent et øjeblik og prøv igen.'), { type: 'not-open' }));
        return;
      }
      if (remoteId === this.id) {
        reject(Object.assign(new Error('Det er din egen lobbykode.'), { type: 'self' }));
        return;
      }
      const conn = this.peer.connect(remoteId, { reliable: true, serialization: 'json' });
      let done = false;
      const cleanup = () => {
        clearTimeout(timer);
        this.removeEventListener('peer-unavailable', onUnavailable);
      };
      const fail = (message, type) => {
        if (done) return;
        done = true;
        cleanup();
        try {
          conn.close();
        } catch {
          /* ignorer */
        }
        reject(Object.assign(new Error(message), { type }));
      };
      const onUnavailable = (e) => {
        if (String(e.detail?.message || '').includes(remoteId)) fail(describePeerError({ type: 'peer-unavailable' }), 'peer-unavailable');
      };
      const timer = setTimeout(() => fail('Forbindelsen tog for lang tid. Værten er måske offline, eller netværket blokerer WebRTC.', 'timeout'), timeout);
      this.addEventListener('peer-unavailable', onUnavailable);
      conn.on('open', () => {
        if (done) return;
        done = true;
        cleanup();
        resolve(conn);
      });
      conn.on('error', (err) => fail(`Forbindelsesfejl: ${err?.message || err}`, 'conn-error'));
    });
  }

  destroy() {
    this._destroyed = true;
    clearTimeout(this._reconnTimer);
    if (this.peer && !this.peer.destroyed) this.peer.destroy();
    this.peer = null;
    this.id = null;
    this.status = 'offline';
  }
}
