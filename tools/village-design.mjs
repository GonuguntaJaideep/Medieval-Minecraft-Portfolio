// The village design, as code. One run writes everything that describes the village:
//   structures/*.schem + *.meta.json      the buildings and props (tools/design/buildings.mjs)
//   world/layout.json                     islands, roads, spawn, where every structure is placed (and its rotation)
//   world/destinations.json               destination registry (id, name, position, safe landing, camera, content id)
//   src/world/interactions.json           registered interaction ids
// Then `npm run world` converts the structures into the engine's chunk data.
// Usage: node tools/village-design.mjs
import fs from 'node:fs';
import { edgeRadius, insideIsland } from '../world/islandShape.mjs';
import { rotateCell } from './world-build.mjs';
import * as BL from './design/buildings.mjs';

const SY = 63;                                                         // ground (grass) layer of the main island
const ISL = [
  { id: 'main', name: 'Village Island', center: [0, 0], radius: 40, surfaceY: SY, depth: 24, seed: 0, kind: 'main' },
  { id: 'exhibit_w', name: 'West Exhibition', center: [-68, -4], radius: 13, surfaceY: SY, depth: 12, seed: 2, kind: 'exhibition' },
  { id: 'exhibit_n', name: 'North Exhibition', center: [12, -68], radius: 13, surfaceY: SY, depth: 12, seed: 3, kind: 'exhibition' },
  { id: 'exhibit_s', name: 'South Exhibition', center: [10, 70], radius: 13, surfaceY: SY, depth: 12, seed: 4, kind: 'exhibition' },
  { id: 'portrait', name: 'Portrait Platform', center: [58, 26], radius: 10, surfaceY: SY, depth: 10, seed: 5, kind: 'portrait' },
  { id: 'islet_a', name: 'Scenery islet', center: [-50, -52], radius: 6, surfaceY: SY + 6, depth: 7, seed: 6, kind: 'scenery' },
  { id: 'islet_b', name: 'Scenery islet', center: [56, -50], radius: 7, surfaceY: SY - 5, depth: 8, seed: 7, kind: 'scenery' },
  { id: 'islet_c', name: 'Scenery islet', center: [-44, 56], radius: 6, surfaceY: SY + 3, depth: 7, seed: 8, kind: 'scenery' },
  { id: 'islet_d', name: 'Scenery islet', center: [72, -10], radius: 5, surfaceY: SY + 9, depth: 6, seed: 9, kind: 'scenery' },
];
const isl = (id) => ISL.find((i) => i.id === id);

// ---- build and save every structure ----
const S = {};
const reg = (v) => { S[v.name] = v; return v; };
for (const v of [BL.homeWorkshop(), BL.guildHall(), BL.recordsTower(), BL.ravenPost(), BL.artistsCourtyard(), BL.airshipDock(),
  BL.pavilion('exhibit-pavilion-w', 'sign.exhibit_1', 'minecraft:blue_wool'), BL.pavilion('exhibit-pavilion-s', 'sign.exhibit_3', 'minecraft:red_wool'),
  BL.exhibitHall(), BL.portraitWall(), BL.well(), BL.sunMoonShrine(), BL.marketStall('stall-red', 'red', 'white'), BL.marketStall('stall-blue', 'blue', 'white'),
  BL.cart(), BL.tree('tree-oak', 5, 'oak'), BL.tree('tree-oak-tall', 7, 'oak'), BL.tree('tree-pine', 8, 'pine'), BL.bench(), BL.lamp(), BL.cluster(), BL.plinth(), BL.welcomeSign(),
  ...['anvil', 'scroll', 'raven', 'brush', 'ship', 'shield'].map((i) => BL.signpost(i))]) reg(v);
const bridges = {};

// ---- placement helpers ----
const placements = [];
const stepsOf = (r) => ((r / 90) % 4 + 4) % 4;
/** Place `name` so that local cell `anchor` lands on world (wx, wz) at ground level `gy`; rotate in degrees clockwise. */
function put(name, anchor, wx, wz, rotate = 0, gy = SY, groundOff = 0, extra = {}) {
  const v = S[name];
  const [rx, , rz] = rotateCell([anchor[0], 0, anchor[1]], v.w, v.l, stepsOf(rotate));
  const at = [wx - rx, gy - groundOff, wz - rz];
  placements.push({ structure: name, at, rotate, ...extra });
  return { at, rot: rotate };
}
/** World position of a local cell of a placed structure. */
function worldCell(name, cell, p) {
  const v = S[name];
  const [rx, ry, rz] = rotateCell(cell, v.w, v.l, stepsOf(p.rot));
  return [p.at[0] + rx, p.at[1] + ry, p.at[2] + rz];
}
const turn = (facing, steps) => { const o = ['north', 'east', 'south', 'west']; return o[(o.indexOf(facing) + steps) % 4]; };
const DIR = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };
const yawOf = (facing) => { const [dx, dz] = DIR[facing]; return Math.atan2(-dx, -dz); };

