// Building and prop generators for the village. Every structure is a Vol (see dsl.mjs) saved as .schem + .meta.json.
// Shared look: cobble footing, white plaster walls, spruce log frame, dark-plank window frames with glass panes,
// red tiled stair roofs, open doors, lanterns on fence posts, hanging icon signs at every public door.
import { Vol, B, P, stair, slab, log, door, fence, pane, gableRoof, hipRoof, southDoor, window, lampPost, hangingSign } from './dsl.mjs';

/** Timber-frame house with a gable roof (ridge along Z, odd width). Writes into `v` with its footprint corner at (ox, oz). */
export function buildHouse(v, ox, oz, o) {
  const { w, l, wh, doorX, icon, id } = o;
  const x0 = ox, x1 = ox + w - 1, z0 = oz, z1 = oz + l - 1;
  const dx = x0 + doorX;
  v.fill(x0, 0, z0, x1, 0, z1, B.cobble);
  v.fill(x0 + 1, 0, z0 + 1, x1 - 1, 0, z1 - 1, B.planks);
  v.walls(x0, 1, z0, x1, wh, z1, B.plaster);
  v.walls(x0, 1, z0, x1, 1, z1, B.cobble);                       // stone footing course
  v.fill(x0 + 1, wh, z0, x1 - 1, wh, z0, log('x')); v.fill(x0 + 1, wh, z1, x1 - 1, wh, z1, log('x'));
  v.fill(x0, wh, z0 + 1, x0, wh, z1 - 1, log('z')); v.fill(x1, wh, z0 + 1, x1, wh, z1 - 1, log('z'));
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) v.fill(x, 1, z, x, wh, z, log('y'));
  for (let x = x0 + 4; x < x1 - 1; x += 4) { v.fill(x, 2, z0, x, wh - 1, z0, log('y')); v.fill(x, 2, z1, x, wh - 1, z1, log('y')); }
  const wy = 2;
  const nearDoor = (x) => Math.abs(x - dx) < 2;
  for (const x of [x0 + 2, x1 - 2, (x0 + x1) / 2]) if (Number.isInteger(x) && !nearDoor(x) && x > x0 && x < x1) window(v, x, wy, z1, 'x');
  window(v, (x0 + x1) >> 1, wy, z0, 'x');
  if (!o.noSideWindows) for (const z of [z0 + 2, z1 - 2]) { if (z > z0 && z < z1) { window(v, x0, wy, z, 'z'); if (!o.shedRight) window(v, x1, wy, z, 'z'); } }
  southDoor(v, dx, z1, 1, 'left');
  v.entrance = { cell: [dx, 1, z1], facing: 'south' };
  gableRoof(v, x0, x1, z0, z1, wh + 1);
  if (o.chimney) { const cx = x1 - 1, cz = z0 + 2; v.fill(cx, 1, cz, cx, wh + Math.ceil(w / 2) + 2, cz, B.cobble); v.set(cx, wh + Math.ceil(w / 2) + 3, cz, slab('cobble')); }
  // street furniture at the door
  lampPost(v, dx - 2, 1, z1 + 1, 2);
  hangingSign(v, dx + 2, 1, z1 + 1, icon, id, 'x');
  if (o.planters) for (const x of [dx - 1, dx + 1]) v.set(x, 1, z1 + 1, B.planter);
  return { x0, x1, z0, z1, dx };
}
const roofRise = (w) => Math.ceil((w + 2) / 2) + 2;

export function house(name, o) {
  const padR = o.padR ?? 0, padF = o.padF ?? 0;
  const v = new Vol(name, o.w + 5 + padR, o.wh + roofRise(o.w) + 5, o.l + 6 + padF);
  const g = buildHouse(v, 2, 2, o);
  o.extra?.(v, g);
  v.landing = { cell: [g.dx, 1, g.z1 + 4 + padF], look: 'north' };
  return v;
}

