// Validering af alt indhold: åbninger, klassiske partier, slutspil, lektioner, opgaver,
// samt protokollen til spil mod en ven og analysetræet. Køres fra run-tests.js.

import assert from 'node:assert/strict';
import * as C from '../js/chess/chess-core.js';
import { mateIn, isMate } from '../js/chess/mate-solver.js';
import { OPENINGS, findOpening, continuations } from '../js/data/openings.js';
import { CLASSICS } from '../js/data/classics.js';
import { ENDGAMES } from '../js/data/endgames.js';
import { LEVELS, COURSES, LESSONS, lessonsOf } from '../js/data/lessons.js';
import { PUZZLES } from '../js/data/puzzles.js';
import { validateMessage, cleanText, LIMITS, PROTOCOL_VERSION } from '../js/multiplayer/protocol.js';
import { MoveTree, treeFromPGN } from '../js/analysis/tree.js';
import { classifyMove, winPct, gameAccuracy } from '../js/analysis/classify.js';

const test = globalThis.__grejsTest;
const SQ = /^[a-h][1-8]$/;

function playSans(fen, sans, label) {
  let pos = C.parseFEN(fen);
  for (const [i, san] of sans.entries()) {
    const m = C.moveFromSAN(pos, san);
    assert.ok(m, `${label}: ulovligt træk "${san}" (nr. ${i + 1})`);
    pos = C.makeMove(pos, m);
  }
  return pos;
}

function playUcis(pos, ucis, label) {
  for (const [i, u] of ucis.entries()) {
    const m = C.moveFromUci(pos, u);
    assert.ok(m, `${label}: ulovligt træk ${u} (nr. ${i + 1}) i ${C.toFEN(pos)}`);
    pos = C.makeMove(pos, m);
  }
  return pos;
}

test('Data: åbninger er lovlige og kan findes igen', () => {
  assert.ok(OPENINGS.length >= 40);
  for (const o of OPENINGS) {
    assert.match(o.eco, /^[A-E]\d\d$/, o.name);
    assert.ok(['w', 'b'].includes(o.side), o.name);
    assert.ok(o.idea && o.idea.length > 10, `${o.name} mangler idé`);
    const sans = o.moves.split(' ');
    playSans(C.START_FEN, sans, o.name);
    const found = findOpening(sans);
    assert.equal(found.moves.split(' ').length, sans.length, `${o.name}: findOpening fandt ${found.name}`);
  }
  assert.ok(continuations([]).length >= 3, 'udforskeren har førstetræk');
  assert.ok(OPENINGS.some((o) => o.name === 'Dansk gambit'));
});

test('Data: klassiske partier er lovlige og ender som angivet', () => {
  for (const g of CLASSICS) {
    const sans = g.pgn.split(' ');
    const pos = playSans(C.START_FEN, sans, g.title);
    assert.ok(['1-0', '0-1', '1/2-1/2'].includes(g.result), g.title);
    if (sans.at(-1).endsWith('#')) {
      assert.ok(isMate(pos), `${g.title} skulle ende med mat`);
      assert.equal(g.result, pos.turn === 'w' ? '0-1' : '1-0', `${g.title}: forkert resultat`);
    }
    assert.ok(g.lesson && g.white && g.black && g.year, g.title);
  }
});

test('Data: slutspilsstillinger er gyldige', () => {
  const ids = new Set();
  for (const e of ENDGAMES) {
    assert.ok(!ids.has(e.id), `dublet ${e.id}`);
    ids.add(e.id);
    const pos = C.parseFEN(e.fen);
    assert.ok(['mate', 'promote', 'draw'].includes(e.goal), e.id);
    assert.ok(['w', 'b'].includes(e.side), e.id);
    assert.ok(e.limit > 0 && e.tips?.length, e.id);
    assert.ok(C.legalMoves(pos).length > 0, `${e.id}: ingen lovlige træk`);
    assert.ok(!C.inCheck(pos, C.other(pos.turn)), `${e.id}: siden, der ikke er i trækket, står i skak`);
  }
});

