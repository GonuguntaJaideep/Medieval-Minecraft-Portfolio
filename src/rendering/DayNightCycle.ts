import * as THREE from 'three';
import { CHUNK_SIZE } from '../world/Chunk';
import { ChunkUniforms, GlowUniform } from './ChunkMaterial';

const DAY_LENGTH_S = 300; // full day-night cycle in seconds

const DAY_SKY = new THREE.Color(0x87ceeb);
const NIGHT_SKY = new THREE.Color(0x070b22);
const DUSK_SKY = new THREE.Color(0xe8804a);
const WARM = new THREE.Color(1.0, 0.97, 0.9);
const DUSK_LIGHT = new THREE.Color(1.0, 0.74, 0.55);
const RAIN_SKY = new THREE.Color(0x55606b);
/** Nether/End have no day/night cycle — fixed haze/void colors instead. */
const NETHER_SKY = new THREE.Color(0x2a0d09);
const END_SKY = new THREE.Color(0x0a0616);

/**
 * Drives a smooth day/night cycle: the sun light orbits overhead, sky + fog
 * color blend between day, dusk, and night, and ambient light dims at night.
 * Fog distances track render distance so chunk pop-in is hidden by the haze.
 */
export class DayNightCycle {
  /** Time of day as a fraction: 0 = midnight, 0.25 = sunrise, 0.5 = noon. */
  time = 0.35;
  paused = false;
  /** Driven by the weather system in main.ts — dims light and grays the sky/fog. */
  raining = false;
  /** Unit vector toward the sun (the moon sits opposite); read by the Sky for sun/moon billboards. */
  readonly sunDir = new THREE.Vector3(0, 1, 0);
  /** 0 at night, 1 at full day — read by the Sky to fade stars in/out. */
  daylight = 0;
  private readonly sun: THREE.DirectionalLight;
  private readonly ambient: THREE.AmbientLight;
  private readonly scene: THREE.Scene;
  private readonly fog: THREE.Fog;
  private readonly skyColor = new THREE.Color();
  /** Chunk shader uniforms kept in sync (dayFactor + fog). */
  chunkUniforms: ChunkUniforms | null = null;
  glow: GlowUniform | null = null;
  /** Clock times of the two themes: 0.40 = bright late morning, 1.0 (= 0) = midnight. */
  static readonly DAY_TIME = 0.4;
  static readonly NIGHT_TIME = 1.0;
  /** Seconds the sun or moon takes to travel to the other theme. */
  static readonly TRANSITION_S = 3.2;
  private themeTarget: number | null = null;
  theme: 'day' | 'night' = 'day';
  private readonly tint = new THREE.Color();

  constructor(scene: THREE.Scene, sun: THREE.DirectionalLight, ambient: THREE.AmbientLight) {
    this.scene = scene;
    this.sun = sun;
    this.ambient = ambient;
    this.fog = new THREE.Fog(DAY_SKY.clone(), 50, 150);
    scene.fog = this.fog;
  }

  /**
   * Switch look. The sun (or moon) travels forward along its normal path to the new time, so the change is the
   * existing sky and lighting moving, not a separate effect. `instant` snaps (reduced motion, or the first frame).
   */
  setTheme(theme: 'day' | 'night', instant = false): void {
    this.theme = theme;
    const target = theme === 'day' ? DayNightCycle.DAY_TIME : DayNightCycle.NIGHT_TIME;
    if (instant) { this.time = target % 1; this.themeTarget = null; } else this.themeTarget = target % 1;
  }

  get transitioning(): boolean { return this.themeTarget !== null; }

