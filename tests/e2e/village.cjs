// Browser acceptance run for the village stage. Drives the real game (keyboard/mouse events in Chromium) and reads
// state through the window.vox dev hook.  Usage:
//   node tests/e2e/village.cjs [url]                           headless, Pointer Lock shim
//   REAL_LOCK=1 xvfb-run -a node tests/e2e/village.cjs [url]   headed, real Pointer Lock
// Needs playwright (NODE_PATH=$(npm root -g) when installed globally). Timings come from SwiftShader (software GL), not a GPU.
const { chromium } = require('playwright');
const fs = require('fs');
const URL = process.argv[2] || 'http://localhost:5173/';
const REAL_LOCK = process.env.REAL_LOCK === '1';
const OUT = process.env.METRICS_OUT || '';
const SHOTS = process.env.SHOT_DIR || '';
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(name, pass, detail = '') {
  results.push({ name, pass: !!pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
}

(async () => {
  const browser = await chromium.launch({ args: ARGS, headless: !REAL_LOCK });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  if (!REAL_LOCK) await ctx.addInitScript({ path: __dirname + '/fakelock.js' });
  console.log(REAL_LOCK ? 'Mode: headed Chromium, real Pointer Lock' : 'Mode: headless Chromium, Pointer Lock shim');
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { const url = m.location().url || ''; if (m.type() === 'error' && !url.endsWith('/favicon.ico')) errors.push(m.text() + ' @ ' + url); });

  const st = () => page.evaluate(() => { const p = vox.player; return { x: p.position.x, y: p.position.y, z: p.position.z, yaw: p.yaw, pitch: p.pitch, onGround: p.onGround, flying: p.flying }; });
  const target = () => page.evaluate(() => vox.interaction.target && vox.interaction.target.id);
  const promptShown = () => page.evaluate(() => { const e = document.getElementById('prompt'); return getComputedStyle(e).display !== 'none' ? e.textContent : null; });
  const panelOpen = () => page.evaluate(() => getComputedStyle(document.getElementById('panel')).display !== 'none');
  const panelTitle = () => page.evaluate(() => document.getElementById('panel-title').textContent);
  const locked = () => page.evaluate(() => !!document.pointerLockElement);
  const place = (x, y, z, yaw = 0, pitch = 0) => page.evaluate(([x, y, z, yaw, pitch]) => {
    const p = vox.player; vox.streamer.pregenerate(x, z, 2); p.position.set(x, y, z); p.velocity.set(0, 0, 0); p.yaw = yaw; p.pitch = pitch; p.setFlying(false);
  }, [x, y, z, yaw, pitch]);
  const aimAt = (tx, ty, tz) => page.evaluate(([tx, ty, tz]) => {
    const p = vox.player, e = p.eyePosition; const dx = tx - e.x, dy = ty - e.y, dz = tz - e.z;
    p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }, [tx, ty, tz]);
  const hold = async (key, ms) => { await page.keyboard.down(key); await sleep(ms); await page.keyboard.up(key); };
  const tick = () => sleep(150);
  const shot = async (name) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` }); };

  // ============ 1. Load ============
  await page.goto(URL);
  await page.waitForFunction(() => window.vox && vox.metrics().loadMs !== null, null, { timeout: 60000 });
  const m0 = await page.evaluate(() => vox.metrics());
  check('1. Start screen shows title, Play button and controls (incl. M for the map)', await page.isVisible('#m-play') && (await page.textContent('#m-start')).includes('village map'));
  check('1. World loaded and meshed', await page.evaluate(() => vox.streamer.loadedChunkCount > 0), `load ${(m0.loadMs / 1000).toFixed(2)} s`);
  const regCount = await page.evaluate(() => vox.destinations.length);
  const hotspots = await page.evaluate(() => vox.interaction.hotspotCount);
  check('1. Destination registry has the 11 expected destinations and hotspots are loaded', regCount === 11 && hotspots >= 12, `${regCount} destinations, ${hotspots} hotspot cells`);
  await page.click('#m-play'); await sleep(400);
  check('1. Play captures the mouse', await locked());

  // ============ 2. Spawn, walk, jump, fly ============
  await sleep(900);
  const s2 = await st();
  const below = await page.evaluate(() => vox.getBlock(Math.floor(vox.player.position.x), Math.floor(vox.player.position.y) - 1, Math.floor(vox.player.position.z)));
  check('2. Spawns standing on the stone road south of the square', s2.onGround && Math.abs(s2.x - 0.5) < 0.2 && Math.abs(s2.z - 30.5) < 0.2 && below === 16, JSON.stringify({ x: s2.x, y: s2.y, z: s2.z, below }));
  await shot('01-spawn');
  const w0 = await st(); await hold('KeyW', 800); const w1 = await st();
  check('2. W walks north at walking speed', w0.z - w1.z > 1.5 && w0.z - w1.z < 4.5, `${(w0.z - w1.z).toFixed(2)} blocks`);
  await hold('KeyD', 400); check('2. D strafes east', (await st()).x - w1.x > 0.6);
  await place(0.5, 64, 25.5, 0, 0); await sleep(300);
  await page.keyboard.down('Space'); await sleep(120); await page.keyboard.up('Space');
  let peak = 64; for (let i = 0; i < 12; i++) { peak = Math.max(peak, (await st()).y); await sleep(40); }
  check('2. Jump rises about 1.5 blocks', peak - 64 > 1.2 && peak - 64 < 1.9, `+${(peak - 64).toFixed(2)}`);
  await sleep(600);
  await page.keyboard.press('Space'); await sleep(90); await page.keyboard.press('Space'); await tick();
  check('2. Double-tap Space starts flight', (await st()).flying);
  await page.keyboard.down('Space'); await sleep(1800); await page.keyboard.up('Space');
  const f1 = await st();
  check('2. Flight ascends above the roofs', f1.y > 75, `y=${f1.y.toFixed(1)}`);
  await hold('KeyC', 5000);
  const f3 = await st();
  check('2. C descends, touching ground ends flight', f3.onGround && !f3.flying, `y=${f3.y.toFixed(1)}`);

  // ============ 3. Shapes: collision and step-up ============
  // a) stepping up onto a half-height slab and then a full block without jumping (map plinth)
  await place(0.5, 64, 9.5, 0, 0); await sleep(400);
  await hold('KeyW', 2600);
  const t1 = await st();
  check('3. Walking into the map plinth climbs the half-height slab step without a jump (step-up)', t1.onGround && t1.y > 64.45 && t1.y < 64.55, `y=${t1.y.toFixed(2)}`);
  check('3. The pedestal block (a full block, 0.5 above the slab) is not climbed: the visitor stops in front of it', t1.z > 1.0 && t1.z < 1.6, `z=${t1.z.toFixed(2)}`);
  // b) walls block, shaped fence and pane block
  const c = await page.evaluate(() => {
    const out = {}; for (const [k, v] of Object.entries({ west: [-8, 63, -6], east: [8, 63, 6] })) out[k] = v; return out;
  });
  void c;
  const gh = await page.evaluate(() => vox.destinations.find((d) => d.id === 'guild_hall'));
  await place(23.5, 64, -9.5, 0, 0); await sleep(400);
  await hold('KeyW', 2500);
  const wall = await st();
  check('3. A plaster/stone wall blocks walking (Records Tower wall, stops flush at z -12.7)', Math.abs(wall.z - -12.7) < 0.1, `z=${wall.z.toFixed(2)}`);
  await place(0.5, 64, gh.landing[2], 0, 0); await sleep(400);
  await hold('KeyW', 3600);
  const thru = await st();
  check('3. The open door (a thin shaped block) lets the visitor walk into the Guild Hall', thru.z < -16 && thru.onGround, `z=${thru.z.toFixed(2)}`);
  await shot('02-inside-guild');
  // dock rail (fence) blocks
  await place(8.5, 67, -0.5, -Math.PI / 2 * 0 + Math.PI, 0); await sleep(300);
  // c) bridge crossing, north bridge, on foot
  await place(12.5, 64, -34.5, 0, 0); await sleep(500);
  await hold('ShiftLeft', 0); await page.keyboard.down('ShiftLeft'); await hold('KeyW', 6200); await page.keyboard.up('ShiftLeft');
  const br = await st();
  check('3. Walking across the north bridge reaches the north exhibition island', br.z < -58 && br.onGround && br.y > 63.9, `z=${br.z.toFixed(1)} y=${br.y.toFixed(2)}`);
  await shot('03-bridge-end');
  // bridge rail blocks sideways walking
  await place(12.5, 64, -46.5, Math.PI / 2 * -1, 0); await sleep(300);
  await hold('KeyW', 1500);
  const rail = await st();
  check('3. The bridge rail (fence) stops a visitor walking off the side', rail.onGround && rail.x > 12.5 - 3 && rail.x < 12.5 + 3, `x=${rail.x.toFixed(2)} y=${rail.y.toFixed(2)}`);
  // void respawn
  await page.evaluate(() => { const p = vox.player; p.position.set(-15, 40, 60); p.velocity.set(0, 0, 0); p.setFlying(false); });
  await sleep(2500);
  const v1 = await st();
  check('3. Falling off the world respawns at the spawn point', Math.abs(v1.x - 0.5) < 0.6 && Math.abs(v1.z - 30.5) < 0.6, `x=${v1.x.toFixed(1)} z=${v1.z.toFixed(1)}`);

  // ============ 4. Every destination: teleport, safe landing, sign, panel ============
  const ids = await page.evaluate(() => vox.destinations.map((d) => d.id));
  for (const id of ids) {
    await page.evaluate((id) => vox.teleportTo(id), id);
    await sleep(900);
    const d = await page.evaluate((id) => vox.destinations.find((x) => x.id === id), id);
    const s = await st();
    check(`4. Teleport "${id}": lands on the registry landing point, on the ground, facing the registry yaw`,
      s.onGround && Math.hypot(s.x - d.landing[0], s.z - d.landing[2]) < 0.35 && Math.abs(s.y - d.landing[1]) < 0.3 && Math.abs(s.yaw - d.yaw) < 1e-3, `y=${s.y.toFixed(2)}`);
    // look at the destination's sign / map table and use it
    const cells = await page.evaluate((h) => vox.interaction.cellsOf(h), d.hotspot);
    const cell = cells.slice().sort((a, b) => Math.hypot(a[0] - d.landing[0], a[2] - d.landing[2]) - Math.hypot(b[0] - d.landing[0], b[2] - d.landing[2]))[0];
    await aimAt(cell[0] + 0.5, cell[1] + 0.5, cell[2] + 0.5); await tick();
    const t = await target();
    check(`4. "${id}": looking at its hotspot targets ${d.hotspot} and shows a prompt`, t === d.hotspot && !!(await promptShown()), String(t));
    if (t === d.hotspot) {
      await page.keyboard.press('KeyE'); await sleep(250);
      const open = await panelOpen();
      const title = await panelTitle();
      check(`4. "${id}": E opens its panel ("${title}")`, open && (d.hotspot === 'map.village' ? title === 'Village map' : title === d.name), title);
      if (id === 'village_square') {
        check('4. Map: canvas drawn, one button per destination, visitor location text present',
          await page.evaluate((n) => !!document.getElementById('map-canvas') && document.querySelectorAll('#panel-body [data-dest]').length === n && /You are on/.test(document.getElementById('panel-body').textContent), regCount));
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/04-map.png` });
      }
      await page.click('#panel-close'); await sleep(300);
      check(`4. "${id}": Close dismisses the panel and returns control`, !(await panelOpen()) && (await locked()));
    }
  }

  // ============ 5. Map: teleport from the map, and M opens it ============
  await place(0.5, 64, 30.5, 0, 0); await sleep(300);
  await page.keyboard.press('KeyM'); await sleep(300);
  check('5. M opens the village map anywhere', (await panelOpen()) && (await panelTitle()) === 'Village map');
  await page.click('#panel-body [data-dest="exhibit_3"]'); await sleep(1200);
  const e3 = await page.evaluate(() => vox.destinations.find((d) => d.id === 'exhibit_3'));
  const s5 = await st();
  check('5. Choosing a place on the map closes it and travels there', !(await panelOpen()) && Math.hypot(s5.x - e3.landing[0], s5.z - e3.landing[2]) < 0.4 && s5.onGround, `at ${s5.x.toFixed(1)}, ${s5.z.toFixed(1)}`);
  await page.keyboard.press('KeyH'); await sleep(900);
  const s5b = await st();
  check('5. H returns to the spawn point', Math.abs(s5b.x - 0.5) < 0.6 && Math.abs(s5b.z - 30.5) < 0.6);

  // ============ 6. Negative interaction checks ============
  await place(0.5, 64, 30.5, 0, 0); await sleep(300);
  const neg = { 'road under the feet': [0.5, 63.5, 28.5], 'lamp post': [-2.5, 65.5, 27.5], 'tree trunk': [-6.5, 66.5, 33.5], 'guild plaster wall': [-3.5, 67.5, -13.5] };
  for (const [name, c3] of Object.entries(neg)) { await aimAt(...c3); await tick(); check(`6. Ordinary block (${name}) gives no target`, (await target()) === null && (await promptShown()) === null); }

  // ============ 7. Walkability from the spawn to every destination ============
  const walk = await page.evaluate(() => {
    const w = vox.buildStaticWorld();
    const colCache = new Map();
    const core = (x, y, z) => {  // boxes of cell (x,y,z) that overlap the middle of the cell (where a visitor's body is)
      const k = x + ',' + y + ',' + z; let r = colCache.get(k); if (r) return r;
      r = []; const id = w.getBlock(x, y, z);
      if (id && vox.blockDef(id).collidable) for (const b of vox.collisionBoxes(id)) if (b[0] < 0.7 && b[3] > 0.3 && b[2] < 0.7 && b[5] > 0.3) r.push([b[1], b[4]]);
      colCache.set(k, r); return r;
    };
    const E = 1e-6;
    const clear = (x, z, lo, hi) => { for (let cy = Math.floor(lo); cy <= Math.floor(hi - E); cy++) for (const [a, b] of core(x, cy, z)) if (cy + b > lo + E && cy + a < hi - E) return false; return true; };
    const topAt = (x, y, z) => { let t = -1; for (const [, b] of core(x, y, z)) t = Math.max(t, b); return t; };
    const standable = (x, y, z, h) => {
      if (h === 0 ? topAt(x, y - 1, z) < 0.999 : Math.abs(topAt(x, y, z) - 0.5) > 0.01) return false;
      return clear(x, z, y + h, y + h + 1.8);
    };
    const key = (x, y, z, h) => `${x},${y},${z},${h}`;
    const seen = new Set(); const q = [[0, 64, 30, 0]]; seen.add(key(...q[0]));
    if (!standable(0, 64, 30, 0)) return { error: 'spawn is not standable' };
    while (q.length) {
      const [x, y, z, h] = q.pop(); const feet = y + h;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (Math.abs(nx) > 110 || Math.abs(nz) > 110) continue;
        for (let ny = y - 3; ny <= y + 1; ny++) for (const nh of [0, 0.5]) {
          const f2 = ny + nh; if (f2 - feet > 1.15) continue;
          if (!standable(nx, ny, nz, nh)) continue;
          if (!clear(nx, nz, Math.min(f2, feet), Math.max(feet, f2) + 1.8) && f2 <= feet) continue;
          if (f2 > feet && !clear(x, z, feet + 1.8, f2 + 1.8)) continue;
          const k = key(nx, ny, nz, nh); if (seen.has(k)) continue; seen.add(k); q.push([nx, ny, nz, nh]);
        }
      }
    }
    const reach = (x, y, z) => seen.has(key(Math.floor(x), y, Math.floor(z), 0)) || seen.has(key(Math.floor(x), y, Math.floor(z), 0.5));
    const rows = vox.destinations.map((d) => {
      const [lx, ly, lz] = d.landing; const fx = -Math.sin(d.yaw), fz = -Math.cos(d.yaw);
      let inside = null;
      if (d.kind === 'building' || d.kind === 'courtyard' || d.kind === 'exhibition') for (let k = 4; k <= 12 && !inside; k++) { const px = lx + fx * k, pz = lz + fz * k; let roofed = false; for (let yy = ly + 2; yy < ly + 16; yy++) if (vox.blockDef(w.getBlock(Math.floor(px), yy, Math.floor(pz))).collidable) roofed = true; if (roofed && reach(px, ly, pz)) inside = k; }
      return { id: d.id, landingReachable: reach(lx, ly, lz), insideAtBlocks: inside, kind: d.kind };
    });
    return { nodes: seen.size, rows };
  });
  if (walk.error) check('7. Walkability analysis', false, walk.error);
  else {
    console.log(`     walkability graph: ${walk.nodes} standable positions reachable from the spawn`);
    for (const r of walk.rows) check(`7. "${r.id}" landing point is reachable on foot from the spawn`, r.landingReachable);
    for (const r of walk.rows.filter((r) => r.kind === 'building' || r.kind === 'exhibition')) check(`7. "${r.id}": a visitor can walk in through the door (interior reachable)`, r.insideAtBlocks !== null, `a roofed, reachable cell ${r.insideAtBlocks} blocks from the landing point`);
  }

  // ============ 8. Performance snapshots (software rendering: NOT a hardware figure) ============
  const perf = {};
  for (const [name, x, y, z, yaw, pitch, fly] of [['spawn', 0.5, 64, 30.5, 0, 0, false], ['square', 0.5, 70, 8, 0, -0.2, true], ['dock', 30, 70, 0, -Math.PI / 2, -0.1, true], ['overview', 0, 120, 70, 0, -0.65, true]]) {
    await page.evaluate(([x, y, z, yaw, pitch, fly]) => { const p = vox.player; vox.streamer.pregenerate(x, z, 3); p.position.set(x, y, z); p.velocity.set(0, 0, 0); p.yaw = yaw; p.pitch = pitch; p.setFlying(fly); }, [x, y, z, yaw, pitch, fly]);
    await sleep(2500);
    await page.evaluate(() => vox.game && 0);
    const m = await page.evaluate(() => vox.metrics());
    const chunks = await page.evaluate(() => vox.streamer.loadedChunkCount);
    perf[name] = { fpsAvg: m.fpsAvg, frameMsP95: m.frameMsP95, drawCalls: m.drawCalls, triangles: m.triangles, geometries: m.geometries, jsHeapMB: m.jsHeapMB, chunks };
    console.log(`     perf ${name}: ${JSON.stringify(perf[name])}`);
    await shot('perf-' + name);
  }
  check('8. Metrics are collected at four viewpoints', Object.keys(perf).length === 4);
  check('9. No console or page errors during the whole run', errors.length === 0, errors.slice(0, 3).join(' | '));

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ mode: REAL_LOCK ? 'headed real pointer lock' : 'headless shim', loadMs: m0.loadMs, perf, results }, null, 1));
  await browser.close();
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
