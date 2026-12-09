// No place in any level where the bear gets stuck: everywhere it can get to (walking, jumping, dropping, riding a
// lift, standing on a car roof), at every step of the level (before and after each key, switch and the boss), it
// can still go on to the exit. The children once got stuck in the skyboxes of E1M8 (a lift that only went up).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/level.js';
import { findTraps, jumpHeight, moveGraph } from '../src/core/reach.js';
import { DEFS } from '../levels/defs.js';
import { BEARS } from '../data/bears.js';
import training from '../levels/defs/training.js';

const load = d => parseLevel(readFileSync(new URL(`../levels/${d.file}`, import.meta.url), 'utf8'), d.legend);

for (const d of [...DEFS, training]) {
  test(`${d.id} ${d.name}: no place to get stuck, for every bear`, () => {
    const level = load(d);
    for (const bear of BEARS) {
      const run = findTraps(level, bear, { bossOpens: d.bossOpens || '' });
      assert.ok(run.finished, `${bear.id}: the level can be finished`);
      assert.deepEqual(run.traps, [], `${bear.id} gets stuck here (no way back, no way on)`);
    }
  });
}

// A small yard: start and exit below, a ledge 3 m up reached only by a lift, a pit 3 m deep, a room with a 3.4 m
// ceiling (as the concourse under the E1M8 skyboxes: no dropping into it from a lift top).
const LEGEND = {
  walls: { '#': 'muro' },
  floors: {
    '.': 'erba', '-': { style: 'assi', h: 3 }, '&': { style: 'assi', h: 3, lift: 0 }, _: { style: 'terra', h: -3 },
    ',': { style: 'linoleum', ceil: 3.4 },
  },
};
const yard = map => parseLevel(map.join('\n'), LEGEND);
const bear = BEARS[1]; // the jumpiest bear

test('E1M8: the skyboxes are reached by their lift and left by it (the children got stuck up there)', () => {
  const d = DEFS.find(x => x.id === 'E1M8'), level = load(d);
  const oneWay = findTraps(level, bear, { bossOpens: d.bossOpens, liftDown: false }).traps;
  assert.ok(oneWay.some(t => t.startsWith('45,20 \'/\'')), 'with a lift that only goes up the skyboxes are a trap');
  assert.deepEqual(findTraps(level, bear, { bossOpens: d.bossOpens }).traps, []);
});

test('the jumps the walk uses: about 1.25 m, 1.7 m for the jumpiest bear', () => {
  assert.ok(Math.abs(jumpHeight(1) - 1.245) < 0.01);
  assert.ok(Math.abs(jumpHeight(1.35) - 1.68) < 0.01);
});

test('a lift is a way down too: stepped on at the top it takes the bear down (or the ledge is a trap)', () => {
  const level = yard(['#######', '#P,&--#', '#.E####', '#######']);
  assert.deepEqual(findTraps(level, bear).traps, []);
  const oneWay = findTraps(level, bear, { liftDown: false }).traps;
  assert.ok(oneWay.some(t => t.startsWith('4,1 \'-\'')), oneWay.join('\n'));
});

test('a pit deeper than a jump is a trap; a ledge you drop from is not', () => {
  assert.ok(findTraps(yard(['#######', '#P.._.#', '#.E####', '#######']), bear).traps.some(t => t.startsWith('4,1')));
  // a ledge reached with the lift and left by dropping down: fine even with lifts that only go up
  assert.deepEqual(findTraps(yard(['#######', '#P.&-.#', '#.E...#', '#######']), bear, { liftDown: false }).traps, []);
});

test('a low ceiling stops the bear dropping off a lift top into a room', () => {
  const legend = { ...LEGEND, floors: { ...LEGEND.floors, ',': { style: 'linoleum', ceil: 3.4 } } };
  const level = parseLevel(['######', '#P,&-#', '#E####', '######'].join('\n'), legend);
  const g = moveGraph(level, { keys: new Set(), fired: new Set() }, bear, { liftDown: false });
  const up = level.width * level.height + 1 * level.width + 3; // the lift, up
  assert.ok(!g.out[up].includes(1 * level.width + 2), 'from 3 m into a room 3.4 m tall');
});
