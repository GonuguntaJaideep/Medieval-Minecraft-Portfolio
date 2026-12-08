import * as THREE from 'three';
import { Tile } from '../world/BlockRegistry';

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 6;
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

  // ---- Village tiles, round 2 (original art, painted in code) ----
  [Tile.leaves]: (x, y, rng) => {
    const dark = (x * 5 + y * 3) % 7 === 0 || rng() < 0.12;
    return dark ? noisy(44, 96, 42, 8)(x, y, rng) : noisy(72, 132, 56, 14)(x, y, rng);
  },
  // Road: stone bricks laid in staggered courses with a pale mortar line.
  [Tile.road]: (x, y, rng) => {
    const row = Math.floor(y / 4);
    const off = row % 2 === 0 ? 0 : 4;
    const mortar = y % 4 === 3 || (x + off) % 8 === 7;
    const [r, g, b, a] = noisy(150, 144, 134, 12)(x, y, rng);
    return mortar ? [108, 102, 94, 255] : [r, g, b, a];
  },
  // Stone brick (tower walls): larger, paler blocks than the road.
  [Tile.stone_brick]: (x, y, rng) => {
    const row = Math.floor(y / 8);
    const off = row % 2 === 0 ? 0 : 8;
    const mortar = y % 8 === 7 || (x + off) % 16 === 15;
    const [r, g, b, a] = noisy(168, 164, 156, 10)(x, y, rng);
    return mortar ? [118, 114, 106, 255] : [r, g, b, a];
  },
  [Tile.hay_side]: (x, y, rng) => (y % 5 === 4 ? [150, 118, 40, 255] : noisy(214, 178, 72, 18)(x, y, rng)),
  [Tile.hay_top]: (x, y, rng) => {
    const [r, g, b, a] = noisy(222, 188, 84, 14)(x, y, rng);
    return (x + y) % 4 === 0 ? [r - 30, g - 30, b - 20, a] : [r, g, b, a];
  },
  [Tile.barrel_side]: (x, y, rng) => {
    if (y === 2 || y === 3 || y === 12 || y === 13) return [64, 62, 60, 255];
    return x % 4 === 3 ? [78, 52, 28, 255] : noisy(122, 84, 46, 8)(x, y, rng);
  },
  [Tile.barrel_top]: (x, y, rng) => {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d > 7.2 || (d > 6 && d < 6.8)) return [64, 62, 60, 255];
    return noisy(138, 98, 56, 8)(x, y, rng);
  },
  [Tile.crate]: (x, y, rng) => {
    const border = x < 2 || y < 2 || x > 13 || y > 13;
    const diag = Math.abs(x - y) < 2;
    if (border) return [82, 56, 30, 255];
    return diag ? [100, 70, 38, 255] : noisy(156, 114, 64, 8)(x, y, rng);
  },
  [Tile.wool_red]: (x, y, rng) => (x % 8 < 4 ? noisy(176, 46, 40, 8)(x, y, rng) : noisy(150, 34, 32, 8)(x, y, rng)),
  [Tile.wool_white]: noisy(238, 234, 224, 6),
  [Tile.wool_blue]: noisy(52, 82, 150, 8),
  [Tile.water]: (x, y, rng) => ((x + y * 2) % 7 === 0 ? [96, 150, 214, 255] : noisy(48, 100, 176, 8)(x, y, rng)),
  [Tile.flowers]: (x, y, rng) => {
    const bloom = (x * 3 + y * 5) % 11;
    if (bloom === 0) return [230, 70, 90, 255];
    if (bloom === 4) return [250, 210, 70, 255];
    if (bloom === 8) return [240, 240, 250, 255];
    return noisy(58, 112, 48, 14)(x, y, rng);
  },
  [Tile.lantern]: (x, y) => {
    const frame = x < 2 || x > 13 || y < 2 || y > 13 || x === 7 || x === 8;
    return frame ? [44, 40, 36, 255] : [255, 214, 110, 255];
  },
  [Tile.anvil]: noisy(58, 60, 66, 8),
  // Parchment map with a coast line and a red marker (top of the map table).
  [Tile.map]: (x, y, rng) => {
    const border = x < 1 || y < 1 || x > 14 || y > 14;
    if (border) return [96, 70, 40, 255];
    if (Math.abs(x - 7.5) < 1.5 && Math.abs(y - 7.5) < 1.5) return [196, 50, 40, 255];
    const coast = Math.abs(Math.hypot(x - 8, y - 8) - 5.5) < 0.9;
    if (coast) return [96, 70, 40, 255];
    return noisy(226, 206, 160, 8)(x, y, rng);
  },
  [Tile.wheel]: (x, y, rng) => {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d > 7.6) return [0, 0, 0, 0];
    if (d > 6) return [70, 46, 26, 255];
    if (x === 7 || x === 8 || y === 7 || y === 8) return [70, 46, 26, 255];
    return noisy(150, 108, 62, 8)(x, y, rng);
  },
  // Framed pictures: a landscape and an abstract portrait (original, placeholder art).
  [Tile.painting_a]: (x, y) => {
    if (x < 1 || y < 1 || x > 14 || y > 14) return [92, 62, 34, 255];
    const hill = 10 - Math.round(2 * Math.sin(x / 2.4));
    if (y >= hill) return [70, 130, 70, 255];
    if (Math.hypot(x - 11, y - 4) < 2) return [250, 220, 110, 255];
    return [130 + y * 6, 180 + y * 3, 230, 255];
  },
  [Tile.painting_b]: (x, y) => {
    if (x < 1 || y < 1 || x > 14 || y > 14) return [92, 62, 34, 255];
    const face = ((x - 7.5) / 3.4) ** 2 + ((y - 6) / 4.2) ** 2 < 1;
    const shoulders = y > 11 && Math.abs(x - 7.5) < 6 - (y - 11);
    if (face) return [232, 186, 150, 255];
    if (shoulders) return [60, 70, 110, 255];
    return [74, 60, 54, 255];
  },
  [Tile.arrow_l]: (x, y) => arrowPixel(x, y, true),
  [Tile.arrow_r]: (x, y) => arrowPixel(x, y, false),
  [Tile.icon_anvil]: icon([
    '................', '................', '..SSSSSSSSSSSS..', '.SSSSSSSSSSSSSS.', '..SSSSSSSSSSSS..', '....SSSSSSSS....',
    '.....SSSSSS.....', '.....SSSSSS.....', '....SSSSSSSS....', '...SSSSSSSSSS...', '...SSSSSSSSSS...', '................',
    '................', '................', '................', '................']),
  [Tile.icon_scroll]: icon([
    '................', '..PPPPPPPPPPPP..', '.PPPPPPPPPPPPPP.', '..PPKKKKKKKPPP..', '..PPPPPPPPPPPP..', '..PPKKKKKKPPPP..', '..PPPPPPPPPPPP..',
    '..PPKKKKKKKKPP..', '..PPPPPPPPPPPP..', '..PPKKKKPPPPPP..', '..PPPPPPPPPPPP..', '.PPPPPPPPPPPPPP.', '..PPPPPPPPPPPP..', '................',
    '................', '................']),
  [Tile.icon_raven]: icon([
    '................', '................', '.........KK.....', '........KKKK....', '.......KKKKKY...', '..K...KKKKKK....', '..KK.KKKKKKK....',
    '...KKKKKKKKK....', '....KKKKKKKK....', '.....KKKKKK.....', '......KKKK......', '.......KK.......', '......S..S......', '......S..S......',
    '................', '................']),
  [Tile.icon_brush]: icon([
    '................', '..............RR', '.............RRR', '............WWR.', '...........WW...', '..........WW....', '.........WW.....',
    '........WW......', '.......WW.......', '......BB........', '.....BBB........', '....BBB.........', '...BB...........', '................',
    '................', '................']),
  [Tile.icon_ship]: icon([
    '................', '.......RRRR.....', '.....RRRRRRRR...', '....RRRRRRRRRR..', '....RRRRRRRRRR..', '....RRRRRRRRRR..', '.....RRRRRRRR...',
    '.......RRRR.....', '.......S..S.....', '.......S..S.....', '....SSSSSSSSSS..', '...SSSSSSSSSSSS.', '....SSSSSSSSSS..', '................',
    '................', '................']),
  [Tile.icon_shield]: icon([
    '................', '...SSSSSSSSSS...', '...SBBBBSRRRS...', '...SBBBBSRRRS...', '...SBBBBSRRRS...', '...SSSSSSSSSS...', '...SRRRSBBBBS...',
    '...SRRRSBBBBS...', '....SRRSBBBS....', '....SRRSBBBS....', '.....SSSSSS.....', '......SSSS......', '.......SS.......', '................',
    '................', '................']),
  // Sun stone: warm gold with a bright disc and short rays. Moon stone: deep blue with a silver crescent and a few stars.
  [Tile.sun]: (x, y, rng) => {
    const d = Math.hypot(x - 7.5, y - 7.5);
    const a = Math.atan2(y - 7.5, x - 7.5);
    const ray = d > 4.2 && d < 7.2 && Math.cos(a * 8) > 0.55;
    if (d < 4.2) return [255, 236, 130, 255];
    if (ray) return [255, 214, 90, 255];
    return noisy(214, 150, 52, 8)(x, y, rng);
  },
  [Tile.moon]: (x, y, rng) => {
    const inDisc = Math.hypot(x - 7.5, y - 7.5) < 5.2;
    const cut = Math.hypot(x - 10, y - 6) < 4.4;
    if (inDisc && !cut) return [222, 228, 242, 255];
    const star = (x * 7 + y * 13) % 29 === 0;
    if (star) return [240, 240, 255, 255];
    return noisy(34, 48, 104, 8)(x, y, rng);
  },
};

