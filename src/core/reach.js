// Where the bear can go, and whether it can always carry on from there. A walk over the grid that knows floor
// heights, steps, jumps, ceilings, low walls, lifts (both ways) and the roofs of cars and tractors, with the same
// numbers as the game (physics.js, the bears' jump in data/bears.js, the lifts of src/game/level-logic.js).
// tests/reach.test.js uses it to prove that no level has a place the bear gets to and cannot leave (a lift top,
// a ledge, a pit): the children once got stuck in the skyboxes of E1M8.
import { STEP_HEIGHT, BODY_HEIGHT, HEAD_ROOM, GRAVITY, JUMP_SPEED } from './physics.js';
import { DECOR } from '../../data/items.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** How high a bear's jump lifts its feet (metres), for the bear's `jump` factor (data/bears.js). */
export const jumpHeight = (jump = 1) => (JUMP_SPEED * JUMP_SPEED * jump) / (2 * GRAVITY);

/**
 * @typedef {{ jump: number, eyeHeight: number }} BearBody  what the walk needs of a bear (data/bears.js)
 * @typedef {{ keys: Set<string>, fired: Set<string> }} State  keys picked up, switch/trigger characters fired
 * @typedef {{ n: number, out: number[][], height: number[], cell: any[], label: (id: number) => string }} Graph
 */

/**
 * The moves a bear can make in a level in one state of its doors and switches, as a directed graph.
 * Nodes: every open cell at its floor height; a lift has two (down and up); a car or tractor roof one.
 * @param {any} level parsed level (src/core/level.js)
 * @param {State} state
 * @param {BearBody} bear
 * @param {{ liftDown?: boolean }} [opts] liftDown: false = lifts only go up (the game before December 2026)
 * @returns {Graph}
 */
export function moveGraph(level, state, bear, { liftDown = true } = {}) {
  const { width, height: rows, cells, at } = level;
  const N = width * rows, J = jumpHeight(bear.jump), eye = bear.eyeHeight;
  const open = c => {
    if (!c) return false;
    if (c.door) return !c.door.key || state.keys.has(c.door.key) || state.fired.has(c.ch);
    if (c.secret) return true;
    if (c.mover) return state.fired.has(c.ch);
    return !c.wall || !!c.low;
  };
  const floorH = c => (state.fired.has(c.ch) && c.moveTo !== undefined ? c.moveTo : c.h);
  // node ids: cell index (the floor, or a lift down), N + index (a lift up), 2N + k (the roof of decor k)
  /** @type {number[]} */ const height = [];
  /** @type {any[]} */ const cell = [];
  for (const c of cells) { height.push(c.lift ? c.lift.low : floorH(c)); cell.push(c); }
  for (const c of cells) { height.push(c.lift ? c.lift.high : NaN); cell.push(c); }
  // roofs the bear stands on (as game.js: only with HEAD_ROOM under the ceiling)
  const roofs = [];
  for (const e of level.entities) {
    const d = e.type === 'decor' && DECOR[e.id];
    if (!d || d.top === undefined || !(d.r > 0)) continue;
    const c = at(e.cx, e.cz), top = e.y + d.top;
    if (c.ceil !== null && c.ceil - top < HEAD_ROOM) continue;
    roofs.push(2 * N + roofs.length); height.push(top); cell.push(c);
  }
  const n = height.length;
  /** @type {number[][]} */ const out = Array.from({ length: n }, () => []);

  // From cell a with feet at ha, can the bear get over into cell b at hb (walking, dropping or jumping)?
  const can = (a, ha, b, hb) => {
    if (b.ceil !== null && b.ceil < Math.max(ha, hb) + BODY_HEIGHT) return false; // no room under b's ceiling
    if (hb <= ha + STEP_HEIGHT) return true;
    let apex = ha + J;
    if (a.ceil !== null) apex = Math.min(apex, a.ceil - eye - 0.15); // the head stops the jump
    const cross = Math.max(ha, hb - STEP_HEIGHT);
    if (cross > apex) return false;
    return b.ceil === null || cross <= b.ceil - eye - 0.15;
  };
  // where the bear lands stepping from feet ha into cell b: a lift comes down for a bear below it, else waits up
  const into = (b, ha) => {
    const i = b.cz * width + b.cx;
    return b.lift && ha >= b.lift.high - 0.5 ? N + i : i;
  };
  const link = (from, a, ha, b) => {
    if (!open(b)) return;
    const to = into(b, ha);
    if (can(a, ha, b, height[to])) out[from].push(to);
  };
  for (let i = 0; i < N; i++) {
    const a = cells[i];
    if (!open(a)) continue;
    const ids = a.lift ? [i, N + i] : [i];
    for (const id of ids) for (const [dx, dz] of DIRS) link(id, a, height[id], at(a.cx + dx, a.cz + dz));
    // a lift carries the bear up; boarded at the top, it carries the bear down (level-logic.js animateMovers)
    if (a.lift) { out[i].push(N + i); if (liftDown) out[N + i].push(i); }
  }
  // roofs: jumped onto from their cell and the four around it, left the same way
  for (const r of roofs) {
    const c = cell[r], top = height[r];
    for (const [dx, dz] of [[0, 0], ...DIRS]) {
      const b = at(c.cx + dx, c.cz + dz);
      if (!open(b)) continue;
      const bi = b.cz * width + b.cx;
      for (const id of b.lift ? [bi, N + bi] : [bi]) if (can(b, height[id], c, top)) out[id].push(r);
      link(r, c, top, b);
    }
  }
  const label = id => {
    const c = cell[id], h = Math.round(height[id] * 100) / 100;
    return `${c.cx},${c.cz} '${c.ch}' ${id >= 2 * N ? 'roof' : id >= N ? 'lift up' : c.lift ? 'lift down' : 'floor'} h=${h}`;
  };
  return { n, out, height, cell, label };
}

