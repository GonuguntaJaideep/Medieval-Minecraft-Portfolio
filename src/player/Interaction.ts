import * as THREE from 'three';
import { Player } from './Player';
import { raycastVoxel, RayHit } from './Raycast';
import { ChunkManager } from '../world/ChunkManager';
import { Input } from '../core/Input';
import hotspotData from '../world/generated/hotspots.json';

/** How far (blocks) the player can be from a hotspot and still use it. */
export const INTERACT_REACH = 6;

export interface HotspotTarget {
  /** Registered interaction id (src/world/interactions.json). */
  id: string;
  hit: RayHit;
}

/**
 * "Look at a hotspot, see a prompt, press E." Reuses the voxel DDA raycast.
 * Only cells listed in the generated hotspot table can be activated; looking
 * at any ordinary block yields no target. No break/place: the village is read-only.
 */
export class Interaction {
  target: HotspotTarget | null = null;
  /** Fired when the hovered hotspot changes (null = nothing). */
  onHover?: (id: string | null) => void;
  /** Fired when the player presses E on a hotspot. */
  onActivate?: (id: string) => void;

  private readonly cellToId = new Map<string, string>();
  private readonly cellsById = new Map<string, Array<[number, number, number]>>();
  private readonly highlight: THREE.LineSegments;
  private readonly world: ChunkManager;
  private readonly player: Player;
  private lastId: string | null = null;

  constructor(scene: THREE.Scene, world: ChunkManager, player: Player) {
    this.world = world;
    this.player = player;
    for (const [key, id] of Object.entries(hotspotData as Record<string, string>)) {
      this.cellToId.set(key, id);
      const [x, y, z] = key.split(',').map(Number);
      const list = this.cellsById.get(id) ?? [];
      list.push([x, y, z]);
      this.cellsById.set(id, list);
    }
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    this.highlight = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.95, depthTest: false }),
    );
    this.highlight.renderOrder = 10;
    this.highlight.visible = false;
    scene.add(this.highlight);
  }

  get hotspotCount(): number {
    return this.cellToId.size;
  }

  /** Cells of a registered id (used by tests and the teleport/debug tools). */
  cellsOf(id: string): ReadonlyArray<[number, number, number]> {
    return this.cellsById.get(id) ?? [];
  }

  update(input: Input): void {
    const hit = raycastVoxel(this.world, this.player.eyePosition, this.player.lookDirection, INTERACT_REACH);
    const id = hit ? this.cellToId.get(`${hit.x},${hit.y},${hit.z}`) ?? null : null;
    this.target = hit && id ? { id, hit } : null;

    if (this.target) {
      // Outline the whole hotspot (bounding box of all its cells).
      const cells = this.cellsById.get(id!)!;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const c of cells) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], c[i]); hi[i] = Math.max(hi[i], c[i] + 1); }
      this.highlight.position.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2);
      this.highlight.scale.set(hi[0] - lo[0] + 0.02, hi[1] - lo[1] + 0.02, hi[2] - lo[2] + 0.02);
      this.highlight.visible = true;
    } else {
      this.highlight.visible = false;
    }

    if (id !== this.lastId) {
      this.lastId = this.target ? id : null;
      this.onHover?.(this.lastId);
    }

    if (this.target && input.isLocked && input.justPressed('KeyE')) this.onActivate?.(this.target.id);
  }

  /** Forget the hovered target (call when the world is paused behind a panel). */
  clear(): void {
    this.target = null;
    this.highlight.visible = false;
    if (this.lastId !== null) { this.lastId = null; this.onHover?.(null); }
  }
}
