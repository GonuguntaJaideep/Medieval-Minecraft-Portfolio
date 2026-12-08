import * as THREE from 'three';
import { ChunkManager } from '../world/ChunkManager';
import { isCollidable } from '../world/BlockRegistry';
import { Input } from '../core/Input';

const WIDTH = 0.6;       // AABB footprint (x/z)
const HEIGHT = 1.8;      // AABB height
const EYE_HEIGHT = 1.62; // camera above feet

const GRAVITY = -28;
const JUMP_SPEED = 9.2;
const WALK_SPEED = 4.3;
const SPRINT_SPEED = 6.8;
const MOUSE_SENS = 0.0023;
// Creative flight (Minecraft-style): double-tap Space or press F to toggle.
const FLY_SPEED = 10.9;
const FLY_SPRINT_SPEED = 16;
const FLY_VERTICAL_SPEED = 7.5;
const FLY_ACCEL = 8;
const DOUBLE_TAP_S = 0.3;

/**
 * First-person player: yaw/pitch mouse look, WASD movement relative to yaw,
 * gravity + jumping, and axis-separated AABB collision against the voxel
 * world (resolving X, Y, Z independently makes the player slide along walls
 * instead of sticking).
 */
export class Player {
  readonly position = new THREE.Vector3(); // feet center
  readonly velocity = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  onGround = false;
  /** Creative flight on: no gravity, Space up, C down. */
  flying = false;
  private spaceTapTimer = 0;
  /** Mouse sensitivity multiplier. */
  sensitivity = 1;

  /** Persistent horizontal velocity for momentum/friction. */
  private hvx = 0;
  private hvz = 0;
  private readonly world: ChunkManager;

  constructor(world: ChunkManager) {
    this.world = world;
  }

  get eyePosition(): THREE.Vector3 {
    return this.position.clone().add(new THREE.Vector3(0, EYE_HEIGHT, 0));
  }

