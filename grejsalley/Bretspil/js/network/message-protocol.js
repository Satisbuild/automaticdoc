// Fælles beskedformat mellem værten og gæsterne.
//
// Hver besked: { v, type, roomId, playerId, seq, requestId, ts, payload }
//  - seq:       stigende tæller pr. afsender – gamle/dublerede beskeder smides væk.
//  - requestId: bruges ved spilhandlinger, så værten kan afvise gentagelser og
//               gæsten kan koble et afslag til sin handling.

import { NET } from '../config.js';
import { isPlainObject } from '../shared/validators.js';
import { randomId } from '../shared/rng.js';

export const MSG = Object.freeze({
  JOIN_REQUEST: 'JOIN_REQUEST',
  JOIN_ACCEPTED: 'JOIN_ACCEPTED',
  JOIN_REJECTED: 'JOIN_REJECTED',
  PLAYER_LIST_UPDATE: 'PLAYER_LIST_UPDATE',
  PLAYER_READY: 'PLAYER_READY',
  CHAT_MESSAGE: 'CHAT_MESSAGE',
  GAME_START: 'GAME_START',
  GAME_ACTION: 'GAME_ACTION',
  ACTION_REJECTED: 'ACTION_REJECTED',
  GAME_STATE_UPDATE: 'GAME_STATE_UPDATE',
  PRIVATE_STATE_UPDATE: 'PRIVATE_STATE_UPDATE',
  GAME_OVER: 'GAME_OVER',
  PING: 'PING',
  DISCONNECT_NOTICE: 'DISCONNECT_NOTICE',
});

/** Beskeder en gæst må sende til værten. Alt andet fra en gæst ignoreres. */
export const GUEST_TYPES = new Set([
  MSG.JOIN_REQUEST,
  MSG.PLAYER_READY,
  MSG.CHAT_MESSAGE,
  MSG.GAME_ACTION,
  MSG.PING,
  MSG.DISCONNECT_NOTICE,
]);

/** Beskeder en gæst accepterer fra værten. */
export const HOST_TYPES = new Set([
  MSG.JOIN_ACCEPTED,
  MSG.JOIN_REJECTED,
  MSG.PLAYER_LIST_UPDATE,
  MSG.CHAT_MESSAGE,
  MSG.GAME_START,
  MSG.ACTION_REJECTED,
  MSG.GAME_STATE_UPDATE,
  MSG.PRIVATE_STATE_UPDATE,
  MSG.GAME_OVER,
  MSG.PING,
  MSG.DISCONNECT_NOTICE,
]);

export const PROTOCOL_VERSION = 1;

let seqCounter = 0;

export function makeMessage(type, { roomId, playerId, payload = {}, requestId = null }) {
  return {
    v: PROTOCOL_VERSION,
    type,
    roomId,
    playerId,
    seq: ++seqCounter,
    requestId,
    ts: Date.now(),
    payload,
  };
}

export function newRequestId() {
  return randomId(10);
}

/** Returnerer en fejltekst, hvis beskeden er ugyldig, ellers null. */
export function validateMessage(msg) {
  if (!isPlainObject(msg)) return 'ikke et objekt';
  if (msg.v !== PROTOCOL_VERSION) return 'forkert protokolversion';
  if (typeof msg.type !== 'string' || !(msg.type in MSG)) return 'ukendt beskedtype';
  if (typeof msg.roomId !== 'string' || msg.roomId.length > 64) return 'ugyldigt roomId';
  if (typeof msg.playerId !== 'string' || msg.playerId.length > 64) return 'ugyldigt playerId';
  if (!Number.isInteger(msg.seq) || msg.seq < 0) return 'ugyldigt sekvensnummer';
  if (msg.requestId !== null && (typeof msg.requestId !== 'string' || msg.requestId.length > 32)) return 'ugyldigt requestId';
  if (!isPlainObject(msg.payload)) return 'ugyldig payload';
  let size = 0;
  try {
    size = JSON.stringify(msg).length;
  } catch {
    return 'kan ikke serialiseres';
  }
  if (size > NET.maxMessageBytes) return 'beskeden er for stor';
  return null;
}
