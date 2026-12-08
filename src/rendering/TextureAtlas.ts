import * as THREE from 'three';
import { Tile } from '../world/BlockRegistry';

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 2;
export const TILE_PX = 16;

/** Deterministic RNG so the generated textures look the same every run. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type RGBA = [number, number, number, number];

/** Per-pixel painter: returns RGBA for pixel (x, y) inside a 16×16 tile. */
type TilePainter = (x: number, y: number, rng: () => number) => RGBA;

/** Base color with subtle per-pixel brightness noise — the classic voxel look. */
function noisy(r: number, g: number, b: number, variance = 18): TilePainter {
  return (_x, _y, rng) => {
    const n = (rng() - 0.5) * 2 * variance;
    return [r + n, g + n, b + n, 255];
  };
}

const PAINTERS: Record<number, TilePainter> = {
  [Tile.grass_top]: noisy(106, 170, 64),
  [Tile.grass_side]: (x, y, rng) => {
    // Dirt with a ragged grass strip across the top few pixels.
    const grassDepth = 3 + Math.floor(rng() * 2.5);
    return y < grassDepth ? noisy(106, 170, 64)(x, y, rng) : noisy(134, 96, 67)(x, y, rng);
  },
  [Tile.dirt]: noisy(134, 96, 67),
  // Lighter than upstream's flat 127 gray (stone is now the island's whole
  // underside and sides) with sparse dark flecks for a pixel-stone grain.
  [Tile.stone]: (x, y, rng) => {
    const [r, g, b, a] = noisy(158, 158, 158, 14)(x, y, rng);
    const fleck = rng() < 0.12 ? -38 : 0;
    return [r + fleck, g + fleck, b + fleck, a];
  },
  // ---- Village tiles (all painted in code; original 16x16 art, no Mojang assets) ----
  // Cobble: irregular stones separated by dark mortar lines.
  [Tile.cobble]: (x, y, rng) => {
    const row = Math.floor(y / 4);
    const off = row % 2 === 0 ? 0 : 4;
    const mortar = y % 4 === 3 || (x + off) % 8 === 7;
    const [r, g, b, a] = noisy(128, 126, 122, 16)(x, y, rng);
    return mortar ? [74, 72, 70, 255] : [r, g, b, a];
  },
  // Planks: horizontal boards with a dark seam and the odd nail.
  [Tile.planks]: (x, y, rng) => {
    const seam = y % 4 === 3;
    const [r, g, b, a] = noisy(150, 108, 62, 10)(x, y, rng);
    const grain = rng() < 0.08 ? -18 : 0;
    return seam ? [96, 66, 36, 255] : [r + grain, g + grain, b + grain, a];
  },
  [Tile.dark_planks]: (x, y, rng) => {
    const seam = y % 4 === 3;
    const [r, g, b, a] = noisy(92, 64, 40, 9)(x, y, rng);
    return seam ? [56, 38, 24, 255] : [r, g, b, a];
  },
  // Log bark: vertical-ish streaks, darker ridges.
  [Tile.log_side]: (x, y, rng) => {
    const ridge = (x * 7 + (y >> 2)) % 5 === 0 ? -22 : 0;
    const [r, g, b, a] = noisy(86, 62, 38, 12)(x, y, rng);
    return [r + ridge, g + ridge, b + ridge, a];
  },
  // Log end: concentric rings.
  [Tile.log_end]: (x, y, rng) => {
    const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
    const ring = Math.floor(d) % 2 === 0 ? 0 : -16;
    const bark = d > 6.4;
    const [r, g, b, a] = bark ? noisy(86, 62, 38, 10)(x, y, rng) : noisy(170, 132, 80, 8)(x, y, rng);
    return [r + ring, g + ring, b + ring, a];
  },
  // Glass: pale blue pane with a frame and a diagonal glint; see-through inside.
  [Tile.glass]: (x, y) => {
    const frame = x === 0 || y === 0 || x === 15 || y === 15;
    const glint = (x + y === 6 || x + y === 7) && x > 2 && y > 2;
    if (frame) return [196, 222, 230, 255];
    if (glint) return [235, 246, 250, 210];
    return [170, 210, 225, 70];
  },
  // Plaster: warm off-white with faint blotches.
  [Tile.plaster]: noisy(226, 218, 200, 7),
  // Sign: planks with a dark border and three lines of "text" blobs.
  [Tile.sign]: (x, y, rng) => {
    const border = x === 0 || y === 0 || x === 15 || y === 15;
    if (border) return [70, 46, 26, 255];
    const line = (y === 4 || y === 7 || y === 10) && x > 2 && x < 13 && (x + y) % 5 !== 0;
    if (line) return [48, 30, 18, 255];
    return noisy(204, 164, 104, 8)(x, y, rng);
  },
  // Door: dark boards, iron-ish bands, a handle.
  [Tile.door]: (x, y, rng) => {
    const band = y === 3 || y === 12;
    const plank = x % 5 === 4;
    const handle = x >= 11 && x <= 12 && y >= 7 && y <= 8;
    if (handle) return [214, 190, 90, 255];
    if (band) return [58, 56, 56, 255];
    if (plank) return [58, 38, 22, 255];
    return noisy(110, 74, 42, 8)(x, y, rng);
  },
  // Roof: overlapping rows of red-brown tiles.
  [Tile.roof]: (x, y, rng) => {
    const row = Math.floor(y / 4);
    const off = row % 2 === 0 ? 0 : 4;
    const gap = y % 4 === 3 || (x + off) % 8 === 7;
    const [r, g, b, a] = noisy(158, 74, 56, 12)(x, y, rng);
    return gap ? [96, 42, 32, 255] : [r, g, b, a];
  },
};

