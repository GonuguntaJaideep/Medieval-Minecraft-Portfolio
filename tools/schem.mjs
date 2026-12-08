// Sponge .schem reader (v2 and v3) and writer (v2, v3). Pure Node, no dependencies.
import zlib from 'node:zlib';
import { readNbt, writeNbt, short, int, bytes, ints, compound } from './nbt.mjs';

function readVarints(data, count) {
  const out = new Uint16Array(count);
  let p = 0;
  for (let i = 0; i < count; i++) {
    let v = 0, shift = 0, b;
    do {
      if (p >= data.length) throw new Error('schem: block data ends early');
      b = data[p++];
      v |= (b & 0x7f) << shift;
      shift += 7;
    } while (b & 0x80);
    out[i] = v;
  }
  if (p !== data.length) throw new Error(`schem: ${data.length - p} unused trailing bytes in block data`);
  return out;
}

function writeVarints(values) {
  const out = [];
  for (let v of values) {
    while (v > 0x7f) { out.push((v & 0x7f) | 0x80); v >>>= 7; }
    out.push(v);
  }
  return Uint8Array.from(out);
}

/**
 * Read a gzip'd .schem. Returns { version, width, height, length, offset, palette: string[] (index = id),
 * cells: Uint16Array (x + z*W + y*W*L), blockEntityCount, entityCount }.
 */
export function readSchem(file) {
  const { value } = readNbt(zlib.gunzipSync(file));
  const version = value.Schematic ? value.Schematic.Version : value.Version;
  let root, palObj, dataArr;
  if (version === 3) {
    root = value.Schematic;
    const blocks = root.Blocks;
    if (!blocks) throw new Error('schem v3: missing Blocks');
    palObj = blocks.Palette; dataArr = blocks.Data;
  } else if (version === 2) {
    root = value; palObj = root.Palette; dataArr = root.BlockData;
  } else {
    throw new Error(`schem: unsupported version ${version} (only Sponge v2 and v3 are read)`);
  }
  if (!palObj || !dataArr) throw new Error('schem: missing palette or block data');
  const width = root.Width, height = root.Height, length = root.Length;
  const palette = [];
  for (const [state, id] of Object.entries(palObj)) palette[id] = state;
  for (let i = 0; i < palette.length; i++) if (palette[i] === undefined) throw new Error(`schem: palette has a gap at ${i}`);
  const cells = readVarints(dataArr, width * height * length);
  return {
    version, width, height, length,
    offset: root.Offset ? Array.from(root.Offset) : [0, 0, 0],
    palette, cells,
    blockEntityCount: (version === 3 ? root.Blocks.BlockEntities : root.BlockEntities)?.length ?? 0,
    entityCount: root.Entities?.length ?? 0,
  };
}

/** Write a gzip'd .schem. `s` = { width, height, length, palette: string[], cells }. */
export function writeSchem(s, version = 2) {
  const pal = {};
  s.palette.forEach((state, i) => { pal[state] = int(i); });
  const data = bytes(writeVarints(s.cells));
  let nbt;
  if (version === 3) {
    // v3 files wrap the root in a nameless root containing "Schematic"
    nbt = writeNbt('', compound({ Schematic: compound({
      Version: int(3), DataVersion: int(3700),
      Width: short(s.width), Height: short(s.height), Length: short(s.length),
      Offset: ints([0, 0, 0]),
      Blocks: compound({ Palette: compound(pal), Data: data }),
    }) }));
  } else {
    nbt = writeNbt('Schematic', compound({
      Version: int(2), DataVersion: int(3700),
      Width: short(s.width), Height: short(s.height), Length: short(s.length),
      Offset: ints([0, 0, 0]),
      PaletteMax: int(s.palette.length), Palette: compound(pal), BlockData: data,
    }));
  }
  return zlib.gzipSync(nbt);
}

