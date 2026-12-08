import palette from '../../palette/palette.json';

/** Block ids used directly in code. All other ids come from palette/palette.json. */
export enum Block {
  Air = 0,
  Grass = 1,
  Dirt = 2,
  Stone = 3,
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
}>) {
  BLOCKS[b.id] = {
    id: b.id, key: b.key, name: b.name, solid: b.solid, transparent: b.transparent,
    tiles: resolveTiles(b.tiles), collidable: b.solid,
  };
}

export function blockDef(id: number): BlockDef {
  return BLOCKS[id] ?? BLOCKS[Block.Air];
}

/** Opaque blocks fully occlude any face they touch. */
export function isOpaque(id: number): boolean {
  const d = blockDef(id);
  return d.solid && !d.transparent;
}

export function isSolid(id: number): boolean {
  return blockDef(id).solid;
}

/** Physics collision. */
export function isCollidable(id: number): boolean {
  return blockDef(id).collidable;
}