/** Kan én brik samle alle stjerner inden for limit træk? (BFS over felt + indsamlede stjerner) */
function collectable(fen, stars, limit) {
  const start = C.parseFEN(fen, { strict: false });
  const from = start.board.findIndex((p) => p);
  const piece = start.board[from];
  const idx = stars.map(C.sqFromName);
  const full = (1 << idx.length) - 1;
  const movesFrom = (sq) => {
    const pos = { ...start, board: Array(64).fill(''), castling: { K: false, Q: false, k: false, q: false }, ep: null, turn: C.colorOf(piece) };
    pos.board[sq] = piece;
    return C.legalMoves(pos).map((m) => m.to);
  };
  let frontier = [[from, 0]];
  const seen = new Set([`${from}:0`]);
  for (let d = 1; d <= limit; d++) {
    const next = [];
    for (const [sq, mask] of frontier) {
      for (const to of movesFrom(sq)) {
        let m = mask;
        idx.forEach((s, i) => {
          if (s === to) m |= 1 << i;
        });
        if (m === full) return true;
        const key = `${to}:${m}`;
        if (!seen.has(key)) {
          seen.add(key);
          next.push([to, m]);
        }
      }
    }
    frontier = next;
  }
  return false;
}

test('Data: lektioner – struktur og "Lær at spille skak" med 16 lektioner', () => {
  assert.equal(LEVELS.length, 5);
  const basics = lessonsOf('basics').map((l) => l.title);
  assert.deepEqual(basics, ['Hvad er skak?', 'Skakbrættet og felternes navne', 'Kongen', 'Dronningen', 'Tårnet', 'Løberen', 'Springeren', 'Bonden',
    'At slå modstanderens brikker', 'Skak og skakmat', 'Pat og remis', 'Rokade', 'En passant', 'Bondeforvandling', 'Grundlæggende spilstrategi', 'Hvordan man vinder et parti']);
  const ids = new Set();
  for (const l of LESSONS) {
    assert.ok(!ids.has(l.id), `dublet ${l.id}`);
    ids.add(l.id);
    assert.ok(COURSES.some((c) => c.id === l.course), `${l.id}: ukendt kursus`);
    assert.ok(l.steps.length >= 2, `${l.id}: for få trin`);
  }
  for (const c of COURSES) assert.ok(lessonsOf(c.id).length >= 3, `${c.id} har for få lektioner`);
  const topics = new Set(COURSES.map((c) => c.topic));
  for (const t of ['Regler', 'Taktik', 'Strategi', 'Slutspil', 'Åbninger']) assert.ok(topics.has(t), `mangler emnet ${t}`);
});

test('Data: alle lektionstrin har gyldige stillinger og løsninger', () => {
  const errors = [];
  for (const l of LESSONS) {
    l.steps.forEach((s, i) => {
      const at = `${l.id} trin ${i + 1} (${s.t})`;
      try {
      const pos0 = s.fen ? C.parseFEN(s.fen, { strict: false }) : null;
      switch (s.t) {
        case 'text':
          for (const a of s.arrows || []) assert.match(a, /^[a-h][1-8][a-h][1-8]$/, at);
          for (const k of Object.keys(s.marks || {})) assert.match(k, SQ, at);
          break;
        case 'move': {
          assert.ok(pos0, `${at}: mangler fen`);
          let pos = pos0;
          if (s.pre) pos = playUcis(pos, [s.pre], `${at} pre`);
          const legal = C.legalMoves(pos);
          assert.ok(legal.length, `${at}: ingen lovlige træk`);
          const g = s.goal || {};
          if (g.moves) for (const u of g.moves) assert.ok(C.moveFromUci(pos, u), `${at}: løsningen ${u} er ulovlig`);
          if (g.mate) assert.ok(legal.some((m) => isMate(C.makeMove(pos, m))), `${at}: intet mattræk`);
          if (g.check) assert.ok(legal.some((m) => C.inCheck(C.makeMove(pos, m))), `${at}: intet skaktræk`);
          if (g.capture) assert.ok(legal.some((m) => m.captured || m.ep), `${at}: intet slag`);
          if (g.castle) assert.ok(legal.some((m) => m.castle), `${at}: rokade er ikke mulig`);
          if (g.promo) assert.ok(legal.some((m) => m.promo === g.promo), `${at}: forvandling ikke mulig`);
          for (const u of Object.keys(s.wrong || {})) assert.ok(C.moveFromUci(pos, u), `${at}: "forkert" træk ${u} er ikke engang lovligt`);
          assert.ok(s.text && s.success, `${at}: mangler tekst`);
          break;
        }
        case 'clicks':
          assert.ok(s.targets.length && s.targets.every((t) => SQ.test(t)), at);
          break;
        case 'collect':
          assert.equal(pos0.board.filter(Boolean).length, 1, `${at}: præcis én brik`);
          for (const st of s.stars) assert.ok(SQ.test(st) && !pos0.board[C.sqFromName(st)], `${at}: stjerne ${st}`);
          assert.ok(collectable(s.fen, s.stars, s.limit), `${at}: stjernerne kan ikke samles på ${s.limit} træk`);
          break;
        case 'seq':
          assert.ok(s.line.length % 2 === 1, `${at}: linjen skal slutte med spillerens træk`);
          playUcis(pos0, s.line, at);
          break;
        case 'mate':
          assert.ok(s.n >= 1 && s.n <= 3, at);
          assert.ok(mateIn(pos0, s.n), `${at}: ingen tvungen mat i ${s.n}`);
          if (s.n > 1) assert.ok(!mateIn(pos0, s.n - 1), `${at}: der er en kortere mat`);
          break;
        case 'line':
          assert.ok(['w', 'b'].includes(s.side), at);
          playSans(C.START_FEN, s.opening.split(' '), at);
          break;
        case 'play':
          assert.ok(ENDGAMES.some((e) => e.id === s.endgame), `${at}: ukendt slutspil ${s.endgame}`);
          break;
        case 'puzzle': {
          const n = PUZZLES.filter((p) => p.themes.includes(s.theme)).length;
          assert.ok(n >= s.count, `${at}: kun ${n} opgaver med temaet ${s.theme}`);
          break;
        }
        case 'quiz':
          assert.ok(s.options.length >= 2 && Number.isInteger(s.answer) && s.answer >= 0 && s.answer < s.options.length, `${at}: svarindeks`);
          assert.ok(s.q && s.explain, at);
          break;
        default:
          assert.fail(`${at}: ukendt trintype`);
      }
      } catch (err) {
        errors.push(err.message.split('\n')[0]);
      }
    });
  }
  assert.equal(errors.length, 0, `\n${errors.join('\n')}`);
});