// ---------- Home / Workshop: house with an open forge shed on the east side ----------
export function homeWorkshop() {
  return house('home-workshop', {
    w: 9, l: 7, wh: 5, doorX: 4, icon: 'anvil', id: 'sign.home_workshop', chimney: true, padR: 8, shedRight: true,
    extra(v, g) {
      const sx0 = g.x1 + 1, sx1 = g.x1 + 6, sz0 = g.z0 + 1, sz1 = g.z1 - 1;
      v.fill(sx0, 0, sz0, sx1, 0, sz1, B.road);
      v.fill(sx0, 1, sz0, sx1, 2, sz0, B.cobble);              // back wall
      v.fill(sx1, 1, sz0, sx1, 2, sz1, B.cobble);              // far wall
      for (const [x, z] of [[sx0 + 1, sz1], [sx1, sz1], [sx0 + 1, sz0], [sx1, sz0]]) v.fill(x, 1, z, x, 3, z, log('y'));
      v.fill(sx0, 4, sz0 - 0, sx1 + 1, 4, sz1 + 1 > v.l - 1 ? sz1 : sz1 + 1, slab('dark'));       // flat roof
      v.fill(sx0, 3, sz0, sx1, 3, sz0, B.dark);                // beam
      v.set(sx0 + 2, 1, sz0 + 1, B.anvil);
      v.set(sx0 + 4, 1, sz0 + 1, B.barrel); v.set(sx0 + 5, 1, sz0 + 1, B.barrel); v.set(sx0 + 5, 1, sz0 + 2, P('crate'));
      v.fill(sx0 + 1, 1, sz1 - 0, sx0 + 1, 1, sz1 - 0, B.cobble);
      const cx = sx1 - 1, cz = sz0 + 1;                        // forge chimney
      v.fill(cx, 1, cz + 2, cx, 7, cz + 2, B.cobble);
      v.set(cx, 1, cz + 1, B.cobble);
      hangingSign(v, sx0 + 3, 1, sz1 + 1, 'anvil', 'sign.home_workshop', 'x');
    },
  });
}

// ---------- Guild Hall: large hall with a columned porch and banners ----------
export function guildHall() {
  return house('guild-hall', {
    w: 15, l: 11, wh: 7, doorX: 7, icon: 'shield', id: 'sign.guild_hall', padF: 3,
    extra(v, g) {
      const { dx, z1 } = g;
      // banners flank the door
      for (const x of [dx - 2, dx + 2]) { v.set(x, 3, z1, B.blue); v.set(x, 4, z1, B.blue); v.set(x, 2, z1, B.red); }
      // porch: four log columns, slab canopy, stair edging
      for (const x of [dx - 3, dx + 3]) for (const z of [z1 + 3]) v.fill(x, 1, z, x, 4, z, log('y'));
      v.fill(dx - 3, 5, z1 + 1, dx + 3, 5, z1 + 3, slab('roof'));
      v.fill(dx - 3, 4, z1 + 3, dx + 3, 4, z1 + 3, log('x'));
      v.fill(dx - 2, 0, z1 + 1, dx + 2, 0, z1 + 3, B.road);
    },
  });
}

