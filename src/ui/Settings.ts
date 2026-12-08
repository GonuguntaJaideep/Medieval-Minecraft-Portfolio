import type { PanelContent } from '../content/panels';

export interface SettingsData {
  /** Mouse look speed multiplier. */
  sensitivity: number;
  /** Show the movement hints at the bottom of the screen. */
  hints: boolean;
  /** Larger text in panels. */
  largeText: boolean;
  /** Fewer animations: still clouds, no fades. Starts from the system's "reduce motion" setting. */
  reducedMotion: boolean;
}

const KEY = 'medieval-portfolio.settings.v1';

/** Player settings, kept in this browser (localStorage). Nothing is sent anywhere. */
export class Settings {
  data: SettingsData;
  onChange: (s: SettingsData) => void = () => {};

  constructor() {
    const defaults: SettingsData = { sensitivity: 1, hints: true, largeText: false, reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches };
    let saved: Partial<SettingsData> = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* ignore a damaged value */ }
    const s = saved.sensitivity;
    this.data = {
      sensitivity: typeof s === 'number' && s >= 0.25 && s <= 3 ? s : defaults.sensitivity,
      hints: typeof saved.hints === 'boolean' ? saved.hints : defaults.hints,
      largeText: typeof saved.largeText === 'boolean' ? saved.largeText : defaults.largeText,
      reducedMotion: typeof saved.reducedMotion === 'boolean' ? saved.reducedMotion : defaults.reducedMotion,
    };
  }

  private save(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { /* private mode: keep it for this visit only */ }
    this.onChange(this.data);
  }

  panel(): PanelContent {
    const d = this.data;
    return {
      title: 'Settings',
      html: `<form class="settings" onsubmit="return false">
        <p><label for="set-sens">Mouse look speed: <output id="set-sens-out">${d.sensitivity.toFixed(2)}</output></label><br>
          <input id="set-sens" type="range" min="0.25" max="3" step="0.25" value="${d.sensitivity}"></p>
        <p><label><input id="set-hints" type="checkbox" ${d.hints ? 'checked' : ''}> Show movement hints on screen</label></p>
        <p><label><input id="set-large" type="checkbox" ${d.largeText ? 'checked' : ''}> Larger text in panels</label></p>
        <p><label><input id="set-motion" type="checkbox" ${d.reducedMotion ? 'checked' : ''}> Reduce motion (still clouds, no fades)</label></p>
        <p class="hint">Saved in this browser only. Quality options for slower computers come in the polish stage.</p>
      </form>`,
      onOpen: (body) => {
        const $ = <T extends HTMLElement>(id: string) => body.querySelector<T>(`#${id}`)!;
        $<HTMLInputElement>('set-sens').addEventListener('input', (e) => {
          this.data.sensitivity = Number((e.target as HTMLInputElement).value);
          $('set-sens-out').textContent = this.data.sensitivity.toFixed(2);
          this.save();
        });
        $<HTMLInputElement>('set-hints').addEventListener('change', (e) => { this.data.hints = (e.target as HTMLInputElement).checked; this.save(); });
        $<HTMLInputElement>('set-large').addEventListener('change', (e) => { this.data.largeText = (e.target as HTMLInputElement).checked; this.save(); });
        $<HTMLInputElement>('set-motion').addEventListener('change', (e) => { this.data.reducedMotion = (e.target as HTMLInputElement).checked; this.save(); });
      },
    };
  }
}