test('Data: opgaver er lovlige, unikke og matopgaver ender i mat', () => {
  assert.ok(PUZZLES.length >= 10, 'for få opgaver');
  const ids = new Set();
  const fens = new Set();
  for (const p of PUZZLES) {
    assert.ok(!ids.has(p.id), `dublet id ${p.id}`);
    ids.add(p.id);
    const key = p.fen.split(' ').slice(0, 4).join(' ');
    assert.ok(!fens.has(key), `${p.id}: samme stilling to gange`);
    fens.add(key);
    const pos = C.parseFEN(p.fen);
    if (p.pre) {
      const before = C.parseFEN(p.pre.fen);
      const m = C.moveFromUci(before, p.pre.move);
      assert.ok(m, `${p.id}: forudgående træk ulovligt`);
      assert.equal(C.toFEN(C.makeMove(before, m)).split(' ').slice(0, 4).join(' '), key, `${p.id}: pre fører ikke til stillingen`);
    }
    assert.ok(p.moves.length % 2 === 1, `${p.id}: løsningen skal slutte med spillerens træk`);
    const end = playUcis(pos, p.moves, p.id);
    assert.ok(p.rating >= 300 && p.rating <= 3000, `${p.id}: rating ${p.rating}`);
    assert.ok(Array.isArray(p.themes) && p.themes.length, `${p.id}: temaer`);
    const mateTheme = p.themes.find((t) => /^mateIn\d$/.test(t));
    if (mateTheme) {
      const n = Number(mateTheme.slice(-1));
      assert.ok(isMate(end), `${p.id}: ender ikke i mat`);
      assert.equal(p.moves.length, 2 * n - 1, `${p.id}: længden passer ikke til ${mateTheme}`);
      if (n <= 2) assert.ok(mateIn(pos, n), `${p.id}: ingen tvungen mat i ${n}`);
    }
  }
});

