import { PanelContent } from '../content/panels';

export interface PanelCallbacks {
  /** Called after the panel closes. `viaButton` = closed with a click (a user gesture, so pointer lock can be re-requested). */
  onClose: (viaButton: boolean) => void;
  onReturnToSpawn: () => void;
  /** A `data-dest` button inside the panel body was clicked (map panel): the panel closes first. */
  onTeleport?: (destinationId: string) => void;
}

/**
 * Accessible HTML panel shown over the paused world: role=dialog, focus moves
 * inside, Esc or the Close button dismisses it.
 */
export class Panel {
  private readonly root: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly callbacks: PanelCallbacks;
  private previousFocus: Element | null = null;
  private openFlag = false;

  constructor(container: HTMLElement, callbacks: PanelCallbacks) {
    this.callbacks = callbacks;
    this.root = document.createElement('div');
    this.root.id = 'panel';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.root.setAttribute('aria-labelledby', 'panel-title');
    this.root.style.display = 'none';
    this.root.innerHTML = `
      <div class="card">
        <h2 id="panel-title"></h2>
        <div class="body" id="panel-body"></div>
        <div class="actions">
          <button id="panel-spawn" type="button">Return to spawn</button>
          <button id="panel-close" type="button">Close</button>
        </div>
      </div>`;
    container.appendChild(this.root);
    this.titleEl = this.root.querySelector('#panel-title')!;
    this.bodyEl = this.root.querySelector('#panel-body')!;
    this.closeBtn = this.root.querySelector('#panel-close')!;
    this.closeBtn.addEventListener('click', () => this.close(true));
    this.bodyEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-dest]');
      if (!btn || !this.openFlag) return;
      const id = btn.dataset.dest!;
      this.close(true);
      this.callbacks.onTeleport?.(id);
    });
    this.root.querySelector('#panel-spawn')!.addEventListener('click', () => {
      this.close(true, true);
    });
    // Capture phase: Esc belongs to the panel while it is open.
    window.addEventListener('keydown', (e) => {
      if (this.openFlag && (e.code === 'Escape' || e.key === 'Escape')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.close(false);
      }
    }, true);
  }

  get isOpen(): boolean {
    return this.openFlag;
  }

  open(content: PanelContent): void {
    this.titleEl.textContent = content.title;
    this.bodyEl.innerHTML = content.html;
    content.onOpen?.(this.bodyEl);
    this.previousFocus = document.activeElement;
    this.root.style.display = 'flex';
    this.openFlag = true;
    this.closeBtn.focus();
  }

  close(viaButton: boolean, returnToSpawn = false): void {
    if (!this.openFlag) return;
    this.openFlag = false;
    this.root.style.display = 'none';
    (this.previousFocus as HTMLElement | null)?.blur?.();
    if (returnToSpawn) this.callbacks.onReturnToSpawn();
    this.callbacks.onClose(viaButton);
  }
}
