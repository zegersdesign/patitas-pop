// Tests del motor (node engine.test.js). Sin dependencias: assert nativo.
'use strict';
const assert = require('assert');
const E = require('./engine.js');
const { S } = E;

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ✓ ' + name); }
  catch (e) { console.error('  ✗ ' + name + '\n    ' + e.message); process.exitCode = 1; }
}

// Tablero base 6x6 sin matches: color = (2r + c) mod 5. El color 5 queda libre para armar escenarios.
function base() {
  const m = [];
  for (let r = 0; r < 6; r++) { const row = []; for (let c = 0; c < 6; c++) row.push((2 * r + c) % 5); m.push(row); }
  return m;
}
const mk = (m, extra = {}) => E.createState({ rows: 6, cols: 6, colors: 6, seed: 7, matrix: m, ...extra });

function invariants(st) {
  const ids = new Set();
  for (let r = 0; r < st.rows; r++) for (let c = 0; c < st.cols; c++) {
    const x = st.grid[r][c];
    assert.ok(x, `celda vacía en ${r},${c}`);
    assert.ok(!ids.has(x.id), 'id duplicado ' + x.id);
    ids.add(x.id);
  }
  assert.strictEqual(E._.findRuns(st).length, 0, 'quedaron matches sin resolver');
  assert.ok(E.findHint(st), 'tablero sin movimientos');
}

console.log('Motor Patitas Pop');

test('tablero inicial: lleno, sin matches, con jugadas, determinista', () => {
  const a = E.createState({ rows: 8, cols: 8, colors: 6, seed: 42 });
  const b = E.createState({ rows: 8, cols: 8, colors: 6, seed: 42 });
  invariants(a);
  assert.deepStrictEqual(a.grid.map(r => r.map(x => x.t)), b.grid.map(r => r.map(x => x.t)));
});

test('swap inválido: no cambia nada', () => {
  const st = mk(base());
  const before = JSON.stringify(st.grid);
  assert.strictEqual(E.playMove(st, 0, 0, 0, 1).valid, false);
  assert.strictEqual(JSON.stringify(st.grid), before);
});

test('swap no adyacente: inválido', () => {
  assert.strictEqual(E.playMove(mk(base()), 0, 0, 2, 2).valid, false);
});

test('match de 3 limpia 3 y suma puntos', () => {
  const m = base(); m[2][0] = 5; m[2][1] = 5; m[3][2] = 5;
  const res = E.playMove(mk(m), 3, 2, 2, 2);
  assert.ok(res.valid);
  assert.strictEqual(res.steps[0].cleared.length, 3);
  assert.strictEqual(res.steps[0].created.length, 0);
  assert.strictEqual(res.steps[0].collected[5], 3);
});

test('4 en línea horizontal => rayado que limpia columna (V) en la celda movida', () => {
  const m = base(); m[2][0] = 5; m[2][1] = 5; m[2][3] = 5; m[3][2] = 5;
  const res = E.playMove(mk(m), 3, 2, 2, 2);
  const s0 = res.steps[0];
  assert.strictEqual(s0.cleared.length, 4);
  assert.deepStrictEqual(s0.created.map(x => [x.r, x.c, x.s, x.t]), [[2, 2, S.V, 5]]);
});

test('forma L => envuelto (W)', () => {
  const m = base(); m[2][0] = 5; m[2][1] = 5; m[3][2] = 5; m[4][2] = 5; m[2][3] = 5;
  const res = E.playMove(mk(m), 2, 3, 2, 2);
  const s0 = res.steps[0];
  assert.strictEqual(s0.cleared.length, 5);
  assert.deepStrictEqual(s0.created.map(x => [x.r, x.c, x.s]), [[2, 2, S.W]]);
});

test('5 en línea => bola arcoíris (B)', () => {
  const m = base(); m[2][0] = 5; m[2][1] = 5; m[2][3] = 5; m[2][4] = 5; m[1][2] = 5;
  const res = E.playMove(mk(m), 1, 2, 2, 2);
  assert.deepStrictEqual(res.steps[0].created.map(x => [x.r, x.c, x.s, x.t]), [[2, 2, S.B, E.BOMB]]);
});

