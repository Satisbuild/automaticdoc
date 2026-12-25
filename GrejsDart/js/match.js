// En kamp gemmes som opsætning + en liste af ture (det, der blev indtastet).
// Alt andet – resterende point, hvem der kaster, legs, sets, vinder og statistik –
// beregnes ved at afspille turene forfra. Derfor kan en tur fortrydes eller rettes
// midt i kampen, uden at resten af kampens data bliver forkerte.
(function (root) {
  'use strict';
  const GD = root.GD = root.GD || {};
  const U = GD.util;

  function normalizeConfig(cfg, nPlayers) {
    const c = Object.assign({}, cfg);
    if (!GD.Games.has(c.game)) c.game = 'x01';
    c.legsToWin = U.clamp(Math.round(Number(c.legsToWin) || 1), 1, 21);
    c.setsToWin = U.clamp(Math.round(Number(c.setsToWin) || 1), 1, 13);
    c.starter = U.clamp(Math.round(Number(c.starter) || 0), 0, Math.max(0, nPlayers - 1));
    GD.Games.get(c.game).normalize(c);
    return c;
  }

  function create(config, players) {
    if (!players || !players.length) throw new Error('Vælg mindst én spiller');
    const cfg = normalizeConfig(config, players.length);
    return {
      id: U.uid(),
      v: 1,
      created: Date.now(),
      config: cfg,
      players: players.map((p) => ({ id: p.id, name: p.name })),
      turns: [],
    };
  }

  /** Afspiller alle ture og returnerer kampens fulde tilstand. */
  function replay(match) {
    const cfg = match.config;
    const game = GD.Games.get(cfg.game);
    const n = match.players.length;
    const zeros = () => new Array(n).fill(0);

    const st = {
      game, n,
      setsWon: zeros(),
      legsWon: zeros(),       // i det aktuelle set
      totalLegsWon: zeros(),  // i hele kampen
      legs: [],               // afsluttede legs + det aktuelle til sidst
      stats: match.players.map(() => game.emptyStats()),
      finished: false,
      winner: null,
      validTurns: 0,          // antal ture, der indgår i kampen (resten er efter sejren)
      setNo: 1,
    };

    let legIndex = 0;
    const newLeg = () => ({
      index: legIndex,
      setNo: st.setNo,
      legNo: st.legsWon.reduce((a, b) => a + b, 0) + 1,
      starter: (cfg.starter + legIndex) % n,
      current: (cfg.starter + legIndex) % n,
      state: game.newLeg(cfg, n),
      turns: [],
      darts: zeros(),
      playerTurns: zeros(),
      winner: null,
    });
    let leg = newLeg();

    for (let i = 0; i < match.turns.length; i++) {
      if (st.finished) break;
      const t = match.turns[i];
      const p = leg.current;
      const res = game.applyTurn(leg.state, p, t.input, cfg);
      leg.darts[p] += res.dartsThrown;
      const ctx = { playerTurnInLeg: leg.playerTurns[p], playerDartsInLeg: leg.darts[p] };
      leg.playerTurns[p]++;
      game.addStats(st.stats[p], res, ctx);
      const round = Math.floor(leg.turns.length / n) + 1;
      leg.turns.push(Object.assign({ index: i, player: p, round, input: t.input, time: t.t }, res));
      st.validTurns = i + 1;

      if (res.won) {
        leg.winner = p;
        st.legsWon[p]++;
        st.totalLegsWon[p]++;
        if (st.legsWon[p] >= cfg.legsToWin) {
          st.setsWon[p]++;
          if (st.setsWon[p] >= cfg.setsToWin) {
            st.finished = true;
            st.winner = p;
          } else {
            st.legsWon = zeros();
            st.setNo++;
          }
        }
        st.legs.push(leg);
        legIndex++;
        if (!st.finished) leg = newLeg();
      } else {
        leg.current = (p + 1) % n;
      }
    }
    if (!st.finished) st.legs.push(leg);
    st.leg = st.legs[st.legs.length - 1];
    st.current = st.finished ? null : st.leg.current;
    st.round = st.finished ? null : Math.floor(st.leg.turns.length / n) + 1;
    st.lastTurn = findLastTurn(st);
    st.leader = leader(st);
    return st;
  }

  function findLastTurn(st) {
    for (let i = st.legs.length - 1; i >= 0; i--) {
      const t = st.legs[i].turns;
      if (t.length) return t[t.length - 1];
    }
    return null;
  }

  /** Hvem fører: flest sets, så flest legs, så bedst i det aktuelle leg. null ved lighed. */
  function leader(st) {
    if (st.n < 2) return null;
    if (st.finished) return st.winner;
    const leg = st.leg;
    const cmp = (a, b) =>
      (st.setsWon[b] - st.setsWon[a]) ||
      (st.legsWon[b] - st.legsWon[a]) ||
      st.game.compare(leg.state, a, b);
    const order = [...Array(st.n).keys()].sort(cmp);
    return cmp(order[0], order[1]) < 0 ? order[0] : null;
  }

  /** Placering af spillerne (0 = bedst), til tavle og resultat. */
  function ranking(st) {
    const leg = st.leg;
    return [...Array(st.n).keys()].sort((a, b) => {
      if (st.finished) {
        if (a === st.winner) return -1;
        if (b === st.winner) return 1;
      }
      return (st.setsWon[b] - st.setsWon[a]) ||
        (st.totalLegsWon[b] - st.totalLegsWon[a]) ||
        st.game.compare(leg.state, a, b) ||
        a - b;
    });
  }

  /**
   * Hvad en igangværende tur vil give, før den registreres (til tastaturets forhåndsvisning).
   * Ændrer ikke kampen.
   */
  function preview(match, st, darts) {
    const p = st.current;
    const legState = U.clone(st.leg.state);
    const res = st.game.applyTurn(legState, p, { type: 'darts', darts }, match.config);
    return { res, leg: legState, player: p };
  }

  function addTurn(match, input) {
    match.turns.push({ input, t: Date.now() });
    return replay(match);
  }

  function undo(match) {
    const removed = match.turns.pop() || null;
    return { removed, state: replay(match) };
  }

  /**
   * Retter tur nr. i. Hvis rettelsen afgør kampen tidligere end før, fjernes de ture,
   * der kom efter sejren (de returneres som `dropped`).
   */
  function editTurn(match, i, input) {
    if (i < 0 || i >= match.turns.length) throw new Error('Turen findes ikke');
    match.turns[i] = Object.assign({}, match.turns[i], { input, edited: Date.now() });
    match.edited = Date.now();
    const state = replay(match);
    let dropped = [];
    if (state.finished && state.validTurns < match.turns.length) {
      dropped = match.turns.splice(state.validTurns);
    }
    return { state, dropped };
  }

  /** Kort beskrivelse af en registreret tur, fx "T20 · 20 · D20". */
  function turnLabel(turn) {
    if (turn.input.type === 'total') return 'Total ' + turn.input.total;
    if (!turn.input.darts.length) return 'Ingen pile';
    return turn.input.darts.map(GD.Darts.label).join(' · ');
  }

  /** Resultattekst, fx "3–1" i legs eller "2–1 i sets". */
  function resultText(match, st) {
    const useSets = match.config.setsToWin > 1;
    if (!useSets && match.config.legsToWin === 1) return '';
    const arr = useSets ? st.setsWon : st.totalLegsWon;
    if (st.n === 2) return arr[0] + '–' + arr[1] + (useSets ? ' i sets' : ' i legs');
    if (st.finished && st.winner !== null) return arr[st.winner] + ' ' + (useSets ? 'sets' : (arr[st.winner] === 1 ? 'leg' : 'legs'));
    return '';
  }

  /** Validerer en kamp fra en backup. */
  function validMatch(m) {
    if (!m || typeof m !== 'object' || !m.id || !m.config || !Array.isArray(m.players) || !Array.isArray(m.turns)) return false;
    if (!m.players.length || !GD.Games.has(m.config.game)) return false;
    return m.turns.every((t) => t && t.input && (
      (t.input.type === 'total' && Number.isFinite(t.input.total)) ||
      (t.input.type === 'darts' && Array.isArray(t.input.darts) && t.input.darts.every(GD.Darts.valid))
    ));
  }

  GD.Match = { create, normalizeConfig, replay, preview, addTurn, undo, editTurn, turnLabel, resultText, ranking, leader, validMatch };
})(typeof window !== 'undefined' ? window : globalThis);
