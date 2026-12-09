// The RACES (tractors, boats): every track is a proper loop, the obstacles leave room to pass, and the vehicles can
// finish the race. The tests run on every definition of data/race.js; a few only on the tractors' (hills) or the
// boats' (flat water, reeds).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RACE, BOAT_RACE, RACES, raceOf } from '../data/race.js';
import { ITEMS, DECOR } from '../data/items.js';
import { WEAPONS } from '../data/weapons.js';
import { EFFECTS } from '../data/enemies.js';
import { ENEMIES } from '../data/enemies.js';
import { DIFFICULTIES } from '../data/difficulty.js';
import { SONGS } from '../src/music.js';
import { buildTrack, createTractor, driveTractor, aiControl, collideTractors, standings, heightAt, nearest, TRACTOR_R, BALE_R } from '../src/core/race.js';

for (const def of Object.values(RACES)) {
  const track = buildTrack(def), RACE = def, N = def.title;

  test(`${N}: the track is a closed loop that never runs over itself`, () => {
    assert.ok(track.length > 500 && track.length < 1000, `length ${track.length.toFixed(0)} m`);
    const { samples, count, step } = track;
    for (let i = 0; i < count; i++) {
      const a = samples[i], b = samples[(i + 1) % count];
      assert.ok(Math.abs(Math.hypot(b.x - a.x, b.z - a.z) - step) < 0.3, 'evenly sampled');
      for (let j = i + 1; j < count; j++) {
        const along = Math.min(j - i, count - (j - i)) * step;
        if (along < 45) continue;
        const d = Math.hypot(samples[j].x - a.x, samples[j].z - a.z);
        assert.ok(d > track.width + 10, `the track comes within ${d.toFixed(1)} m of itself at ${a.s.toFixed(0)} m and ${samples[j].s.toFixed(0)} m`);
      }
    }
    const f = RACE.field;
    for (const c of samples) assert.ok(c.x > f.x0 + 15 && c.x < f.x1 - 15 && c.z > f.z0 + 15 && c.z < f.z1 - 15, 'inside the field');
  });

  test(`${N}: the start is level and the hills stay drivable`, () => {
    for (const g of track.grid) assert.ok(Math.abs(heightAt(g.x, g.z, def)) < 0.05, 'the grid stands on flat ground');
    let steepest = 0;
    for (const c of track.samples) steepest = Math.max(steepest, Math.abs(heightAt(c.x + c.tx, c.z + c.tz, def) - heightAt(c.x - c.tx, c.z - c.tz, def)) / 2);
    assert.ok(steepest < 0.38, `steepest slope along the track ${steepest.toFixed(2)}`);
    if (def.hills.length) assert.ok(steepest > 0.1, 'there are hills to climb');
    else assert.equal(steepest, 0, 'the river is flat');
  });

  test(`${N}: obstacles: the ones in the way leave room on one side, the ones on the edges stay off the track`, () => {
    const inTrack = track.bales.filter(b => b.inTrack), edges = track.bales.filter(b => !b.inTrack);
    assert.equal(inTrack.length, RACE.bales.length);
    assert.ok(edges.length > 30 && edges.length < 160, `${edges.length} edge bales`);
    for (const b of inTrack) {
      const room = track.width / 2 + Math.abs(b.side) - BALE_R; // on the wider side
      assert.ok(room > TRACTOR_R * 2 + 3, `room to pass a bale at ${b.s.toFixed(0)} m`);
      assert.ok(b.s > 40, 'no bale right after the start');
    }
    if (def.props.edgeSolid) for (const b of edges) assert.ok(Math.abs(nearest(track, b.x, b.z).side) >= track.width / 2 + BALE_R + TRACTOR_R - 0.01, 'a tractor on the dirt never touches the edge bales');
    for (const b of edges) assert.ok(Math.abs(nearest(track, b.x, b.z).side) > track.width / 2, 'the edge props stand off the track');
    for (const b of track.bales) assert.ok(DECOR[b.id], `obstacle drawing decor/${b.id}`);
    for (const [id] of def.props.extras) assert.ok(DECOR[id], `prop drawing decor/${id}`);
    for (const [, x, z] of def.props.extras) assert.ok(Math.abs(nearest(track, x, z).side) > track.width / 2 + 2, `the prop at ${x},${z} stands off the track`);
  });

  function race(controls, { seconds = 400, assist = 0, speeds }) {
    const list = speeds.map((maxSpeed, i) => createTractor(track, i, { maxSpeed }));
    const goal = RACE.laps * track.length;
    let time = 0;
    const dt = 1 / 40;
    while (time < seconds && list.some(t => t.finished === null)) {
      list.forEach((t, i) => {
        if (t.finished !== null) return;
        driveTractor(t, controls(t, i, time), dt, track, { assist });
        if (t.progress >= goal) t.finished = time;
      });
      collideTractors(list);
      time += dt;
    }
    return list;
  }

  test(`${N}: the others finish both laps at every difficulty, in a sensible time`, () => {
    for (const d of DIFFICULTIES.keys()) {
      const v = RACE.speed.others[d];
      const list = race((t, i, time) => aiControl(t, track, time), { speeds: [v, v * 0.95, v * 0.9, v] });
      for (const t of list) {
        assert.notEqual(t.finished, null, `difficulty ${d}: a tractor did not finish (${(t.progress / track.length).toFixed(2)} laps)`);
        const avg = RACE.laps * track.length / t.finished;
        assert.ok(avg > v * 0.6, `difficulty ${d}: too slow (${avg.toFixed(1)} m/s of ${v})`);
      }
    }
  });

  test(`${N}: a little one holding just the gas on the easiest level is helped round the track`, () => {
    const [t] = race(() => ({ gas: true, brake: false, steer: 0 }), { speeds: [RACE.speed.bear * DIFFICULTIES[0].move], assist: RACE.assist[0], seconds: 300 });
    assert.notEqual(t.finished, null, `stopped after ${(t.progress / track.length).toFixed(2)} laps`);
  });

  test(`${N}: steering out, even with the most help, the vehicle leaves the track and drives on in the field`, () => {
    const t = createTractor(track, 0, { maxSpeed: RACE.speed.bear });
    let furthest = 0, fastOnGrass = 0;
    for (let k = 0; k < 40 * 12; k++) {
      // straight on for 2 s, then full lock right with the gas held
      driveTractor(t, { gas: true, brake: false, steer: k < 80 ? 0 : 1 }, 1 / 40, track, { assist: RACE.assist[0] });
      furthest = Math.max(furthest, Math.abs(nearest(track, t.x, t.z).side));
      if (t.offTrack) fastOnGrass = Math.max(fastOnGrass, t.speed);
    }
    assert.ok(furthest > track.width / 2 + 8, `only ${furthest.toFixed(1)} m from the middle`);
    assert.ok(fastOnGrass > RACE.speed.bear * RACE.offTrack * 0.8, `on the grass at ${fastOnGrass.toFixed(1)} m/s`);
    const f = RACE.field;
    assert.ok(t.x >= f.x0 && t.x <= f.x1 && t.z >= f.z0 && t.z <= f.z1, 'still inside the field');
  });

  test(`${N}: prizes, drivers, vehicles, song exist in data/; a vehicle in a level asks for this race`, () => {
    for (const list of RACE.prizes) for (const id of list) assert.ok(ITEMS[id], `prize ${id}`);
    for (const d of RACE.drivers) { assert.ok(ENEMIES[d.id], `driver ${d.id}`); assert.ok(RACE.vehicles[d.vehicle], `vehicle ${d.vehicle}`); }
    assert.ok(SONGS[RACE.music], `song ${RACE.music}`);
    for (const id of Object.keys(RACE.vehicles)) assert.ok(DECOR[id], `vehicle ${id}`);
    assert.ok(RACE.vehicles[RACE.bearVehicle], 'the bears\' vehicle');
    assert.ok(Object.values(DECOR).some(d => d.race && raceOf(d.race) === RACE && d.top > 0), 'a vehicle with a top asks for the race');
    assert.equal(RACE.assist.length, DIFFICULTIES.length);
    assert.equal(RACE.speed.others.length, DIFFICULTIES.length);
    // the winner's prize is a weapon of its own, not carried by the password (race: true), and endless
    const weapon = RACE.prizes[0].map(id => ITEMS[id].weapon).find(Boolean);
    assert.ok(WEAPONS[weapon]?.race && WEAPONS[weapon].ammo === null && WEAPONS[weapon].slot === 0, `the winner's weapon ${weapon}`);
  });
}