// ---- layout ----
const paths = { main: [], exhibit_w: [], exhibit_n: [], exhibit_s: [], portrait: [] };
const rect = (id, x0, z0, x1, z1) => paths[id].push([Math.min(x0, x1), Math.min(z0, z1), Math.max(x0, x1), Math.max(z0, z1)]);
const destinations = [];
const checks = [];

// plaza: 21x21 paved square with a map table at the centre
rect('main', -10, -10, 10, 10);
put('map-plinth', [4, 4], 0, 0);
put('well', [2, 2], 6, 6);
put('stall-red', [3, 2], -7, 6, 270);      // counters face the centre
put('stall-blue', [3, 2], 7, -6, 90);
put('cart', [3, 1], -7, -7, 0);
put('barrel-cluster', [0, 0], 4, 2, 0);
put('bench', [2, 1], -3, 8, 0); put('bench', [2, 1], 3, -8, 180);
for (const [x, z] of [[-9, -9], [10, -10], [-10, 10], [9, 9], [-2, 9], [2, 9], [-2, -9], [2, -9]]) put('lamp-post', [1, 1], x, z);

// Sun and Moon Shrine west of the spawn road: the first landmark a visitor sees after the welcome sign
put('sun-moon-shrine', [4, 4], -7, 22);

// spawn road and the welcome sign
rect('main', -1, 10, 1, 33);
put('welcome-sign', [1, 1], 3, 28);
put('lamp-post', [1, 1], -3, 28);

function building(key, name, anchor, wx, wz, rot, dest) {
  const v = S[name];
  void anchor;
  const p = put(name, [v.entrance.cell[0], v.entrance.cell[2]], wx, wz, rot);
  const land = v.landing;
  const lw = worldCell(name, land.cell, p);
  const look = turn(land.look, stepsOf(rot));
  destinations.push({
    id: dest.id, name: dest.name, island: dest.island, structure: name, kind: dest.kind,
    position: worldCell(name, dest.center ?? land.cell, p),
    landing: [lw[0] + 0.5, lw[1], lw[2] + 0.5], yaw: Number(yawOf(look).toFixed(4)), pitch: 0,
    contentId: dest.id, hotspot: dest.hotspot ?? `sign.${dest.id}`,
  });
  return p;
}

// main island buildings (door cell anchored at the world position given)
const hw = building('home', 'home-workshop', [6, 1], -15, -10, 270, { id: 'home_workshop', name: 'Home & Workshop', island: 'main', kind: 'building' });
const gh = building('guild', 'guild-hall', [9, 1], 0, -14, 0, { id: 'guild_hall', name: 'Guild Hall', island: 'main', kind: 'building' });
const rt = building('records', 'records-tower', [4 + 2, 1], 20, -14, 0, { id: 'records_tower', name: 'Records Tower', island: 'main', kind: 'building' });
const rp = building('raven', 'raven-post', [4, 1], 15, 8, 90, { id: 'raven_post', name: 'Raven Post', island: 'main', kind: 'building' });
const ac = building('artist', 'artists-courtyard', [10, 1], -15, 16, 270, { id: 'artists_courtyard', name: "Artist's Courtyard", island: 'main', kind: 'courtyard' });
const dock = (() => {
  const p = put('airship-dock', [0, 18], 26, 0, 0, SY, BL.DOCK_GY);
  const v = S['airship-dock'];
  const lw = worldCell('airship-dock', v.landing.cell, p);
  destinations.push({ id: 'airship_dock', name: 'Airship Dock', island: 'main', structure: 'airship-dock', kind: 'dock', position: [lw[0] + 18, lw[1], lw[2]], landing: [lw[0] + 0.5, lw[1], lw[2] + 0.5], yaw: Number(yawOf('east').toFixed(4)), pitch: 0, contentId: 'airship_dock', hotspot: 'sign.airship_dock' });
  return p;
})();
// the village square destination = the map table, landing just south of it
destinations.unshift({ id: 'village_square', name: 'Village Square', island: 'main', structure: 'map-plinth', kind: 'square', position: [0, SY + 1, 0], landing: [0.5, SY + 1, 5.5], yaw: 0, pitch: 0, contentId: 'village_square', hotspot: 'map.village' });
void hw; void gh; void rt; void rp; void ac; void dock;

