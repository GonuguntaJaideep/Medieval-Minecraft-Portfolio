import { Chunk, CHUNK_SIZE } from '../world/Chunk';
import { Block } from '../world/BlockRegistry';
import layout from '../../world/layout.json';
import slice from '../world/generated/slice.json';
import { edgeRadius, type IslandDef } from '../../world/islandShape.mjs';

/** Anything that can fill a chunk column (run on the main thread and in workers). */
export interface IWorldGenerator {
  generateChunk(cx: number, cz: number): Chunk;
}

export const ISLANDS = layout.islands as IslandDef[];
const MAIN = ISLANDS[0];
/** Y of the grass surface layer of the main island. */
export const SURFACE_Y = MAIN.surfaceY;
const DIRT_LAYERS = 3;
const ROAD = Block.Road;

/** Feet position the player spawns (and respawns) at, from world/layout.json. */
export const SPAWN_POINT = { x: layout.spawn.x, y: layout.spawn.y + 0.5, z: layout.spawn.z } as const;
export const SPAWN_YAW = layout.spawn.yaw;
/** Falling below this height respawns the player. */
export const VOID_Y = Math.min(...ISLANDS.map((i) => i.surfaceY - i.depth)) - 25;

/** Road / plaza rectangles painted over the grass: [x0, z0, x1, z1] inclusive, with the island they belong to. */
const PATHS = (layout.paths as Array<{ island: string; rects: number[][] }>);

/** Baked structure volumes (from tools/world-build.mjs): run-length encoded block ids, x + z*W + y*W*L. */
interface Decoded { w: number; h: number; l: number; data: Uint8Array }
const decoded = new Map<string, Decoded>();
function getVolume(key: string): Decoded {
  let d = decoded.get(key);
  if (!d) {
    const v = (slice.volumes as Record<string, { size: number[]; rle: string }>)[key];
    const [w, h, l] = v.size;
    const bin = atob(v.rle);
    const data = new Uint8Array(w * h * l);
    for (let i = 0, o = 0; i < bin.length;) {
      const id = bin.charCodeAt(i++);
      let n = 0, shift = 0, byte;
      do { byte = bin.charCodeAt(i++); n |= (byte & 0x7f) << shift; shift += 7; } while (byte & 0x80);
      data.fill(id, o, o + n);
      o += n;
    }
    d = { w, h, l, data };
    decoded.set(key, d);
  }
  return d;
}

/**
 * Deterministic world: floating islands (grass over dirt over tapering stone, shapes from world/layout.json),
 * stone roads painted on top, and the pre-converted structures stamped into the chunk arrays.
 * No per-block objects anywhere: structures are plain block ids in the same chunk storage as the terrain.
 */
export class IslandGenerator implements IWorldGenerator {
  generateChunk(cx: number, cz: number): Chunk {
    const chunk = new Chunk(cx, cz);
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;
    for (const isl of ISLANDS) {
      const maxR = isl.radius * 1.2;
      const [icx, icz] = isl.center;
      if (baseX + CHUNK_SIZE - 1 < icx - maxR || baseX > icx + maxR || baseZ + CHUNK_SIZE - 1 < icz - maxR || baseZ > icz + maxR) continue;
      for (let lz = 0; lz < CHUNK_SIZE; lz++) {
        const dz = baseZ + lz - icz;
        if (Math.abs(dz) > maxR) continue;
        for (let lx = 0; lx < CHUNK_SIZE; lx++) {
          const dx = baseX + lx - icx;
          const dist = Math.hypot(dx, dz);
          if (dist > maxR) continue;
          const rEdge = edgeRadius(isl, Math.atan2(dz, dx));
          for (let d = 0; d <= isl.depth; d++) {
            const r = rEdge * Math.pow(1 - d / (isl.depth + 1), 0.65);
            if (dist > r) break;
            const id = d === 0 ? Block.Grass : d <= DIRT_LAYERS ? Block.Dirt : Block.Stone;
            chunk.blocks[Chunk.index(lx, isl.surfaceY - d, lz)] = id;
          }
        }
      }
    }
    this.paintPaths(chunk);
    this.stamp(chunk);
    return chunk;
  }

  /** Replace grass with road blocks inside the layout's path rectangles. */
  private paintPaths(chunk: Chunk): void {
    const baseX = chunk.cx * CHUNK_SIZE;
    const baseZ = chunk.cz * CHUNK_SIZE;
    for (const group of PATHS) {
      const isl = ISLANDS.find((i) => i.id === group.island)!;
      for (const [x0, z0, x1, z1] of group.rects) {
        for (let wz = Math.max(z0, baseZ); wz <= Math.min(z1, baseZ + CHUNK_SIZE - 1); wz++) {
          for (let wx = Math.max(x0, baseX); wx <= Math.min(x1, baseX + CHUNK_SIZE - 1); wx++) {
            const i = Chunk.index(wx - baseX, isl.surfaceY, wz - baseZ);
            if (chunk.blocks[i] === Block.Grass) chunk.blocks[i] = ROAD;
          }
        }
      }
    }
  }

  /** Copy baked structure blocks that fall inside this chunk (air never overwrites). */
  private stamp(chunk: Chunk): void {
    const baseX = chunk.cx * CHUNK_SIZE;
    const baseZ = chunk.cz * CHUNK_SIZE;
    for (const pl of slice.placements as Array<{ vol: string; at: number[] }>) {
      const v = getVolume(pl.vol);
      const [ox, oy, oz] = pl.at;
      if (ox + v.w <= baseX || ox >= baseX + CHUNK_SIZE || oz + v.l <= baseZ || oz >= baseZ + CHUNK_SIZE) continue;
      for (let y = 0; y < v.h; y++) {
        for (let z = 0; z < v.l; z++) {
          const lz = oz + z - baseZ;
          if (lz < 0 || lz >= CHUNK_SIZE) continue;
          for (let x = 0; x < v.w; x++) {
            const lx = ox + x - baseX;
            if (lx < 0 || lx >= CHUNK_SIZE) continue;
            const id = v.data[x + z * v.w + y * v.w * v.l];
            if (id) chunk.blocks[Chunk.index(lx, oy + y, lz)] = id;
          }
        }
      }
    }
  }
}
