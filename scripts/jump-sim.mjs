// Tries every jump of every level, for every bear, with the game's own physics (src/core/jumps.js) and prints the
// ones not made every time. node scripts/jump-sim.mjs [fps]   (default 40: the game's longest step, as on the Pi)
import { readFileSync } from 'node:fs';
import { parseLevel } from '../src/core/level.js';
import { missedJumps } from '../src/core/jumps.js';
import { DEFS } from '../levels/defs.js';
import { BEARS } from '../data/bears.js';
import training from '../levels/defs/training.js';

const fps = Number(process.argv[2]) || 40, early = [0, 0.1, 0.2, 0.3, 0.5, 0.8];
console.log(`${fps} fps; JUMP pressed ${early.join(' / ')} m before the step (0 = against it): Y made, . missed`);
let n = 0;
for (const d of [...DEFS, training]) for (const bear of BEARS) {
  const level = parseLevel(readFileSync(new URL(`../levels/${d.file}`, import.meta.url), 'utf8'), d.legend);
  for (const m of missedJumps(level, bear, { dt: 1 / fps, early })) {
    n++;
    console.log(`${d.id} ${bear.id.padEnd(8)} ${m.from.padEnd(22)} -> ${m.to.padEnd(22)} ${m.rise} m over a step  ${m.ok.map(x => (x ? 'Y' : '.')).join('')}`);
  }
}
console.log(`${n} jumps not made every time`);
