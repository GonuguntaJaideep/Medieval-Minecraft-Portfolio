import type { Profile } from '../content/types';
import { DESTINATIONS, islandAt } from '../world/destinations';
import { edgeRadius } from '../../world/islandShape.mjs';
import { esc } from '../content/render';

export interface HudActions {
  map: () => void;
  resume: () => void;
  contact: () => void;
  settings: () => void;
  browse: () => void;
}

/**
 * Always-visible overlay: name and title, current location, shortcut buttons, movement hints.
 * The buttons work when the mouse is free (pause screen or any panel); the same actions have keys while playing.
 */
export class Hud {
  private readonly where: HTMLElement;
  private readonly hints: HTMLElement;
  private lastLabel = '';
  private lastCheck = 0;

  constructor(container: HTMLElement, profile: Profile, actions: HudActions) {
    const root = document.createElement('div');
    root.id = 'hud';
    root.innerHTML = `
      <div class="hud-id"><span class="hud-name">${esc(profile.name)}</span><span class="hud-title">${esc(profile.title)}</span></div>
      <div class="hud-where" aria-live="polite"><span class="sr-only">Current location: </span><span id="hud-where"></span></div>
      <nav class="hud-nav" aria-label="Shortcuts">
        <button type="button" data-a="map">Map <kbd>M</kbd></button>
        <button type="button" data-a="resume">Resume <kbd>R</kbd></button>
        <button type="button" data-a="contact">Contact <kbd>P</kbd></button>
        <button type="button" data-a="settings">Settings <kbd>O</kbd></button>
        <button type="button" data-a="browse">Browse mode</button>
      </nav>
      <div class="hud-hints" id="hud-hints">WASD move &middot; Space jump / fly &middot; E use &middot; M map &middot; H start &middot; Esc pause</div>`;
    container.appendChild(root);
    this.where = root.querySelector('#hud-where')!;
    this.hints = root.querySelector('#hud-hints')!;
    root.querySelector('.hud-nav')!.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-a]');
      if (b) actions[b.dataset.a as keyof HudActions]();
    });
  }

  set hintsVisible(v: boolean) { this.hints.style.display = v ? 'block' : 'none'; }

  /** Cheap: re-checks at most 4 times a second and only touches the page when the label changes. */
  update(now: number, x: number, z: number): void {
    if (now - this.lastCheck < 250) return;
    this.lastCheck = now;
    const island = islandAt(x, z, edgeRadius);
    let nearest = DESTINATIONS[0], best = Infinity;
    for (const d of DESTINATIONS) {
      const dd = Math.hypot(d.position[0] - x, d.position[2] - z);
      if (dd < best) { best = dd; nearest = d; }
    }
    const label = !island ? 'Open sky' : best < 14 ? `${nearest.name}` : island.name;
    if (label !== this.lastLabel) { this.lastLabel = label; this.where.textContent = label; }
  }
}