// ---------- Towers ----------
export function tower(name, { w, wh, icon, id, mixed = false, flag = false }) {
  const v = new Vol(name, w + 5, wh + Math.ceil(w / 2) + 8, w + 6);
  const x0 = 2, x1 = x0 + w - 1, z0 = 2, z1 = z0 + w - 1, cx = x0 + (w >> 1);
  const lower = mixed ? 4 : wh;
  v.fill(x0, 0, z0, x1, 0, z1, B.cobble);
  v.fill(x0 + 1, 0, z0 + 1, x1 - 1, 0, z1 - 1, B.planks);
  v.walls(x0, 1, z0, x1, lower, z1, B.brick);
  v.walls(x0, 1, z0, x1, 1, z1, B.cobble);
  if (mixed) {                                                // timber upper storey, open arches for the ravens
    v.walls(x0, lower + 1, z0, x1, wh, z1, B.dark);
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) v.fill(x, lower + 1, z, x, wh, z, log('y'));
    v.fill(x0, lower + 1, z0, x1, lower + 1, z0, log('x')); v.fill(x0, lower + 1, z1, x1, lower + 1, z1, log('x'));
    v.fill(x0, lower + 1, z0, x0, lower + 1, z1, log('z')); v.fill(x1, lower + 1, z0, x1, lower + 1, z1, log('z'));
    for (const y of [lower + 2, lower + 3]) { v.set(cx, y, z0, 'minecraft:air'); v.set(cx, y, z1, 'minecraft:air'); v.set(x0, y, z0 + (w >> 1), 'minecraft:air'); v.set(x1, y, z0 + (w >> 1), 'minecraft:air'); }
    for (const [x, z] of [[cx, z0 - 1], [cx, z1 + 1], [x0 - 1, z0 + (w >> 1)], [x1 + 1, z0 + (w >> 1)]]) v.set(x, lower + 2, z, fence());   // perches
    v.fill(x0 + 1, lower, z0 + 1, x1 - 1, lower, z1 - 1, B.planks);
  } else {
    for (let y = 5; y + 3 < wh; y += 5) for (const [x, z, ax] of [[cx, z0, 'x'], [cx, z1, 'x'], [x0, z0 + (w >> 1), 'z'], [x1, z0 + (w >> 1), 'z']]) window(v, x, y, z, ax);
    for (const y of [5, 10]) if (y < wh) v.fill(x0 + 1, y - 1, z0 + 1, x1 - 1, y - 1, z1 - 1, B.planks);  // interior floors (no stairs: ground floor only)
  }
  southDoor(v, cx, z1, 1, 'left');
  v.entrance = { cell: [cx, 1, z1], facing: 'south' };
  const top = hipRoof(v, x0, x1, z0, z1, wh + 1);
  if (flag) { v.fill(x0 + (w >> 1), top + 1, z0 + (w >> 1), x0 + (w >> 1), top + 2, z0 + (w >> 1), fence()); v.set(x0 + (w >> 1), top + 3, z0 + (w >> 1), P('hsign_raven_x')); }
  else { v.set(cx, top + 1, z0 + (w >> 1), fence()); v.set(cx, top + 2, z0 + (w >> 1), fence()); v.set(cx, top + 3, z0 + (w >> 1), B.red); }
  lampPost(v, cx - 2, 1, z1 + 1, 2);
  hangingSign(v, cx + 2, 1, z1 + 1, icon, id, 'x');
  v.landing = { cell: [cx, 1, z1 + 4], look: 'north' };
  return v;
}
export const recordsTower = () => tower('records-tower', { w: 9, wh: 16, icon: 'scroll', id: 'sign.records_tower' });
export const ravenPost = () => tower('raven-post', { w: 5, wh: 10, icon: 'raven', id: 'sign.raven_post', mixed: true, flag: true });

// ---------- Artist's Courtyard ----------
export function artistsCourtyard() {
  const W = 21, L = 22;
  const v = new Vol('artists-courtyard', W, 14, L);
  const x0 = 2, x1 = 18, z0 = 2, z1 = 19;                     // enclosure
  v.fill(x0, 0, z0, x1, 0, z1, B.road);
  // low wall: cobble course with a dark fence on top; gate gap on the south side
  const gate = [9, 10, 11];
  for (let x = x0; x <= x1; x++) for (const z of [z0, z1]) if (!(z === z1 && gate.includes(x))) { v.set(x, 1, z, B.cobble); v.set(x, 2, z, fence('ew')); }
  for (let z = z0; z <= z1; z++) for (const x of [x0, x1]) { v.set(x, 1, z, B.cobble); v.set(x, 2, z, fence('ns')); }
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [gate[0] - 1, z1], [gate[2] + 1, z1]]) { v.fill(x, 1, z, x, 3, z, log('y')); v.set(x, 4, z, B.lantern); }
  // studio on the north side
  buildHouse(v, 6, 3, { w: 9, l: 6, wh: 5, doorX: 4, icon: 'brush', id: 'sign.artists_courtyard', noSideWindows: false });
  // central sculpture: stepped stone with an abstract figure
  v.fill(9, 1, 12, 11, 1, 14, slab('cobble'));
  v.fill(10, 1, 13, 10, 1, 13, B.brick); v.fill(10, 2, 13, 10, 4, 13, B.brick);
  v.set(9, 3, 13, B.brick); v.set(11, 4, 13, B.brick); v.set(10, 5, 13, B.cobble);
  // easels: post with a framed canvas on top, facing the centre
  for (const [x, z, f, art] of [[5, 12, 'east', 'a'], [15, 12, 'west', 'b'], [5, 17, 'east', 'b'], [15, 17, 'west', 'a']]) { v.set(x, 1, z, fence()); v.set(x, 2, z, P(`frame_${art}_${f}`)); }
  // planters, benches
  for (const [x, z] of [[4, 4], [16, 4], [4, 18], [16, 18], [8, 17], [12, 17]]) v.set(x, 1, z, B.planter);
  for (const z of [14, 15]) { v.set(3, 1, z, stair('wood', 'west')); v.set(17, 1, z, stair('wood', 'east')); }
  // a canopy of cloth over the north-west corner for the outdoor easel
  v.entrance = { cell: [10, 1, z1], facing: 'south' };
  hangingSign(v, 7, 1, z1 + 1, 'brush', 'sign.artists_courtyard', 'x');
  v.landing = { cell: [10, 1, z1 + 4], look: 'north' };
  return v;
}

