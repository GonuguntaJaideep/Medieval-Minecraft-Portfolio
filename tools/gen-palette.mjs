// Regenerates palette/palette.json: keeps ids 0-14 (slice) exactly as committed, appends the village blocks
// in a fixed order so ids never change between runs. Ids are append-only: add new families at the END only.
// Box models are in 1/16 block units: [x0,y0,z0,x1,y1,z1]. Tiles are in face order -X,+X,-Y,+Y,-Z,+Z.
// Usage: node tools/gen-palette.mjs
import fs from 'node:fs';

const FILE = 'palette/palette.json';
const old = JSON.parse(fs.readFileSync(FILE, 'utf8'));
const base = old.blocks.filter((b) => b.id <= 14);
const out = [...base];
const rot90 = {};
const add = (b) => { b.id = out.length; out.push(b); return b.key; };
if (out.length !== 15) throw new Error('base palette must have ids 0-14');

const all = (t) => [t, t, t, t, t, t];
const FACINGS = ['south', 'west', 'north', 'east']; // clockwise from above, +Z = south
// rotate a box clockwise (seen from above) once: north -> east -> south -> west
const rotBox = ([x0, y0, z0, x1, y1, z1]) => [16 - z1, y0, x0, 16 - z0, y1, x1];
// tile order -X(west),+X(east),-Y,+Y,-Z(north),+Z(south). A clockwise turn sends north->east->south->west:
// new[west]=old[south], new[east]=old[north], new[north]=old[west], new[south]=old[east]
const turnTiles = (t) => [t[5], t[4], t[2], t[3], t[0], t[1]];

// ---- cubes ----
add({ key: 'leaves', name: 'Leaves', solid: true, transparent: false, tiles: all('leaves') });
add({ key: 'road', name: 'Stone road', solid: true, transparent: false, tiles: all('road') });
add({ key: 'stone_brick', name: 'Stone brick', solid: true, transparent: false, tiles: all('stone_brick') });
add({ key: 'hay', name: 'Hay bale', solid: true, transparent: false, tiles: { top: 'hay_top', bottom: 'hay_top', side: 'hay_side' } });
add({ key: 'barrel', name: 'Barrel', solid: true, transparent: false, tiles: { top: 'barrel_top', bottom: 'barrel_top', side: 'barrel_side' } });
add({ key: 'crate', name: 'Crate', solid: true, transparent: false, tiles: all('crate') });
add({ key: 'wool_red', name: 'Red cloth', solid: true, transparent: false, tiles: all('wool_red') });
add({ key: 'wool_white', name: 'White cloth', solid: true, transparent: false, tiles: all('wool_white') });
add({ key: 'wool_blue', name: 'Blue cloth', solid: true, transparent: false, tiles: all('wool_blue') });
add({ key: 'water', name: 'Well water', solid: true, transparent: false, tiles: all('water') });

// ---- small props ----
add({ key: 'planter', name: 'Flower planter', solid: true, transparent: false, boxes: [[1, 0, 1, 15, 8, 15]], tiles: ['planks', 'planks', 'planks', 'flowers', 'planks', 'planks'] });
add({ key: 'lantern', name: 'Lantern', solid: true, transparent: false, boxes: [[5, 0, 5, 11, 9, 11], [7, 9, 7, 9, 11, 9]], tiles: all('lantern'), emit: 14 });
add({ key: 'anvil', name: 'Anvil', solid: true, transparent: false, boxes: [[3, 0, 3, 13, 3, 13], [5, 3, 5, 11, 9, 11], [1, 9, 3, 15, 15, 13]], tiles: all('anvil') });
add({ key: 'map_table', name: 'Map table', solid: true, transparent: false, boxes: [[0, 11, 0, 16, 15, 16], [1, 0, 1, 4, 11, 4], [12, 0, 1, 15, 11, 4], [1, 0, 12, 4, 11, 15], [12, 0, 12, 15, 11, 15]], tiles: ['planks', 'planks', 'planks', 'map', 'planks', 'planks'] });
add({ key: 'wheel_x', name: 'Cart wheel (turns around X)', solid: true, transparent: false, boxes: [[6, 0, 0, 10, 16, 16]], tiles: all('wheel') });
add({ key: 'wheel_z', name: 'Cart wheel (turns around Z)', solid: true, transparent: false, boxes: [[0, 0, 6, 16, 16, 10]], tiles: all('wheel') });
rot90.wheel_x = 'wheel_z'; rot90.wheel_z = 'wheel_x';

