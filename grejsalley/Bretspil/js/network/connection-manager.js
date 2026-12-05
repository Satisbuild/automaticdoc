// Link: en indpakning om én PeerJS DataConnection.
//  - validerer alle indgående beskeder
//  - smider dubletter/gamle beskeder væk via sekvensnummer
//  - holder øje med hvornår vi sidst hørte fra modparten (heartbeat)
//  - melder lukning én gang, uanset om den kommer fra 'close', 'error' eller timeout

import { validateMessage } from './message-protocol.js';

export class Link {
  constructor(conn, { onMessage, onClose }) {
    this.conn = conn;
    this.playerId = null; // sættes af værten, når gæsten er accepteret
    this.lastSeq = -1;
    this.lastSeen = Date.now();
    this.closed = false;
    this._onMessage = onMessage;
    this._onClose = onClose;

    conn.on('data', (raw) => this._receive(raw));
    conn.on('close', () => this._closed('close'));
    conn.on('error', () => this._closed('error'));

    // Nogle browsere sender ikke 'close' når den anden part forsvinder.
    // ICE-status fanger det hurtigere end heartbeat alene.
    const pc = conn.peerConnection;
    if (pc) {
      pc.addEventListener('iceconnectionstatechange', () => {
        if (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') this._closed('ice');
      });
    }
  }

  _receive(raw) {
    if (this.closed) return;
    this.lastSeen = Date.now();
    const err = validateMessage(raw);
    if (err) {
      console.warn('[Brætspil] Afviste besked:', err);
      return;
    }
    if (raw.seq <= this.lastSeq) return; // dublet eller gammel besked
    this.lastSeq = raw.seq;
    try {
      this._onMessage(raw, this);
    } catch (e) {
      console.error('[Brætspil] Fejl ved håndtering af besked', raw.type, e);
    }
  }

  send(msg) {
    if (this.closed || !this.conn.open) return false;
    try {
      this.conn.send(msg);
      return true;
    } catch (e) {
      console.warn('[Brætspil] Kunne ikke sende', e);
      return false;
    }
  }

  /** Lukket hvis vi ikke har hørt noget i `timeoutMs`. */
  isStale(timeoutMs) {
    return Date.now() - this.lastSeen > timeoutMs;
  }

  close(reason = 'local') {
    try {
      this.conn.close();
    } catch {
      /* ignorer */
    }
    this._closed(reason);
  }

  _closed(reason) {
    if (this.closed) return;
    this.closed = true;
    this._onClose?.(this, reason);
  }
}