// Every node reached from `from` (a list of node ids).
function walk(g, from) {
  const seen = new Uint8Array(g.n), stack = [...from];
  for (const s of from) seen[s] = 1;
  while (stack.length) for (const m of g.out[/** @type {number} */ (stack.pop())]) if (!seen[m]) { seen[m] = 1; stack.push(m); }
  return seen;
}

// What the bear gets where it can go (`seen`): keys, switches on the walls beside it, floor triggers, the boss
// put to bed (its `bossOpens` characters). Only the new ones; `exit`: it stands at the exit.
function events(level, g, seen, state, bossOpens) {
  const keys = new Set(), fired = new Set(), N = level.width * level.height;
  const fire = ch => { if (!state.fired.has(ch)) fired.add(ch); };
  for (let id = 0; id < g.n; id++) {
    if (!seen[id]) continue;
    const c = g.cell[id];
    if (c.trigger) for (const ch of c.trigger) fire(ch);
    for (const [dx, dz] of DIRS) { const w = level.at(c.cx + dx, c.cz + dz); if (w?.sw) for (const ch of w.sw) fire(ch); }
  }
  const on = e => seen[e.cz * level.width + e.cx] || seen[N + e.cz * level.width + e.cx];
  let exit = false;
  for (const e of level.entities) {
    if (!on(e)) continue;
    if (e.type === 'item' && e.key && !state.keys.has(e.id)) keys.add(e.id);
    if (e.type === 'enemy' && e.id === 'maiale') for (const ch of bossOpens) fire(ch);
    if (e.type === 'exit' && !e.secret) exit = true;
  }
  return { keys, fired, exit };
}

// Plays the level on from node `from` with what the bear already has, until nothing changes: true if it gets out.
function canFinish(level, bear, state, from, bossOpens, opts) {
  const st = { keys: new Set(state.keys), fired: new Set(state.fired) };
  for (;;) {
    const g = moveGraph(level, st, bear, opts), ev = events(level, g, walk(g, [from]), st, bossOpens);
    if (ev.exit) return true;
    if (!ev.keys.size && !ev.fired.size) return false;
    for (const k of ev.keys) st.keys.add(k);
    for (const c of ev.fired) st.fired.add(c);
  }
}

/**
 * Places the bear can get to and from where the level can no longer be finished (no way back, no way on).
 * Checked at every step of the level (before and after each key, switch, trigger and the boss).
 * @param {any} level @param {BearBody} bear @param {{ bossOpens?: string, liftDown?: boolean }} [opts]
 * @returns {{ finished: boolean, traps: string[] }} `traps`: one line per stuck spot (cell, kind, height)
 */
export function findTraps(level, bear, opts = {}) {
  const bossOpens = opts.bossOpens || '';
  const start = level.start.cz * level.width + level.start.cx;
  /** @type {State} */ let state = { keys: new Set(), fired: new Set() };
  const traps = new Set();
  let finished = false;
  for (;;) {
    // one step of the level: what the bear reaches from the start with what it has now
    const g = moveGraph(level, state, bear, opts), reached = walk(g, [start]);
    const into = Array.from({ length: g.n }, () => /** @type {number[]} */ ([]));
    for (let a = 0; a < g.n; a++) for (const b of g.out[a]) into[b].push(a);
    const verdict = new Int8Array(g.n); // 1 the level can be finished from there, -1 it cannot
    const mark = (id, v, edges) => {
      const stack = [id];
      verdict[id] = v;
      while (stack.length) for (const m of edges[/** @type {number} */ (stack.pop())]) if (!verdict[m]) { verdict[m] = v; stack.push(m); }
    };
    for (let id = 0; id < g.n; id++) {
      if (!reached[id] || verdict[id]) continue;
      // good: so is every node leading here; bad: so is every node reached from here
      if (canFinish(level, bear, state, id, bossOpens, opts)) mark(id, 1, into);
      else mark(id, -1, g.out);
    }
    for (let id = 0; id < g.n; id++) if (reached[id] && verdict[id] < 0) traps.add(g.label(id));
    // the next step: one new thing the bear can get now (one at a time, so every in-between state is checked)
    const ev = events(level, g, reached, state, bossOpens);
    const newKey = [...ev.keys][0], newFire = [...ev.fired][0];
    if (newKey === undefined && newFire === undefined) { finished = ev.exit; break; }
    state = { keys: new Set(state.keys), fired: new Set(state.fired) };
    if (newKey !== undefined) state.keys.add(newKey); else state.fired.add(/** @type {string} */ (newFire));
  }
  return { finished, traps: [...traps] };
}
