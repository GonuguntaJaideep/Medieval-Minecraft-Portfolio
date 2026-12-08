import * as THREE from 'three';
import { DESTINATIONS } from '../world/destinations';
import { raycastVoxel } from '../player/Raycast';
import type { ChunkManager } from '../world/ChunkManager';

const SHOW_WITHIN = 30;  // blocks
const MAX_LABELS = 3;
const CHECK_EVERY_MS = 160;

/**
 * Place names floating above the doors of nearby destinations. The signs themselves show pictures, so this adds the words.
 * Plain HTML elements (crisp, translatable, readable by screen readers: they are hidden from them because the HUD already
 * announces the current place). At most three are shown; a ray test hides a name when a wall is in the way.
 * Cost: a distance check of 11 places and at most 3 ray tests, about six times a second.
 */
export class Labels {
  private readonly root: HTMLElement;
  private readonly els: HTMLElement[] = [];
  private lastCheck = 0;
  private active: Array<{ el: HTMLElement; pos: THREE.Vector3; alpha: number }> = [];
  enabled = true;
  private readonly v = new THREE.Vector3();

  constructor(container: HTMLElement, private readonly world: ChunkManager) {
    this.root = document.createElement('div');
    this.root.id = 'labels';
    this.root.setAttribute('aria-hidden', 'true');
    container.appendChild(this.root);
    for (let i = 0; i < MAX_LABELS; i++) {
      const el = document.createElement('div');
      el.className = 'place-label';
      el.style.display = 'none';
      this.root.appendChild(el);
      this.els.push(el);
    }
  }

  hideAll(): void { for (const e of this.els) e.style.display = 'none'; this.active = []; }

  update(now: number, camera: THREE.PerspectiveCamera, eye: THREE.Vector3, visible: boolean): void {
    if (!this.enabled || !visible) { if (this.active.length) this.hideAll(); return; }
    if (now - this.lastCheck >= CHECK_EVERY_MS) {
      this.lastCheck = now;
      const cands: Array<{ name: string; d: number; pos: THREE.Vector3 }> = [];
      for (const d of DESTINATIONS) {
        if (d.kind === 'square') continue;
        // The landing point is where a visitor stands to look at the door. The name floats a little ahead of it and above
        // head height: in the open air in front of the facade, so that the wall test below only hides it from the sides and back.
        const px = d.landing[0] - Math.sin(d.yaw) * 1.5, pz = d.landing[2] - Math.cos(d.yaw) * 1.5;
        const dx = px - eye.x, dz = pz - eye.z;
        const dist = Math.hypot(dx, dz);
        if (dist > SHOW_WITHIN) continue;
        cands.push({ name: d.name, d: dist, pos: new THREE.Vector3(px, d.landing[1] + 3.8, pz) });
      }
      cands.sort((a, b) => a.d - b.d);
      this.active = [];
      for (const c of cands) {
        if (this.active.length >= MAX_LABELS) break;
        const dir = c.pos.clone().sub(eye);
        const len = dir.length();
        dir.normalize();
        const hit = raycastVoxel(this.world, eye, dir, len);
        if (hit) continue; // a wall is in the way
        const el = this.els[this.active.length];
        el.textContent = c.name;
        this.active.push({ el, pos: c.pos, alpha: Math.max(0.25, 1 - (c.d - 12) / (SHOW_WITHIN - 12)) });
      }
      for (let i = this.active.length; i < this.els.length; i++) this.els[i].style.display = 'none';
    }
    // Move the labels with the camera every frame (cheap projection of at most three points).
    for (const a of this.active) {
      this.v.copy(a.pos).project(camera);
      const on = this.v.z < 1 && Math.abs(this.v.x) < 1.1 && Math.abs(this.v.y) < 1.1;
      if (!on) { a.el.style.display = 'none'; continue; }
      a.el.style.display = 'block';
      a.el.style.opacity = String(a.alpha);
      a.el.style.transform = `translate(-50%, -50%) translate(${((this.v.x + 1) / 2) * window.innerWidth}px, ${((1 - this.v.y) / 2) * window.innerHeight}px)`;
    }
  }
}