test('rayado H activado limpia su fila completa', () => {
  const m = base(); m[2][0] = 5; m[2][1] = '5H'; m[3][2] = 5;
  const res = E.playMove(mk(m), 3, 2, 2, 2);
  const s0 = res.steps[0];
  assert.strictEqual(s0.activations.length, 1);
  assert.strictEqual(s0.cleared.length, 6);
  assert.ok(s0.cleared.every(x => x.r === 2));
});

test('envuelto activado explota 3x3', () => {
  const m = base(); m[2][0] = 5; m[2][1] = '5W'; m[3][2] = 5;
  const res = E.playMove(mk(m), 3, 2, 2, 2);
  // fila 2 cols 0-2 + 3x3 alrededor de (2,1) => filas 1-3, cols 0-2 = 9 celdas (las 3 del match incluidas)
  assert.strictEqual(res.steps[0].cleared.length, 9);
});

test('bola + ficha normal limpia todo ese color', () => {
  const m = base(); m[0][0] = 'B';
  const st = mk(m);
  const color = st.grid[0][1].t;
  let n = 0; st.grid.forEach(r => r.forEach(x => { if (x.t === color) n++; }));
  const res = E.playMove(st, 0, 0, 0, 1);
  assert.ok(res.valid);
  assert.strictEqual(res.steps[0].cleared.length, n + 1);
  assert.strictEqual(res.steps[0].combo.kind, 'B');
});

test('bola + bola limpia todo el tablero', () => {
  const m = base(); m[0][0] = 'B'; m[0][1] = 'B';
  const res = E.playMove(mk(m), 0, 0, 0, 1);
  assert.strictEqual(res.steps[0].cleared.length, 36);
});

test('rayado + rayado = cruz (fila + columna)', () => {
  const m = base(); m[2][2] = '1H'; m[2][3] = '3V';
  const res = E.playMove(mk(m), 2, 2, 2, 3);
  assert.strictEqual(res.steps[0].cleared.length, 11); // 6 + 6 - 1
});

test('bola + rayado: transforma el color y lo explota', () => {
  const m = base(); m[0][0] = 'B'; m[0][1] = '1H';
  const res = E.playMove(mk(m), 0, 0, 0, 1);
  assert.strictEqual(res.steps[0].type, 'transform');
  assert.ok(res.steps[0].cells.length > 0);
  assert.ok(res.steps[0].cells.every(x => x.s === S.H || x.s === S.V));
});

test('gelatina baja una capa donde se limpia', () => {
  const m = base(); m[2][0] = 5; m[2][1] = 5; m[3][2] = 5;
  const jelly = ['000000', '000000', '222000', '000000', '000000', '000000'];
  const st = mk(m, { jelly });
  const res = E.playMove(st, 3, 2, 2, 2);
  assert.strictEqual(res.steps[0].jelly, 3);
  assert.deepStrictEqual(st.jelly[2].slice(0, 3), [1, 1, 1]);
  assert.strictEqual(E.jellyLeft(st), 3);
});

test('gravedad: sin huecos y conserva ids', () => {
  const st = E.createState({ rows: 6, cols: 6, colors: 5, seed: 3 });
  const id = st.grid[0][0].id;
  st.grid[5][0] = null; st.grid[4][0] = null;
  const f = E._.collapse(st);
  assert.strictEqual(st.grid[2][0].id, id);
  assert.strictEqual(f.spawns.filter(s => s.c === 0).length, 2);
  assert.ok(st.grid.every(r => r.every(Boolean)));
});

test('ronda bonus termina sin especiales en el tablero', () => {
  const st = E.createState({ rows: 8, cols: 8, colors: 6, seed: 11 });
  const res = E.bonusRound(st, 8);
  assert.ok(res.totals.score > 0);
  assert.ok(st.grid.every(r => r.every(x => x && x.s === S.NONE)));
  invariants(st);
});

test('fuzz: 3.000 jugadas aleatorias mantienen invariantes', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const st = E.createState({ rows: 8, cols: 8, colors: seed % 2 ? 6 : 5, seed });
    for (let i = 0; i < 300; i++) {
      const [[r1, c1], [r2, c2]] = E.findHint(st);
      const res = E.playMove(st, r1, c1, r2, c2);
      assert.ok(res.valid, `pista inválida seed=${seed} i=${i}`);
      invariants(st);
    }
  }
});

console.log(`\n${passed} tests OK`);
