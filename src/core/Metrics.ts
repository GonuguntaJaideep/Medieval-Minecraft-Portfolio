import * as THREE from 'three';
import report from '../world/generated/report.json';

export interface MetricsSnapshot {
  /** ms from navigation start until the first frame with every spawn-area chunk meshed. */
  loadMs: number | null;
  fpsAvg: number;
  fpsMin: number;
  frameMsP95: number;
  frames: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  jsHeapMB: number | null;
  /** Schematic -> engine blocks conversion time, from the offline build (Node, not the browser). */
  schematicConversionMs: number;
}

const WINDOW = 600;

/** Frame-time sampling and renderer counters for the slice measurements. Cheap: a ring buffer and a few reads. */
export class Metrics {
  private readonly samples = new Float32Array(WINDOW);
  private count = 0;
  private head = 0;
  loadMs: number | null = null;
  private readonly renderer: THREE.WebGLRenderer;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
  }

  frame(dt: number): void {
    if (dt <= 0) return;
    this.samples[this.head] = dt * 1000;
    this.head = (this.head + 1) % WINDOW;
    this.count = Math.min(WINDOW, this.count + 1);
  }

  /** Forget old frames (e.g. after loading, so the numbers describe steady state). */
  resetSamples(): void {
    this.count = 0;
    this.head = 0;
  }

  markReady(): void {
    if (this.loadMs === null) this.loadMs = performance.now();
  }

  snapshot(): MetricsSnapshot {
    const ms = Array.from(this.samples.subarray(0, this.count)).sort((a, b) => a - b);
    const n = ms.length;
    const avgMs = n ? ms.reduce((a, b) => a + b, 0) / n : 0;
    const p95 = n ? ms[Math.min(n - 1, Math.floor(n * 0.95))] : 0;
    const worst = n ? ms[n - 1] : 0;
    const info = this.renderer.info;
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return {
      loadMs: this.loadMs,
      fpsAvg: avgMs ? 1000 / avgMs : 0,
      fpsMin: worst ? 1000 / worst : 0,
      frameMsP95: p95,
      frames: n,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      jsHeapMB: mem ? mem.usedJSHeapSize / 1048576 : null,
      schematicConversionMs: report.conversionMs,
    };
  }
}
