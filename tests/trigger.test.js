import { test } from 'node:test';
import assert from 'node:assert/strict';
import { triggerStep } from '../src/core/trigger.js';
import { WEAPONS } from '../data/weapons.js';
import { ITEMS } from '../data/items.js';
import { DIFFICULTIES } from '../data/difficulty.js';

// Plays the trigger step by step (1/40 s, as src/main.js and the Pi's app.js do); `held(t)` = the trigger is down at t.
function shotsFired(chargeTime, held, seconds = 2, dt = 1 / 40) {
  let charge = 0, shots = 0, starts = 0;
  for (let t = 0; t < seconds; t += dt) {
    const r = triggerStep(charge, held(t), dt, chargeTime);
    charge = r.charge;
    if (r.start) starts++;
    if (r.fire) { shots++; if (chargeTime) break; } // one charged shot is enough (the cooldown follows)
  }
  return { shots, starts };
}

test('the B.F.G. fires after its charge even when the trigger is only tapped (the pad\'s B on the Pi)', () => {
  const bfg = WEAPONS.bfg.charge;
  assert.ok(bfg > 0);
  // a tap of a tenth of a second: the charge starts and the gumball leaves anyway
  assert.deepEqual(shotsFired(bfg, t => t < 0.1), { shots: 1, starts: 1 });
  // held down: the same single shot, after the charge
  assert.deepEqual(shotsFired(bfg, () => true), { shots: 1, starts: 1 });
  // never pressed: nothing
  assert.deepEqual(shotsFired(bfg, () => false), { shots: 0, starts: 0 });
});

test('the charged shot leaves only once the charge time has passed', () => {
  let r = triggerStep(0, true, 0.1, 0.6);
  assert.deepEqual(r, { charge: 0.1, start: true, fire: false });
  r = triggerStep(r.charge, false, 0.3, 0.6);
  assert.equal(r.fire, false);
  assert.equal(r.start, false);
  r = triggerStep(r.charge, false, 0.3, 0.6);
  assert.equal(r.fire, true);
  assert.equal(r.charge, 0);
});

test('weapons without a charge fire while the trigger is held, and never on their own', () => {
  for (const k of ['fionda', 'liquirizia', 'sputacarpa', 'vanga']) {
    assert.equal(WEAPONS[k].charge, undefined, k);
    assert.deepEqual(triggerStep(0, true, 1 / 40, WEAPONS[k].charge), { charge: 0, start: false, fire: true }, k);
    assert.deepEqual(triggerStep(0, false, 1 / 40, WEAPONS[k].charge), { charge: 0, start: false, fire: false }, k);
  }
});

test('picking up a weapon gives at least one shot of it, at every difficulty', () => {
  for (const [id, item] of Object.entries(ITEMS)) {
    if (!item.weapon || !item.ammo) continue;
    const w = WEAPONS[item.weapon];
    for (const d of DIFFICULTIES) assert.ok(Math.round(item.amount * d.ammo) >= w.cost, `${id} at ${d.id}`);
  }
});