// roads from the plaza to every door
rect('main', -12, -11, -10, -9);                // home: west of the plaza; landing 4 blocks east of its door
rect('main', -27, -12, -12, -8); rect('main', -26, -9, -9, -8);
rect('main', -1, -14, 1, -10);                  // guild hall
rect('main', 19, -14, 21, -3); rect('main', 10, -3, 21, -1);   // records tower
rect('main', 10, 7, 14, 9);                     // raven post
rect('main', -27, 15, -10, 17);                 // artist's courtyard
rect('main', 10, -1, 30, 1);                    // dock road
// north / south / east bridges: roads on the main island
rect('main', 11, -38, 13, -10);
rect('main', 9, 10, 11, 40);
rect('main', 9, 25, 40, 27);
rect('main', -40, -5, -10, -3);                 // west

// ---- satellites ----
function findEdge(from, to, axis, off) {
  // walk from the centre of `from` toward `to` along the line (axis 'x' at z=off, or 'z' at x=off); return the last inside coordinate
  const dir = Math.sign((axis === 'x' ? to.center[0] - from.center[0] : to.center[1] - from.center[1]));
  let c = axis === 'x' ? from.center[0] : from.center[1];
  const pt = (k) => (axis === 'x' ? [k, off] : [off, k]);
  while (insideIsland(from, ...pt(c + dir))) c += dir;
  let d = axis === 'x' ? to.center[0] : to.center[1];
  while (insideIsland(to, ...pt(d - dir))) d -= dir;
  return [c, d, dir];
}
function addBridge(id, fromId, toId, axis, off) {
  const [a, b, dir] = findEdge(isl(fromId), isl(toId), axis, off);
  const lo = Math.min(a, b) - 2, hi = Math.max(a, b) + 2;      // both ends overlap 3 blocks of land
  const len = hi - lo + 1;
  const name = `bridge-${len}`;
  if (!S[name]) reg(BL.bridge(len));
  bridges[id] = { from: fromId, to: toId, axis, line: off, from_coord: a, to_coord: b, length: len };
  if (axis === 'x') put(name, [0, 2], lo, off, 0);
  else put(name, [0, 2], off, lo, 90);                         // rotating 90 turns x-bridges into z-bridges
  void dir;
  return { lo, hi };
}
// west exhibition
addBridge('main_west', 'main', 'exhibit_w', 'x', -4);
{
  const p = building('ex1', 'exhibit-pavilion-w', [6, 1], -64, -4, 270, { id: 'exhibit_1', name: 'Exhibition 1', island: 'exhibit_w', kind: 'exhibition' });
  void p; rect('exhibit_w', -62, -5, -54, -3);
}
// north exhibition (hall)
addBridge('main_north', 'main', 'exhibit_n', 'z', 12);
building('ex2', 'exhibit-hall', [7, 1], 12, -62, 0, { id: 'exhibit_2', name: 'Exhibition 2', island: 'exhibit_n', kind: 'exhibition' });
rect('exhibit_n', 11, -61, 13, -54);
// south exhibition
addBridge('main_south', 'main', 'exhibit_s', 'z', 10);
building('ex3', 'exhibit-pavilion-s', [6, 1], 10, 64, 180, { id: 'exhibit_3', name: 'Exhibition 3', island: 'exhibit_s', kind: 'exhibition' });
rect('exhibit_s', 9, 56, 11, 62);
// portrait platform
addBridge('main_portrait', 'main', 'portrait', 'x', 26);
building('portrait', 'portrait-wall', [7, 1], 54, 26, 90, { id: 'portrait_platform', name: 'Portrait Platform', island: 'portrait', kind: 'portrait' });
rect('portrait', 46, 25, 53, 27);

// scenery (no destinations): trees and a lamp on the small islets
for (const [id, tr] of [['islet_a', 'tree-oak-tall'], ['islet_b', 'tree-pine'], ['islet_c', 'tree-oak'], ['islet_d', 'tree-pine']]) {
  const i = isl(id);
  put(tr, [4, 4], i.center[0], i.center[1], 0, i.surfaceY);
}
// trees and props around the main island
const TREES = [['tree-oak', -30, -22], ['tree-pine', -32, 4], ['tree-oak-tall', -38, 14], ['tree-pine', 29, -20], ['tree-oak', 30, -6], ['tree-oak', 28, 18],
  ['tree-pine', -6, 34], ['tree-oak', -14, 30], ['tree-oak-tall', 22, 28], ['tree-pine', -22, -28], ['tree-oak', 8, -30], ['tree-pine', 30, 8]];