// ---------- Airship dock + airship ----------
export const DOCK_GY = 4;
export function airshipDock() {
  const GY = DOCK_GY, W = 34, L = 24, H = GY + 17;
  const v = new Vol('airship-dock', W, H, L);
  const zc = 6, xs = 8, xe = 28, xc = 18;
  // pier and deck
  v.fill(0, GY, 17, 14, GY, 19, B.planks);
  v.fill(15, GY, 14, 27, GY, 22, B.planks);
  for (const x of [4, 10, 15, 21, 27]) for (const z of [x < 15 ? [17, 19] : [14, 22]]) for (const zz of z) if (x >= 14) v.fill(x, 0, zz, x, GY - 1, zz, log('y'));
  for (let x = 0; x <= 14; x++) { v.set(x, GY + 1, 16, fence('ew')); v.set(x, GY + 1, 20, fence('ew')); }
  for (let x = 15; x <= 27; x++) v.set(x, GY + 1, 22, fence('ew'));
  for (let z = 14; z <= 22; z++) v.set(27, GY + 1, z, fence('ns'));
  for (const [x, z] of [[0, 16], [0, 20], [14, 16], [14, 20], [27, 22], [27, 14], [15, 22]]) { v.fill(x, GY + 1, z, x, GY + 2, z, log('y')); v.set(x, GY + 3, z, B.lantern); }
  v.set(25, GY + 1, 21, B.barrel); v.set(26, GY + 1, 21, B.barrel); v.set(26, GY + 1, 20, P('crate')); v.set(25, GY + 1, 15, P('crate')); v.set(26, GY + 1, 15, B.hay);
  v.set(17, GY + 1, 20, B.planter);
  // gangway from the deck to the hull
  v.fill(21, GY, 10, 21, GY, 13, B.planks);
  v.fill(20, GY + 1, 10, 20, GY + 1, 13, fence('ns')); v.fill(22, GY + 1, 10, 22, GY + 1, 13, fence('ns'));
  // hull
  for (let x = xs; x <= xe; x++) {
    const t = Math.min(x - xs, xe - x), h = Math.min(3, t >> 1);
    v.fill(x, GY, zc - h, x, GY, zc + h, B.planks);
    for (const z of [zc - h, zc + h]) v.set(x, GY + 1, z, B.dark);
    if (h <= 1) v.fill(x, GY + 1, zc - h, x, GY + 1, zc + h, B.dark);
    for (let d = 1; d <= 3; d++) if (h - d >= 0) v.fill(x, GY - d, zc - (h - d), x, GY - d, zc + (h - d), B.dark);
  }
  v.set(21, GY + 1, zc + 3, 'minecraft:air');                  // gangway gap in the rail
  // aft cabin
  v.walls(xs + 4, GY + 1, zc - 2, xs + 6, GY + 2, zc + 2, B.dark);
  v.set(xs + 6, GY + 1, zc, 'minecraft:air'); v.set(xs + 6, GY + 2, zc, 'minecraft:air');
  v.fill(xs + 4, GY + 3, zc - 2, xs + 6, GY + 3, zc + 2, slab('wood'));
  v.set(xs + 5, GY + 1, zc - 1, B.barrel);
  v.set(xs - 1, GY + 1, zc, P('wheel_x'));                       // stern propeller
  // helm at the bow
  v.set(xe - 3, GY + 1, zc, fence()); v.set(xe - 3, GY + 2, zc, B.lantern);
  // balloon: hollow ellipsoid, red and white bands
  const a = 9.5, b = 5.2, c = 4.2, cy = GY + 11;
  for (let x = 0; x < W; x++) for (let y = GY + 4; y < H; y++) for (let z = 0; z < L; z++) {
    const dx = (x - xc) / a, dy = (y - cy) / b, dz = (z - zc) / c;
    const f = dx * dx + dy * dy + dz * dz;
    if (f > 1) continue;
    const g = ((x - xc) / (a - 1)) ** 2 + ((y - cy) / (b - 1)) ** 2 + ((z - zc) / (c - 1)) ** 2;
    if (g <= 1) continue;
    v.set(x, y, z, Math.floor((x - xc + a) / 3) % 2 ? B.white : B.red);
  }
  // rigging: fence ropes from the rail up into the balloon
  for (const x of [xc - 5, xc + 5]) for (const z of [zc - 2, zc + 2]) {
    let y = GY + 1;
    while (y < H - 1 && v.isAir(x, y, z)) { v.set(x, y, z, fence()); y++; }
  }
  hangingSign(v, 2, GY + 1, 16, 'ship', 'sign.airship_dock', 'z');
  v.entrance = { cell: [0, GY + 1, 18], facing: 'west' };
  v.landing = { cell: [2, GY + 1, 18], look: 'east' };
  return v;
}

