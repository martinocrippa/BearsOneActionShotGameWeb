// Knocked-out opponents come to rest where their (wide, camera-facing) drawing does not go into the scenery.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLevel, CELL } from '../src/core/level.js';
import { isSolid, floorUnder } from '../src/core/physics.js';
import { drawnExtent, restFaults, restSpot } from '../src/core/rest.js';

const FOOT = 24 / 512, SIZE = 2.2;
// visible pixels of real drawings (public/assets): the Scoiattolo walking and with a full belly (lying down)
const WALK = { x0: 163, y0: 213, x1: 331, y1: 490 };
const BELLY = { x0: 39, y0: 229, x1: 452, y1: 490 };

test('a knocked-out drawing is measured from its visible pixels', () => {
  const walk = drawnExtent(WALK, 512, SIZE, FOOT), belly = drawnExtent(BELLY, 512, SIZE, FOOT);
  assert.ok(Math.abs(walk.half - 93 * SIZE / 512) < 1e-9); // about the body's radius
  assert.ok(Math.abs(belly.half - 217 * SIZE / 512) < 1e-9); // more than twice as wide
  assert.ok(Math.abs(belly.top - (488 - 229) * SIZE / 512) < 1e-9);
  // the boss's canvas is 1024 px for 4.4 m: same rule
  assert.ok(Math.abs(drawnExtent({ x0: 224, y0: 214, x1: 911, y1: 980 }, 1024, 4.4, FOOT).half - 399 * 4.4 / 1024) < 1e-9);
});

const room = parseLevel([
  '##########',
  '#........#',
  '#........#',
  '#...P....#',
  '#........#',
  '#........#',
  '##########',
].join('\n'));
const belly = drawnExtent(BELLY, 512, SIZE, FOOT);
const opts = (feet = 0) => ({ half: belly.half, top: belly.top, r: 0.35, feet });

test('knocked out against a wall: it slides out until the drawing clears the wall', () => {
  const x = CELL + 0.36, z = 3.5 * CELL; // against the west wall, as far in as its radius lets it
  assert.ok(restFaults(room, x, z, belly.half, belly.top, 0).pen > 0.5); // half a metre of it in the wall
  const s = restSpot(room, x, z, opts());
  assert.ok(s.pen < 0.04, `still ${s.pen} m in the wall`);
  assert.ok(s.x - CELL >= belly.half - 0.04);
  assert.ok(Math.hypot(s.x - x, s.z - z) < 0.9, 'only as far as needed');
});

test('knocked out in a corner: out of both walls', () => {
  const s = restSpot(room, CELL + 0.4, CELL + 0.4, opts());
  assert.ok(s.pen < 0.04);
});

test('a body already clear stays where it is', () => {
  const s = restSpot(room, 5 * CELL, 3.5 * CELL, opts());
  assert.deepEqual([s.x, s.z, s.pen], [5 * CELL, 3.5 * CELL, 0]);
});

test('in a corridor narrower than the drawing: the middle, where the least of it shows', () => {
  const corridor = parseLevel(['#######', '#.....#', '###.###', '###.###', '###.###', '#.....#', '#######'].join('\n'));
  const wide = drawnExtent({ x0: 19, y0: 314, x1: 479, y1: 490 }, 512, SIZE, FOOT); // the Donnola's full belly
  const x = 3 * CELL + 0.4, z = 3.5 * CELL; // against the corridor's west side
  const s = restSpot(corridor, x, z, { half: wide.half, top: wide.top, r: 0.35, feet: 0 });
  assert.ok(Math.abs(s.x - 3.5 * CELL) < 0.15, `x ${s.x}`);
  assert.ok(s.pen <= wide.half - CELL / 2 + 0.04);
});

test('next to a rock ledge it does not sink into the higher floor', () => {
  const ledge = parseLevel(['########', '#^^^...#', '#^^^...#', '#^^^.P.#', '########'].join('\n'));
  const x = 4 * CELL + 0.36, z = 2 * CELL; // at the foot of the ledge (0.75 m high)
  assert.equal(restFaults(ledge, x, z, belly.half, belly.top, 0).higher, 1);
  const s = restSpot(ledge, x, z, opts());
  const f = restFaults(ledge, s.x, s.z, belly.half, belly.top, floorUnder(ledge, s.x, s.z, 0.35 * 0.5));
  assert.equal(f.higher, 0);
  assert.equal(f.pen, 0);
});

test('never through a wall into the next room', () => {
  const two = parseLevel(['#########', '#...#...#', '#...#.P.#', '#...#...#', '#########'].join('\n'));
  const x = 4 * CELL - 0.36, z = 2.5 * CELL; // west room, against the dividing wall
  const s = restSpot(two, x, z, { ...opts(), reach: 4 });
  assert.ok(s.x < 4 * CELL, 'still in the west room');
  assert.ok(!isSolid(two.at(Math.floor(s.x / CELL), Math.floor(s.z / CELL))));
  assert.ok(s.pen < 0.04);
});

test('under a low roof it moves out from under it if it can', () => {
  const legend = { walls: { '#': 'tronchi' }, floors: { '.': 'erba', c: { style: 'assi', ceil: 1 } } };
  const map = parseLevel(['########', '#ccc...#', '#ccc.P.#', '#ccc...#', '########'].join('\n'), legend);
  const s = restSpot(map, 3.9 * CELL, 2.5 * CELL, opts()); // under the roof, near its edge
  assert.equal(restFaults(map, s.x, s.z, belly.half, belly.top, 0).ceiling, 0);
});
