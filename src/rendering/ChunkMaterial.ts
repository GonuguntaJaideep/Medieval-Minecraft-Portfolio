import * as THREE from 'three';
import { Tile } from '../world/BlockRegistry';
import { ATLAS_COLS, ATLAS_ROWS } from './TextureAtlas';

/**
 * Custom chunk shader: per-vertex baked light (skylight & torch light,
 * pre-multiplied by face shade) is combined in the fragment shader as
 * max(torch, sky × dayFactor) — so night dims the world live via a uniform
 * without re-meshing, while torch-lit areas stay bright. Includes linear fog.
 */
export interface ChunkUniforms {
  map: { value: THREE.Texture };
  dayFactor: { value: number };
  fogColor: { value: THREE.Color };
  fogNear: { value: number };
  fogFar: { value: number };
  /** Colour of sky light on surfaces: warm white by day, cool blue moonlight at night. */
  skyTint: { value: THREE.Color };
  /** Colour of lantern light (warm), so lanterns read as fire against blue moonlight. */
  torchTint: { value: THREE.Color };
  /** Seconds, advanced only when animated light is on (water shimmer, lantern flicker). */
  time: { value: number };
  /** 1 = animate water and flicker lanterns, 0 = still. */
  animate: { value: number };
}

/** Warm glow added to window glass at night (0 by day). Only the transparent material uses it. */
export interface GlowUniform { windowGlow: { value: number } }

const VERT = /* glsl */ `
  attribute vec2 light; // x = sky*shade, y = block*shade (0..1)
  varying vec2 vUv;
  varying vec2 vLight;
  varying float vFogDepth;
  void main() {
    vUv = uv;
    vLight = light;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vFogDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  uniform sampler2D map;
  uniform float dayFactor;
  uniform vec3 fogColor;
  uniform float fogNear;
  uniform float fogFar;
  uniform float alphaCut;
  uniform vec3 skyTint;
  uniform vec3 torchTint;
  uniform float time;
  uniform float animate;
  uniform float windowGlow;
  varying vec2 vUv;
  varying vec2 vLight;
  varying float vFogDepth;
  void main() {
    vec4 tex = texture2D(map, vUv);
    if (tex.a < alphaCut) discard;
    // Torch light is day-independent; skylight follows the sun. Small floor
    // keeps pitch-black areas barely readable.
    float flicker = 1.0 + animate * 0.05 * sin(time * 7.0 + vUv.x * 40.0);
    vec3 sky = skyTint * (vLight.x * dayFactor);
    vec3 torch = torchTint * (vLight.y * flicker);
    vec3 light = max(max(sky, torch), vec3(0.035));
    // Water shimmer: the water tile is at atlas cell (WATER_COL, WATER_ROW); a slow brightness ripple, no extra texture reads.
    vec2 cell = floor(vUv * vec2(ATLAS_COLS, ATLAS_ROWS));
    float isWater = step(abs(cell.x - WATER_COL), 0.5) * step(abs(cell.y - WATER_ROW), 0.5) * animate;
    float ripple = 1.0 + isWater * 0.12 * sin(time * 1.6 + (vUv.x + vUv.y * 2.0) * 220.0);
    vec3 color = tex.rgb * light * ripple;
    // Lit windows: at night the glass glows warm and becomes solid so the room behind it reads as lit.
    float alpha = tex.a;
    color = mix(color, tex.rgb * vec3(1.5, 1.1, 0.6), windowGlow * tex.a);
    alpha = mix(alpha, max(alpha, 0.9), windowGlow);
    float fogAmount = smoothstep(fogNear, fogFar, vFogDepth);
    gl_FragColor = vec4(mix(color, fogColor, fogAmount * (1.0 - 0.6 * windowGlow)), alpha);
  }
`;

export function makeChunkMaterials(atlas: THREE.Texture): {
  opaque: THREE.ShaderMaterial;
  transparent: THREE.ShaderMaterial;
  uniforms: ChunkUniforms;
  glow: GlowUniform;
} {
  const uniforms: ChunkUniforms = {
    map: { value: atlas },
    dayFactor: { value: 1 },
    fogColor: { value: new THREE.Color(0x87ceeb) },
    fogNear: { value: 50 },
    fogFar: { value: 150 },
    skyTint: { value: new THREE.Color(1, 0.97, 0.9) },
    torchTint: { value: new THREE.Color(1, 0.78, 0.5) },
    time: { value: 0 },
    animate: { value: 0 },
  };
  const glow: GlowUniform = { windowGlow: { value: 0 } };
  const defines = { ATLAS_COLS: `${ATLAS_COLS}.0`, ATLAS_ROWS: `${ATLAS_ROWS}.0`, WATER_COL: `${Tile.water % ATLAS_COLS}.0`, WATER_ROW: `${Math.floor(Tile.water / ATLAS_COLS)}.0` };

  const opaque = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, alphaCut: { value: 0.5 }, windowGlow: { value: 0 } },
    defines,
    vertexShader: VERT,
    fragmentShader: FRAG,
  });

  const transparent = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, alphaCut: { value: 0.01 }, windowGlow: glow.windowGlow },
    defines,
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  return { opaque, transparent, uniforms, glow };
}
