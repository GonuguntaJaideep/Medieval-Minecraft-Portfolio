import type { PanelContent } from '../content/panels';
import { QualityLevel, QUALITY_LABEL, isQuality } from '../core/Quality';

export interface SettingsData {
  /** Mouse look speed multiplier. */
  sensitivity: number;
  /** Show the movement hints at the bottom of the screen. */
  hints: boolean;
  /** Larger text in panels. */
  largeText: boolean;
  /** Fewer animations: still clouds, no fades. Starts from the system's "reduce motion" setting. */
  reducedMotion: boolean;
  /** Graphics quality. Low is the default: it is the safe choice for an unknown computer. */
  quality: QualityLevel;
  /** Day or night look of the village (also switched at the Sun and Moon Shrine). */
  theme: 'day' | 'night';
  /** Names floating above the doors of nearby places. */
  labels: boolean;
  /** Wind, birds and crickets. Off until the visitor turns it on. */
  sound: boolean;
}

const KEY = 'medieval-portfolio.settings.v1';

/** Player settings, kept in this browser (localStorage). Nothing is sent anywhere. */
export class Settings {
  data: SettingsData;
  onChange: (s: SettingsData) => void = () => {};

  constructor() {
    const defaults: SettingsData = { sensitivity: 1, hints: true, largeText: false, reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches, quality: 'low', theme: 'day', labels: true, sound: false };
    let saved: Partial<SettingsData> = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { /* ignore a damaged value */ }
    const s = saved.sensitivity;
    this.data = {
      sensitivity: typeof s === 'number' && s >= 0.25 && s <= 3 ? s : defaults.sensitivity,
      hints: typeof saved.hints === 'boolean' ? saved.hints : defaults.hints,
      largeText: typeof saved.largeText === 'boolean' ? saved.largeText : defaults.largeText,
      reducedMotion: typeof saved.reducedMotion === 'boolean' ? saved.reducedMotion : defaults.reducedMotion,
      quality: isQuality(saved.quality) ? saved.quality : defaults.quality,
      theme: saved.theme === 'night' ? 'night' : 'day',
      labels: typeof saved.labels === 'boolean' ? saved.labels : defaults.labels,
      // Sound never starts by itself: browsers refuse it before a click, and the visitor has to choose it each visit.
      sound: false,
    };
  }

  /** Change one value from code (the shrine) and tell the game. */
  set<K extends keyof SettingsData>(key: K, value: SettingsData[K]): void {
    this.data[key] = value;
    this.save();
  }

  private save(): void {
    try { localStorage.setItem(KEY, JSON.stringify({ ...this.data, sound: false })); } catch { /* private mode: keep it for this visit only */ }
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
        <h3>Graphics</h3>
        <p><label for="set-quality">Quality</label><br>
          <select id="set-quality">${(['low', 'medium', 'high'] as QualityLevel[]).map((q) => `<option value="${q}" ${d.quality === q ? 'selected' : ''}>${QUALITY_LABEL[q]}</option>`).join('')}</select></p>
        <p class="hint">Low draws fewer clouds and less distance, and is easier on older computers. If the picture is smooth, try Medium or High.</p>
        <p><label><input id="set-night" type="checkbox" ${d.theme === 'night' ? 'checked' : ''}> Night theme (the Sun and Moon Shrine in the village does the same)</label></p>
        <p><label><input id="set-labels" type="checkbox" ${d.labels ? 'checked' : ''}> Show place names above doors</label></p>
        <p><label><input id="set-sound" type="checkbox" ${d.sound ? 'checked' : ''}> Ambient sound (wind, birds, crickets)</label></p>
        <p class="hint">Saved in this browser only (sound always starts off).</p>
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
        $<HTMLSelectElement>('set-quality').addEventListener('change', (e) => { const v = (e.target as HTMLSelectElement).value; if (isQuality(v)) this.set('quality', v); });
        $<HTMLInputElement>('set-night').addEventListener('change', (e) => { this.set('theme', (e.target as HTMLInputElement).checked ? 'night' : 'day'); });
        $<HTMLInputElement>('set-labels').addEventListener('change', (e) => { this.set('labels', (e.target as HTMLInputElement).checked); });
        $<HTMLInputElement>('set-sound').addEventListener('change', (e) => { this.set('sound', (e.target as HTMLInputElement).checked); });
        $<HTMLInputElement>('set-motion').addEventListener('change', (e) => { this.data.reducedMotion = (e.target as HTMLInputElement).checked; this.save(); });
      },
    };
  }
}
