// Beskedformat for spil mod en ven. ALT der kommer fra den anden browser valideres
// her, før det bruges: type, længder, tal og felter. Ukendte felter smides væk.

export const PROTOCOL_VERSION = 1;
export const LIMITS = { name: 20, chat: 200, moves: 1200, fen: 100, token: 40, gid: 40 };

const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const TC_RE = /^(none|\d{1,3}(\.\d+)?\+\d{1,3})$/;
const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const isStr = (v, max) => typeof v === 'string' && v.length <= max;
const color = (v) => (v === 'w' || v === 'b' ? v : null);

/** Fjerner styretegn og forkorter. Teksten vises altid som tekst – aldrig som HTML. */
export function cleanText(v, max) {
  if (typeof v !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function clock(c) {
  if (!c || typeof c !== 'object') return null;
  const max = 4 * 3600 * 1000;
  if (!isInt(Math.round(c.w), 0, max) || !isInt(Math.round(c.b), 0, max)) return null;
  return { w: Math.round(c.w), b: Math.round(c.b), running: color(c.running) };
}

function config(c) {
  if (!c || typeof c !== 'object') return null;
  const tc = isStr(c.tc, 12) && TC_RE.test(c.tc) ? c.tc : 'none';
  const hostColor = ['w', 'b', 'random'].includes(c.hostColor) ? c.hostColor : 'random';
  const fen = isStr(c.fen, LIMITS.fen) ? c.fen : null;
  return { tc, hostColor, fen };
}

function result(r) {
  if (!r || typeof r !== 'object') return null;
  const reasons = ['mate', 'resign', 'time', 'timeMaterial', 'stalemate', 'material', 'repetition', 'fifty', 'agreement', 'abandon'];
  if (!reasons.includes(r.reason)) return null;
  return { winner: r.winner === null ? null : color(r.winner), reason: r.reason };
}

/** Returnerer en renset besked eller null, hvis den er ugyldig. */
export function validateMessage(msg) {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.t !== 'string') return null;
  let size = 0;
  try {
    size = JSON.stringify(msg).length;
  } catch {
    return null;
  }
  if (size > 40000) return null;
  const gid = isStr(msg.gid, LIMITS.gid) ? msg.gid : null;
  switch (msg.t) {
    case 'hello':
      if (msg.v !== PROTOCOL_VERSION) return { t: 'hello', badVersion: true };
      return { t: 'hello', name: cleanText(msg.name, LIMITS.name) || 'Gæst', token: isStr(msg.token, LIMITS.token) ? msg.token : null, rating: isInt(msg.rating, 100, 3200) ? msg.rating : null };
    case 'welcome':
      return { t: 'welcome', name: cleanText(msg.name, LIMITS.name) || 'Vært', token: isStr(msg.token, LIMITS.token) ? msg.token : null, config: config(msg.config), rating: isInt(msg.rating, 100, 3200) ? msg.rating : null };
    case 'config':
      return config(msg.config) ? { t: 'config', config: config(msg.config) } : null;
    case 'ready':
      return { t: 'ready', ready: !!msg.ready };
    case 'start':
    case 'state': {
      if (!gid || !color(msg.guestColor) || !isStr(msg.fen, LIMITS.fen) || !(isStr(msg.tc, 12) && TC_RE.test(msg.tc))) return null;
      const moves = Array.isArray(msg.moves) ? msg.moves : [];
      if (moves.length > LIMITS.moves || !moves.every((m) => typeof m === 'string' && UCI_RE.test(m))) return null;
      return { t: msg.t, gid, guestColor: msg.guestColor, fen: msg.fen, tc: msg.tc, moves, clock: clock(msg.clock), result: result(msg.result), paused: !!msg.paused };
    }
    case 'move':
      if (!gid || !isInt(msg.ply, 1, LIMITS.moves) || !isStr(msg.uci, 5) || !UCI_RE.test(msg.uci) || !isStr(msg.hash, 16)) return null;
      return { t: 'move', gid, ply: msg.ply, uci: msg.uci, hash: msg.hash, clock: clock(msg.clock) };
    case 'ack':
      if (!gid || !isInt(msg.ply, 0, LIMITS.moves)) return null;
      return { t: 'ack', gid, ply: msg.ply, clock: clock(msg.clock) };
    case 'resync':
      return { t: 'resync', gid };
    case 'chat': {
      const text = cleanText(msg.text, LIMITS.chat);
      return text ? { t: 'chat', text } : null;
    }
    case 'req':
      if (!['draw', 'takeback'].includes(msg.kind) || !isInt(msg.ply, 0, LIMITS.moves)) return null;
      return { t: 'req', kind: msg.kind, ply: msg.ply, gid };
    case 'ans':
      if (!['draw', 'takeback'].includes(msg.kind) || !isInt(msg.ply, 0, LIMITS.moves)) return null;
      return { t: 'ans', kind: msg.kind, ply: msg.ply, accept: !!msg.accept, gid };
    case 'resign':
      return gid ? { t: 'resign', gid } : null;
    case 'end':
      return gid && result(msg.result) ? { t: 'end', gid, result: result(msg.result) } : null;
    case 'rematch':
      return { t: 'rematch' };
    case 'ping':
    case 'pong':
      return { t: msg.t, at: Number.isFinite(msg.at) ? msg.at : 0 };
    case 'bye':
      return { t: 'bye' };
    default:
      return null;
  }
}
