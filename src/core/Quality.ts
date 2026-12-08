/**
 * Quality presets. Low is the default because the hardware of a visitor is unknown (target: about 4 GB RAM and an older
 * integrated graphics chip). Every optional effect is a field here, so one place decides what each level costs.
 */
export type QualityLevel = 'low' | 'medium' | 'high';

export interface QualitySettings {
  /** Upper limit for the browser's device pixel ratio. Rendering at 1 instead of 2 draws a quarter of the pixels. */
  maxPixelRatio: number;
  /** Chunks (16 blocks) loaded around the visitor. Fewer chunks = fewer draw calls and less memory. */
  renderDistance: number;
  /** Number of drifting cloud sheets (each one is a screen-sized transparent layer, the costliest sky part). */
  cloudLayers: number;
  /** Width of a cloud texture in pixels (also the time it takes to paint it at start). */
  cloudTexture: number;
  stars: number;
  /** Silhouettes of far-away islands on the horizon (one draw call in total). */
  farIslands: number;
  /** Gentle shimmer on water and a soft lantern flicker (a few extra shader instructions). */
  animatedLight: boolean;
}

export const QUALITY: Record<QualityLevel, QualitySettings> = {
  low: { maxPixelRatio: 1, renderDistance: 5, cloudLayers: 1, cloudTexture: 128, stars: 250, farIslands: 3, animatedLight: false },
  medium: { maxPixelRatio: 1.5, renderDistance: 6, cloudLayers: 2, cloudTexture: 256, stars: 500, farIslands: 5, animatedLight: true },
  high: { maxPixelRatio: 2, renderDistance: 7, cloudLayers: 2, cloudTexture: 256, stars: 700, farIslands: 7, animatedLight: true },
};

export const QUALITY_LABEL: Record<QualityLevel, string> = {
  low: 'Low (fastest, recommended for older computers)',
  medium: 'Medium',
  high: 'High (best looking)',
};

export function isQuality(v: unknown): v is QualityLevel {
  return v === 'low' || v === 'medium' || v === 'high';
}
