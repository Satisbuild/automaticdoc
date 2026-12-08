// GrejsSpider – løser til Spider Solitaire.
//
// Bruges til at sikre, at nye spil kan vindes ("vindbare spil"), og til at give
// bedre tips. Søgningen er best-first med en heuristik og en transpositionstabel,
// og den kører på en kompakt talrepræsentation for at være hurtig:
//   kort = (rang-1) | kulør << 4 | åben << 6
// Løseren ændrer aldrig spillets egen tilstand.

const SUIT_IDX = { S: 0, H: 1, D: 2, C: 3 };
const UP = 64;
const rankOf = (c) => (c & 15) + 1;
const suitOf = (c) => (c >> 4) & 3;
const isUp = (c) => (c & UP) !== 0;

/** Fra spillets tilstand til løserens kompakte form. */
export function toSolverState(state) {
  const enc = (c) => (c.rank - 1) | (SUIT_IDX[c.suit] << 4) | (c.up ? UP : 0);
  return {
    cols: state.columns.map((col) => col.map(enc)),
    stock: state.stock.map(enc),
    done: state.completed.length,
  };
}

function cloneS(s) {
  return { cols: s.cols.map((c) => c.slice()), stock: s.stock.slice(), done: s.done };
}

function key(s) {
  // Identiske kort (samme rang/kulør) giver samme nøgle – det fletter ens stillinger.
  let k = s.stock.length + ':' + s.done;
  for (const col of s.cols) k += '|' + String.fromCharCode(...col.map((c) => c + 40));
  return k;
}

function movableBase(col) {
  const n = col.length;
  if (!n || !isUp(col[n - 1])) return -1;
  let i = n - 1;
  while (i > 0) {
    const b = col[i - 1];
    const c = col[i];
    if (isUp(b) && suitOf(b) === suitOf(c) && rankOf(b) === rankOf(c) + 1) i--;
    else break;
  }
  return i;
}

function flipTop(col) {
  const n = col.length;
  if (n && !isUp(col[n - 1])) col[n - 1] |= UP;
}

function removeSets(s) {
  for (const col of s.cols) {
    let again = true;
    while (again) {
      again = false;
      const n = col.length;
      if (n < 13) break;
      const start = n - 13;
      if (rankOf(col[start]) !== 13 || !isUp(col[start])) break;
      if (movableBase(col) > start) break;
      col.length = start;
      s.done++;
      flipTop(col);
      again = true;
    }
  }
}

/**
 * Kandidattræk med beskæring af åbenlyst nytteløse træk.
 * Træk: { from, index, to } eller { deal: true }.
 */
function candidates(s) {
  const out = [];
  const cols = s.cols;
  let hasEmpty = false;
  for (let i = 0; i < 10; i++) if (!cols[i].length) hasEmpty = true;
  for (let from = 0; from < 10; from++) {
    const src = cols[from];
    const base = movableBase(src);
    if (base < 0) continue;
    for (let to = 0; to < 10; to++) {
      if (to === from) continue;
      const dst = cols[to];
      if (dst.length) {
        const top = dst[dst.length - 1];
        if (!isUp(top)) continue;
        // det eneste kort i rækken, der passer på destinationen
        const idx = src.length - 1 - (rankOf(top) - 1 - rankOf(src[src.length - 1]));
        if (idx < base || idx >= src.length) continue;
        const card = src[idx];
        if (rankOf(card) + 1 !== rankOf(top)) continue;
        const below = idx > 0 ? src[idx - 1] : -1;
        const belowNatural = below >= 0 && isUp(below) && rankOf(below) === rankOf(card) + 1;
        const sameSuitDst = suitOf(top) === suitOf(card);
        if (belowNatural && suitOf(below) === suitOf(card)) continue; // bryder en ægte række
        if (belowNatural && !sameSuitDst) continue; // sidelæns
        out.push({ from, index: idx, to });
      }
    }
    if (hasEmpty && base > 0) {
      const to = cols.findIndex((c) => !c.length);
      // Hele den flytbare del til en tom kolonne – og evt. kun en del af den (for at
      // kunne flytte lange rækker i etaper).
      for (let idx = base; idx < src.length; idx++) {
        const below = src[idx - 1];
        const card = src[idx];
        const naturalSame = isUp(below) && rankOf(below) === rankOf(card) + 1 && suitOf(below) === suitOf(card);
        if (idx > base && naturalSame) {
          // splitte en række i samme kulør er kun nyttigt, hvis toppen kan placeres bagefter
          continue;
        }
        out.push({ from, index: idx, to });
      }
    }
  }
  if (s.stock.length && !hasEmpty) out.push({ deal: true });
  return out;
}