  /** Unit vector the camera looks along. */
  get lookDirection(): THREE.Vector3 {
    return new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    );
  }

  /** Teleport to a spawn point with all motion cleared (void respawn). */
  respawn(at: THREE.Vector3): void {
    this.position.copy(at);
    this.velocity.set(0, 0, 0);
    this.hvx = 0;
    this.hvz = 0;
    this.onGround = false;
    this.flying = false;
  }

  setFlying(on: boolean): void {
    this.flying = on;
    if (!on) this.velocity.y = 0;
  }

  update(dt: number, input: Input): void {
    // --- Mouse look ---
    const { dx, dy } = input.consumeMouseDelta();
    this.yaw -= dx * MOUSE_SENS * this.sensitivity;
    this.pitch -= dy * MOUSE_SENS * this.sensitivity;
    const maxPitch = Math.PI / 2 - 0.01;
    this.pitch = Math.max(-maxPitch, Math.min(maxPitch, this.pitch));

    // --- Horizontal movement relative to yaw ---
    let mx = 0;
    let mz = 0;
    if (input.isDown('KeyW')) mz -= 1;
    if (input.isDown('KeyS')) mz += 1;
    if (input.isDown('KeyA')) mx -= 1;
    if (input.isDown('KeyD')) mx += 1;
    const len = Math.hypot(mx, mz);
    if (len > 0) { mx /= len; mz /= len; }

    // --- Flight toggle: F, or double-tap Space ---
    this.spaceTapTimer -= dt;
    if (input.justPressed('KeyF')) this.setFlying(!this.flying);
    if (input.justPressed('Space')) {
      if (this.spaceTapTimer > 0) { this.setFlying(!this.flying); this.spaceTapTimer = 0; }
      else this.spaceTapTimer = DOUBLE_TAP_S;
    }

    const sprint = input.isDown('ShiftLeft') || input.isDown('ShiftRight') || input.isDown('ControlLeft');
    const speed = this.flying ? (sprint ? FLY_SPRINT_SPEED : FLY_SPEED) : (sprint ? SPRINT_SPEED : WALK_SPEED);

    // Rotate the WASD input vector into world space by yaw. Camera forward is
    // (-sin, -cos) and camera right is (cos, -sin); with W = mz-1 (forward)
    // and D = mx+1 (right), the target velocity is right*mx + forward*(-mz):
    //   vx = mx*cos + mz*sin,  vz = mz*cos - mx*sin.
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const tvx = (mx * cos + mz * sin) * speed;
    const tvz = (mz * cos - mx * sin) * speed;

    // Minecraft-like horizontal momentum: ease the velocity toward the target
    // rather than snapping. Ground acceleration is snappy (stays responsive);
    // air control is weaker so a jump keeps its momentum.
    const a = Math.min(1, (this.flying ? FLY_ACCEL : this.onGround ? 16 : 6) * dt);
    this.hvx += (tvx - this.hvx) * a;
    this.hvz += (tvz - this.hvz) * a;
    this.velocity.x = this.hvx;
    this.velocity.z = this.hvz;

    // --- Vertical ---
    if (this.flying) {
      let vy = 0;
      if (input.isDown('Space')) vy += FLY_VERTICAL_SPEED;
      if (input.isDown('KeyC')) vy -= FLY_VERTICAL_SPEED;
      this.velocity.y += (vy - this.velocity.y) * Math.min(1, FLY_ACCEL * dt);
    } else {
      this.velocity.y += GRAVITY * dt;
      if (this.velocity.y < -60) this.velocity.y = -60; // terminal velocity
      if (input.isDown('Space') && this.onGround) {
        this.velocity.y = JUMP_SPEED;
        this.onGround = false;
      }
    }

    // --- Move with collision, one axis at a time ---
    this.onGround = false;
    this.moveAxis(0, this.velocity.x * dt);
    this.moveAxis(1, this.velocity.y * dt);
    this.moveAxis(2, this.velocity.z * dt);
    // Flying down onto the ground ends flight (no fall damage exists in this game).
    if (this.flying && this.onGround) this.flying = false;
  }

  /**
   * Move along one axis and resolve overlap against solid blocks.
   * After moving, every block cell the AABB overlaps is checked; on hit the
   * position is clamped flush to the block face and that velocity axis zeroed.
   */
  private moveAxis(axis: 0 | 1 | 2, amount: number): void {
    if (amount === 0) return;
    const p = this.position;
    const coord = axis === 0 ? 'x' : axis === 1 ? 'y' : 'z';
    p[coord] += amount;

    const half = WIDTH / 2;
    const minX = Math.floor(p.x - half);
    const maxX = Math.floor(p.x + half - 1e-7);
    const minY = Math.floor(p.y);
    const maxY = Math.floor(p.y + HEIGHT - 1e-7);
    const minZ = Math.floor(p.z - half);
    const maxZ = Math.floor(p.z + half - 1e-7);

    // Scan every overlapped cell and clamp against the MOST restrictive one
    // (clamping to the first found can pick the wrong plane when several
    // cells overlap, e.g. moving up beside a step).
    let hit = false;
    let landed = false;
    let resolved = axis === 0 ? p.x : axis === 1 ? p.y : p.z;

    for (let by = minY; by <= maxY; by++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let bx = minX; bx <= maxX; bx++) {
          const id = this.world.getBlock(bx, by, bz);
          if (!isCollidable(id)) continue;
          hit = true;

          let candidate: number;
          if (axis === 0) {
            candidate = amount > 0 ? bx - half - 1e-6 : bx + 1 + half + 1e-6;
          } else if (axis === 1) {
            if (amount > 0) {
              candidate = by - HEIGHT - 1e-6;
            } else {
              candidate = by + 1;
              landed = true;
            }
          } else {
            candidate = amount > 0 ? bz - half - 1e-6 : bz + 1 + half + 1e-6;
          }
          resolved = amount > 0 ? Math.min(resolved, candidate) : Math.max(resolved, candidate);
        }
      }
    }

    if (hit) {
      p[coord] = resolved;
      if (axis === 0) this.velocity.x = 0;
      else if (axis === 2) this.velocity.z = 0;
      else {
        this.velocity.y = 0;
        if (landed) this.onGround = true;
      }
    }
  }

  /** Would a block placed at this cell intersect the player's AABB? */
  intersectsBlock(bx: number, by: number, bz: number): boolean {
    const half = WIDTH / 2;
    const p = this.position;
    return (
      bx + 1 > p.x - half && bx < p.x + half &&
      by + 1 > p.y && by < p.y + HEIGHT &&
      bz + 1 > p.z - half && bz < p.z + half
    );
  }

  applyToCamera(camera: THREE.PerspectiveCamera): void {
    camera.position.copy(this.eyePosition);
    camera.rotation.set(0, 0, 0);
    camera.rotateY(this.yaw);
    camera.rotateX(this.pitch);
  }
}
