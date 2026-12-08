// Offline world builder: structures/*.schem  ->  src/world/generated/{slice.json,hotspots.json,report.json}
// slice.json = unique rotated volumes (run-length encoded block ids) + where each one is placed.
//  1. read + validate each .schem (v2/v3)         (schem-convert)
//  2. map Minecraft block states -> engine ids    (fails loudly on unknown blocks; reports fallbacks)
//  3. rotate + place per world/layout.json, transform hotspots to world cells
//  4. write compact data (base64 id volume) for the runtime generator
// Usage: node tools/world-build.mjs [--check]   (--check: fail if committed output is stale)
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { readSchem } from './schem.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

export function loadPalette() {
  const pal = rd('palette/palette.json');
  const keyToId = new Map(pal.blocks.map((b) => [b.key, b.id]));
  return { keyToId, rot90: pal.rot90, maxId: Math.max(...pal.blocks.map((b) => b.id)), blocks: pal.blocks };
}

/** 'minecraft:spruce_log[axis=x]' -> { name, props } */
export function parseState(s) {
  const m = /^([a-z0-9_:]+)(?:\[(.*)\])?$/.exec(s);
  if (!m) throw new Error(`cannot parse block state "${s}"`);
  const props = {};
  if (m[2]) for (const kv of m[2].split(',')) { const [k, v] = kv.split('='); props[k] = v; }
  return { name: m[1], props };
}

/**
 * Convert one structure's palette to engine ids.
 * Returns { ids: number[] (schem palette index -> engine id), warnings: string[], errors: string[] }.
 */
export function mapPalette(schemPalette, mcMap, keyToId) {
  const ids = [], warnings = [], errors = [];
  for (const state of schemPalette) {
    const { name, props } = parseState(state);
    // Our own names: "portfolio:<engine key>" maps straight to that engine block (props ignored).
    if (name.startsWith('portfolio:')) {
      const k = name.slice('portfolio:'.length);
      if (!keyToId.has(k)) { errors.push(`unknown engine block "${name}"`); ids.push(0); continue; }
      ids.push(keyToId.get(k));
      continue;
    }
    const rule = mcMap.blocks[name];
    if (rule === undefined) { errors.push(`unknown block "${name}" (state ${state})`); ids.push(0); continue; }
    let key;
    if (typeof rule === 'string') key = rule;
    else if (rule.axis) {
      key = rule.axis[props.axis ?? 'y'];
      if (!key) errors.push(`block "${name}" has unsupported axis "${props.axis}"`);
    } else if (rule.tpl) {
      // Derived properties for templates: the Minecraft block states are reduced to our shape variants.
      const t = (v) => v === 'true';
      const d = {
        ...props,
        $door: t(props.open) ? `open_${props.hinge ?? 'left'}` : 'closed',
        $pane: (t(props.east) || t(props.west)) && !(t(props.north) || t(props.south)) ? 'x' : 'z',
        $fence: (t(props.east) || t(props.west) ? 'x' : '') + (t(props.north) || t(props.south) ? 'z' : '') || 'post',
      };
      key = rule.tpl.replace(/\{([^}]+)\}/g, (_m, k) => d[k] ?? `?${k}`);
    } else {
      key = rule.fallback;
      warnings.push(`${name}: ${rule.warn}`);
    }
    if (!keyToId.has(key)) { errors.push(`mapping for "${state}" points to unknown engine block "${key}"`); ids.push(0); continue; }
    ids.push(keyToId.get(key));
  }
  return { ids, warnings, errors };
}

/** Run-length encode block ids as (id, LEB128 run length) pairs. */
export function rleEncode(vol) {
  const out = [];
  for (let i = 0; i < vol.length;) {
    let j = i; while (j < vol.length && vol[j] === vol[i]) j++;
    out.push(vol[i]);
    for (let n = j - i; ; ) { const byte = n & 0x7f; n >>>= 7; if (n) out.push(byte | 0x80); else { out.push(byte); break; } }
    i = j;
  }
  return Buffer.from(out).toString('base64');
}
export function rleDecode(b64, length) {
  const buf = Buffer.from(b64, 'base64'); const vol = new Uint8Array(length);
  for (let i = 0, o = 0; i < buf.length;) {
    const id = buf[i++]; let n = 0, shift = 0, byte;
    do { byte = buf[i++]; n |= (byte & 0x7f) << shift; shift += 7; } while (byte & 0x80);
    vol.fill(id, o, o + n); o += n;
  }
  return vol;
}

