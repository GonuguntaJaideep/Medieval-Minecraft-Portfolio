import palette from '../../palette/palette.json';

/** Block ids used directly in code. All other ids come from palette/palette.json. */
export enum Block {
  Air = 0,
  Grass = 1,
  Dirt = 2,
  Stone = 3,
  Road = 16,
}

/** Atlas tile slots (painted by src/rendering/TextureAtlas.ts). Keep in sync with painters. */
export const Tile = {
  grass_top: 0,
  grass_side: 1,
  dirt: 2,
  stone: 3,
  cobble: 4,
  planks: 5,
  dark_planks: 6,
  log_side: 7,
  log_end: 8,
  glass: 9,
  plaster: 10,
  sign: 11,
  door: 12,
  roof: 13,
  leaves: 14, road: 15, stone_brick: 16, hay_side: 17, hay_top: 18, barrel_side: 19, barrel_top: 20, crate: 21,
  wool_red: 22, wool_white: 23, wool_blue: 24, water: 25, flowers: 26, lantern: 27, anvil: 28, map: 29, wheel: 30,
  painting_a: 31, painting_b: 32, arrow_l: 33, arrow_r: 34,
  icon_anvil: 35, icon_scroll: 36, icon_raven: 37, icon_brush: 38, icon_ship: 39, icon_shield: 40, sun: 41, moon: 42,
} as const;
type TileName = keyof typeof Tile;

export interface BlockDef {
  id: number;
  key: string;
  name: string;
  /** Player collides with it and it occludes neighbor faces (unless transparent). */
  solid: boolean;
  /** Rendered with alpha; does not occlude neighbor faces. */
  transparent: boolean;
  /** Tile index per face, in order: -X, +X, -Y (bottom), +Y (top), -Z, +Z. */
  tiles: [number, number, number, number, number, number];
  /** Player/entity physics collide with it. Defaults to `solid`. */
  collidable: boolean;
  /** Non-cube render model (supported by the mesher; unused by the current blocks). */
  model?: 'torch' | 'wire' | 'switch' | 'stand';
  /** Box model in block units [x0,y0,z0,x1,y1,z1] (stairs, slabs, doors, panes, props). Absent = full cube. */
  boxes?: Array<[number, number, number, number, number, number]>;
  /** Fully hides the faces of neighbours (a full, non-transparent cube). */
  opaque: boolean;
  /** Block light emitted (0-15). */
  emit: number;
  /** Height of the collision shape of this block (fences are 1.5 so they cannot be jumped). */
  collideHeight: number;
}

type TileSpec = TileName | { top?: TileName; bottom?: TileName; side: TileName } | TileName[];

function resolveTiles(spec: TileSpec | undefined): BlockDef['tiles'] {
  if (spec === undefined) return [0, 0, 0, 0, 0, 0];
  if (typeof spec === 'string') {
    const t = Tile[spec];
    return [t, t, t, t, t, t];
  }
  if (Array.isArray(spec)) {
    if (spec.length !== 6) throw new Error('palette: tiles array needs 6 entries');
    return spec.map((n) => Tile[n]) as BlockDef['tiles'];
  }
  const side = Tile[spec.side];
  const top = spec.top ? Tile[spec.top] : side;
  const bottom = spec.bottom ? Tile[spec.bottom] : side;
  return [side, side, bottom, top, side, side];
}

/** Indexed by block id (sparse is fine; ids never change once assigned). */
const BLOCKS: BlockDef[] = [];
for (const b of palette.blocks as Array<{
  id: number; key: string; name: string; solid: boolean; transparent: boolean; tiles?: TileSpec;
  boxes?: number[][]; emit?: number; collideHeight?: number;
}>) {
  const boxes = b.boxes?.map((q) => q.map((v) => v / 16) as [number, number, number, number, number, number]);
  BLOCKS[b.id] = {
    id: b.id, key: b.key, name: b.name, solid: b.solid, transparent: b.transparent,
    tiles: resolveTiles(b.tiles), collidable: b.solid,
    boxes, opaque: b.solid && !b.transparent && !boxes, emit: b.emit ?? 0, collideHeight: b.collideHeight ?? 1,
  };
}

export function blockDef(id: number): BlockDef {
  return BLOCKS[id] ?? BLOCKS[Block.Air];
}

/** Opaque blocks fully occlude any face they touch. */
export function isOpaque(id: number): boolean {
  return blockDef(id).opaque;
}

/** Block light emission level (0 = none). */
export function lightEmission(id: number): number {
  return blockDef(id).emit;
}

/** Collision boxes of a block in block units (full cube when it has no box model). */
const COLLIDE_CACHE = new Map<number, ReadonlyArray<readonly [number, number, number, number, number, number]>>();
const FULL: Array<[number, number, number, number, number, number]> = [[0, 0, 0, 1, 1, 1]];
export function collisionBoxes(id: number): ReadonlyArray<readonly [number, number, number, number, number, number]> {
  const d = blockDef(id);
  if (!d.boxes) return FULL;
  if (d.collideHeight === 1) return d.boxes;
  let c = COLLIDE_CACHE.get(id);
  if (!c) {
    // fences: every part is stretched to the full collision height so they cannot be jumped over
    c = d.boxes.map((b) => [b[0], 0, b[2], b[3], d.collideHeight, b[5]] as const);
    COLLIDE_CACHE.set(id, c);
  }
  return c;
}

export function isSolid(id: number): boolean {
  return blockDef(id).solid;
}

/** Physics collision. */
export function isCollidable(id: number): boolean {
  return blockDef(id).collidable;
}