// ---- fences (connect by x / z; hand posts) ----
const post = [6, 0, 6, 10, 16, 10];
const railX = [[0, 9, 7, 16, 12, 9], [0, 3, 7, 16, 6, 9]];
const railZ = [[7, 9, 0, 9, 12, 16], [7, 3, 0, 9, 6, 16]];
for (const [key, boxes, name] of [
  ['fence_post', [post], 'Fence post'], ['fence_x', [post, ...railX], 'Fence (east-west)'],
  ['fence_z', [post, ...railZ], 'Fence (north-south)'], ['fence_xz', [post, ...railX, ...railZ], 'Fence (crossing)'],
]) {
  add({ key, name, solid: true, transparent: false, boxes, tiles: all('dark_planks'), collideHeight: 1.5 });
}
rot90.fence_x = 'fence_z'; rot90.fence_z = 'fence_x';

// ---- glass panes ----
add({ key: 'pane_x', name: 'Window pane (east-west)', solid: true, transparent: true, boxes: [[0, 0, 7, 16, 16, 9]], tiles: all('glass') });
add({ key: 'pane_z', name: 'Window pane (north-south)', solid: true, transparent: true, boxes: [[7, 0, 0, 9, 16, 16]], tiles: all('glass') });
rot90.pane_x = 'pane_z'; rot90.pane_z = 'pane_x';

// ---- stairs: facing = the side the tall back is on ----
const STAIR_MATS = { roof: 'roof', cobble: 'cobble', wood: 'planks' };
for (const [mat, tile] of Object.entries(STAIR_MATS)) {
  for (const half of ['bottom', 'top']) {
    const baseBoxes = half === 'bottom' ? [[0, 0, 0, 16, 8, 16], [8, 8, 0, 16, 16, 16]] : [[0, 8, 0, 16, 16, 16], [8, 0, 0, 16, 8, 16]];
    // base model faces east; turning clockwise gives south, west, north
    const keys = [];
    let boxes = baseBoxes;
    for (const f of ['east', 'south', 'west', 'north']) {
      keys.push(add({ key: `stair_${mat}_${f}_${half}`, name: `${mat} stairs (${f}, ${half})`, solid: true, transparent: false, boxes, tiles: all(tile) }));
      boxes = boxes.map(rotBox);
    }
    for (let i = 0; i < 4; i++) rot90[keys[i]] = keys[(i + 1) % 4];
  }
}

// ---- slabs ----
const SLAB_MATS = { roof: 'roof', cobble: 'cobble', planks: 'planks', dark_planks: 'dark_planks', wool_red: 'wool_red', wool_white: 'wool_white', wool_blue: 'wool_blue' };
for (const [mat, tile] of Object.entries(SLAB_MATS)) {
  add({ key: `slab_${mat}_bottom`, name: `${mat} slab (bottom)`, solid: true, transparent: false, boxes: [[0, 0, 0, 16, 8, 16]], tiles: all(tile) });
  add({ key: `slab_${mat}_top`, name: `${mat} slab (top)`, solid: true, transparent: false, boxes: [[0, 8, 0, 16, 16, 16]], tiles: all(tile) });
}

// ---- doors (lower and upper halves look the same); base = closed, facing south ----
const doorClosed = [[0, 0, 13, 16, 16, 16]];
{
  let b = doorClosed;
  const keys = [];
  for (const f of FACINGS) { keys.push(add({ key: `door_${f}_closed`, name: `Door (${f}, closed)`, solid: true, transparent: false, boxes: b, tiles: all('door') })); b = b.map(rotBox); }
  for (let i = 0; i < 4; i++) rot90[keys[i]] = keys[(i + 1) % 4];
  // open: panel swings to the hinge side. Facing south, viewer looks north: left = west edge, right = east edge.
  for (const hinge of ['left', 'right']) {
    let ob = hinge === 'left' ? [[0, 0, 0, 3, 16, 16]] : [[13, 0, 0, 16, 16, 16]];
    const ks = [];
    for (const f of FACINGS) { ks.push(add({ key: `door_${f}_open_${hinge}`, name: `Door (${f}, open, hinge ${hinge})`, solid: true, transparent: false, boxes: ob, tiles: all('door') })); ob = ob.map(rotBox); }
    for (let i = 0; i < 4; i++) rot90[ks[i]] = ks[(i + 1) % 4];
  }
}

// ---- wall frames with a picture (front faces `facing`); thin box against the wall behind ----
for (const art of ['a', 'b']) {
  // base: facing south, picture on the +Z face, wall behind at -Z side
  const keys = [];
  let boxes = [[1, 1, 0, 15, 15, 2]];
  let tiles = ['planks', 'planks', 'planks', 'planks', 'planks', `painting_${art}`];
  // the plank-coloured back/sides; face +Z is the picture
  for (const f of FACINGS) {
    keys.push(add({ key: `frame_${art}_${f}`, name: `Wall picture ${art} (${f})`, solid: true, transparent: false, boxes, tiles }));
    boxes = boxes.map(rotBox); tiles = turnTiles(tiles);
  }
  for (let i = 0; i < 4; i++) rot90[keys[i]] = keys[(i + 1) % 4];
}

