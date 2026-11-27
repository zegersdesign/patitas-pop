# Patitas Pop 🐾 — juego match-3 (tipo Candy Crush) de DojoLabs

Abrir `index.html` en cualquier navegador. Un solo archivo, sin dependencias.

## Estructura
| Archivo | Rol |
|---|---|
| `engine.js` | Motor puro (reglas, matches, especiales, combos, gravedad, pistas, barajado). Sin DOM. |
| `engine.test.js` | 17 tests + fuzz de 3.000 jugadas → `node engine.test.js` |
| `levels.js` | 12 niveles (datos): puntaje, recolectar, limpiar barro |
| `balance.js` | Bot codicioso que juega cada nivel y mide % de victorias → `node balance.js 20` |
| `ui.src.html` | Presentación: canvas, animaciones, HUD, mapa, sonido Web Audio |
| `build.py` | Une todo en `index.html` → `python build.py` |

## Reglas
- 4 en línea → rayado (fila/columna) · L/T → envuelto (3×3) · 5 en línea → bola arcoíris
- Combos: rayado+rayado (cruz), envuelto+envuelto (5×5), rayado+envuelto (cruz ancha),
  bola+premio (todo ese tipo), bola+especial (convierte y explota), bola+bola (todo el tablero)
- Movimientos sobrantes → "Fiesta perruna" (bonus)
