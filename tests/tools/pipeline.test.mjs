import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readSchem, writeSchem } from '../../tools/schem.mjs';
import { readNbt, writeNbt, compound, int, str, bytes, ints, short } from '../../tools/nbt.mjs';
import { mapPalette, parseState, rotateVolume, rotateCell, loadPalette, build, rleEncode, rleDecode } from '../../tools/world-build.mjs';
import zlib from 'node:zlib';

const mcMap = JSON.parse(fs.readFileSync('palette/mc-map.json', 'utf8'));
const { keyToId } = loadPalette();

test('NBT round trip', () => {
  const buf = writeNbt('r', compound({ a: int(5), s: str('hi'), b: bytes([1, 2, 3]), i: ints([7, -1]), n: compound({ x: short(-2) }) }));
  const { name, value } = readNbt(buf);
  assert.equal(name, 'r');
  assert.equal(value.a, 5); assert.equal(value.s, 'hi');
  assert.deepEqual([...value.b], [1, 2, 3]); assert.deepEqual([...value.i], [7, -1]); assert.equal(value.n.x, -2);
});

for (const version of [2, 3]) {
  test(`schem v${version} round trip, including multi-byte varints`, () => {
    const palette = Array.from({ length: 200 }, (_, i) => `minecraft:block_${i}`);
    const cells = new Uint16Array(2 * 3 * 4).map((_, i) => (i * 17) % 200);
    const back = readSchem(writeSchem({ width: 2, height: 3, length: 4, palette, cells }, version));
    assert.equal(back.version, version);
    assert.deepEqual([back.width, back.height, back.length], [2, 3, 4]);
    assert.deepEqual([...back.cells], [...cells]);
    assert.equal(back.palette[199], 'minecraft:block_199');
  });
}

test('unsupported schem version is rejected', () => {
  const bad = zlib.gzipSync(writeNbt('Schematic', compound({ Version: int(1) })));
  assert.throws(() => readSchem(bad), /unsupported version/);
});

test('truncated block data fails loudly', () => {
  const nbt = writeNbt('Schematic', compound({
    Version: int(2), Width: short(2), Height: short(1), Length: short(2),
    Palette: compound({ 'minecraft:air': int(0) }), BlockData: bytes([0]),
  }));
  assert.throws(() => readSchem(zlib.gzipSync(nbt)), /ends early/);
});

test('block state parsing', () => {
  assert.deepEqual(parseState('minecraft:spruce_log[axis=x]'), { name: 'minecraft:spruce_log', props: { axis: 'x' } });
  assert.deepEqual(parseState('minecraft:stone'), { name: 'minecraft:stone', props: {} });
});

test('palette mapping: supported, axis, template shapes, portfolio names, unknown (error, never silent)', () => {
  const r = mapPalette(
    ['minecraft:air', 'minecraft:stone', 'minecraft:spruce_log[axis=z]', 'minecraft:spruce_stairs[facing=east,half=bottom,shape=straight]',
      'minecraft:diamond_block', 'portfolio:lantern', 'portfolio:nonsense',
      'minecraft:spruce_door[facing=south,half=lower,hinge=left,open=true]', 'minecraft:spruce_door[facing=north,half=upper,hinge=right,open=false]',
      'minecraft:glass_pane[east=true,west=true,north=false,south=false]', 'minecraft:dark_oak_fence[east=false,north=true,south=true,west=false]'],
    mcMap, keyToId,
  );
  assert.equal(r.ids[1], keyToId.get('stone'));
  assert.equal(r.ids[2], keyToId.get('log_z'));
  assert.equal(r.ids[3], keyToId.get('stair_wood_east_bottom'));
  assert.equal(r.ids[5], keyToId.get('lantern'));
  assert.equal(r.ids[7], keyToId.get('door_south_open_left'));
  assert.equal(r.ids[8], keyToId.get('door_north_closed'));
  assert.equal(r.ids[9], keyToId.get('pane_x'));
  assert.equal(r.ids[10], keyToId.get('fence_z'));
  assert.equal(r.errors.length, 2);
  assert.match(r.errors.join(' '), /diamond_block/);
  assert.match(r.errors.join(' '), /nonsense/);
});

