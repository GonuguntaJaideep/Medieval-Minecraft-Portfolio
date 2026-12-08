/**
 * Optional ambient sound, generated in the browser with WebAudio (no audio files, nothing downloaded, nothing to license).
 *   Wind: looping noise through a slowly moving filter.   Day: soft bird chirps.   Night: crickets.
 * It does not exist until the visitor switches it on (browsers also refuse sound before a click). Cost when on: one
 * looping buffer plus a short oscillator now and then. When switched off the audio context is suspended (no CPU).
 */
export class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private timer = 0;
  private on = false;
  private daylight = 1;
  private t = 0;

  get enabled(): boolean { return this.on; }

  /** Must be called from a click or key press the first time (autoplay rules). */
  setEnabled(v: boolean): void {
    if (v === this.on) return;
    this.on = v;
    if (v) {
      if (!this.ensure()) { this.on = false; return; }
      void this.ctx!.resume();
      this.master!.gain.setTargetAtTime(0.5, this.ctx!.currentTime, 0.4);
      this.schedule();
    } else if (this.ctx) {
      window.clearTimeout(this.timer);
      this.master!.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      window.setTimeout(() => { if (!this.on) void this.ctx?.suspend(); }, 700);
    }
  }

  /** Per frame, cheap: only moves two numbers. `daylight` 0..1 from the day/night cycle. */
  update(dt: number, daylight: number): void {
    this.daylight = daylight;
    if (!this.on || !this.ctx || !this.windFilter || !this.windGain) return;
    this.t += dt;
    const now = this.ctx.currentTime;
    this.windFilter.frequency.setTargetAtTime(380 + 220 * Math.sin(this.t * 0.35) + 120 * Math.sin(this.t * 0.9), now, 0.3);
    this.windGain.gain.setTargetAtTime(0.1 + 0.05 * Math.sin(this.t * 0.2) + (1 - daylight) * 0.03, now, 0.5);
  }

  /** A soft two-note bell used when the shrine is turned. Only plays when ambient sound is on. */
  chime(toNight: boolean): void {
    if (!this.on || !this.ctx || !this.master) return;
    const notes = toNight ? [523.25, 392] : [392, 587.33];
    notes.forEach((f, i) => this.tone(f, 0.9, 0.12, this.ctx!.currentTime + i * 0.18, 'sine'));
  }

  private ensure(): boolean {
    if (this.ctx) return true;
    try {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(ctx.destination);
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = last * 6; } // brown-ish noise
      const src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      this.windFilter = ctx.createBiquadFilter();
      this.windFilter.type = 'lowpass'; this.windFilter.frequency.value = 400;
      this.windGain = ctx.createGain(); this.windGain.gain.value = 0.1;
      src.connect(this.windFilter).connect(this.windGain).connect(this.master);
      src.start();
      document.addEventListener('visibilitychange', () => {
        if (!this.ctx) return;
        if (document.hidden) void this.ctx.suspend(); else if (this.on) void this.ctx.resume();
      });
      return true;
    } catch { return false; }
  }

  private tone(freq: number, dur: number, gain: number, at: number, type: OscillatorType, slideTo?: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, at);
    env.gain.exponentialRampToValueAtTime(gain, at + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(env).connect(this.master!);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  /** One random event every 1.5-5 s: a bird by day, a cricket run by night. */
  private schedule(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      if (!this.on || !this.ctx) return;
      const now = this.ctx.currentTime;
      if (this.daylight > 0.5) {
        const base = 2200 + Math.random() * 1600;
        const n = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) this.tone(base, 0.09, 0.035, now + i * 0.12, 'sine', base * (1.2 + Math.random() * 0.3));
      } else if (this.daylight < 0.35) {
        for (let i = 0; i < 6; i++) this.tone(4300, 0.04, 0.012, now + i * 0.07, 'triangle');
      }
      this.schedule();
    }, 1500 + Math.random() * 3500);
  }
}