/** Arrow on a wooden board: pointing left when `left` is true. */
function arrowPixel(x: number, y: number, left: boolean): RGBA {
  const board: RGBA = (x + y) % 5 === 0 ? [78, 54, 32, 255] : [92, 64, 40, 255];
  const px = left ? x : 15 - x;
  const shaft = y >= 7 && y <= 8 && px >= 4 && px <= 13;
  const head = px >= 1 && px <= 5 && Math.abs(y - 7.5) <= (px - 1) + 0.5;
  return shaft || head ? [236, 214, 150, 255] : board;
}

/** 16x16 icon from a character map on a wooden sign background (S steel, P parchment, K dark, R red, B blue, W wood, Y yellow). */
function icon(rows: string[]): TilePainter {
  const COL: Record<string, RGBA> = {
    S: [196, 200, 210, 255], P: [240, 224, 180, 255], K: [40, 36, 40, 255], R: [190, 56, 48, 255],
    B: [60, 90, 170, 255], W: [214, 176, 110, 255], Y: [250, 210, 70, 255],
  };
  return (x, y, rng) => {
    const edge = x === 0 || y === 0 || x === 15 || y === 15;
    const ch = rows[y]?.[x] ?? '.';
    if (ch !== '.' && COL[ch]) return COL[ch];
    return edge ? [70, 46, 26, 255] : noisy(124, 88, 52, 8)(x, y, rng);
  };
}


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
