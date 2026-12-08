import * as THREE from 'three';
import { ChunkManager } from '../world/ChunkManager';
import { isCollidable, collisionBoxes } from '../world/BlockRegistry';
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
/** Walking up onto a ledge this high (stairs, slabs) needs no jump, like Minecraft. */
const STEP_HEIGHT = 0.6;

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
    const wasOnGround = this.onGround;
    this.onGround = false;
    this.moveHorizontal(0, this.velocity.x * dt, wasOnGround);
    this.moveAxis(1, this.velocity.y * dt);
    this.moveHorizontal(2, this.velocity.z * dt, wasOnGround);
    // Flying down onto the ground ends flight (no fall damage exists in this game).
    if (this.flying && this.onGround) this.flying = false;
  }

  /** Horizontal move that climbs ledges up to STEP_HEIGHT (stairs, slabs) when walking on the ground. */
  private moveHorizontal(axis: 0 | 2, amount: number, wasOnGround: boolean): void {
    if (amount === 0) return;
    const p = this.position;
    const coord = axis === 0 ? 'x' : 'z';
    const startC = p[coord];
    const startY = p.y;
    const vel = axis === 0 ? this.velocity.x : this.velocity.z;
    const blocked = this.moveAxis(axis, amount);
    if (!blocked || !wasOnGround || this.flying || this.velocity.y > 0.5) return;
    const firstDist = Math.abs(p[coord] - startC);
    // Try again from STEP_HEIGHT higher.
    const afterC = p[coord];
    p[coord] = startC;
    p.y = startY + STEP_HEIGHT;
    if (this.overlapsSolid()) { p[coord] = afterC; p.y = startY; return; }
    this.moveAxis(axis, amount);
    if (Math.abs(p[coord] - startC) <= firstDist + 1e-4) { p[coord] = afterC; p.y = startY; return; }
    // Settle back down onto the ledge.
    this.moveAxis(1, -STEP_HEIGHT - 0.01);
    if (axis === 0) this.velocity.x = vel; else this.velocity.z = vel;
    this.velocity.y = 0;
    this.onGround = true;
  }

  private overlapsSolid(): boolean {
    return this.scan(null, 0, 0) !== null;
  }

  /**
   * Find the most restrictive collision plane when moving along `axis` by `amount` (amount 0 = pure overlap test).
   * Returns null when nothing overlaps, else the corrected coordinate (and whether it was a landing).
   */
  private scan(axis: 0 | 1 | 2 | null, amount: number, _unused: number): { value: number; landed: boolean } | null {
    void _unused;
    const p = this.position;
    const half = WIDTH / 2;
    const E = 1e-7;
    const x0 = p.x - half, x1 = p.x + half, y0 = p.y, y1 = p.y + HEIGHT, z0 = p.z - half, z1 = p.z + half;
    let found = false, landed = false;
    let value = axis === 0 ? p.x : axis === 1 ? p.y : axis === 2 ? p.z : 0;
    for (let by = Math.floor(y0) - 1; by <= Math.floor(y1 - E); by++) {
      for (let bz = Math.floor(z0); bz <= Math.floor(z1 - E); bz++) {
        for (let bx = Math.floor(x0); bx <= Math.floor(x1 - E); bx++) {
          const id = this.world.getBlock(bx, by, bz);
          if (!isCollidable(id)) continue;
          for (const b of collisionBoxes(id)) {
            const ax0 = bx + b[0], ax1 = bx + b[3], ay0 = by + b[1], ay1 = by + b[4], az0 = bz + b[2], az1 = bz + b[5];
            if (x1 <= ax0 + E || x0 >= ax1 - E || y1 <= ay0 + E || y0 >= ay1 - E || z1 <= az0 + E || z0 >= az1 - E) continue;
            found = true;
            if (axis === null) return { value: 0, landed: false };
            let candidate: number;
            if (axis === 0) candidate = amount > 0 ? ax0 - half - 1e-6 : ax1 + half + 1e-6;
            else if (axis === 1) {
              if (amount > 0) candidate = ay0 - HEIGHT - 1e-6;
              else { candidate = ay1; landed = true; }
            } else candidate = amount > 0 ? az0 - half - 1e-6 : az1 + half + 1e-6;
            value = amount > 0 ? Math.min(value, candidate) : Math.max(value, candidate);
          }
        }
      }
    }
    return found ? { value, landed } : null;
  }

  /** Move along one axis and clamp flush against the most restrictive box. Returns true if something blocked it. */
  private moveAxis(axis: 0 | 1 | 2, amount: number): boolean {
    if (amount === 0) return false;
    const p = this.position;
    const coord = axis === 0 ? 'x' : axis === 1 ? 'y' : 'z';
    p[coord] += amount;
    const r = this.scan(axis, amount, 0);
    if (!r) return false;
    p[coord] = r.value;
    if (axis === 0) this.velocity.x = 0;
    else if (axis === 2) this.velocity.z = 0;
    else {
      this.velocity.y = 0;
      if (r.landed) this.onGround = true;
    }
    return true;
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
