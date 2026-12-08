// Repeatable performance measurement. Usage: node tests/perf/measure.cjs <url> <label> [out.json]
// Loads the game in Chromium (SwiftShader = SOFTWARE rendering: numbers are only useful for before/after comparison on
// the same machine, NOT as real-hardware speed), then reads the same counters as the in-game F3 panel at fixed viewpoints.
const { chromium } = require('playwright');
const fs = require('fs');
const URL = process.argv[2] || 'http://localhost:4173/';
const LABEL = process.argv[3] || 'run';
const OUT = process.argv[4] || '';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VIEWS = [
  ['spawn', 0.5, 64.5, 30.5, 0, 0],
  ['plaza', 0.5, 64.5, 6.5, 0, 0],
  ['plaza-look-up', 0.5, 64.5, 6.5, 0, 0.5],
  ['bridge-north', 12.5, 64.5, -30, 0, 0],
  ['dock-edge', 40.5, 70, 0.5, -1.57, 0],
];
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  if (process.env.QUALITY) await ctx.addInitScript((q) => { try { localStorage.setItem('medieval-portfolio.settings.v1', JSON.stringify({ quality: q })); } catch (e) {} }, process.env.QUALITY);
  await ctx.addInitScript({ path: __dirname + '/../e2e/fakelock.js' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const t0 = Date.now();
  await page.goto(URL);
  await page.waitForFunction(() => window.vox && vox.metrics().loadMs !== null, null, { timeout: 120000 });
  const wall = Date.now() - t0;
  await page.click('#m-play'); await sleep(500);
  const res = { label: LABEL, url: URL, wallLoadMs: wall, views: {} };
  res.load = await page.evaluate(() => { const m = vox.metrics(); return { loadMs: m.loadMs, geometries: m.geometries, textures: m.textures, heapMB: m.jsHeapMB }; });
  res.transferKB = await page.evaluate(() => Math.round(performance.getEntriesByType('resource').reduce((a, r) => a + (r.transferSize || r.encodedBodySize || 0), 0) / 1024));
  for (const [name, x, y, z, yaw, pitch] of VIEWS) {
    await page.evaluate(([x, y, z, yaw, pitch]) => { const p = vox.player; vox.streamer.pregenerate(x, z, 3); p.position.set(x, y, z); p.velocity.set(0, 0, 0); p.yaw = yaw; p.pitch = pitch; p.setFlying(true); }, [x, y, z, yaw, pitch]);
    await sleep(1500);
    // Independent frame sampler (does not depend on the game's own Metrics): 4 s of requestAnimationFrame deltas.
    const f = await page.evaluate(() => new Promise((resolve) => {
      const d = []; let last = performance.now(); const end = last + 4000;
      const tick = (t) => { d.push(t - last); last = t; if (t < end) requestAnimationFrame(tick); else resolve(d); };
      requestAnimationFrame(tick);
    }));
    f.shift(); const sorted = [...f].sort((a, b) => a - b);
    const avg = f.reduce((a, b) => a + b, 0) / f.length;
    const m = await page.evaluate(() => vox.metrics());
    res.views[name] = { fpsAvg: +(1000 / avg).toFixed(1), fpsMin: +(1000 / sorted[sorted.length - 1]).toFixed(1), p95ms: +sorted[Math.floor(sorted.length * 0.95)].toFixed(1), drawCalls: m.drawCalls, triangles: m.triangles };
  }
  res.sceneMemory = await page.evaluate(() => {
    let bytes = 0, meshes = 0;
    vox.game.scene.traverse((o) => { if (o.isMesh && o.geometry) { meshes++; for (const a of Object.values(o.geometry.attributes)) bytes += a.array.byteLength; if (o.geometry.index) bytes += o.geometry.index.array.byteLength; } });
    const info = vox.game.renderer.info.memory;
    return { meshes, geometryMB: +(bytes / 1048576).toFixed(2), geometries: info.geometries, textures: info.textures };
  });
  res.chunks = await page.evaluate(() => vox.streamer.loadedChunkCount);
  res.errors = errors;
  console.log(JSON.stringify(res, null, 1));
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  await browser.close();
})();