function apply(s, m) {
  const n = cloneS(s);
  if (m.deal) {
    for (let c = 0; c < 10; c++) n.cols[c].push(n.stock.pop() | UP);
  } else {
    const moving = n.cols[m.from].splice(m.index);
    n.cols[m.to].push(...moving);
    flipTop(n.cols[m.from]);
  }
  removeSets(n);
  return n;
}

export const DEFAULT_WEIGHTS = Object.freeze({
  done: 400, // færdig sekvens
  down: 14, // hvert lukket kort
  same: 9, // kort på kort i samme kulør (rang -1)
  mixed: 2, // kort på kort i anden kulør (rang -1)
  brk: 0, // "brud": åbent kort, der ikke ligger på sin rang+1
  empty: 22, // tom kolonne
  king: 4, // konge i bunden af kolonnen
  stock: 1.5, // kort tilbage i bunken
});

/** Afprøvede vægte pr. sværhedsgrad (se tools/tune.mjs). */
export const WEIGHTS_FOR = Object.freeze({
  1: { brk: 30, down: 30, same: 20, mixed: -4 },
  2: { brk: 20, down: 30, same: 15, mixed: -2 },
  4: { brk: 30, down: 30, same: 20, mixed: -4 },
});

/** Heuristik: højere er bedre. */
function score(s, w) {
  let v = s.done * w.done;
  let empties = 0;
  for (const col of s.cols) {
    if (!col.length) {
      empties++;
      continue;
    }
    for (let i = 0; i < col.length; i++) {
      const c = col[i];
      if (!isUp(c)) {
        v -= w.down;
        continue;
      }
      if (i > 0) {
        const b = col[i - 1];
        if (isUp(b) && rankOf(b) === rankOf(c) + 1) v += suitOf(b) === suitOf(c) ? w.same : w.mixed;
        else if (isUp(b)) v -= w.brk;
      }
    }
    if (isUp(col[0]) && rankOf(col[0]) === 13) v += w.king;
  }
  v += empties * w.empty;
  v -= s.stock.length * w.stock;
  return v;
}

// Binær max-hob
class Heap {
  constructor() {
    this.a = [];
  }
  get size() {
    return this.a.length;
  }
  push(x) {
    const a = this.a;
    a.push(x);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f >= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l].f > a[m].f) m = l;
        if (r < a.length && a[r].f > a[m].f) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/**
 * Forsøger at løse stillingen.
 * @returns {{ solved: boolean, moves: Array|null, nodes: number }}
 *   moves er løsningen som spillets handlinger ({type:'move',...} / {type:'deal'}).
 */
export function solve(state, { maxNodes = 60000, depthPenalty = 0.2, weights = WEIGHTS_FOR[state.suitCount] || {} } = {}) {
  const w = { ...DEFAULT_WEIGHTS, ...weights };
  const start = toSolverState(state);
  removeSets(start);
  const heap = new Heap();
  const seen = new Set([key(start)]);
  heap.push({ s: start, f: score(start, w), g: 0, path: null });
  let nodes = 0;
  while (heap.size && nodes < maxNodes) {
    const node = heap.pop();
    nodes++;
    if (node.s.done >= 8) {
      const moves = [];
      for (let p = node.path; p; p = p.prev) moves.push(p.m.deal ? { type: 'deal' } : { type: 'move', from: p.m.from, index: p.m.index, to: p.m.to });
      return { solved: true, moves: moves.reverse(), nodes };
    }
    for (const m of candidates(node.s)) {
      const n = apply(node.s, m);
      const k = key(n);
      if (seen.has(k)) continue;
      seen.add(k);
      const g = node.g + 1;
      heap.push({ s: n, f: score(n, w) - g * depthPenalty, g, path: { m, prev: node.path } });
    }
  }
  return { solved: false, moves: null, nodes };
}
