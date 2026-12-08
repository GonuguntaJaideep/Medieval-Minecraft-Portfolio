import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readSchem, writeSchem } from '../../tools/schem.mjs';
import { readNbt, writeNbt, compound, int, str, bytes, ints, short } from '../../tools/nbt.mjs';
import { mapPalette, parseState, rotateVolume, rotateCell, loadPalette, build } from '../../tools/world-build.mjs';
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

test('palette mapping: supported, axis, fallback (with warning) and unknown (error, never silent)', () => {
  const r = mapPalette(
    ['minecraft:air', 'minecraft:stone', 'minecraft:spruce_log[axis=z]', 'minecraft:spruce_stairs[facing=east]', 'minecraft:diamond_block'],
    mcMap, keyToId,
  );
  assert.equal(r.ids[1], keyToId.get('stone'));
  assert.equal(r.ids[2], keyToId.get('log_z'));
  assert.equal(r.ids[3], keyToId.get('roof'));
  assert.equal(r.warnings.length, 1);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /diamond_block/);
});

test('every mapping targets an existing engine block', () => {
  for (const [name, rule] of Object.entries(mcMap.blocks)) {
    const keys = typeof rule === 'string' ? [rule] : rule.axis ? Object.values(rule.axis) : [rule.fallback];
    for (const k of keys) assert.ok(keyToId.has(k), `${name} -> ${k}`);
  }
});

test('rotation: 4 quarter turns are the identity, cells follow blocks, logs swap axis', () => {
  const w = 3, h = 2, l = 5;
  const vol = new Uint8Array(w * h * l).map((_, i) => (i % 7) + 1);
  const swap = {};
  const r4 = rotateVolume(vol, w, h, l, 4, swap);
  assert.deepEqual([...r4.data], [...vol]);
  for (const steps of [1, 2, 3]) {
    const r = rotateVolume(vol, w, h, l, steps, swap);
    for (const c of [[0, 0, 0], [2, 1, 4], [1, 0, 3]]) {
      const [nx, ny, nz] = rotateCell(c, w, l, steps);
      assert.equal(r.data[nx + nz * r.w + ny * r.w * r.l], vol[c[0] + c[2] * w + c[1] * w * l], `steps ${steps} cell ${c}`);
    }
  }
  const lx = keyToId.get('log_x'), lz = keyToId.get('log_z');
  const swapped = rotateVolume(new Uint8Array([lx]), 1, 1, 1, 1, { [lx]: lz, [lz]: lx });
  assert.equal(swapped.data[0], lz);
});

test('the real world builds without errors and the sign hotspot sits on the sign block', () => {
  const { ok, report, hotspots, slice } = build({ write: false });
  assert.ok(ok, report.errors.join('\n'));
  const cells = Object.keys(hotspots);
  assert.equal(cells.length, 1);
  const [x, y, z] = cells[0].split(',').map(Number);
  const [ox, oy, oz] = slice.origin; const [w, , l] = slice.size;
  const data = Buffer.from(slice.data, 'base64');
  assert.equal(data[(x - ox) + (z - oz) * w + (y - oy) * w * l], keyToId.get('sign'));
  assert.ok(report.warnings.some((s) => /stairs/.test(s)));
});