// ---- directional boards (arrow only): run along x or z, point one way, readable from both sides ----
// run x (thin in z): east-pointing: +Z face arrow_r, -Z face arrow_l; west-pointing the reverse.
const board = (axis) => (axis === 'x' ? [[0, 5, 7, 16, 11, 9]] : [[7, 5, 0, 9, 11, 16]]);
add({ key: 'dsign_x_east', name: 'Direction board (x, east)', solid: true, transparent: false, boxes: board('x'), tiles: ['dark_planks', 'dark_planks', 'dark_planks', 'dark_planks', 'arrow_l', 'arrow_r'] });
add({ key: 'dsign_x_west', name: 'Direction board (x, west)', solid: true, transparent: false, boxes: board('x'), tiles: ['dark_planks', 'dark_planks', 'dark_planks', 'dark_planks', 'arrow_r', 'arrow_l'] });
// run z (thin in x): north-pointing: +X face arrow_r, -X face arrow_l; south-pointing the reverse.
add({ key: 'dsign_z_north', name: 'Direction board (z, north)', solid: true, transparent: false, boxes: board('z'), tiles: ['arrow_l', 'arrow_r', 'dark_planks', 'dark_planks', 'dark_planks', 'dark_planks'] });
add({ key: 'dsign_z_south', name: 'Direction board (z, south)', solid: true, transparent: false, boxes: board('z'), tiles: ['arrow_r', 'arrow_l', 'dark_planks', 'dark_planks', 'dark_planks', 'dark_planks'] });
rot90.dsign_x_east = 'dsign_z_south'; rot90.dsign_z_south = 'dsign_x_west';
rot90.dsign_x_west = 'dsign_z_north'; rot90.dsign_z_north = 'dsign_x_east';

// ---- hanging shop signs with an icon on both faces ----
for (const icon of ['anvil', 'scroll', 'raven', 'brush', 'ship', 'shield']) {
  add({ key: `hsign_${icon}_x`, name: `Hanging sign: ${icon} (x)`, solid: true, transparent: false, boxes: [[1, 2, 7, 15, 14, 9]], tiles: ['planks', 'planks', 'planks', 'planks', `icon_${icon}`, `icon_${icon}`] });
  add({ key: `hsign_${icon}_z`, name: `Hanging sign: ${icon} (z)`, solid: true, transparent: false, boxes: [[7, 2, 1, 9, 14, 15]], tiles: [`icon_${icon}`, `icon_${icon}`, 'planks', 'planks', 'planks', 'planks'] });
  rot90[`hsign_${icon}_x`] = `hsign_${icon}_z`; rot90[`hsign_${icon}_z`] = `hsign_${icon}_x`;
}

// ---- Sun and Moon Shrine stones (append-only: new ids go at the end). They glow a little, which makes the shrine a night beacon.
add({ key: 'shrine_sun', name: 'Sun stone', solid: true, transparent: false, tiles: all('sun'), emit: 13 });
add({ key: 'shrine_moon', name: 'Moon stone', solid: true, transparent: false, tiles: all('moon'), emit: 13 });

if (out.length > 255) throw new Error(`too many block ids: ${out.length}`);
const result = {
  _comment: 'Single source of truth for block ids. GENERATED for ids >= 15 by tools/gen-palette.mjs (ids 0-14 are hand-written and kept). Read by the engine (src/world/BlockRegistry.ts) and by tools/*. Ids are append-only: never renumber, they are stored in generated world data. Tile names resolve to atlas slots in src/world/BlockRegistry.ts (Tile). boxes = 1/16-unit boxes of non-cube models. emit = block light level.',
  blocks: out,
  _rotation: 'rot90 maps a block to the block it becomes after a clockwise (seen from above) quarter turn: log axes swap, facings turn, x/z variants swap.',
  rot90: { log_x: 'log_z', log_z: 'log_x', ...rot90 },
};
const head = JSON.stringify(result, null, 1).split('\n  "blocks": [')[0];
void head;
const lines = out.map((b) => '  ' + JSON.stringify(b));
const body = `{\n "_comment": ${JSON.stringify(result._comment)},\n "blocks": [\n${lines.join(',\n')}\n ],\n "_rotation": ${JSON.stringify(result._rotation)},\n "rot90": ${JSON.stringify(result.rot90, null, 1)}\n}\n`;
fs.writeFileSync(FILE, body);
console.log(`palette: ${out.length} blocks (max id ${out.length - 1})`);