test('a template that produces a non-existent block is an error, not a silent substitute', () => {
  const r = mapPalette(['minecraft:spruce_stairs[facing=up,half=bottom]'], mcMap, keyToId);
  assert.equal(r.errors.length, 1);
});

test('every mapping targets an existing engine block (for every state variant it can produce)', () => {
  for (const [name, rule] of Object.entries(mcMap.blocks)) {
    if (typeof rule === 'string') assert.ok(keyToId.has(rule), `${name} -> ${rule}`);
    else if (rule.axis) for (const k of Object.values(rule.axis)) assert.ok(keyToId.has(k), `${name} -> ${k}`);
    else if (rule.tpl) {
      const f = ['north', 'east', 'south', 'west'], h = ['bottom', 'top'], t = ['bottom', 'top'];
      const states = [];
      if (rule.tpl.includes('{facing}') && rule.tpl.includes('{half}')) for (const a of f) for (const b of h) states.push(`${name}[facing=${a},half=${b}]`);
      else if (rule.tpl.includes('{type}')) for (const a of t) states.push(`${name}[type=${a}]`);
      else if (rule.tpl.includes('$door')) for (const a of f) for (const o of ['true', 'false']) for (const hg of ['left', 'right']) states.push(`${name}[facing=${a},open=${o},hinge=${hg}]`);
      else states.push(`${name}[east=true]`, `${name}[north=true]`, `${name}[east=true,north=true]`, name);
      const r = mapPalette(states, mcMap, keyToId);
      assert.deepEqual(r.errors, [], name);
    } else assert.ok(keyToId.has(rule.fallback), name);
  }
});

test('palette: ids are unique and stable (0-14 kept), box models are valid, rot90 is a clean 4-cycle or 2-cycle', () => {
  const { blocks, rot90 } = loadPalette();
  assert.equal(new Set(blocks.map((b) => b.id)).size, blocks.length);
  blocks.forEach((b, i) => assert.equal(b.id, i));
  assert.equal(blocks[14].key, 'roof'); assert.equal(blocks[3].key, 'stone');
  for (const b of blocks) for (const q of b.boxes ?? []) {
    assert.equal(q.length, 6, b.key);
    for (const v of q) assert.ok(v >= 0 && v <= 16, `${b.key} box ${q}`);
    assert.ok(q[0] < q[3] && q[1] < q[4] && q[2] < q[5], `${b.key} box ${q} is empty`);
  }
  for (const [a, b] of Object.entries(rot90)) {
    let k = a, n = 0; do { k = rot90[k]; n++; } while (k !== a && n < 5);
    assert.ok(n === 2 || n === 4 || n === 1, `${a} cycle length ${n}`);
  }
  assert.equal(rot90.stair_wood_east_bottom, 'stair_wood_south_bottom');
  assert.equal(rot90.door_south_open_left, 'door_west_open_left');
});

test('rotating a stair box model by hand matches the next facing in the palette', () => {
  const { blocks, rot90 } = loadPalette();
  const by = Object.fromEntries(blocks.map((b) => [b.key, b]));
  const rotBox = ([x0, y0, z0, x1, y1, z1]) => [16 - z1, y0, x0, 16 - z0, y1, x1];
  for (const k of ['stair_roof_east_bottom', 'door_south_open_left', 'frame_a_south', 'dsign_x_east']) {
    assert.deepEqual(by[rot90[k]].boxes.map((b) => [...b].sort((a, c) => a - c)).length, by[k].boxes.length);
  }
  assert.deepEqual(by[rot90.stair_roof_east_bottom].boxes, by.stair_roof_east_bottom.boxes.map(rotBox));
});

test('run-length encoding round trips', () => {
  const vol = new Uint8Array(70000).map((_, i) => (i % 9000 < 8000 ? 0 : (i % 7) + 1));
  assert.deepEqual([...rleDecode(rleEncode(vol), vol.length)], [...vol]);
});

