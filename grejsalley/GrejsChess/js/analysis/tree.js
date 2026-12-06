// Træ af træk til analysebrættet: hovedlinje + varianter, kommentarer og PGN-eksport.

import { parseFEN, toFEN, makeMove, legalMoves, moveToSAN, moveToUci, moveFromUci, moveFromSAN, START_FEN, inCheck } from '../chess/chess-core.js';

let nextId = 1;

export class MoveTree {
  constructor(fen = START_FEN) {
    const pos = parseFEN(fen);
    this.startFen = toFEN(pos);
    this.root = { id: 0, parent: null, children: [], pos, fen: this.startFen, ply: 0, move: null, uci: null, san: null, comment: '' };
    this.byId = new Map([[0, this.root]]);
  }

  /** Tilføj et træk (objekt, UCI eller SAN) efter `parent`. Genbruger en eksisterende gren. */
  add(parent, input) {
    let m = null;
    if (input && typeof input === 'object') {
      m = legalMoves(parent.pos).find((x) => x.from === input.from && x.to === input.to && (x.promo || null) === (input.promo || (x.promo ? 'q' : null))) || null;
    } else if (typeof input === 'string') m = moveFromUci(parent.pos, input) || moveFromSAN(parent.pos, input);
    if (!m) return null;
    const uci = moveToUci(m);
    const existing = parent.children.find((c) => c.uci === uci);
    if (existing) return existing;
    const pos = makeMove(parent.pos, m);
    const node = { id: nextId++, parent, children: [], pos, fen: toFEN(pos), ply: parent.ply + 1, move: m, uci, san: moveToSAN(parent.pos, m), comment: '' };
    parent.children.push(node);
    this.byId.set(node.id, node);
    return node;
  }

  mainline(from = this.root) {
    const out = [from];
    let n = from;
    while (n.children.length) {
      n = n.children[0];
      out.push(n);
    }
    return out;
  }

  path(node) {
    const out = [];
    for (let n = node; n; n = n.parent) out.unshift(n);
    return out;
  }

  isMainline(node) {
    for (let n = node; n.parent; n = n.parent) if (n.parent.children[0] !== n) return false;
    return true;
  }

  /** Gør en variant til hovedlinje. */
  promote(node) {
    for (let n = node; n.parent; n = n.parent) {
      const sib = n.parent.children;
      const i = sib.indexOf(n);
      if (i > 0) {
        sib.splice(i, 1);
        sib.unshift(n);
      }
    }
  }

  /** Slet en node og alt efter den. */
  remove(node) {
    if (!node.parent) return;
    const sib = node.parent.children;
    sib.splice(sib.indexOf(node), 1);
    const drop = (n) => {
      this.byId.delete(n.id);
      n.children.forEach(drop);
    };
    drop(node);
  }

  /** PGN med varianter og kommentarer. */
  pgn(headers = {}, result = '*') {
    const h = { Event: 'GrejsChess-analyse', Site: 'GrejsChess', ...headers, Result: result };
    if (this.startFen !== START_FEN) {
      h.SetUp = '1';
      h.FEN = this.startFen;
    }
    const head = Object.entries(h).map(([k, v]) => `[${k} "${String(v).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`).join('\n');
    const parts = [];
    const num = (node) => {
      const p = node.parent.pos;
      return p.turn === 'w' ? `${p.fullmove}.` : `${p.fullmove}...`;
    };
    const clean = (c) => c.replace(/[{}]/g, '');
    const walk = (node, forceNum) => {
      // node = første træk i en linje
      let n = node;
      let needNum = forceNum;
      while (n) {
        const white = n.parent.pos.turn === 'w';
        if (white || needNum) parts.push(white ? `${n.parent.pos.fullmove}.` : num(n));
        parts.push(n.san);
        needNum = false;
        if (n.comment) {
          parts.push(`{${clean(n.comment)}}`);
          needNum = true;
        }
        const alts = n.parent.children.slice(1);
        if (n.parent.children[0] === n && alts.length) {
          for (const a of alts) {
            parts.push('(');
            walk(a, true);
            parts.push(')');
          }
          needNum = true;
        }
        n = n.children[0] || null;
      }
    };
    if (this.root.comment) parts.push(`{${clean(this.root.comment)}}`);
    if (this.root.children[0]) walk(this.root.children[0], true);
    parts.push(result);
    const text = parts.join(' ').replace(/\( /g, '(').replace(/ \)/g, ')');
    return `${head}\n\n${wrap(text)}\n`;
  }
}

/**
 * Læser PGN inkl. varianter ( ... ) og kommentarer { ... } ind i et træ.
 * Returnerer { tree, headers, result }. Kaster Error ved ulovlige træk.
 */
export function treeFromPGN(text) {
  const headers = {};
  const body = String(text).replace(/\r/g, '').replace(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]\s*$/gm, (_, k, v) => {
    headers[k] = v.replace(/\\(["\\])/g, '$1');
    return '';
  });
  const tree = new MoveTree(headers.FEN && headers.SetUp !== '0' ? headers.FEN : START_FEN);
  let cur = tree.root;
  let prev = null; // forælder til det sidste træk (start for en variant)
  const stack = [];
  let result = headers.Result || '*';
  let i = 0;
  while (i < body.length) {
    const ch = body[i];
    if (ch === '{') {
      const end = body.indexOf('}', i);
      const c = body.slice(i + 1, end < 0 ? body.length : end).replace(/\s+/g, ' ').trim().slice(0, 500);
      if (c) cur.comment = cur.comment ? `${cur.comment} ${c}` : c;
      i = end < 0 ? body.length : end + 1;
      continue;
    }
    if (ch === ';') {
      const end = body.indexOf('\n', i);
      i = end < 0 ? body.length : end + 1;
      continue;
    }
    if (ch === '(') {
      stack.push({ cur, prev });
      if (prev) cur = prev;
      i++;
      continue;
    }
    if (ch === ')') {
      const top = stack.pop();
      if (top) ({ cur, prev } = top);
      i++;
      continue;
    }
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    let j = i;
    while (j < body.length && !/[\s{}();]/.test(body[j])) j++;
    const tok = body.slice(i, j);
    i = j;
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok)) {
      if (!stack.length) result = tok;
      continue;
    }
    if (/^\$\d+$/.test(tok) || /^\d+\.+$/.test(tok)) continue;
    const san = tok.replace(/^\d+\.+/, '').replace(/[!?]+$/, '');
    if (!san) continue;
    const node = tree.add(cur, san);
    if (!node) throw new Error(`Ulovligt eller ukendt træk "${san}" efter ${cur.ply} halvtræk.`);
    prev = cur;
    cur = node;
  }
  return { tree, headers, result };
}

function wrap(text, width = 80) {
  const out = [];
  let line = '';
  for (const w of text.split(' ')) {
    if (line && line.length + w.length + 1 > width) {
      out.push(line);
      line = w;
    } else line = line ? `${line} ${w}` : w;
  }
  if (line) out.push(line);
  return out.join('\n');
}

export const isTerminal = (pos) => legalMoves(pos).length === 0;
export const isMatePos = (pos) => isTerminal(pos) && inCheck(pos);