  update(
    dt: number,
    playerPos: THREE.Vector3,
    renderDistanceChunks: number,
    dimension: 'overworld' | 'nether' | 'end' = 'overworld',
  ): void {
    if (this.themeTarget !== null) {
      // Always move forward (sunrise -> noon -> sunset -> night), at a speed that covers the longest trip in TRANSITION_S.
      const dist = (((this.themeTarget - this.time) % 1) + 1) % 1;
      const step = (dt * 0.65) / DayNightCycle.TRANSITION_S;
      if (dist <= step || dist < 1e-4) { this.time = this.themeTarget; this.themeTarget = null; } else this.time = (this.time + step) % 1;
    } else if (!this.paused) {
      this.time = (this.time + dt / DAY_LENGTH_S) % 1;
    }

    // Nether/End have no day/night cycle at all — fixed haze/void instead of
    // an orbiting sun (vanilla Minecraft does the same: the sun never moves
    // there, and there's no real skylight to speak of).
    if (dimension !== 'overworld') {
      this.daylight = dimension === 'nether' ? 0.5 : 0.18;
      this.sun.intensity = 0;
      this.ambient.intensity = dimension === 'nether' ? 0.45 : 0.2;
      this.skyColor.copy(dimension === 'nether' ? NETHER_SKY : END_SKY);
      (this.scene.background as THREE.Color).copy(this.skyColor);
      this.fog.color.copy(this.skyColor);
      const viewBlocks = renderDistanceChunks * CHUNK_SIZE;
      // Nether haze sits much closer in — vanilla's signature "can't see far" feel.
      this.fog.near = viewBlocks * (dimension === 'nether' ? 0.25 : 0.55);
      this.fog.far = viewBlocks * (dimension === 'nether' ? 0.65 : 0.98);
      if (this.chunkUniforms) {
        this.chunkUniforms.dayFactor.value = this.daylight;
        this.chunkUniforms.fogColor.value.copy(this.skyColor);
        this.chunkUniforms.fogNear.value = this.fog.near;
        this.chunkUniforms.fogFar.value = this.fog.far;
      }
      return;
    }

    // Sun elevation: -1 (midnight) … +1 (noon).
    const angle = (this.time - 0.25) * Math.PI * 2;
    const elevation = Math.sin(angle);

    // Sun orbits in the X/Y plane with a slight Z tilt. DirectionalLight
    // shines from its position toward its target, so park it relative to the
    // player at the orbit direction.
    const dir = new THREE.Vector3(Math.cos(angle), elevation, 0.35).normalize();
    this.sunDir.copy(dir);
    this.sun.position.copy(playerPos).addScaledVector(dir, 200);
    this.sun.target.position.copy(playerPos);
    this.sun.target.updateMatrixWorld();

    // Daylight: 0 at night, 1 in full day, smooth ramp through twilight.
    const daylight = THREE.MathUtils.smoothstep(elevation, -0.12, 0.25);
    this.daylight = daylight;
    // Dusk tint peaks when the sun crosses the horizon.
    const duskiness = Math.max(0, 1 - Math.abs(elevation) / 0.3) * daylight;

    this.sun.intensity = 1.8 * daylight * (this.raining ? 0.6 : 1);
    this.ambient.intensity = (0.12 + 0.5 * daylight) * (this.raining ? 0.85 : 1);

    this.skyColor.copy(NIGHT_SKY).lerp(DAY_SKY, daylight).lerp(DUSK_SKY, duskiness * 0.55);
    if (this.raining) this.skyColor.lerp(RAIN_SKY, 0.55);
    (this.scene.background as THREE.Color).copy(this.skyColor);
    this.fog.color.copy(this.skyColor);

    // Fog band sits in the outer third of the render distance.
    const viewBlocks = renderDistanceChunks * CHUNK_SIZE;
    this.fog.near = viewBlocks * 0.55;
    this.fog.far = viewBlocks * 0.98;

    // Drive the chunk shader: skylight follows the sun, fog matches the sky.
    if (this.chunkUniforms) {
      // Night keeps a readable moonlit floor (0.36) so shapes stay visible, while lanterns stay at full strength.
      this.chunkUniforms.dayFactor.value = 0.36 + 0.64 * daylight;
      // Sun light is warm white; at dusk it turns orange; at night it is blue moonlight.
      this.tint.setRGB(0.62, 0.74, 1.0).lerp(WARM, daylight).lerp(DUSK_LIGHT, duskiness * 0.6);
      this.chunkUniforms.skyTint.value.copy(this.tint);
      if (this.glow) this.glow.windowGlow.value = THREE.MathUtils.clamp((0.6 - daylight) / 0.45, 0, 1);
      this.chunkUniforms.fogColor.value.copy(this.skyColor);
      this.chunkUniforms.fogNear.value = this.fog.near;
      this.chunkUniforms.fogFar.value = this.fog.far;
    }
  }

  /** True while the sun is up (used by mob spawning/burning). */
  get isDay(): boolean {
    return Math.sin((this.time - 0.25) * Math.PI * 2) > 0.05;
  }

  /** Human-readable clock for the debug overlay, e.g. "13:30". */
  get clock(): string {
    const h = Math.floor(this.time * 24);
    const m = Math.floor((this.time * 24 - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
}