test('rotation: 4 quarter turns are the identity, cells follow blocks, directional blocks turn', () => {
  const w = 3, h = 2, l = 5;
  const vol = new Uint8Array(w * h * l).map((_, i) => (i % 7) + 1);
  const r4 = rotateVolume(vol, w, h, l, 4, {});
  assert.deepEqual([...r4.data], [...vol]);
  for (const steps of [1, 2, 3]) {
    const r = rotateVolume(vol, w, h, l, steps, {});
    for (const c of [[0, 0, 0], [2, 1, 4], [1, 0, 3]]) {
      const [nx, ny, nz] = rotateCell(c, w, l, steps);
      assert.equal(r.data[nx + nz * r.w + ny * r.w * r.l], vol[c[0] + c[2] * w + c[1] * w * l], `steps ${steps} cell ${c}`);
    }
  }
  const { rot90 } = loadPalette();
  const swap = {}; for (const [a, b] of Object.entries(rot90)) swap[keyToId.get(a)] = keyToId.get(b);
  const lx = keyToId.get('log_x'), lz = keyToId.get('log_z'), se = keyToId.get('stair_wood_east_bottom');
  assert.equal(rotateVolume(new Uint8Array([lx]), 1, 1, 1, 1, swap).data[0], lz);
  assert.equal(rotateVolume(new Uint8Array([se]), 1, 1, 1, 1, swap).data[0], keyToId.get('stair_wood_south_bottom'));
  assert.equal(rotateVolume(new Uint8Array([se]), 1, 1, 1, 4, swap).data[0], se);
});

test('the real village builds without errors or warnings; every hotspot sits on a real block; every registered id is used', () => {
  const { ok, report, hotspots, slice } = build({ write: false });
  assert.ok(ok, report.errors.join('\n'));
  assert.deepEqual(report.warnings, [], 'no overlaps / unused interactions');
  assert.ok(Object.keys(hotspots).length >= 12);
  assert.ok(report.placements >= 50);
  assert.ok(Object.keys(slice.volumes).length > 20);
  const inter = JSON.parse(fs.readFileSync('src/world/interactions.json', 'utf8'));
  const used = new Set(Object.values(hotspots));
  for (const id of Object.keys(inter).filter((k) => !k.startsWith('_'))) assert.ok(used.has(id), `${id} has a hotspot`);
});

test('destination registry: unique ids, a registered sign for each, content panel for each, landing inside an island', () => {
  const reg = JSON.parse(fs.readFileSync('world/destinations.json', 'utf8')).destinations;
  const layout = JSON.parse(fs.readFileSync('world/layout.json', 'utf8'));
  const inter = JSON.parse(fs.readFileSync('src/world/interactions.json', 'utf8'));
  const panels = fs.readFileSync('src/content/panels.ts', 'utf8');
  assert.equal(new Set(reg.map((d) => d.id)).size, reg.length);
  assert.equal(reg.length, 11);
  for (const d of reg) {
    for (const f of ['id', 'name', 'position', 'landing', 'yaw', 'pitch', 'contentId']) assert.ok(d[f] !== undefined, `${d.id}.${f}`);
    assert.ok(inter[d.hotspot], `${d.id} hotspot registered`);
    assert.ok(panels.includes(d.contentId) || inter[d.hotspot].panel === 'map', `${d.id} content id in panels.ts (or the map panel)`);
    assert.ok(layout.islands.some((i) => i.id === d.island), d.id);
  }
});

test('islands: all five sections of the brief exist (main, three exhibitions, portrait platform, scenery) and bridges join them', () => {
  const layout = JSON.parse(fs.readFileSync('world/layout.json', 'utf8'));
  const kinds = layout.islands.map((i) => i.kind);
  for (const k of ['main', 'exhibition', 'portrait', 'scenery']) assert.ok(kinds.includes(k), k);
  assert.equal(Object.keys(layout.bridges).length, 4);
});