// ---------- Exhibitions and portrait platform ----------
export function pavilion(name, id, accent) {
  const v = new Vol(name, 13, 14, 12);
  v.fill(1, 0, 1, 11, 0, 9, B.road);
  for (const [x, z] of [[1, 1], [11, 1], [1, 8], [11, 8]]) { v.fill(x, 1, z, x, 4, z, log('y')); }
  v.fill(1, 5, 1, 11, 5, 1, log('x')); v.fill(1, 5, 8, 11, 5, 8, log('x'));
  v.fill(1, 5, 2, 1, 5, 7, log('z')); v.fill(11, 5, 2, 11, 5, 7, log('z'));
  v.fill(2, 1, 1, 10, 4, 1, B.plaster);                      // back wall
  v.fill(2, 1, 1, 10, 1, 1, B.cobble);
  gableRoof(v, 1, 11, 1, 8, 6);
  for (let x = 2; x <= 10; x++) v.set(x, 4, 8, x % 2 ? accent : B.white);   // cloth valance on the front beam
  v.set(3, 3, 2, P('frame_a_south')); v.set(6, 3, 2, P('frame_b_south')); v.set(9, 3, 2, P('frame_a_south'));
  v.set(3, 2, 2, B.brick); v.set(9, 2, 2, B.brick); v.set(6, 2, 2, B.brick);   // plinths under each picture
  v.set(4, 1, 5, B.brick); v.set(4, 2, 5, B.lantern); v.set(8, 1, 5, B.brick); v.set(8, 2, 5, B.planter);
  lampPost(v, 0, 1, 9, 2); lampPost(v, 12, 1, 9, 2);
  hangingSign(v, 10, 1, 9, 'scroll', id, 'x');
  v.entrance = { cell: [6, 1, 9], facing: 'south' };
  v.landing = { cell: [6, 1, 11], look: 'north' };
  return v;
}
export function exhibitHall() {
  return house('exhibit-hall', { w: 11, l: 7, wh: 5, doorX: 5, icon: 'scroll', id: 'sign.exhibit_2', planters: true });
}
export function portraitWall() {
  const v = new Vol('portrait-wall', 15, 9, 9);
  v.fill(1, 0, 1, 13, 0, 7, B.road);
  v.fill(2, 1, 1, 12, 5, 1, B.brick); v.fill(2, 1, 1, 12, 1, 1, B.cobble);
  v.fill(1, 1, 1, 1, 6, 1, log('y')); v.fill(13, 1, 1, 13, 6, 1, log('y'));
  v.fill(1, 6, 1, 13, 6, 1, log('x'));
  for (const x of [3, 5, 9, 11]) v.set(x, 3, 2, P('frame_b_south'));
  v.set(7, 3, 2, P('frame_b_south')); v.set(7, 4, 2, P('frame_b_south'));
  v.hotspot('sign.portrait_platform', [7, 3, 2], [7, 4, 2]);
  for (const x of [3, 11]) { v.set(x, 1, 5, stair('wood', 'north')); v.set(x + (x === 3 ? 1 : -1), 1, 5, stair('wood', 'north')); }
  for (const x of [2, 12]) v.set(x, 1, 3, B.planter);
  lampPost(v, 0, 1, 6, 3); lampPost(v, 14, 1, 6, 3);
  v.entrance = { cell: [7, 1, 7], facing: 'south' };
  v.landing = { cell: [7, 1, 7], look: 'north' };
  return v;
}