/**
 * Paints every tile into one canvas and returns it as a Three.js texture with
 * nearest-neighbor filtering for the crisp pixel-art look.
 */
const avgColorCache = new Map<number, [number, number, number]>();

/** Average RGB (0..1) of a tile — used to tint block-break particles. */
export function tileAverageColor(atlas: THREE.CanvasTexture, tile: number): [number, number, number] {
  let cached = avgColorCache.get(tile);
  if (cached) return cached;
  const src = atlas.image as HTMLCanvasElement;
  const ctx = src.getContext('2d')!;
  const data = ctx.getImageData(
    (tile % ATLAS_COLS) * TILE_PX, Math.floor(tile / ATLAS_COLS) * TILE_PX, TILE_PX, TILE_PX,
  ).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 32) continue;
    r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
  }
  n = Math.max(1, n);
  cached = [r / n / 255, g / n / 255, b / n / 255];
  avgColorCache.set(tile, cached);
  return cached;
}

/** Extract one tile from the atlas canvas as a data URL (used for hotbar icons). */
export function tileIconURL(atlas: THREE.CanvasTexture, tile: number, size = 32): string {
  const src = atlas.image as HTMLCanvasElement;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    src,
    (tile % ATLAS_COLS) * TILE_PX, Math.floor(tile / ATLAS_COLS) * TILE_PX, TILE_PX, TILE_PX,
    0, 0, size, size,
  );
  return c.toDataURL();
}

export function buildAtlasTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLS * TILE_PX;
  canvas.height = ATLAS_ROWS * TILE_PX;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(canvas.width, canvas.height);

  for (const [tileStr, paint] of Object.entries(PAINTERS)) {
    const tile = Number(tileStr);
    const ox = (tile % ATLAS_COLS) * TILE_PX;
    const oy = Math.floor(tile / ATLAS_COLS) * TILE_PX;
    const rng = mulberry32(1337 + tile * 101);
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const [r, g, b, a] = paint(x, y, rng);
        const i = ((oy + y) * canvas.width + (ox + x)) * 4;
        img.data[i] = Math.max(0, Math.min(255, r));
        img.data[i + 1] = Math.max(0, Math.min(255, g));
        img.data[i + 2] = Math.max(0, Math.min(255, b));
        img.data[i + 3] = Math.max(0, Math.min(255, a));
      }
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
