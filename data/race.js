// The RACES, easter eggs: standing on a vehicle of a level (`race: '<id>'` in DECOR, data/items.js) asks for the
// race with that id. One engine (rules and maths in src/core/race.js, the 3D in src/race/), one definition each:
// - TRACTOR RACE (E1M2, on the red tractor's roof): a dirt track round a hay field, up and down the hills, round
//   bales along the edges and a few in the way;
// - BOAT RACE (E1M7, in the boat on the river bank): a loop of river water round an island of reeds, buoys and
//   rocks in the way, reeds and shallows off the deep water.
// The game's opponents drive the other vehicles. Alone: the bear and three of them; in two: two bears (split
// screen, one vehicle each) and two of them.
export const RACE = {
  id: 'tractors',
  title: 'TRACTOR RACE',                                   // the card before the race, the message after it
  name: 'Hay Bale Grand Prix',
  question: 'TRACTOR RACE?',                               // asked on the tractor's roof (screens.raceAsk)
  line: 'Race the farm tractors round the hay field!',
  // the how-to card (Italian): the controls are added by main.js (or the Pi port's app.js)
  howto: { rules: 'Due giri attorno al campo: occhio alle balle di fieno!', prize: 'la VANGA D\'ORO', each: 'Un trattore a testa!' },
  laps: 2,
  width: 12, // the dirt track, metres
  // The middle of the track, metres (x, z): a closed loop driven in this order; the start line is at the first point.
  path: [
    [0, 0], [50, 0], [95, 6], [124, 32], [124, 66], [100, 86], [72, 76], [46, 90], [36, 120],
    [0, 136], [-40, 122], [-56, 88], [-44, 52], [-60, 22], [-42, 2],
  ],
  // The hills: height = Σ a·sin(x·kx + p)·cos(z·kz − 0.7p), flattened round the start (the grid stands level).
  hills: [[3.2, 0.045, 0.052, 0.4], [1.6, 0.105, 0.084, 1.7], [0.6, 0.19, 0.153, 2.9]],
  flatStart: [14, 40], // flat within the first radius (m), full hills beyond the second
  field: { x0: -110, x1: 175, z0: -45, z1: 185 }, // the tractors stay inside (a fence of poplars beyond)
  // Obstacles in the way (round bales): [where along the lap (0-1), metres right (+) or left (−) of the middle].
  bales: [[0.14, -2.4], [0.27, 2.4], [0.41, -2.2], [0.52, 2.6], [0.64, -2.6], [0.78, 2.2], [0.9, -2.2]],
  edgeBales: { straight: 30, curve: 9, out: 2.4 }, // along the edges: every n metres (closer on the bends), so far out
  // The decor drawings (decor/<id>) of the world: in the way (taken in turn), along the edges (`edgeSolid`: the
  // vehicles bump into them), the ring round the field, a few more where they stand (x, z), the flags by the start.
  props: { inTrack: ['balla'], edge: 'balla', edgeSolid: true, ring: 'pioppo', extras: [['spaventapasseri', 40, 50], ['spaventapasseri', -10, 70], ['spaventapasseri', 85, 45]], flags: 'bandierina' },
  // The world's pictures: the sky (and its colours, the fog's), the ground of the field (and the flat ground beyond,
  // under the far hills) and the track; `mapColor` = the track on the little map.
  sky: { key: 'textures/sky_e1m2', top: '#f3b48a', bottom: '#f7c9a8', ground: '#6f8f46' }, // the sunset of the park
  ground: 'textures/floor_prato',
  trackTexture: 'textures/floor_terra_battuta',
  mapColor: '#e8c890',
  cockpit: 'tractor', // which cockpit src/race/cockpit.js draws
  seat: 2.15,         // the driver's eyes above the ground (m)
  driverFit: 1.15,    // how tall the drivers are drawn (m)
  engine: { sound: 'chug', slow: 0.5, fast: 0.2 }, // seconds between two chugs, standing and at full speed
  // Who drives the other tractors (the opponents' drawings, `enemies/<id>/<frame>`, `_f_` → `_b_` from behind)
  // and with which vehicle drawing.
  drivers: [
    { id: 'cinghialotto', name: 'THE BOARLET', vehicle: 'trattore', frame: 'walk_f_1', skill: 1 },
    { id: 'gallo', name: 'THE ROOSTER', vehicle: 'trattorino', frame: 'walk_f_1', skill: 0.95 },
    { id: 'volpe', name: 'THE FOX', vehicle: 'trattore', frame: 'walk_f_1', skill: 0.9 },
  ],
  // The vehicles' drawings: decor/<id> from the side (facing right), decor/<id>_back from behind, decor/<id>_front from
  // in front (src/race/race.js picks the one the camera sees). Where the driver sits in each: across the drawing
  // (0 left … 1 right) and up from the ground (share of the drawing's height). The bears drive `bearVehicle`.
  vehicles: {
    trattore: { seat: [0.4, 0.42], back: [0.5, 0.42], front: [0.5, 0.42] },
    trattorino: { seat: [0.6, 0.3], back: [0.5, 0.3], front: [0.5, 0.3] },
  },
  // Off the dirt, on the grass of the field (the tractors can go anywhere inside `field`): top speed × this.
  offTrack: 0.75,
  bearVehicle: 'trattore',
  // By difficulty (data/difficulty.js order): top speed of the bears (times the difficulty's `move`) and of the
  // others (m/s), and how much the steering helps the bears follow the track (the little ones steer better with a hand).
  speed: { bear: 13, others: [6.8, 8.6, 11.8, 12.8] },
  assist: [1.5, 1, 0.45, 0],
  // Prizes by place (items of data/items.js, straight into the bear's paws back in the level): the winner gets the
  // golden spade (data/weapons.js `vanga`, key 0).
  prizes: [['superMiele', 'spVanga'], ['mieleGrande'], ['miele'], ['caramelle']],
  music: 'race',
};