// ---------- Props ----------
export function well() {
  const v = new Vol('well', 5, 8, 5);
  v.fill(1, 0, 1, 3, 1, 3, B.cobble); v.set(2, 0, 2, B.water); v.set(2, 1, 2, 'minecraft:air');
  for (const x of [1, 3]) v.fill(x, 2, 2, x, 3, 2, log('y'));
  v.fill(0, 4, 0, 4, 4, 0, 'minecraft:air');
  gableRoof(v, 1, 3, 1, 3, 4);
  v.set(2, 3, 2, fence());
  return v;
}
/** Sun and Moon Shrine: a brick spire between a sun stone and a moon stone on low pedestals. Looking at it and pressing E switches day and night. */
export function sunMoonShrine() {
  const v = new Vol('sun-moon-shrine', 9, 9, 9);
  v.fill(0, 0, 0, 8, 0, 8, B.brick);
  v.fill(1, 1, 1, 7, 1, 7, slab('cobble'));                                   // one low step all round
  for (const x of [2, 6]) { v.fill(x, 1, 4, x, 2, 4, B.brick); }              // two pedestals
  v.set(2, 3, 4, P('shrine_moon')); v.set(6, 3, 4, P('shrine_sun'));
  v.fill(4, 1, 4, 4, 6, 4, B.brick);                                          // the spire between them: a landmark from the spawn road
  v.set(4, 7, 4, B.lantern);
  for (const [x, z] of [[1, 1], [7, 1], [1, 7], [7, 7]]) { v.fill(x, 2, z, x, 3, z, fence()); v.set(x, 4, z, B.lantern); }
  for (const [x, z] of [[3, 2], [5, 2], [3, 6], [5, 6]]) v.set(x, 2, z, B.planter);
  v.hotspot('shrine.sun_moon', [2, 1, 4], [2, 2, 4], [2, 3, 4], [4, 1, 4], [4, 2, 4], [4, 3, 4], [6, 1, 4], [6, 2, 4], [6, 3, 4]);
  return v;
}
export function marketStall(name, c1, c2) {
  const v = new Vol(name, 7, 6, 5);
  v.fill(0, 0, 0, 6, 0, 4, B.road);
  for (const [x, z] of [[1, 1], [5, 1], [1, 3], [5, 3]]) v.fill(x, 1, z, x, 3, z, log('y'));
  for (let x = 1; x <= 5; x++) { v.set(x, 1, 3, B.planks); v.set(x, 2, 3, x % 2 ? B.planter : 'minecraft:air'); }
  v.set(2, 1, 1, B.barrel); v.set(3, 1, 1, P('crate')); v.set(4, 1, 1, B.hay);
  const cl = { red: 'wool_red', blue: 'wool_blue', white: 'wool_white' };
  for (let x = 0; x <= 6; x++) for (let z = 0; z <= 4; z++) v.set(x, 4, z, P(`slab_${x % 2 ? cl[c1] : cl[c2]}_bottom`));
  return v;
}
export function cart() {
  const v = new Vol('cart', 7, 5, 3);
  v.fill(1, 2, 0, 5, 2, 2, slab('wood'));
  for (const x of [2, 4]) for (const z of [0, 2]) v.set(x, 1, z, P('wheel_z'));
  v.set(1, 3, 1, B.hay); v.set(2, 3, 1, B.hay); v.set(3, 3, 1, B.barrel); v.set(4, 3, 1, P('crate')); v.set(5, 3, 1, B.barrel);
  v.fill(0, 2, 1, 0, 2, 1, fence('ew')); v.set(6, 1, 1, fence('ew'));
  return v;
}
export function tree(name, h, kind) {
  const v = new Vol(name, 9, h + 6, 9);
  v.fill(4, 1, 4, 4, h, 4, log('y'));
  if (kind === 'oak') {
    for (let y = h - 1; y <= h + 3; y++) {
      const r = y === h - 1 || y === h + 3 ? 1 : y === h + 2 ? 2 : 3;
      for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) { if (Math.abs(x) + Math.abs(z) > r + 1) continue; v.setIfAir(4 + x, y, 4 + z, B.leaves); }
    }
  } else {
    for (let k = 0; k < h; k++) { const y = h + 2 - k, r = Math.min(3, k >> 1 | 0); for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) if (Math.abs(x) + Math.abs(z) <= r + (r > 1 ? 1 : 0)) v.setIfAir(4 + x, y, 4 + z, B.leaves); }
  }
  return v;
}
export function bench() {
  const v = new Vol('bench', 5, 3, 3);
  v.fill(1, 1, 1, 3, 1, 1, stair('wood', 'north'));
  return v;
}
export function lamp() { const v = new Vol('lamp-post', 3, 7, 3); lampPost(v, 1, 1, 1, 4); return v; }
export function cluster() {
  const v = new Vol('barrel-cluster', 4, 4, 3);
  v.set(0, 1, 0, B.barrel); v.set(1, 1, 0, B.barrel); v.set(0, 1, 1, P('crate')); v.set(0, 2, 0, P('crate')); v.set(2, 1, 0, B.hay); v.set(1, 1, 1, B.planter);
  return v;
}
export function plinth() {
  const v = new Vol('map-plinth', 9, 7, 9);
  v.fill(0, 0, 0, 8, 0, 8, B.brick);
  v.fill(1, 1, 1, 7, 1, 7, slab('cobble'));            // one low step all round (walkable, half a block high)
  v.set(4, 1, 4, B.brick);                              // pedestal: the map table sits at eye height on top of it
  v.set(4, 2, 4, B.map);
  v.hotspot('map.village', [4, 2, 4]);
  for (const [x, z] of [[1, 1], [7, 1], [1, 7], [7, 7]]) { v.fill(x, 2, z, x, 3, z, fence()); v.set(x, 4, z, B.lantern); }
  for (const [x, z] of [[3, 2], [5, 2], [3, 6], [5, 6], [2, 4], [6, 4]]) v.set(x, 2, z, B.planter);
  return v;
}
/** Signpost: pole, an icon board on top and an arrow board pointing east (rotate for other directions). */
export function signpost(icon) {
  const v = new Vol(`signpost-${icon}`, 3, 5, 3);
  v.fill(1, 1, 1, 1, 2, 1, log('y'));
  v.set(1, 3, 1, P(`hsign_${icon}_x`)); v.set(1, 4, 1, fence());
  v.set(2, 2, 1, P('dsign_x_east'));
  return v;
}
export function welcomeSign() {
  const v = new Vol('welcome-sign', 3, 5, 3);
  v.fill(1, 1, 1, 1, 1, 1, log('y'));
  v.set(1, 2, 1, 'minecraft:spruce_sign[rotation=8,waterlogged=false]');
  v.set(1, 3, 1, fence()); v.set(1, 4, 1, B.lantern);
  v.hotspot('sign.welcome', [1, 2, 1]);
  return v;
}
/** Plank bridge along X with rails, posts and lanterns. `len` = number of cells. */
export function bridge(len) {
  const v = new Vol(`bridge-${len}`, len, 6, 5);
  v.fill(0, 0, 1, len - 1, 0, 3, B.planks);
  v.fill(0, 1, 0, len - 1, 1, 0, fence('ew')); v.fill(0, 1, 4, len - 1, 1, 4, fence('ew'));
  for (let x = 0; x < len; x += 4) for (const z of [0, 4]) { v.fill(x, 1, z, x, 2, z, log('y')); if (x % 8 === 0) v.set(x, 3, z, B.lantern); }
  for (const z of [0, 4]) { v.fill(len - 1, 1, z, len - 1, 2, z, log('y')); v.set(len - 1, 3, z, B.lantern); }
  v.fill(0, 0, 1, len - 1, 0, 3, B.planks);
  // under-deck cross beams (hang below the deck, so they are open to the sky)
  return v;
}
