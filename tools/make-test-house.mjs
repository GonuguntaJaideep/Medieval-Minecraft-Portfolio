// Generates structures/test-house.schem (Sponge v2): our own small medieval house.
// Authored by this script, so it is original work (ledger: ASSETS/LEDGER.csv).
// Usage: node tools/make-test-house.mjs
import fs from 'node:fs';
import { writeSchem } from './schem.mjs';

const W = 13, H = 12, L = 15;
const pal = new Map([['minecraft:air', 0]]);
const cells = new Uint16Array(W * H * L);
const idx = (x, y, z) => x + z * W + y * W * L;
function put(x, y, z, state) {
  if (x < 0 || x >= W || y < 0 || y >= H || z < 0 || z >= L) throw new Error(`out of bounds ${x},${y},${z}`);
  if (!pal.has(state)) pal.set(state, pal.size);
  cells[idx(x, y, z)] = pal.get(state);
}
const fill = (x0, y0, z0, x1, y1, z1, state) => {
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, state);
};

const COBBLE = 'minecraft:cobblestone';
const PLASTER = 'minecraft:white_concrete';
const PLANKS = 'minecraft:spruce_planks';
const LOG = (a) => `minecraft:spruce_log[axis=${a}]`;
const GLASS = 'minecraft:glass';
const STAIR = (f) => `minecraft:spruce_stairs[facing=${f},half=bottom,shape=straight,waterlogged=false]`;

const X0 = 2, X1 = 10, Z0 = 3, Z1 = 12;       // house footprint
// Foundation (y=0): cobble ring, plank floor inside
fill(X0, 0, Z0, X1, 0, Z1, COBBLE);
fill(X0 + 1, 0, Z0 + 1, X1 - 1, 0, Z1 - 1, PLANKS);
// Walls (y=1..4): plaster, with horizontal log beam on y=4
fill(X0, 1, Z0, X1, 4, Z0, PLASTER); fill(X0, 1, Z1, X1, 4, Z1, PLASTER);
fill(X0, 1, Z0, X0, 4, Z1, PLASTER); fill(X1, 1, Z0, X1, 4, Z1, PLASTER);
fill(X0 + 1, 4, Z0, X1 - 1, 4, Z0, LOG('x')); fill(X0 + 1, 4, Z1, X1 - 1, 4, Z1, LOG('x'));
fill(X0, 4, Z0 + 1, X0, 4, Z1 - 1, LOG('z')); fill(X1, 4, Z0 + 1, X1, 4, Z1 - 1, LOG('z'));
// Corner posts
for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) fill(x, 1, z, x, 4, z, LOG('y'));
// Windows (2x2) and door
for (const x of [3, 4, 8, 9]) fill(x, 2, Z1, x, 3, Z1, GLASS);
fill(6, 2, Z0, 6, 3, Z0, GLASS);
for (const z of [6, 7]) { fill(X0, 2, z, X0, 3, z, GLASS); fill(X1, 2, z, X1, 3, z, GLASS); }
put(6, 1, Z1, 'minecraft:spruce_door[facing=south,half=lower,hinge=left,open=false]');
put(6, 2, Z1, 'minecraft:spruce_door[facing=south,half=upper,hinge=left,open=false]');
// Path to the door
fill(5, 0, 13, 7, 0, 14, COBBLE);
// Gable roof, ridge along Z, 2-thick edges, overhang 1 on every side
for (let k = 0; k <= 4; k++) {
  const y = 5 + k;
  for (const x of [1 + k, 2 + k]) fill(x, y, 2, x, y, 13, STAIR('east'));
  for (const x of [10 - k, 11 - k]) fill(x, y, 2, x, y, 13, STAIR('west'));
  if (k <= 3) { fill(3 + k, y, Z0, 9 - k, y, Z0, PLASTER); fill(3 + k, y, Z1, 9 - k, y, Z1, PLASTER); }
}
fill(6, 10, 2, 6, 10, 13, 'minecraft:spruce_slab[type=bottom,waterlogged=false]');
// Welcome sign on a post, in the front yard beside the path
put(9, 1, 14, LOG('y'));
put(9, 2, 14, 'minecraft:spruce_sign[rotation=8,waterlogged=false]');

const palette = [...pal.keys()];
const out = process.argv[2] || 'structures/test-house.schem';
fs.mkdirSync('structures', { recursive: true });
fs.writeFileSync(out, writeSchem({ width: W, height: H, length: L, palette, cells }, 2));
console.log(`wrote ${out}: ${W}x${H}x${L}, ${palette.length} palette entries, ${cells.filter((c) => c).length} non-air cells`);
