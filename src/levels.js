/* Niveles de Patitas Pop (datos puros: se comparten entre la UI y el bot de balanceo).
 * Colores: 0 Huesos · 1 Pelotas · 2 Huellas · 3 Corazones · 4 Galletas · 5 Medallas
 * Barro (jelly): '0' limpio · '1' una capa · '2' dos capas. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LEVELS = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // Genera un patrón de barro a partir de una función (r, c) => capas
  const pat = (rows, cols, fn) =>
    Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => String(fn(r, c))).join(''));

  return [
    { rows: 7, cols: 7, colors: 5, moves: 15, goals: [{ type: 'score', target: 5000 }], stars: [5000, 8000, 12000] },
    { rows: 8, cols: 8, colors: 5, moves: 18, goals: [{ type: 'collect', color: 0, need: 30 }, { type: 'collect', color: 2, need: 30 }], stars: [3000, 6000, 9000] },
    { rows: 8, cols: 8, colors: 5, moves: 15, jelly: pat(8, 8, (r, c) => (r >= 2 && r <= 5 && c >= 2 && c <= 5 ? 1 : 0)), goals: [{ type: 'jelly' }], stars: [3500, 7000, 11000] },
    { rows: 8, cols: 8, colors: 6, moves: 20, goals: [{ type: 'score', target: 12000 }], stars: [12000, 16000, 22000] },
    { rows: 8, cols: 8, colors: 6, moves: 25, goals: [{ type: 'collect', color: 3, need: 22 }, { type: 'collect', color: 1, need: 22 }], stars: [4500, 8000, 12000] },
    { rows: 8, cols: 8, colors: 6, moves: 30, jelly: pat(8, 8, (r, c) => (r === 2 || r === 5 ? 2 : 0)), goals: [{ type: 'jelly' }], stars: [6000, 10000, 15000] },
    { rows: 9, cols: 9, colors: 6, moves: 22, goals: [{ type: 'score', target: 20000 }], stars: [20000, 26000, 34000] },
    { rows: 8, cols: 8, colors: 5, moves: 30, jelly: pat(8, 8, () => 1), goals: [{ type: 'jelly' }], stars: [7000, 12000, 17000] },
    { rows: 9, cols: 9, colors: 6, moves: 26, goals: [{ type: 'collect', color: 4, need: 35 }, { type: 'collect', color: 5, need: 35 }, { type: 'collect', color: 0, need: 35 }], stars: [8000, 13000, 19000] },
    { rows: 9, cols: 9, colors: 6, moves: 32, jelly: pat(9, 9, (r, c) => (r === c || r + c === 8 ? 1 : 0)), goals: [{ type: 'jelly' }], stars: [8000, 14000, 21000] },
    { rows: 9, cols: 9, colors: 6, moves: 32, jelly: pat(9, 9, (r, c) => (r === 0 || c === 0 || r === 8 || c === 8 ? 1 : 0)), goals: [{ type: 'jelly' }, { type: 'collect', color: 2, need: 35 }], stars: [9000, 15000, 22000] },
    { rows: 9, cols: 9, colors: 6, moves: 40, jelly: pat(9, 9, () => 1), goals: [{ type: 'jelly' }], stars: [12000, 20000, 30000] },
  ];
});
