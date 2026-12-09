// Every jump of a level, tried with the game's own physics frame by frame (slide, the floors, stepVertical): the
// bear walks at the step (or at a car or tractor), presses JUMP at some distance from it, or pressed against it,
// and must end up on top. reach.js says which jumps the way through a level counts on; this checks the game
// really makes them (the children found jumps that failed: lost presses, a jump lower than on paper at 30 fps).
import { CELL } from './level.js';
import { moveGraph } from './reach.js';
import { slide, floorUnder, ceilingOver, topUnder, stepVertical, JUMP_SPEED, STEP_HEIGHT, HEAD_ROOM } from './physics.js';
import { DECOR } from '../../data/items.js';

const RUN_SPEED = 7; // as src/game/game-shared.js
const R = 0.35; // the bear's radius (src/game/game.js)

/**
 * @param {any} level parsed level (src/core/level.js); doors, secret walls and gates are opened for the tries
 * @param {{ id: string, jump: number, speed: number, eyeHeight: number }} bear
 * @param {{ dt?: number, early?: number[] }} [opts] dt: the game's step (1/40 is its longest, as on the Pi);
 *   early: where JUMP is pressed, metres before the bear touches the step (0 = pressed once against it)
 * @returns {{ from: string, to: string, rise: number, ok: boolean[] }[]} the jumps not made every time
 */
export function missedJumps(level, bear, { dt = 1 / 40, early = [0, 0.1, 0.2, 0.3] } = {}) {
  const obstacles = level.entities.filter(e => e.type === 'decor' && DECOR[e.id]?.r > 0)
    .map(e => ({ x: e.x, z: e.z, r: DECOR[e.id].r, top: DECOR[e.id].top !== undefined ? e.y + DECOR[e.id].top : undefined }));
  const roofs = level.entities.filter(e => {
    const d = e.type === 'decor' && DECOR[e.id], c = level.at(e.cx, e.cz);
    return d && d.top !== undefined && d.r > 0 && !(c.ceil !== null && c.ceil - (e.y + d.top) < HEAD_ROOM);
  });
  const N = level.width * level.height;
  // the jumps the walk counts on, with nothing yet and with every key and switch (lifts and moved floors in place)
  const all = { keys: new Set(level.entities.filter(e => e.type === 'item' && e.key).map(e => e.id)), fired: new Set(level.cells.map(c => c.ch)) };
  const graphs = [moveGraph(level, { keys: new Set(), fired: new Set() }, bear), moveGraph(level, all, bear)];
  for (const c of level.cells) if (c.door || c.secret || c.mover) c.open = true;
  const missed = [], seen = new Set();
  const where = (c, h) => `${c.cx},${c.cz} '${c.ch}' h=${Math.round(h * 100) / 100}`;
  for (const g of graphs) for (let from = 0; from < 2 * N; from++) for (const to of g.out[from]) {
    const a = g.cell[from], ha = g.height[from], hb = g.height[to], key = `${from}>${to}`;
    if (seen.has(key) || hb <= ha + STEP_HEIGHT) continue;
    seen.add(key);
    const rise = Math.round((hb - STEP_HEIGHT - ha) * 100) / 100;
    let ok, label;
    if (to >= 2 * N) {
      const e = roofs[to - 2 * N];
      ok = early.map(x => tryRoof(level, obstacles, bear, a, ha, e, hb, x, dt));
      label = `${e.id} roof h=${hb}`;
    } else {
      const b = g.cell[to];
      if (a === b) continue;
      const saved = [a.h, b.h];
      a.h = ha; b.h = hb; // lifts and moved floors where the graph has them
      ok = early.map(x => tryStep(level, obstacles, bear, a, b, ha, hb, x, dt));
      [a.h, b.h] = saved;
      label = where(b, hb);
    }
    if (!ok.every(Boolean)) missed.push({ from: where(a, ha), to: label, rise, ok });
  }
  return missed;
}

// From the middle of cell a (feet at ha) up into the next cell b (at hb).
function tryStep(level, obstacles, bear, a, b, ha, hb, early, dt) {
  const dirx = b.cx - a.cx, dirz = b.cz - a.cz;
  const p = body(bear, (a.cx + 0.5) * CELL, (a.cz + 0.5) * CELL, ha);
  const edge = dirx ? (dirx > 0 ? b.cx : a.cx) * CELL : (dirz > 0 ? b.cz : a.cz) * CELL;
  const gap = () => (edge - (dirx ? p.x : p.z)) * (dirx || dirz) - p.r; // body to step (< 0: over it)
  // up there: past the step, standing at its height or higher (a long jump may land beyond it)
  return run(level, obstacles, bear, p, dirx, dirz, gap, () => gap() < -p.r && p.onGround && p.y >= hb - 0.05, early, a.fx?.slow ?? 1, dt);
}

// Onto the roof of decor e (top at `top`) from the middle of cell a.
function tryRoof(level, obstacles, bear, a, ha, e, top, early, dt) {
  const sx = (a.cx + 0.5) * CELL, sz = (a.cz + 0.5) * CELL, r = DECOR[e.id].r;
  const len = Math.hypot(e.x - sx, e.z - sz);
  if (len < r + R + 0.2) return true; // starts on it: the cells around try it
  const p = body(bear, sx, sz, ha);
  const gap = () => Math.hypot(p.x - e.x, p.z - e.z) - p.r - r;
  return run(level, obstacles, bear, p, (e.x - sx) / len, (e.z - sz) / len, gap, () => p.onGround && p.y >= top - 0.05, early, a.fx?.slow ?? 1, dt);
}

const body = (bear, x, z, y) => ({ x, z, y, vy: 0, vx: 0, vz: 0, r: R, eye: bear.eyeHeight, onGround: true, jumpHeld: false, jumpBuf: 0, airT: 0 });

// As Game.movePlayer: walk straight on (holding the arrow), JUMP held from `early` metres before the step, or
// from 0.1 s after bumping into it; one press only.
function run(level, obstacles, bear, p, dirx, dirz, gap, done, early, slow, dt) {
  let blockedFor = 0, pressedAt = -1;
  for (let t = 0; t < 3; t += dt) {
    const speed = RUN_SPEED * bear.speed * slow;
    p.vx += (dirx * speed - p.vx) * Math.min(1, 40 * dt);
    p.vz += (dirz * speed - p.vz) * Math.min(1, 40 * dt);
    // as Game.obstaclesFor: only what is near, not what the bear already overlaps
    const near = obstacles.filter(o => { const d2 = (p.x - o.x) ** 2 + (p.z - o.z) ** 2, rr = p.r + o.r; return d2 >= rr * rr && d2 < (rr + 1.5) ** 2; });
    const r = slide(level, p, p.vx * dt, p.vz * dt, near);
    if (r.blockedX) p.vx = 0;
    if (r.blockedZ) p.vz = 0;
    blockedFor = r.blockedX || r.blockedZ ? blockedFor + dt : 0;
    p.x = r.x; p.z = r.z;
    if (pressedAt < 0 && (early > 0 ? gap() <= early : blockedFor > 0.1)) pressedAt = t;
    const roof = topUnder(obstacles, p.x, p.z, p.r * 0.6, p.y);
    const floor = Math.max(floorUnder(level, p.x, p.z, p.r * 0.6), roof);
    stepVertical(p, pressedAt >= 0, JUMP_SPEED * Math.sqrt(bear.jump), floor, ceilingOver(level, p.x, p.z, p.r * 0.6), dt);
    if (done()) return true;
    if (pressedAt >= 0 && t - pressedAt > 1.5) return false; // one press: it jumped and fell back, or never jumped
  }
  return false;
}
