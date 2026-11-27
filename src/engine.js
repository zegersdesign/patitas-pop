/* =====================================================================
 * PATITAS POP — Motor de juego match-3 (lógica pura, sin DOM)
 * ---------------------------------------------------------------------
 * Principio de arquitectura: el MOTOR decide QUÉ pasa (reglas), la UI
 * decide CÓMO se ve (animaciones). El motor muta el estado hasta el
 * resultado final y devuelve una lista de "pasos" (steps) que la UI
 * reproduce como una película. Así el motor se puede testear en Node.
 *
 * Analogía: el motor es el árbitro de ajedrez que anota la partida;
 * la UI es el comentarista de TV que la muestra jugada por jugada.
 * ===================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Engine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Tipos de "especial". H = rayado que limpia su FILA, V = su COLUMNA,
  // W = envuelto (explota 3x3), B = bola arcoíris (limpia un color).
  const S = Object.freeze({ NONE: 0, H: 1, V: 2, W: 3, B: 4 });
  const BOMB = -1; // la bola arcoíris no tiene color propio

  // Puntajes base
  const PTS = { tile: 60, jelly: 100, make: { 1: 120, 2: 120, 3: 200, 4: 300 }, bonusStripe: 250 };

  /* ---------- RNG con semilla (mulberry32) ----------
   * Determinista: misma semilla => mismo tablero. Clave para tests
   * reproducibles (como repetir una partida de ajedrez con la misma apertura). */
  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- Helpers de coordenadas ----------
   * Cada celda tiene una "llave" numérica k = r*cols + c (como numerar
   * las casillas del tablero de ajedrez de 0 a 63). */
  const key = (st, r, c) => r * st.cols + c;
  const rcOf = (st, k) => [Math.floor(k / st.cols), k % st.cols];
  const inB = (st, r, c) => r >= 0 && r < st.rows && c >= 0 && c < st.cols;
  const randInt = (st, n) => Math.floor(st.rand() * n);
  const newCell = (st, t, s = S.NONE) => ({ id: st.nextId++, t, s });

  // Color "matcheable" de una celda (null si vacía o bola arcoíris)
  function colorAt(st, r, c) {
    const x = st.grid[r][c];
    return x && x.t >= 0 ? x.t : null;
  }

  /* ---------- Creación del estado ---------- */
  function createState(cfg) {
    const st = {
      rows: cfg.rows, cols: cfg.cols, colors: cfg.colors,
      rand: makeRng(cfg.seed != null ? cfg.seed : (Date.now() ^ (Math.random() * 1e9)) >>> 0),
      grid: [], jelly: [], nextId: 1,
    };
    for (let r = 0; r < st.rows; r++) {
      st.grid.push(new Array(st.cols).fill(null));
      st.jelly.push(new Array(st.cols).fill(0));
    }
    if (cfg.jelly) {
      for (let r = 0; r < st.rows; r++)
        for (let c = 0; c < st.cols; c++) st.jelly[r][c] = parseInt((cfg.jelly[r] || '')[c], 10) || 0;
    }
    if (cfg.matrix) loadMatrix(st, cfg.matrix);
    else fillFresh(st);
    return st;
  }

  // Para tests: número = color normal; '3H' = color 3 rayado; 'B' = bola arcoíris
  function loadMatrix(st, m) {
    const map = { H: S.H, V: S.V, W: S.W };
    for (let r = 0; r < st.rows; r++)
      for (let c = 0; c < st.cols; c++) {
        const v = m[r][c];
        if (typeof v === 'number') st.grid[r][c] = newCell(st, v);
        else if (v === 'B') st.grid[r][c] = newCell(st, BOMB, S.B);
        else st.grid[r][c] = newCell(st, parseInt(v, 10), map[v.slice(-1)]);
      }
  }

  /* Relleno inicial SIN matches y CON al menos un movimiento posible.
   * Para cada celda elegimos un color que no forme trío con los dos de
   * la izquierda ni con los dos de arriba (restricción local => O(n)). */
  function fillFresh(st) {
    for (let attempt = 0; attempt < 100; attempt++) {
      for (let r = 0; r < st.rows; r++)
        for (let c = 0; c < st.cols; c++) {
          const banned = new Set();
          if (c >= 2 && colorAt(st, r, c - 1) === colorAt(st, r, c - 2)) banned.add(colorAt(st, r, c - 1));
          if (r >= 2 && colorAt(st, r - 1, c) === colorAt(st, r - 2, c)) banned.add(colorAt(st, r - 1, c));
          const options = [];
          for (let t = 0; t < st.colors; t++) if (!banned.has(t)) options.push(t);
          st.grid[r][c] = newCell(st, options[randInt(st, options.length)]);
        }
      if (findHint(st)) return;
    }
  }

  /* ---------- Detección de matches ----------
   * Barrido lineal por filas y columnas buscando "corridas" (runs) de 3+
   * del mismo color. Complejidad O(filas*columnas). */
  function findRuns(st) {
    const runs = [];
    for (let r = 0; r < st.rows; r++) {
      let c = 0;
      while (c < st.cols) {
        const t = colorAt(st, r, c);
        let e = c + 1;
        if (t !== null) while (e < st.cols && colorAt(st, r, e) === t) e++;
        if (t !== null && e - c >= 3) {
          const cells = [];
          for (let x = c; x < e; x++) cells.push([r, x]);
          runs.push({ dir: 'h', t, cells });
        }
        c = e;
      }
    }
    for (let c = 0; c < st.cols; c++) {
      let r = 0;
      while (r < st.rows) {
        const t = colorAt(st, r, c);
        let e = r + 1;
        if (t !== null) while (e < st.rows && colorAt(st, e, c) === t) e++;
        if (t !== null && e - r >= 3) {
          const cells = [];
          for (let y = r; y < e; y++) cells.push([y, c]);
          runs.push({ dir: 'v', t, cells });
        }
        r = e;
      }
    }
    return runs;
  }

  /* Agrupa corridas que comparten celdas (forma L o T) con Union-Find.
   * Union-Find = "¿quién es el jefe de tu clan?"; unir clanes es O(~1). */
  function groupRuns(st, runs) {
    const parent = runs.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const owner = new Map();
    runs.forEach((run, i) => {
      for (const [r, c] of run.cells) {
        const k = key(st, r, c);
        if (owner.has(k)) parent[find(i)] = find(owner.get(k));
        else owner.set(k, i);
      }
    });
    const groups = new Map();
    runs.forEach((run, i) => {
      const g = find(i);
      if (!groups.has(g)) groups.set(g, { runs: [], keys: new Set(), t: run.t });
      const grp = groups.get(g);
      grp.runs.push(run);
      for (const [r, c] of run.cells) grp.keys.add(key(st, r, c));
    });
    return [...groups.values()];
  }

  /* Decide qué especial nace de un grupo y dónde.
   *  5 en línea  -> bola arcoíris
   *  L o T       -> envuelto
   *  4 en línea  -> rayado (horizontal => limpia columna, vertical => fila)
   * Posición: la celda que movió el jugador si está en el grupo; si no, el
   * cruce de la L/T o el centro de la corrida más larga. */
  function decideSpecial(st, g, swapKeys) {
    let maxLen = 0, hasH = false, hasV = false, longest = g.runs[0];
    for (const run of g.runs) {
      if (run.cells.length > maxLen) { maxLen = run.cells.length; longest = run; }
      if (run.dir === 'h') hasH = true; else hasV = true;
    }
    let s = S.NONE;
    if (maxLen >= 5) s = S.B;
    else if (hasH && hasV) s = S.W;
    else if (maxLen === 4) s = longest.dir === 'h' ? S.V : S.H;
    if (!s) return null;

    let pos = swapKeys.find((k) => g.keys.has(k));
    if (pos === undefined) {
      if (s === S.W) {
        const count = new Map();
        for (const run of g.runs) for (const [r, c] of run.cells) {
          const k = key(st, r, c);
          count.set(k, (count.get(k) || 0) + 1);
        }
        for (const [k, n] of count) if (n >= 2) { pos = k; break; }
      }
      if (pos === undefined) {
        const [r, c] = longest.cells[Math.floor((longest.cells.length - 1) / 2)];
        pos = key(st, r, c);
      }
    }
    return { s, pos, t: s === S.B ? BOMB : g.t };
  }

  /* Área que afecta un especial al activarse */
  function mostCommonColor(st, exclude) {
    const n = new Array(st.colors).fill(0);
    for (let r = 0; r < st.rows; r++)
      for (let c = 0; c < st.cols; c++) {
        const x = st.grid[r][c];
        if (x && x.t >= 0 && !exclude.has(key(st, r, c))) n[x.t]++;
      }
    let best = 0;
    for (let t = 1; t < n.length; t++) if (n[t] > n[best]) best = t;
    return best;
  }

  function areaOf(st, r, c, cell, cleared) {
    const keys = [];
    let color = null;
    if (cell.s === S.H) for (let x = 0; x < st.cols; x++) keys.push(key(st, r, x));
    else if (cell.s === S.V) for (let y = 0; y < st.rows; y++) keys.push(key(st, y, c));
    else if (cell.s === S.W) {
      for (let y = r - 1; y <= r + 1; y++) for (let x = c - 1; x <= c + 1; x++) if (inB(st, y, x)) keys.push(key(st, y, x));
    } else if (cell.s === S.B) {
      color = mostCommonColor(st, cleared);
      for (let y = 0; y < st.rows; y++)
        for (let x = 0; x < st.cols; x++) if (st.grid[y][x] && st.grid[y][x].t === color) keys.push(key(st, y, x));
    }
    return { keys, color };
  }

  /* ---------- Reacción en cadena ----------
   * BFS (búsqueda en anchura): cada celda limpiada que sea especial
   * agrega su área a la cola. Como fichas de dominó que botan a otras. */
  function clearChain(st, initialKeys, noActivate) {
    const cleared = new Map();
    const activations = [];
    const queue = [...initialKeys];
    let qi = 0;
    while (qi < queue.length) {
      const k = queue[qi++];
      if (cleared.has(k)) continue;
      const [r, c] = rcOf(st, k);
      const cell = st.grid[r][c];
      if (!cell) continue;
      cleared.set(k, cell);
      if (cell.s && !noActivate.has(k)) {
        const area = areaOf(st, r, c, cell, cleared);
        activations.push({
          r, c, s: cell.s, t: cell.t, color: area.color,
          targets: cell.s === S.B ? area.keys.map((kk) => rcOf(st, kk)) : undefined,
        });
        for (const kk of area.keys) if (!cleared.has(kk)) queue.push(kk);
      }
    }
    const out = [];
    let jellyHits = 0;
    for (const [k, cell] of cleared) {
      const [r, c] = rcOf(st, k);
      st.grid[r][c] = null;
      if (st.jelly[r][c] > 0) { st.jelly[r][c]--; jellyHits++; }
      out.push({ r, c, id: cell.id, t: cell.t, s: cell.s });
    }
    return { cleared: out, activations, jellyHits };
  }

  /* Paso "clear" completo: limpiar + crear especiales + puntaje */
  function makeClearStep(st, keys, noActivate, creations, cascade, combo) {
    const res = clearChain(st, keys, noActivate);
    const created = [];
    let bonus = 0;
    for (const cr of creations) {
      const [r, c] = rcOf(st, cr.pos);
      const cell = newCell(st, cr.t, cr.s);
      st.grid[r][c] = cell;
      created.push({ r, c, id: cell.id, t: cell.t, s: cell.s });
      bonus += PTS.make[cr.s];
    }
    const collected = new Array(st.colors).fill(0);
    for (const x of res.cleared) if (x.t >= 0) collected[x.t]++;
    const mult = Math.max(1, cascade);
    const score = res.cleared.length * PTS.tile * mult + bonus + res.jellyHits * PTS.jelly;
    return {
      type: 'clear', cleared: res.cleared, activations: res.activations, created,
      score, collected, jelly: res.jellyHits, cascade: mult, combo: combo || null,
    };
  }

  function resolveMatches(st, swapKeys, cascade) {
    const runs = findRuns(st);
    if (!runs.length) return null;
    const groups = groupRuns(st, runs);
    const keys = [];
    const creations = [];
    for (const g of groups) {
      keys.push(...g.keys);
      const d = decideSpecial(st, g, swapKeys);
      if (d) creations.push(d);
    }
    return makeClearStep(st, keys, new Set(), creations, cascade);
  }

  /* ---------- Gravedad + relleno ----------
   * Por columna, de abajo hacia arriba: un puntero "write" baja cada
   * ficha al hueco más bajo (como libros que caen en una repisa inclinada). */
  function collapse(st) {
    const moves = [], spawns = [];
    for (let c = 0; c < st.cols; c++) {
      let write = st.rows - 1;
      for (let r = st.rows - 1; r >= 0; r--) {
        const cell = st.grid[r][c];
        if (cell) {
          if (write !== r) {
            st.grid[write][c] = cell;
            st.grid[r][c] = null;
            moves.push({ id: cell.id, r: write, c, fromR: r });
          }
          write--;
        }
      }
      const n = write + 1;
      for (let r = write; r >= 0; r--) {
        const cell = newCell(st, randInt(st, st.colors));
        st.grid[r][c] = cell;
        spawns.push({ id: cell.id, t: cell.t, s: cell.s, r, c, fromR: r - n });
      }
    }
    return { type: 'fall', moves, spawns };
  }

  function cascadeLoop(st, steps, startCascade) {
    let cascade = startCascade;
    for (let guard = 0; guard < 200; guard++) {
      const f = collapse(st);
      if (f.moves.length || f.spawns.length) steps.push(f);
      const s = resolveMatches(st, [], cascade);
      if (!s) return cascade;
      steps.push(s);
      cascade++;
    }
    return cascade;
  }

  /* ---------- Combos de especiales (al intercambiar dos) ---------- */
  const isStriped = (s) => s === S.H || s === S.V;

  function allKeys(st, pred) {
    const out = [];
    for (let r = 0; r < st.rows; r++)
      for (let c = 0; c < st.cols; c++) if (st.grid[r][c] && pred(st.grid[r][c], r, c)) out.push(key(st, r, c));
    return out;
  }

  function specialCombo(st, a, b) {
    const [ar, ac] = rcOf(st, a), [br, bc] = rcOf(st, b);
    const A = st.grid[ar][ac], B = st.grid[br][bc];
    if (!A.s && !B.s) return null;
    const both = new Set([a, b]);

    // Bola + Bola: limpia todo el tablero
    if (A.s === S.B && B.s === S.B) {
      return [makeClearStep(st, allKeys(st, () => true), both, [], 1, { kind: 'BB', r: br, c: bc })];
    }
    // Bola + algo
    if (A.s === S.B || B.s === S.B) {
      const bombK = A.s === S.B ? a : b;
      const otherK = A.s === S.B ? b : a;
      const other = A.s === S.B ? B : A;
      const [mr, mc] = rcOf(st, bombK);
      if (!other.s) {
        const targets = allKeys(st, (x) => x.t === other.t);
        return [makeClearStep(st, [bombK, ...targets], new Set([bombK]), [], 1,
          { kind: 'B', r: mr, c: mc, color: other.t, targets: targets.map((k) => rcOf(st, k)) })];
      }
      // Bola + especial: todos los de ese color se vuelven ese especial y explotan
      const targets = allKeys(st, (x) => x.t === other.t && !x.s);
      const cells = [];
      for (const k of targets) {
        const [r, c] = rcOf(st, k);
        const x = st.grid[r][c];
        x.s = isStriped(other.s) ? (st.rand() < 0.5 ? S.H : S.V) : other.s;
        cells.push({ id: x.id, r, c, t: x.t, s: x.s });
      }
      const transform = { type: 'transform', cells, score: 0 };
      const clear = makeClearStep(st, [bombK, otherK, ...targets], new Set([bombK]), [], 1,
        { kind: 'B', r: mr, c: mc, color: other.t, targets: targets.map((k) => rcOf(st, k)) });
      return [transform, clear];
    }
    // Rayado + Rayado: cruz (fila + columna)
    if (isStriped(A.s) && isStriped(B.s)) {
      const keys = [];
      for (let x = 0; x < st.cols; x++) keys.push(key(st, br, x));
      for (let y = 0; y < st.rows; y++) keys.push(key(st, y, bc));
      return [makeClearStep(st, keys, both, [], 1, { kind: 'cross', r: br, c: bc, w: 1 })];
    }
    // Envuelto + Envuelto: explosión 5x5
    if (A.s === S.W && B.s === S.W) {
      const keys = [];
      for (let y = br - 2; y <= br + 2; y++) for (let x = bc - 2; x <= bc + 2; x++) if (inB(st, y, x)) keys.push(key(st, y, x));
      return [makeClearStep(st, keys, both, [], 1, { kind: 'big', r: br, c: bc })];
    }
    // Rayado + Envuelto: cruz de 3 de ancho
    if ((isStriped(A.s) && B.s === S.W) || (A.s === S.W && isStriped(B.s))) {
      const keys = [];
      for (let y = br - 1; y <= br + 1; y++) if (y >= 0 && y < st.rows) for (let x = 0; x < st.cols; x++) keys.push(key(st, y, x));
      for (let x = bc - 1; x <= bc + 1; x++) if (x >= 0 && x < st.cols) for (let y = 0; y < st.rows; y++) keys.push(key(st, y, x));
      return [makeClearStep(st, keys, both, [], 1, { kind: 'cross', r: br, c: bc, w: 3 })];
    }
    return null; // un especial + ficha normal => se resuelve como match normal
  }

  /* ---------- Pistas y movimientos posibles ---------- */
  function makesMatchAt(st, r, c) {
    const t = colorAt(st, r, c);
    if (t === null) return false;
    let h = 1, v = 1;
    for (let x = c - 1; x >= 0 && colorAt(st, r, x) === t; x--) h++;
    for (let x = c + 1; x < st.cols && colorAt(st, r, x) === t; x++) h++;
    for (let y = r - 1; y >= 0 && colorAt(st, y, c) === t; y--) v++;
    for (let y = r + 1; y < st.rows && colorAt(st, y, c) === t; y++) v++;
    return h >= 3 || v >= 3;
  }

  function swapCells(st, r1, c1, r2, c2) {
    const tmp = st.grid[r1][c1];
    st.grid[r1][c1] = st.grid[r2][c2];
    st.grid[r2][c2] = tmp;
  }

  function findHint(st) {
    for (let r = 0; r < st.rows; r++)
      for (let c = 0; c < st.cols; c++)
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const r2 = r + dr, c2 = c + dc;
          if (!inB(st, r2, c2)) continue;
          const A = st.grid[r][c], B = st.grid[r2][c2];
          if (!A || !B) continue;
          if (A.s === S.B || B.s === S.B || (A.s && B.s)) return [[r, c], [r2, c2]];
          swapCells(st, r, c, r2, c2);
          const ok = makesMatchAt(st, r, c) || makesMatchAt(st, r2, c2);
          swapCells(st, r, c, r2, c2);
          if (ok) return [[r, c], [r2, c2]];
        }
    return null;
  }

  /* Barajar cuando no quedan movimientos (Fisher-Yates) */
  function shuffle(st) {
    const cells = [];
    for (let r = 0; r < st.rows; r++) for (let c = 0; c < st.cols; c++) cells.push(st.grid[r][c]);
    let ok = false;
    for (let attempt = 0; attempt < 300 && !ok; attempt++) {
      for (let i = cells.length - 1; i > 0; i--) {
        const j = randInt(st, i + 1);
        [cells[i], cells[j]] = [cells[j], cells[i]];
      }
      cells.forEach((cell, i) => { st.grid[Math.floor(i / st.cols)][i % st.cols] = cell; });
      ok = !findRuns(st).length && !!findHint(st);
    }
    if (!ok) fillFresh(st); // caso extremo: tablero nuevo
    const out = [];
    for (let r = 0; r < st.rows; r++)
      for (let c = 0; c < st.cols; c++) { const x = st.grid[r][c]; out.push({ id: x.id, t: x.t, s: x.s, r, c }); }
    return { type: 'shuffle', cells: out };
  }

  /* ---------- API pública: jugar un movimiento ---------- */
  function playMove(st, r1, c1, r2, c2) {
    if (!inB(st, r1, c1) || !inB(st, r2, c2) || Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return { valid: false };
    if (!st.grid[r1][c1] || !st.grid[r2][c2]) return { valid: false };
    const a = key(st, r1, c1), b = key(st, r2, c2);
    swapCells(st, r1, c1, r2, c2);
    const steps = [];
    const combo = specialCombo(st, a, b);
    if (combo) steps.push(...combo);
    else {
      const s = resolveMatches(st, [b, a], 1);
      if (!s) { swapCells(st, r1, c1, r2, c2); return { valid: false }; }
      steps.push(s);
    }
    cascadeLoop(st, steps, 2);
    if (!findHint(st)) steps.push(shuffle(st));
    return { valid: true, steps, totals: sumTotals(st, steps) };
  }

  /* Ronda bonus al ganar ("¡Fiesta Perruna!"): cada movimiento sobrante
   * convierte una ficha en rayada; luego explotan todos los especiales. */
  function bonusRound(st, movesLeft) {
    const steps = [];
    const n = Math.min(movesLeft, 20);
    if (n > 0) {
      const normals = allKeys(st, (x) => !x.s && x.t >= 0);
      const cells = [];
      for (let i = 0; i < n && normals.length; i++) {
        const k = normals.splice(randInt(st, normals.length), 1)[0];
        const [r, c] = rcOf(st, k);
        const x = st.grid[r][c];
        x.s = st.rand() < 0.5 ? S.H : S.V;
        cells.push({ id: x.id, r, c, t: x.t, s: x.s });
      }
      steps.push({ type: 'transform', cells, score: cells.length * PTS.bonusStripe, bonus: true });
    }
    let cascade = 1;
    for (let guard = 0; guard < 40; guard++) {
      const sp = allKeys(st, (x) => x.s !== S.NONE);
      if (!sp.length) break;
      steps.push(makeClearStep(st, sp, new Set(), [], cascade++));
      cascade = cascadeLoop(st, steps, cascade);
    }
    if (!findHint(st)) steps.push(shuffle(st));
    return { steps, totals: sumTotals(st, steps) };
  }

  function sumTotals(st, steps) {
    const t = { score: 0, collected: new Array(st.colors).fill(0), jelly: 0 };
    for (const s of steps) {
      t.score += s.score || 0;
      if (s.collected) s.collected.forEach((n, i) => (t.collected[i] += n));
      t.jelly += s.jelly || 0;
    }
    return t;
  }

  function jellyLeft(st) {
    let n = 0;
    for (const row of st.jelly) for (const v of row) if (v > 0) n++;
    return n;
  }

  return {
    S, BOMB, PTS, createState, playMove, bonusRound, findHint, jellyLeft,
    // expuestos para tests
    _: { findRuns, groupRuns, collapse, shuffle, makeRng },
  };
});
