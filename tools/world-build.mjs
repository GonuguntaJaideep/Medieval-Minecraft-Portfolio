// Offline world builder: structures/*.schem  ->  src/world/generated/{slice.json,hotspots.json,report.json}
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
  return { keyToId, axisPairs: pal.axisPairs, maxId: Math.max(...pal.blocks.map((b) => b.id)) };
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
    const rule = mcMap.blocks[name];
    if (rule === undefined) { errors.push(`unknown block "${name}" (state ${state})`); ids.push(0); continue; }
    let key;
    if (typeof rule === 'string') key = rule;
    else if (rule.axis) {
      key = rule.axis[props.axis ?? 'y'];
      if (!key) errors.push(`block "${name}" has unsupported axis "${props.axis}"`);
    } else {
      key = rule.fallback;
      warnings.push(`${name}: ${rule.warn}`);
    }
    if (!keyToId.has(key)) { errors.push(`mapping for "${name}" points to unknown engine block "${key}"`); ids.push(0); continue; }
    ids.push(keyToId.get(key));
  }
  return { ids, warnings, errors };
}

/** Rotate a W x H x L id volume clockwise (seen from above, +Z = south) in 90 degree steps. */
export function rotateVolume(vol, w, h, l, steps, axisSwap) {
  let cur = { data: vol, w, h, l };
  for (let s = 0; s < steps; s++) {
    const { data, w: cw, l: cl } = cur;
    const nw = cl, nl = cw;
    const out = new Uint8Array(nw * h * nl);
    for (let y = 0; y < h; y++) for (let z = 0; z < cl; z++) for (let x = 0; x < cw; x++) {
      let id = data[x + z * cw + y * cw * cl];
      if (axisSwap[id] !== undefined) id = axisSwap[id];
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
  const { keyToId, axisPairs, maxId } = loadPalette();
  const mcMap = rd('palette/mc-map.json');
  const layout = rd('world/layout.json');
  const interactions = rd('src/world/interactions.json');
  const axisSwap = {};
  for (const [a, b] of Object.entries(axisPairs)) axisSwap[keyToId.get(a)] = keyToId.get(b);

  const errors = [], warnings = [], structuresReport = [];
  const placed = [];
  const hotspots = {};
  let convertMs = 0;

  for (const pl of layout.placements) {
    const sPath = path.join(ROOT, 'structures', `${pl.structure}.schem`);
    const meta = rd(`structures/${pl.structure}.meta.json`);
    const tc = performance.now();
    const schem = readSchem(fs.readFileSync(sPath));
    const { ids, warnings: w, errors: e } = mapPalette(schem.palette, mcMap, keyToId);
    for (const x of new Set(w)) warnings.push(`${pl.structure}: ${x}`);
    for (const x of e) errors.push(`${pl.structure}: ${x}`);
    if (schem.blockEntityCount) warnings.push(`${pl.structure}: ${schem.blockEntityCount} block entities ignored`);
    if (schem.entityCount) warnings.push(`${pl.structure}: ${schem.entityCount} entities ignored`);
    const vol = new Uint8Array(schem.cells.length);
    const usage = {};
    for (let i = 0; i < vol.length; i++) { vol[i] = ids[schem.cells[i]]; if (vol[i]) usage[vol[i]] = (usage[vol[i]] ?? 0) + 1; }
    convertMs += performance.now() - tc;

    const steps = (((pl.rotate ?? 0) / 90) % 4 + 4) % 4;
    if ((pl.rotate ?? 0) % 90 !== 0) errors.push(`${pl.structure}: rotate must be a multiple of 90`);
    const rot = rotateVolume(vol, schem.width, schem.height, schem.length, steps, axisSwap);
    placed.push({ at: pl.at, ...rot });

    for (const hs of meta.hotspots ?? []) {
      if (!interactions[hs.id]) errors.push(`${pl.structure}: hotspot id "${hs.id}" is not registered in src/world/interactions.json`);
      for (const c of hs.cells) {
        const [rx, ry, rz] = rotateCell(c, schem.width, schem.length, steps);
        const wc = [pl.at[0] + rx, pl.at[1] + ry, pl.at[2] + rz];
        const k = wc.join(',');
        if (hotspots[k] && hotspots[k] !== hs.id) errors.push(`hotspot cell ${k} used by two ids`);
        hotspots[k] = hs.id;
        const cellId = rot.data[rx + rz * rot.w + ry * rot.w * rot.l];
        if (cellId === 0) errors.push(`${pl.structure}: hotspot "${hs.id}" at local ${c} is an air cell`);
      }
    }
    structuresReport.push({
      id: pl.structure, schemVersion: schem.version, size: [schem.width, schem.height, schem.length],
      paletteEntries: schem.palette.length, nonAirBlocks: vol.reduce((n, v) => n + (v ? 1 : 0), 0),
      rotate: pl.rotate ?? 0, at: pl.at,
    });
  }

  // Combined bounding box
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of placed) {
    const lo = p.at, hi = [p.at[0] + p.w - 1, p.at[1] + p.h - 1, p.at[2] + p.l - 1];
    for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], lo[i]); max[i] = Math.max(max[i], hi[i]); }
  }
  if (min[1] < 0 || max[1] > 127) errors.push(`structures leave the world height range y 0-127 (${min[1]}..${max[1]})`);
  const size = [max[0] - min[0] + 1, max[1] - min[1] + 1, max[2] - min[2] + 1];
  const vol = new Uint8Array(size[0] * size[1] * size[2]);
  for (const p of placed) {
    for (let y = 0; y < p.h; y++) for (let z = 0; z < p.l; z++) for (let x = 0; x < p.w; x++) {
      const id = p.data[x + z * p.w + y * p.w * p.l];
      if (!id) continue; // air never overwrites
      const wx = p.at[0] + x - min[0], wy = p.at[1] + y - min[1], wz = p.at[2] + z - min[2];
      const i = wx + wz * size[0] + wy * size[0] * size[2];
      if (vol[i] && vol[i] !== id) warnings.push(`overlap at ${wx + min[0]},${wy + min[1]},${wz + min[2]}`);
      vol[i] = id;
    }
  }
  if (maxId > 255) errors.push('more than 255 block ids');

  const slice = { origin: min, size, data: Buffer.from(vol).toString('base64') };
  const report = {
    note: 'timings are from the machine that ran the build; they are not browser or old-hardware numbers',
    node: process.version,
    conversionMs: Number(convertMs.toFixed(2)),
    totalBuildMs: Number((performance.now() - t0).toFixed(2)),
    structures: structuresReport,
    volume: { origin: min, size, cells: vol.length, nonAir: vol.reduce((n, v) => n + (v ? 1 : 0), 0) },
    hotspotCells: Object.keys(hotspots).length,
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
    console.log(`world-build ok: ${report.volume.nonAir} blocks, conversion ${report.conversionMs} ms, ${warnings.length} warning(s)`);
    for (const w of warnings) console.log('  warn: ' + w);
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