for (const [t, x, z] of TREES) put(t, [4, 4], x, z);
// signposts at the plaza exits (icon + arrow along the road)
put('signpost-shield', [1, 1], 4, -10, 270);   // north: arrow points north
put('signpost-anvil', [1, 1], -11, -12, 180);  // west: arrow points west
put('signpost-scroll', [1, 1], 17, -3, 270);
put('signpost-raven', [1, 1], 11, 5, 0);
put('signpost-brush', [1, 1], -12, 14, 180);
put('signpost-ship', [1, 1], 12, 3, 0);

// ---- validation: buildings inside their islands, destinations standable ----
for (const pl of placements) {
  const v = S[pl.structure];
  const steps = stepsOf(pl.rotate);
  const w = steps % 2 ? v.l : v.w, l = steps % 2 ? v.w : v.l;
  const owner = ISL.find((i) => insideIsland(i, pl.at[0] + w / 2, pl.at[2] + l / 2));
  if (!owner && !/bridge|dock/.test(pl.structure)) checks.push(`${pl.structure} at ${pl.at}: centre is not on any island`);
  if (owner && !/bridge|dock/.test(pl.structure) && !/tree|signpost/.test(pl.structure)) {
    const sx = steps % 2 ? 0 : 0; void sx;
    for (const [cx, cz] of [[0, 0], [w - 1, 0], [0, l - 1], [w - 1, l - 1]]) {
      // only the footprint core (2-cell margin removed) must be on land
      const px = pl.at[0] + Math.min(Math.max(cx, 2), w - 3), pz = pl.at[2] + Math.min(Math.max(cz, 2), l - 3);
      if (!insideIsland(owner, px, pz)) checks.push(`${pl.structure}: corner ${px},${pz} hangs over the edge of ${owner.id}`);
    }
  }
}

// ---- write: structures, layout, registry, interactions ----
for (const v of Object.values(S)) v.save();
const layout = {
  _comment: 'GENERATED by tools/village-design.mjs. Islands, spawn, road rectangles [x0,z0,x1,z1] and structure placements (at = world min corner, rotate = degrees clockwise).',
  islands: ISL,
  spawn: { x: 0.5, y: SY + 1, z: 30.5, yaw: 0 },
  paths: Object.entries(paths).filter(([, r]) => r.length).map(([island, rects]) => ({ island, rects })),
  bridges,
  placements,
};
fs.writeFileSync('world/layout.json', JSON.stringify(layout, null, 1).replace(/\[\n\s+(-?\d+),\n\s+(-?\d+),\n\s+(-?\d+)\n\s+\]/g, '[$1, $2, $3]').replace(/\[\n\s+(-?\d+),\n\s+(-?\d+),\n\s+(-?\d+),\n\s+(-?\d+)\n\s+\]/g, '[$1, $2, $3, $4]').replace(/\[\n\s+(-?\d+),\n\s+(-?\d+)\n\s+\]/g, '[$1, $2]'));

for (const d of destinations) { d.landing = d.landing.map((n) => Number(n.toFixed(2))); }
fs.writeFileSync('world/destinations.json', JSON.stringify({
  _comment: 'GENERATED by tools/village-design.mjs. Destination registry: geometry side only. contentId names an entry in src/content/panels.ts (placeholder text).',
  destinations,
}, null, 1));

const inter = { _comment: 'GENERATED by tools/village-design.mjs. Registered interaction ids. world-build fails if a hotspot uses an id that is not listed here. panel names an entry in src/content/panels.ts.' };
inter['sign.welcome'] = { title: 'Welcome sign', prompt: 'Read the sign', panel: 'welcome' };
inter['shrine.sun_moon'] = { title: 'Sun and Moon Shrine', prompt: 'Turn the shrine: switch day and night', panel: '', action: 'toggle_theme' };
inter['map.village'] = { title: 'Village map', prompt: 'Open the village map', panel: 'map' };
for (const d of destinations) if (d.hotspot.startsWith('sign.')) inter[d.hotspot] = { title: d.name, prompt: `Read the sign: ${d.name}`, panel: d.contentId };
fs.writeFileSync('src/world/interactions.json', JSON.stringify(inter, null, 1));

console.log(`design: ${Object.keys(S).length} structures, ${placements.length} placements, ${destinations.length} destinations, ${Object.keys(bridges).length} bridges`);
for (const [k, b] of Object.entries(bridges)) console.log(`  bridge ${k}: ${b.length} blocks`);
if (checks.length) { console.error('DESIGN CHECKS FAILED:\n  ' + checks.join('\n  ')); process.exitCode = 1; }