test('Protokol: gyldige beskeder accepteres, ugyldige afvises', () => {
  assert.equal(validateMessage(null), null);
  assert.equal(validateMessage([]), null);
  assert.equal(validateMessage({ t: 'hack' }), null);
  assert.deepEqual(validateMessage({ t: 'hello', v: 99 }), { t: 'hello', badVersion: true });
  const hello = validateMessage({ t: 'hello', v: PROTOCOL_VERSION, name: '<img src=x onerror=alert(1)>' + 'x'.repeat(50), token: 'abc', extra: 'drop' });
  assert.equal(hello.name.length, LIMITS.name);
  assert.equal(hello.extra, undefined);
  const mv = validateMessage({ t: 'move', gid: 'g1', ply: 3, uci: 'e7e8q', hash: 'abcd1234', clock: { w: 1000, b: 2000, running: 'w' } });
  assert.equal(mv.uci, 'e7e8q');
  assert.equal(validateMessage({ t: 'move', gid: 'g1', ply: 3, uci: 'e7e9', hash: 'x' }), null);
  assert.equal(validateMessage({ t: 'move', gid: 'g1', ply: 0, uci: 'e2e4', hash: 'x' }), null);
  assert.equal(validateMessage({ t: 'move', gid: 'g1', ply: 1, uci: 'e2e4', hash: 'x', clock: { w: -5, b: 0 } }).clock, null);
  assert.equal(validateMessage({ t: 'state', gid: 'g', guestColor: 'w', fen: C.START_FEN, tc: '5+3', moves: ['e2e4', 'bad'] }), null);
  assert.equal(validateMessage({ t: 'state', gid: 'g', guestColor: 'x', fen: C.START_FEN, tc: '5+3', moves: [] }), null);
  assert.equal(validateMessage({ t: 'chat', text: '   ' }), null);
  assert.equal(validateMessage({ t: 'chat', text: 'a'.repeat(1000) }).text.length, LIMITS.chat);
  assert.equal(validateMessage({ t: 'chat', text: 'x'.repeat(50000) }), null, 'for store beskeder afvises');
  assert.equal(validateMessage({ t: 'end', gid: 'g', result: { winner: 'w', reason: 'nonsense' } }), null);
  assert.equal(validateMessage({ t: 'req', kind: 'undo-all', ply: 1 }), null);
  assert.equal(cleanText('hej\u0000‮du', 20), 'hej du');
  assert.equal(validateMessage({ t: 'config', config: { tc: '9999+1', hostColor: 'pink', fen: 'x'.repeat(500) } }).config.tc, 'none');
});

test('Analyse: træ med varianter og noter kan skrives og læses som PGN', () => {
  const t = new MoveTree();
  const e4 = t.add(t.root, 'e4');
  const e5 = t.add(e4, 'e5');
  const c5 = t.add(e4, 'c5');
  t.add(c5, 'Nf3');
  const nf3 = t.add(e5, 'Nf3');
  nf3.comment = 'Udvikling {med} angreb';
  t.add(nf3, 'Nc6');
  assert.equal(t.add(e4, 'e5'), e5, 'samme træk genbruges');
  assert.equal(t.add(e4, 'Ke3'), null, 'ulovligt træk afvises');
  const pgn = t.pgn({ White: 'A', Black: 'B' });
  assert.match(pgn, /1\. e4 e5 \(1\.\.\. c5 2\. Nf3\) 2\. Nf3 \{Udvikling med angreb\} 2\.\.\. Nc6 \*/);
  const back = treeFromPGN(pgn);
  assert.deepEqual(back.tree.mainline().slice(1).map((n) => n.san), ['e4', 'e5', 'Nf3', 'Nc6']);
  assert.equal(back.tree.root.children[0].children.length, 2, 'varianten er bevaret');
  assert.equal(back.headers.White, 'A');
  t.promote(c5);
  assert.equal(t.mainline()[2].san, 'c5');
  t.remove(c5);
  assert.equal(t.mainline()[2].san, 'e5');
  assert.throws(() => treeFromPGN('1. e4 e5 2. Ke3'), /Ke3/);
  const fenTree = treeFromPGN('[SetUp "1"]\n[FEN "7k/8/6K1/5Q2/8/8/8/8 w - - 0 1"]\n\n1. Qf8# 1-0');
  assert.equal(fenTree.result, '1-0');
  assert.ok(isMate(fenTree.tree.mainline().at(-1).pos));
});

test('Analyse: klassifikation og præcision opfører sig fornuftigt', () => {
  assert.equal(Math.round(winPct(0)), 50);
  assert.ok(winPct(300) > 70 && winPct(-300) < 30);
  assert.equal(classifyMove({ beforeCp: 30, afterCp: 25, color: 'w' }).cls, 'best');
  assert.equal(classifyMove({ beforeCp: 30, afterCp: -600, color: 'w' }).cls, 'blunder');
  assert.equal(classifyMove({ beforeCp: -30, afterCp: 600, color: 'b' }).cls, 'blunder');
  assert.equal(classifyMove({ beforeCp: 0, afterCp: 0, color: 'w', isBook: true }).cls, 'book');
  assert.ok(gameAccuracy([100, 100, 100]) > 99);
  assert.ok(gameAccuracy([100, 100, 10]) < gameAccuracy([100, 100, 60]));
});