/** Rotate a W x H x L id volume clockwise (seen from above, +Z = south) in 90 degree steps. */
export function rotateVolume(vol, w, h, l, steps, rotMap) {
  let cur = { data: vol, w, h, l };
  for (let s = 0; s < steps; s++) {
    const { data, w: cw, l: cl } = cur;
    const nw = cl, nl = cw;
    const out = new Uint8Array(nw * h * nl);
    for (let y = 0; y < h; y++) for (let z = 0; z < cl; z++) for (let x = 0; x < cw; x++) {
      let id = data[x + z * cw + y * cw * cl];
      if (rotMap[id] !== undefined) id = rotMap[id];
      const nx = cl - 1 - z, nz = x;
      out[nx + nz * nw + y * nw * nl] = id;
    }
    cur = { data: out, w: nw, h, l: nl };
  }
  return cur;
}

export function rotateCell([x, y, z], w, l, steps) {
  let cw = w, cl = l;
  for (let s = 0; s < steps; s++) { [x, z] = [cl - 1 - z, x]; [cw, cl] = [cl, cw]; }
  return [x, y, z];
}

export function build({ write = true } = {}) {
  const t0 = performance.now();
  const { keyToId, rot90, maxId, blocks } = loadPalette();
  const mcMap = rd('palette/mc-map.json');
  const layout = rd('world/layout.json');
  const interactions = rd('src/world/interactions.json');
  const rotMap = {};
  for (const [a, b] of Object.entries(rot90)) {
    if (!keyToId.has(a) || !keyToId.has(b)) throw new Error(`rot90 entry ${a} -> ${b} names an unknown block`);
    rotMap[keyToId.get(a)] = keyToId.get(b);
  }

  const errors = [], warnings = [], structuresReport = [];
  const volumes = {};            // 'name@rot' -> { size, rle }
  const placements = [];         // { vol, at }
  const hotspots = {};
  const occupied = new Map();    // cell -> structure, to report overlaps
  const schemCache = new Map();
  let convertMs = 0;
  let totalBlocks = 0;
  const usageByStructure = {};

  for (const pl of layout.placements) {
    const steps = (((pl.rotate ?? 0) / 90) % 4 + 4) % 4;
    if ((pl.rotate ?? 0) % 90 !== 0) errors.push(`${pl.structure}: rotate must be a multiple of 90`);
    const meta = rd(`structures/${pl.structure}.meta.json`);
    let c = schemCache.get(pl.structure);
    if (!c) {
      const tc = performance.now();
      const schem = readSchem(fs.readFileSync(path.join(ROOT, 'structures', `${pl.structure}.schem`)));
      const { ids, warnings: w, errors: e } = mapPalette(schem.palette, mcMap, keyToId);
      for (const x of new Set(w)) warnings.push(`${pl.structure}: ${x}`);
      for (const x of e) errors.push(`${pl.structure}: ${x}`);
      if (schem.blockEntityCount) warnings.push(`${pl.structure}: ${schem.blockEntityCount} block entities ignored`);
      if (schem.entityCount) warnings.push(`${pl.structure}: ${schem.entityCount} entities ignored`);
      const vol = new Uint8Array(schem.cells.length);
      let n = 0;
      for (let i = 0; i < vol.length; i++) { vol[i] = ids[schem.cells[i]]; if (vol[i]) n++; }
      convertMs += performance.now() - tc;
      c = { schem, vol, n };
      schemCache.set(pl.structure, c);
      structuresReport.push({ id: pl.structure, schemVersion: schem.version, size: [schem.width, schem.height, schem.length], paletteEntries: schem.palette.length, nonAirBlocks: n });
      usageByStructure[pl.structure] = n;
    }
    const { schem, vol } = c;
    const vkey = `${pl.structure}@${steps * 90}`;
    const rot = rotateVolume(vol, schem.width, schem.height, schem.length, steps, rotMap);
    if (!volumes[vkey]) volumes[vkey] = { size: [rot.w, rot.h, rot.l], rle: rleEncode(rot.data) };
    placements.push({ vol: vkey, at: pl.at, id: pl.structure });
    totalBlocks += c.n;
    if (pl.at[1] < 0 || pl.at[1] + rot.h > 127) errors.push(`${pl.structure} at ${pl.at}: leaves the world height range y 0-127`);
    for (let y = 0; y < rot.h; y++) for (let z = 0; z < rot.l; z++) for (let x = 0; x < rot.w; x++) {
      const id = rot.data[x + z * rot.w + y * rot.w * rot.l];
      if (!id) continue;
      const k = `${pl.at[0] + x},${pl.at[1] + y},${pl.at[2] + z}`;
      if (occupied.has(k) && occupied.get(k) !== pl.structure && !pl.allowOverlap) warnings.push(`overlap at ${k}: ${occupied.get(k)} / ${pl.structure}`);
      occupied.set(k, pl.structure);
    }

    for (const hs of meta.hotspots ?? []) {
      const regId = pl.hotspotPrefix ? hs.id.replace('@', pl.hotspotPrefix) : hs.id;
      if (!interactions[regId]) errors.push(`${pl.structure}: hotspot id "${regId}" is not registered in src/world/interactions.json`);
      for (const cell of hs.cells) {
        const [rx, ry, rz] = rotateCell(cell, schem.width, schem.length, steps);
        const wc = [pl.at[0] + rx, pl.at[1] + ry, pl.at[2] + rz];
        const k = wc.join(',');
        if (hotspots[k] && hotspots[k] !== regId) errors.push(`hotspot cell ${k} used by two ids`);
        hotspots[k] = regId;
        if (rot.data[rx + rz * rot.w + ry * rot.w * rot.l] === 0) errors.push(`${pl.structure}: hotspot "${regId}" at local ${cell} is an air cell`);
      }
    }
  }
  for (const id of Object.keys(interactions)) {
    if (id.startsWith('_')) continue;
    if (!Object.values(hotspots).includes(id)) warnings.push(`registered interaction "${id}" has no hotspot cell in the world`);
  }
  if (maxId > 255) errors.push('more than 255 block ids');
  void blocks;

  const slice = { volumes, placements: placements.map(({ vol, at }) => ({ vol, at })) };
  const report = {
    note: 'timings are from the machine that ran the build; they are not browser or old-hardware numbers',
    node: process.version,
    conversionMs: Number(convertMs.toFixed(2)),
    totalBuildMs: Number((performance.now() - t0).toFixed(2)),
    uniqueStructures: structuresReport.length,
    placements: placements.length,
    uniqueVolumes: Object.keys(volumes).length,
    placedBlocks: totalBlocks,
    hotspotCells: Object.keys(hotspots).length,
    structures: structuresReport,
    warnings, errors,
  };
  if (errors.length) {
    console.error('world-build FAILED:\n' + errors.map((e) => '  - ' + e).join('\n'));
    if (write) process.exitCode = 1;
    return { slice, hotspots, report, ok: false };
  }
  if (write) {
    const dir = path.join(ROOT, 'src/world/generated');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'slice.json'), JSON.stringify(slice));
    fs.writeFileSync(path.join(dir, 'hotspots.json'), JSON.stringify(hotspots, null, 1));
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2));
    console.log(`world-build ok: ${placements.length} placements of ${structuresReport.length} structures, ${totalBlocks} blocks, conversion ${report.conversionMs} ms, ${warnings.length} warning(s)`);
    for (const w of warnings.slice(0, 20)) console.log('  warn: ' + w);
  }
  return { slice, hotspots, report, ok: true };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = build({ write: !process.argv.includes('--check') });
  if (process.argv.includes('--check') && r.ok) {
    const cur = fs.readFileSync(path.join(ROOT, 'src/world/generated/slice.json'), 'utf8');
    if (cur !== JSON.stringify(r.slice)) { console.error('generated/slice.json is stale: run npm run world'); process.exitCode = 1; }
    else console.log('generated world data is up to date');
  }
}
