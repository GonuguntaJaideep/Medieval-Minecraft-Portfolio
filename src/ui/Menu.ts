declare const __BUILD__: string;

export interface MenuCallbacks {
  /** Play / Resume: capture the mouse and continue. */
  play: () => void;
  /** Move the player back to the spawn point. */
  returnToSpawn: () => void;
}

const CONTROLS_HTML = `
  <div class="controls">
    <b>Controls</b><br>
    WASD move · Mouse look · Space jump · Shift sprint<br>
    Double-tap Space or F: toggle flight · Space up · C down<br>
    E: use what you are looking at · M: village map · H: return to spawn<br>
    Esc pause · F3 debug and performance info
  </div>`;

/**
 * Start screen and pause screen overlay (plain DOM, no per-frame updates).
 * The start screen shows once per page load; afterwards, releasing the
 * pointer (Esc) shows the pause screen.
 */
export class Menu {
  private readonly root: HTMLElement;
  private readonly startPanel: HTMLElement;
  private readonly pausePanel: HTMLElement;
  /** True once the player has entered the game at least once. */
  started = false;

  constructor(container: HTMLElement, callbacks: MenuCallbacks) {
    this.root = document.createElement('div');
    this.root.id = 'menu';
    this.root.innerHTML = `
      <div class="panel" id="m-start">
        <h1>Medieval Village</h1>
        <div class="byline">Portfolio · floating village</div>
        <button id="m-play">Play</button>
        ${CONTROLS_HTML}
        <div class="credit">Engine based on <a href="https://github.com/zimkk/mynecraft" target="_blank" rel="noopener">Mynecraft</a> by Hassan Nazir (MIT) · build ${__BUILD__}</div>
      </div>
      <div class="panel" id="m-pause" style="display:none">
        <h1>Paused</h1>
        <button id="m-resume">Resume</button>
        <button id="m-spawn">Return to spawn</button>
        ${CONTROLS_HTML}
      </div>`;
    container.appendChild(this.root);

    const $ = <T extends HTMLElement = HTMLElement>(id: string) => this.root.querySelector<T>(`#${id}`)!;
    this.startPanel = $('m-start');
    this.pausePanel = $('m-pause');
    $('m-play').addEventListener('click', callbacks.play);
    $('m-resume').addEventListener('click', callbacks.play);
    $('m-spawn').addEventListener('click', () => { callbacks.returnToSpawn(); callbacks.play(); });
  }

  set visible(v: boolean) {
    this.root.style.display = v ? 'flex' : 'none';
    this.startPanel.style.display = this.started ? 'none' : 'flex';
    this.pausePanel.style.display = this.started ? 'flex' : 'none';
  }

  get visible(): boolean {
    return this.root.style.display !== 'none';
  }
}