// BOAT RACE: the river's (E1M7, the Adda). Flat water (`hills: []`): the boat bobs instead (`bob`), the drawings sit
// a little in the water (`sink`). Off the deep water, among the reeds and in the shallows, the boats slow down.
export const BOAT_RACE = {
  id: 'boats',
  title: 'BOAT RACE',
  name: 'The Great River Regatta',
  question: 'BOAT RACE?',
  line: 'Race the river boats round the island!',
  howto: { rules: 'Due giri attorno all\'isola: occhio alle boe e ai sassi! Tra le canne e nell\'acqua bassa la barca rallenta.', prize: 'lo SPARACIUCCI', each: 'Una barca a testa!' },
  laps: 2,
  width: 14, // the deep water
  // A long island in the middle of the river: up one side, round its tip, down the other with a bend.
  path: [
    [0, 0], [55, -6], [110, -2], [150, 18], [166, 52], [150, 84], [112, 96], [72, 86], [36, 98],
    [-6, 104], [-48, 92], [-70, 62], [-62, 28], [-38, 6],
  ],
  hills: [],
  flatStart: [14, 40],
  field: { x0: -100, x1: 200, z0: -40, z1: 140 },
  bales: [[0.12, -2.8], [0.24, 3], [0.37, -3], [0.5, 2.8], [0.62, -2.6], [0.75, 3], [0.88, -2.8]],
  edgeBales: { straight: 9, curve: 5, out: 1.4 }, // reeds along the deep water (the boats go through them)
  props: {
    inTrack: ['boa', 'sasso'], edge: 'canne', edgeSolid: false, ring: 'pioppo', flags: 'bandierina',
    // the island: poplars and reed beds; a few rocks and reeds in the shallows outside
    extras: [
      ['pioppo', 20, 44], ['pioppo', 60, 40], ['pioppo', 100, 46], ['pioppo', 40, 62], ['pioppo', 82, 64], ['pioppo', 120, 56], ['pioppo', -20, 58],
      ['canne', 8, 30], ['canne', 30, 30], ['canne', 74, 28], ['canne', 118, 30], ['canne', 132, 50], ['canne', 0, 72], ['canne', -30, 40], ['canne', 56, 70],
      ['sasso', 140, -20], ['sasso', -80, 20], ['canne', 185, 50], ['canne', 60, -26], ['canne', -20, 118], ['canne', 120, 120],
    ],
  },
  sky: { key: 'textures/sky_e1m7', top: '#d9dfe4', bottom: '#e4e8ea', ground: '#6b7a4a' }, // E1M7's grey autumn sky
  ground: 'textures/floor_fango',           // the shallows, the reeds' mud
  groundTint: 0.85,
  banks: 'textures/floor_prato',            // the river banks beyond the field, where the poplars stand
  trackTexture: 'textures/floor_fiume',
  mapColor: '#4f8fb8',
  cockpit: 'boat',
  seat: 1.35,
  driverFit: 0.95,
  bob: 1,      // the boat rocks on the water
  sink: 0.22,  // the drawings sit this far in the water (m)
  engine: { sound: 'chug', slow: 0.32, fast: 0.12 }, // the outboard motor's putt-putt
  drivers: [
    { id: 'oca', name: 'THE GOOSE', vehicle: 'barca', frame: 'fly_f_1', skill: 1 },
    { id: 'donnola', name: 'THE WEASEL', vehicle: 'barca', frame: 'walk_f_1', skill: 0.95 },
    { id: 'puzzola', name: 'THE SKUNK', vehicle: 'barca', frame: 'walk_f_1', skill: 0.9 },
  ],
  vehicles: {
    barca: { seat: [0.55, 0.14], back: [0.5, 0.21], front: [0.5, 0.2] }, // low: the hull hides the legs
  },
  offTrack: 0.55,
  bearVehicle: 'barca',
  speed: { bear: 13, others: [6.8, 8.6, 11.8, 12.8] },
  assist: [1.5, 1, 0.45, 0],
  // the winner gets the PACIFIER BLASTER (data/weapons.js `sparaciucci`, key 0)
  prizes: [['superMiele', 'spCiucci'], ['mieleGrande'], ['miele'], ['caramelle']],
  music: 'race',
};

/** Every race by its id (DECOR `race`). */
export const RACES = { tractors: RACE, boats: BOAT_RACE };

/** The race a DECOR's `race` asks for (`true`, the old way, is the tractors'). */
export const raceOf = id => RACES[id === true ? 'tractors' : id] || null;