test('standings: the finished first, by time, then the furthest', () => {
  const a = { finished: 80, progress: 0 }, b = { finished: null, progress: 900 }, c = { finished: 75, progress: 0 }, d = { finished: null, progress: 1000 };
  assert.deepEqual(standings([a, b, c, d]), [c, a, d, b]);
  // src/race/race.js passes its racers, each with its tractor in `t` (the bear used to come last whatever happened)
  const racers = [b, d, a, c].map(t => ({ t }));
  assert.deepEqual(standings(racers).map(r => r.t), [c, a, d, b]);
});

test('the tractors and the boats: their prizes, and the old `race: true`', () => {
  assert.deepEqual(RACE.prizes[0], ['superMiele', 'spVanga']);
  assert.ok(BOAT_RACE.prizes[0].includes('spCiucci'), 'the boats\' winner gets the pacifier blaster');
  assert.equal(ITEMS.spCiucci.weapon, 'sparaciucci');
  assert.ok(EFFECTS[WEAPONS.sparaciucci.effect], 'the pacifier blaster\'s knock-out effect');
  assert.equal(raceOf(true), RACE);
  assert.equal(DECOR.trattore.race, 'tractors');
  assert.equal(DECOR.barca.race, 'boats');
  assert.equal(BOAT_RACE.hills.length, 0);
  assert.ok(BOAT_RACE.offTrack < RACE.offTrack, 'the reeds hold a boat back more than the grass a tractor');
});
