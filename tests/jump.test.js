// The children said JUMP "sometimes does not work". Two causes, both fixed in stepVertical (src/core/physics.js):
// a press a moment before landing was lost (and holding the key never jumped), and the jump was lower than on
// paper at low frame rates (the Raspberry Pi), so some jumps the levels count on failed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/level.js';
import { stepVertical, JUMP_SPEED, JUMP_BUFFER, COYOTE_TIME } from '../src/core/physics.js';
import { jumpHeight } from '../src/core/reach.js';
import { missedJumps } from '../src/core/jumps.js';
import { DEFS } from '../levels/defs.js';
import { BEARS } from '../data/bears.js';
import training from '../levels/defs/training.js';

const bearBody = () => ({ y: 0, vy: 0, eye: 1.5, onGround: true, jumpHeld: false, jumpBuf: 0, airT: 0 });

// The highest the feet get in one jump, at a frame rate.
function apex(fps, jump = 1) {
  const p = bearBody();
  let top = 0;
  for (let t = 0; t < 2; t += 1 / fps) { stepVertical(p, t === 0, JUMP_SPEED * Math.sqrt(jump), 0, Infinity, 1 / fps); top = Math.max(top, p.y); }
  return top;
}

test('the jump is as high at 30 fps as at 144, and as high as reach.js counts', () => {
  for (const fps of [25, 30, 40, 60, 144]) for (const jump of [1, 1.35]) {
    assert.ok(Math.abs(apex(fps, jump) - jumpHeight(jump)) < 0.01, `${fps} fps, jump ${jump}: ${apex(fps, jump)} vs ${jumpHeight(jump)}`);
  }
});

test('JUMP pressed just before landing jumps on landing, even if the key is held', () => {
  const p = bearBody(), dt = 1 / 40;
  p.y = 0.3; p.vy = -4; p.onGround = false; p.airT = 1; // falling, about 0.07 s from the floor
  let jumped = false;
  for (let i = 0; i < 20 && !jumped; i++) jumped = stepVertical(p, true, JUMP_SPEED, 0, Infinity, dt);
  assert.ok(jumped, 'held from the air, it jumps when it lands');
  // pressed too long before landing: not an endless bounce
  const q = bearBody();
  q.y = 3; q.vy = 0; q.onGround = false; q.airT = 1; // about 0.5 s of fall
  let n = 0;
  for (let i = 0; i < 40; i++) if (stepVertical(q, true, JUMP_SPEED, 0, Infinity, dt)) n++;
  assert.equal(n, 0, `a press more than ${JUMP_BUFFER} s before landing is not kept`);
});

test('JUMP pressed just after walking off an edge (or down a step) still jumps, once', () => {
  const p = bearBody(), dt = 1 / 40;
  p.y = 0.4; // the floor drops 0.4 m under the bear: it starts falling
  stepVertical(p, false, JUMP_SPEED, 0, Infinity, dt);
  stepVertical(p, false, JUMP_SPEED, 0, Infinity, dt);
  assert.ok(!p.onGround && p.airT < COYOTE_TIME);
  assert.ok(stepVertical(p, true, JUMP_SPEED, 0, Infinity, dt), 'still jumps');
  let again = 0;
  for (let i = 0; i < 10; i++) { stepVertical(p, false, JUMP_SPEED, 0, Infinity, dt); if (stepVertical(p, true, JUMP_SPEED, 0, Infinity, dt)) again++; }
  assert.equal(again, 0, 'no second jump in the air');
});

// Every jump of every level, for every bear, at the Pi's frame rate and a fast monitor's: pressed against the step
// or a little before it, the bear gets up. (Pressed much earlier, the jumpiest bear may fly over a narrow ledge.)
// Known exception, left to the owner: the boat of E1M7 (a round roof 2.4 m wide, 5 cm over a step): the jumpiest
// bear, pressing a little early at 30 fps, flies over it. A jump against it asks for the BOAT RACE anyway
// (checkRace in src/game/level-logic.js).
const KNOWN = new Set(['E1M7 piccolo barca']);
const load = d => parseLevel(readFileSync(new URL(`../levels/${d.file}`, import.meta.url), 'utf8'), d.legend);
for (const d of [...DEFS, training]) {
  test(`${d.id} ${d.name}: every jump is made, for every bear`, () => {
    for (const fps of [30, 40, 144]) for (const bear of BEARS) {
      const missed = missedJumps(load(d), bear, { dt: 1 / fps, early: [0, 0.1, 0.2] })
        .filter(m => !KNOWN.has(`${d.id} ${bear.id} ${m.to.split(' ')[0]}`) || !m.ok[0]); // pressed against it: always
      assert.deepEqual(missed.map(m => `${m.from} -> ${m.to}`), [], `${bear.id} at ${fps} fps`);
    }
  });
}
