// Bot de balanceo: juega cada nivel N veces con estrategia codiciosa (greedy)
// y reporta % de victorias. Sirve para calibrar movimientos/metas con datos, no a ojo.
'use strict';
const E = require('./engine.js');
const LEVELS = require('./levels.js');
const GAMES = +process.argv[2] || 12;

function clone(st, seed) {
  return {
    ...st, rand: E._.makeRng(seed),
    grid: st.grid.map((r) => r.map((x) => ({ ...x }))),
    jelly: st.jelly.map((r) => r.slice()),
  };
}

function goalsLeft(L, st, prog) {
  let left = 0;
  for (const g of L.goals) {
    if (g.type === 'collect') left += Math.max(0, g.need - prog.collected[g.color]);
    if (g.type === 'jelly') left += E.jellyLeft(st) * 3;
    if (g.type === 'score') left += Math.max(0, g.target - prog.score) / 100;
  }
  return left;
}

function playLevel(L, seed) {
  const st = E.createState({ ...L, seed });
  const prog = { score: 0, collected: new Array(L.colors).fill(0) };
  for (let m = 0; m < L.moves; m++) {
    let best = null;
    for (let r = 0; r < st.rows; r++) for (let c = 0; c < st.cols; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
      if (r + dr >= st.rows || c + dc >= st.cols) continue;
      const cl = clone(st, seed * 31 + m);
      const res = E.playMove(cl, r, c, r + dr, c + dc);
      if (!res.valid) continue;
      const p2 = { score: prog.score + res.totals.score, collected: prog.collected.map((n, i) => n + res.totals.collected[i]) };
      const val = -goalsLeft(L, cl, p2) * 1000 + res.totals.score;
      if (!best || val > best.val) best = { val, mv: [r, c, r + dr, c + dc] };
    }
    const res = E.playMove(st, ...best.mv);
    prog.score += res.totals.score;
    res.totals.collected.forEach((n, i) => (prog.collected[i] += n));
    if (goalsLeft(L, st, prog) === 0) return { win: true, movesLeft: L.moves - m - 1, score: prog.score };
  }
  return { win: false, score: prog.score };
}

LEVELS.forEach((L, i) => {
  let wins = 0, ml = 0, sc = 0;
  for (let g = 0; g < GAMES; g++) {
    const r = playLevel(L, 1000 + g * 17 + i);
    if (r.win) { wins++; ml += r.movesLeft; }
    sc += r.score;
  }
  console.log(`Nivel ${String(i + 1).padStart(2)}: victorias ${String(Math.round((wins / GAMES) * 100)).padStart(3)}%  ` +
    `movs sobrantes prom ${wins ? (ml / wins).toFixed(1) : '-'}  puntaje prom ${Math.round(sc / GAMES)}`);
});
