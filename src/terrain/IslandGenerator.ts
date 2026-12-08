import { Chunk, CHUNK_SIZE } from '../world/Chunk';
import { Block } from '../world/BlockRegistry';
import layout from '../../world/layout.json';
import slice from '../world/generated/slice.json';

/** Anything that can fill a chunk column (run on the main thread and in workers). */
export interface IWorldGenerator {
  generateChunk(cx: number, cz: number): Chunk;
}

/** Y of the grass surface layer. */
export const SURFACE_Y = layout.island.surfaceY;
export const ISLAND_RADIUS = layout.island.radius;
/** Island body: grass, then dirt, then stone tapering to a point. */
const DIRT_LAYERS = 3;
const DEPTH = 14;

/** Feet position the player spawns (and respawns) at, from world/layout.json. */
export const SPAWN_POINT = { x: layout.spawn.x, y: layout.spawn.y + 0.5, z: layout.spawn.z } as const;
export const SPAWN_YAW = layout.spawn.yaw;
/** Falling below this height respawns the player. */
export const VOID_Y = SURFACE_Y - DEPTH - 25;

/** Island outline: radius at angle `a` (deterministic wobble, no noise library). */
function edgeRadius(a: number): number {
  return ISLAND_RADIUS * (1 + 0.09 * Math.sin(3 * a + 0.7) + 0.05 * Math.sin(5 * a + 2.1));
}

/** Baked structure volume (from tools/world-build.mjs): block ids, x + z*W + y*W*L. */
const [OX, OY, OZ] = slice.origin;
const [SW, SH, SL] = slice.size;
let volume: Uint8Array | null = null;
function getVolume(): Uint8Array {
  if (!volume) {
    const bin = atob(slice.data);
    volume = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) volume[i] = bin.charCodeAt(i);
  }
  return volume;
}

/**
 * Deterministic world: one floating island (grass over dirt over tapering
 * stone) plus the pre-converted structures stamped into the chunk arrays.
 * No per-block objects anywhere: structures are plain block ids in the same
 * chunk storage as the terrain.
 */
export class IslandGenerator implements IWorldGenerator {
  generateChunk(cx: number, cz: number): Chunk {
    const chunk = new Chunk(cx, cz);
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;
    const maxR = ISLAND_RADIUS * 1.2;
    for (let lz = 0; lz < CHUNK_SIZE; lz++) {
      const wz = baseZ + lz;
      if (Math.abs(wz) > maxR) continue;
      for (let lx = 0; lx < CHUNK_SIZE; lx++) {
        const wx = baseX + lx;
        const dist = Math.hypot(wx, wz);
        if (dist > maxR) continue;
        const rEdge = edgeRadius(Math.atan2(wz, wx));
        for (let d = 0; d <= DEPTH; d++) {
          const r = rEdge * Math.pow(1 - d / (DEPTH + 1), 0.65);
          if (dist > r) break;
          const y = SURFACE_Y - d;
          const id = d === 0 ? Block.Grass : d <= DIRT_LAYERS ? Block.Dirt : Block.Stone;
          chunk.blocks[Chunk.index(lx, y, lz)] = id;
        }
      }
    }
    this.stamp(chunk);
    return chunk;
  }

  /** Copy baked structure blocks that fall inside this chunk (air never overwrites). */
  private stamp(chunk: Chunk): void {
    const vol = getVolume();
    const baseX = chunk.cx * CHUNK_SIZE;
    const baseZ = chunk.cz * CHUNK_SIZE;
    for (let y = 0; y < SH; y++) {
      for (let z = 0; z < SL; z++) {
        const lz = OZ + z - baseZ;
        if (lz < 0 || lz >= CHUNK_SIZE) continue;
        for (let x = 0; x < SW; x++) {
          const lx = OX + x - baseX;
          if (lx < 0 || lx >= CHUNK_SIZE) continue;
          const id = vol[x + z * SW + y * SW * SL];
          if (id) chunk.blocks[Chunk.index(lx, OY + y, lz)] = id;
        }
      }
    }
  }
}
