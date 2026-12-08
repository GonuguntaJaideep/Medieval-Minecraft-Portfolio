// Browser acceptance run for the vertical slice (Jai's 10 steps) plus movement/collision/flight regression checks.
// Drives the real game through keyboard/mouse events in Chromium; reads state through the window.vox dev hook.
//   node tests/e2e/slice.cjs [url]            headless, Pointer Lock shim
//   REAL_LOCK=1 xvfb-run -a node tests/e2e/slice.cjs [url]   headed, real Pointer Lock
const { chromium } = require('playwright');
const fs = require('fs');
const URL = process.argv[2] || 'http://localhost:5173/';
const REAL_LOCK = process.env.REAL_LOCK === '1';
const OUT = process.env.METRICS_OUT || '';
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
  page.on('console', (m) => {
    const url = m.location().url || '';
    if (m.type() === 'error' && !url.endsWith('/favicon.ico')) errors.push(m.text() + ' @ ' + url);
  });

  const st = () => page.evaluate(() => { const p = vox.player; return { x: p.position.x, y: p.position.y, z: p.position.z, yaw: p.yaw, pitch: p.pitch, onGround: p.onGround, flying: p.flying }; });
  const locked = () => page.evaluate(() => !!document.pointerLockElement);
  const target = () => page.evaluate(() => vox.interaction.target && vox.interaction.target.id);
  const promptShown = () => page.evaluate(() => { const e = document.getElementById('prompt'); return getComputedStyle(e).display !== 'none' ? e.textContent : null; });
  const panelOpen = () => page.evaluate(() => getComputedStyle(document.getElementById('panel')).display !== 'none');
  const menuShown = () => page.evaluate(() => vox.menu.visible);
  const place = (x, y, z, yaw = 0, pitch = 0) => page.evaluate(([x, y, z, yaw, pitch]) => {
    const p = vox.player; p.position.set(x, y, z); p.velocity.set(0, 0, 0); p.yaw = yaw; p.pitch = pitch; p.setFlying(false);
  }, [x, y, z, yaw, pitch]);
  /** Aim the camera at a world point from the player's current eye position. */
  const aimAt = (tx, ty, tz) => page.evaluate(([tx, ty, tz]) => {
    const p = vox.player, e = p.eyePosition;
    const dx = tx - e.x, dy = ty - e.y, dz = tz - e.z;
    p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }, [tx, ty, tz]);
  const hold = async (key, ms) => { await page.keyboard.down(key); await sleep(ms); await page.keyboard.up(key); };
  const tick = () => sleep(120);

  // ================= Step 1: load the site =================
  await page.goto(URL);
  await page.waitForFunction(() => window.vox && vox.metrics().loadMs !== null, null, { timeout: 30000 });
  const m0 = await page.evaluate(() => vox.metrics());
  check('1. Site loads: start screen with title, Play button and controls',
    await page.isVisible('#m-play') && (await page.textContent('#m-start')).includes('WASD') && await menuShown());
  check('1. World is loaded and meshed (island chunks present)', await page.evaluate(() => vox.streamer.loadedChunkCount > 0), `load ${(m0.loadMs / 1000).toFixed(2)} s`);
  check('1. Hotspot table has exactly the registered sign (1 cell)', await page.evaluate(() => vox.interaction.hotspotCount === 1));
  await page.click('#m-play');
  await sleep(400);
  check('1. Play captures the mouse and hides the menu', await locked() && !(await menuShown()));

  // ================= Step 2: spawn on the island =================
  await sleep(900);
  const s2 = await st();
  const below = await page.evaluate(() => vox.getBlock(Math.floor(vox.player.position.x), Math.floor(vox.player.position.y) - 1, Math.floor(vox.player.position.z)));
  check('2. Spawns standing on the island, at the spawn point', s2.onGround && Math.abs(s2.x - 0.5) < 0.2 && Math.abs(s2.z - 11.5) < 0.2 && Math.abs(s2.y - 64) < 0.05, JSON.stringify({ x: s2.x, y: s2.y, z: s2.z }));
  check('2. Block under the feet is grass', below === 1, 'id ' + below);
  check('2. Spawn faces north, toward the house', Math.abs(s2.yaw) < 1e-6);

  // ================= Step 3: walk, look, jump, collide =================
  const w0 = await st();
  await hold('KeyW', 800);
  const w1 = await st();
  check('3. W walks forward (north, -Z) at about walking speed', w0.z - w1.z > 1.5 && w0.z - w1.z < 4.5 && Math.abs(w1.x - w0.x) < 0.05, `moved ${(w0.z - w1.z).toFixed(2)} blocks`);
  await hold('KeyD', 500);
  const w2 = await st();
  check('3. D strafes right (east, +X)', w2.x - w1.x > 0.8);
  const yawBefore = (await st()).yaw;
  if (REAL_LOCK) { await page.mouse.move(640, 360); await page.mouse.move(740, 360, { steps: 5 }); }
  else await page.evaluate(() => __look(100, 0));
  await tick();
  check('3. Mouse look turns the camera', Math.abs((await st()).yaw - yawBefore) > 0.05);
  await place(0.5, 64, 9.5, 0, 0); await sleep(300);
  await page.keyboard.down('Space'); await sleep(120); await page.keyboard.up('Space');
  let peak = 64; for (let i = 0; i < 12; i++) { peak = Math.max(peak, (await st()).y); await sleep(40); }
  check('3. Jump rises about 1.5 blocks and lands again', peak - 64 > 1.2 && peak - 64 < 1.9, `peak +${(peak - 64).toFixed(2)}`);
  await sleep(700);
  // collision: walk east into the house's west wall (wall plane x = -4, house z -6..3). Start outside at x=-8.
  await place(-8.5, 64, -2.5, -Math.PI / 2, 0); await sleep(300);
  await hold('KeyW', 1500);
  const c1 = await st();
  check('3. Solid wall blocks walking (stops flush: wall face x=-4, player half-width 0.3)', Math.abs(c1.x - -4.3) < 0.05, `x=${c1.x.toFixed(2)}`);
  // window (glass is solid)
  await place(-8.5, 64, -0.5, -Math.PI / 2, 0); await sleep(300);
  await hold('KeyW', 1500);
  const c2 = await st();
  check('3. Glass window blocks walking too', Math.abs(c2.x - -4.3) < 0.05, `x=${c2.x.toFixed(2)}`);
  // one-block step up onto the cobble path at the door is allowed by jumping
  await place(0.5, 64, 9.5, 0, 0); await sleep(300);

  // ================= Step 4: creative flight =================
  const f0 = await st();
  await page.keyboard.press('Space'); await sleep(90); await page.keyboard.press('Space'); await tick();
  check('4. Double-tap Space switches flight on', (await st()).flying);
  await page.keyboard.down('Space'); await sleep(2200); await page.keyboard.up('Space'); await tick();
  const f1 = await st();
  check('4. Space ascends while flying (above the roof ridge, y > 75)', f1.y > 75, `y=${f1.y.toFixed(1)}`);
  const hover0 = await st(); await sleep(1000); const hover1 = await st();
  check('4. No gravity while flying (holds altitude)', Math.abs(hover1.y - hover0.y) < 0.5, `drift ${(hover1.y - hover0.y).toFixed(2)}`);
  await place(12.5, 80, 15.5, 0, 0); await page.evaluate(() => vox.player.setFlying(true)); await sleep(100);
  const g0 = await st(); await hold('KeyW', 1000); const g1 = await st();
  check('4. Flying is faster than walking', g0.z - g1.z > 6, `${(g0.z - g1.z).toFixed(1)} blocks/s`);
  await hold('KeyC', 5000);
  const f3 = await st();
  check('4. C descends and touching the ground ends flight', f3.onGround && !f3.flying && f3.y < 65, `y=${f3.y.toFixed(1)}`);
  await page.keyboard.press('KeyF'); await tick();
  check('4. F also toggles flight', (await st()).flying);
  await page.keyboard.press('KeyF'); await tick();
  await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/fly.png' : '/tmp/fly.png' });

  // ================= Step 5: approach the house =================
  await place(0.5, 64, 11.5, 0, 0); await sleep(500);
  await aimAt(3.5, 65.5, 5.5);
  const a0 = await st();
  await hold('KeyW', 1150);
  const a1 = await st();
  const dist = Math.hypot(a1.x - 3.5, a1.z - 5.5);
  check('5. Walking toward the house/sign gets close to it', dist < 4.5 && dist > 1.0, `distance to sign ${dist.toFixed(1)}`);

  // ================= Step 6: look at the sign =================
  await place(3.5, 64, 8.5, Math.PI, 0); await sleep(400);
  const noneFirst = await target();
  check('6. Not looking at the sign: no target, no prompt', noneFirst === null && (await promptShown()) === null);
  await aimAt(3.5, 65.5, 5.5); await sleep(150);
  check('6. Looking at the sign targets sign.welcome', (await target()) === 'sign.welcome', String(await target()));
  const pr = await promptShown();
  check('6. Prompt "E  Read the sign" is visible', pr && /E/.test(pr) && /Read the sign/.test(pr), String(pr));
  // negatives: ordinary blocks never trigger
  const negatives = {
    'grass ground': [3.5, 63.5, 6.5], 'house plaster wall': [-1.5, 65.5, 3.5], 'door': [0.5, 65.5, 3.5],
    'window glass': [-2.5, 66.5, 3.5], 'sign post (log under the sign)': [3.5, 64.5, 5.5], 'cobble path': [0.5, 63.5, 4.5], 'roof': [0.5, 71.5, 3.5],
  };
  for (const [name, [tx, ty, tz]] of Object.entries(negatives)) {
    await place(1.5, 64, 7.5, 0, 0); await aimAt(tx, ty, tz); await sleep(150);
    const t = await target();
    await page.keyboard.press('KeyE'); await sleep(150);
    check(`6. Ordinary block (${name}) does not trigger`, t === null && (await promptShown()) === null && !(await panelOpen()), `target=${t}`);
  }
  await place(3.5, 64, 18, 0, 0); await aimAt(3.5, 65.5, 5.5); await sleep(150);
  check('6. Sign out of reach (12 blocks) does not trigger', (await target()) === null);
  await place(3.5, 64, 8.5, 0, 0); await aimAt(3.5, 65.5, 5.5); await sleep(150);

  // ================= Step 7: press E =================
  await page.keyboard.press('KeyE'); await sleep(250);
  check('7. E opens the HTML panel', await panelOpen());
  check('7. Pointer is released and the pause menu is NOT shown behind the panel', !(await locked()) && !(await menuShown()));
  const frozen0 = await st(); await hold('KeyW', 400); const frozen1 = await st();
  check('7. World is paused while the panel is open (W does nothing)', Math.abs(frozen1.z - frozen0.z) < 0.01);

  // ================= Step 8: read the panel =================
  const txt = await page.textContent('#panel');
  check('8. Panel has a title, body text and actions', /Welcome to the village/.test(txt) && /placeholder/i.test(txt) && /Close/.test(txt) && /Return to spawn/.test(txt));
  check('8. Panel is an accessible dialog with focus inside', await page.evaluate(() => {
    const p = document.getElementById('panel'); return p.getAttribute('role') === 'dialog' && p.contains(document.activeElement);
  }));
  await page.screenshot({ path: process.env.SHOT_DIR ? process.env.SHOT_DIR + '/panel.png' : '/tmp/panel.png' });

  // ================= Step 9: close =================
  await page.click('#panel-close'); await sleep(400);
  check('9. Close button hides the panel and returns control (pointer captured)', !(await panelOpen()) && await locked() && !(await menuShown()));
  const resumeAt = await st(); await hold('KeyW', 300);
  check('9. Movement works again after closing', Math.abs((await st()).z - resumeAt.z) > 0.3);
  await place(3.5, 64, 8.5, 0, 0); await aimAt(3.5, 65.5, 5.5); await sleep(150);
  await page.keyboard.press('KeyE'); await sleep(250);
  check('9. The sign can be opened again', await panelOpen());
  await page.keyboard.press('Escape'); await sleep(300);
  // Real Chrome can release a lock taken during the Esc press itself: emulate a late lock release after Esc.
  await page.evaluate(() => document.dispatchEvent(new Event('pointerlockchange')));
  await sleep(100);
  check('9. Esc closes ONLY the panel: no pause menu appears', !(await panelOpen()) && !(await menuShown()));
  // Either the browser re-locked after the Esc key came up, or "Click to continue" is showing and a click does it.
  const hintVisible = () => page.evaluate(() => getComputedStyle(document.getElementById('continue-hint')).display !== 'none');
  check('9. After Esc: re-locked automatically, or "Click to continue" is shown', (await locked()) || (await hintVisible()));
  if (!(await locked())) { await page.mouse.click(640, 360); await sleep(400); }
  check('9. Playing again (mouse captured, hint and menu hidden)', await locked() && !(await menuShown()) && await page.evaluate(() => getComputedStyle(document.getElementById('continue-hint')).display === 'none'));
  const afterEsc = await st(); await hold('KeyW', 300);
  check('9. Movement works after Esc-closing the panel', Math.abs((await st()).z - afterEsc.z) > 0.3);
  await page.keyboard.press('Escape'); await sleep(200);
  // Esc during normal play (no panel) still pauses
  if (REAL_LOCK) { /* headless CDP key events do not release a real lock; emulate the browser's own release */ }
  await sleep(1700); // let the panel-flow grace period pass
  await page.evaluate(() => document.exitPointerLock()); await sleep(300);
  check('9. Esc/unlock during normal play still shows the pause menu', await menuShown());
  await page.click('#m-resume'); await sleep(400);
  check('9. Resume from the pause screen recaptures the mouse', await locked() && !(await menuShown()));

  // ================= Step 10: return to spawn =================
  await place(10, 66, -14, 1, 0); await sleep(300);
  await page.keyboard.press('KeyH'); await sleep(500);
  let r = await st();
  check('10. H returns to spawn (position, facing, flight off)', Math.hypot(r.x - 0.5, r.z - 11.5) < 0.3 && Math.abs(r.y - 64) < 0.2 && Math.abs(r.yaw) < 1e-6 && !r.flying, JSON.stringify({ x: r.x, y: r.y, z: r.z }));
  await place(3.5, 64, 8.5, 0, 0); await aimAt(3.5, 65.5, 5.5); await sleep(150);
  await page.keyboard.press('KeyE'); await sleep(250);
  await place(-9, 70, -10, 2, 0);
  await page.click('#panel-spawn'); await sleep(600);
  r = await st();
  check('10. Panel "Return to spawn" button closes the panel and returns to spawn', !(await panelOpen()) && Math.hypot(r.x - 0.5, r.z - 11.5) < 0.3 && await locked());
  await place(-20, 45, -20, 0, 0); await sleep(2500);
  r = await st();
  check('10. Falling into the void respawns at spawn', Math.hypot(r.x - 0.5, r.z - 11.5) < 1 && r.y > 60, JSON.stringify({ x: r.x, y: r.y, z: r.z }));
  await page.keyboard.press('Escape'); await sleep(200);
  if (!(await menuShown())) await page.evaluate(() => document.exitPointerLock());
  await sleep(200);
  await place(10, 66, -14, 1, 0);
  await page.click('#m-spawn'); await sleep(500);
  r = await st();
  check('10. Pause screen "Return to spawn" works', Math.hypot(r.x - 0.5, r.z - 11.5) < 0.3 && await locked());

  // ================= Metrics (steady state at spawn, then a wide aerial view) =================
  await place(0.5, 64, 11.5, 0, 0); await sleep(500);
  await page.evaluate(() => { vox.menu.visible = false; });
  await page.evaluate(() => window.vox.game && 0);
  await sleep(6000);
  const mSpawn = await page.evaluate(() => vox.metrics());
  await place(0.5, 90, 40, 0, -0.45); await page.evaluate(() => vox.player.setFlying(true)); await sleep(500);
  await page.evaluate(() => { vox.player.velocity.set(0, 0, 0); });
  await sleep(5000);
  const mAerial = await page.evaluate(() => vox.metrics());
  console.log('METRICS spawn   ', JSON.stringify(mSpawn));
  console.log('METRICS aerial  ', JSON.stringify(mAerial));
  check('No console or page errors during the whole run', errors.length === 0, errors.join(' | '));

  const failed = results.filter((r) => !r.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ mode: REAL_LOCK ? 'headed-real-pointer-lock' : 'headless-shim', load: m0.loadMs, spawn: mSpawn, aerial: mAerial, results }, null, 2));
  await browser.close();
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
