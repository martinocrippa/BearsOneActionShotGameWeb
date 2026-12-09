// Where a knocked-out opponent comes to rest. Pure logic over a parsed level (tests/rest.test.js).
// Its knocked-out drawing (lying down, tied up, with a full belly) is often much wider than the walking one: up to
// 1 m each side of its centre against a body radius of 0.35-0.55 m (the boss's 1.7 m against 1.1 m). Like every
// billboard it turns with the camera, so a body knocked out (or pushed back) next to a wall showed half of itself
// inside the wall, next to a step it sank into the higher floor, under a low roof it poked through.
import { CELL } from './level.js';
import { isSolid, floorUnder, canStand } from './physics.js';

/**
 * How far a character's drawing reaches, in metres, from its visible pixels: `bbox` in canvas px, a square canvas
 * `canvas` px wide covering `size` metres, `foot` = the fraction of the canvas below the feet line, centred across.
 * half = its widest side from the centre (the billboard turns: either side can face a wall), top = from the feet up.
 * @param {{x0: number, y0: number, x1: number, y1: number}} bbox
 * @param {number} canvas @param {number} size @param {number} foot
 */
export function drawnExtent(bbox, canvas, size, foot) {
  const m = size / canvas, mid = canvas / 2, feetY = canvas * (1 - foot);
  return { half: Math.max(mid - bbox.x0, bbox.x1 - mid, 0) * m, top: Math.max(feetY - bbox.y0, 0) * m };
}

/** Distance from (x, z) to the nearest point of cell (cx, cz). */
function cellDistance(x, z, cx, cz) {
  const dx = Math.max(cx * CELL - x, 0, x - (cx + 1) * CELL);
  const dz = Math.max(cz * CELL - z, 0, z - (cz + 1) * CELL);
  return Math.hypot(dx, dz);
}

/**
 * What a drawing `half` wide and `top` tall, with its feet on `feet` at (x, z), cuts into when it turns to face the
 * camera: `pen` = metres of it inside something solid (0 = clear); `higher`, `lower`, `ceiling` = 1 when a higher
 * floor (it sinks into it), a lower floor (it hangs in the air) or a ceiling too low is within its reach.
 * @param {any} level @param {number} x @param {number} z @param {number} half @param {number} top @param {number} feet
 */
export function restFaults(level, x, z, half, top, feet) {
  let clear = Infinity, higher = 0, lower = 0, ceiling = 0;
  const x0 = Math.floor((x - half) / CELL) - 1, x1 = Math.floor((x + half) / CELL) + 1;
  const z0 = Math.floor((z - half) / CELL) - 1, z1 = Math.floor((z + half) / CELL) + 1;
  for (let cz = z0; cz <= z1; cz++) for (let cx = x0; cx <= x1; cx++) {
    const c = level.at(cx, cz), d = cellDistance(x, z, cx, cz);
    if (isSolid(c)) { clear = Math.min(clear, d); continue; }
    if (d >= half) continue;
    if (c.h > feet + 0.05) higher = 1;
    else if (c.h < feet - 0.05) lower = 1;
    if (c.ceil !== null && c.ceil < feet + top) ceiling = 1;
  }
  return { pen: Math.max(0, half - clear), higher, lower, ceiling };
}

/**
 * Looks round (x, z), up to `reach` metres, for the nearest spot the body can slide to in a straight line where its
 * drawing clears the walls (or comes as close to clear as the room allows: the middle of a narrow corridor), then
 * higher floors, low ceilings and lower floors. `r` = the body's radius (it must still fit there and on the way,
 * decor `obstacles` included, never up a step it could not walk), `feet` = the floor it lies on now.
 * Returns the best spot (the start itself when nothing is better) and `pen`, the metres still in a wall there.
 * @param {any} level @param {number} x @param {number} z
 * @param {{half: number, top: number, r: number, feet: number, reach?: number, obstacles?: Array<{x: number, z: number, r: number, top?: number}>}} o
 */
export function restSpot(level, x, z, { half, top, r, feet, reach = 1.5, obstacles = [] }) {
  const score = (/** @type {number} */ px, /** @type {number} */ pz, /** @type {number} */ d) => {
    const f = restFaults(level, px, pz, half, top, floorUnder(level, px, pz, r * 0.5));
    // a few centimetres in a wall do not show: in 4 cm steps, so a farther spot is not chosen for nothing
    return { key: [Math.round(f.pen / 0.04), f.higher, f.ceiling, f.lower, d], pen: f.pen };
  };
  const better = (/** @type {number[]} */ a, /** @type {number[]} */ b) => {
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
    return false;
  };
  const reachable = (/** @type {number} */ px, /** @type {number} */ pz, /** @type {number} */ d) => {
    const n = Math.ceil(d / 0.2);
    for (let i = 1; i <= n; i++) if (!canStand(level, x + (px - x) * i / n, z + (pz - z) * i / n, r, feet, obstacles, 0)) return false;
    return true;
  };
  let best = { x, z, ...score(x, z, 0) };
  for (let ring = 1; ring * 0.2 <= reach + 1e-9; ring++) {
    const d = ring * 0.2;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      const s = score(px, pz, d);
      if (better(s.key, best.key) && reachable(px, pz, d)) best = { x: px, z: pz, ...s };
    }
  }
  return { x: best.x, z: best.z, pen: best.pen };
}
