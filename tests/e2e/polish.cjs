// Browser checks for the polish stage: quality levels, Sun and Moon Shrine (day/night), place names, ambient sound, settings.
// Usage: node tests/e2e/polish.cjs [url]   (headless Chromium with the Pointer Lock shim; needs playwright, NODE_PATH=$(npm root -g))
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:4173/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
function check(name, pass, detail = '') { if (!pass) failed++; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); }

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript({ path: __dirname + '/fakelock.js' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { const u = m.location().url || ''; if (m.type() === 'error' && !u.endsWith('/favicon.ico')) errors.push(m.text()); });
  const ready = async () => { await page.waitForFunction(() => window.vox && vox.metrics().loadMs !== null, null, { timeout: 60000 }); };
  const place = (x, y, z, yaw = 0, pitch = 0) => page.evaluate(([x, y, z, yaw, pitch]) => { const p = vox.player; vox.streamer.pregenerate(x, z, 2); p.position.set(x, y, z); p.velocity.set(0, 0, 0); p.yaw = yaw; p.pitch = pitch; p.setFlying(false); }, [x, y, z, yaw, pitch]);
  const aimAt = (tx, ty, tz) => page.evaluate(([tx, ty, tz]) => { const p = vox.player, e = p.eyePosition; const dx = tx - e.x, dy = ty - e.y, dz = tz - e.z; p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); }, [tx, ty, tz]);
  const theme = () => page.evaluate(() => ({ t: vox.dayNight.theme, day: vox.dayNight.daylight, glow: vox.chunkRenderer.glow.windowGlow.value, moving: vox.dayNight.transitioning }));
  const panelOpen = () => page.evaluate(() => getComputedStyle(document.getElementById('panel')).display !== 'none');

  await page.goto(URL);
  await ready();
  await page.click('#m-play'); await sleep(500);

  // 1. Defaults
  const d0 = await page.evaluate(() => ({ q: vox.settings.data.quality, rd: vox.streamer.renderDistance, pr: vox.game.renderer.getPixelRatio(), th: vox.settings.data.theme, snd: vox.ambience.enabled, clouds: vox.sky.cloudLayers.filter((l) => l.mesh.visible).length }));
  check('1. Default quality is Low (render distance 5, pixel ratio 1, one cloud sheet), day theme, sound off', d0.q === 'low' && d0.rd === 5 && d0.pr <= 1 && d0.th === 'day' && !d0.snd && d0.clouds === 1, JSON.stringify(d0));

  // 2. Quality switch through the real Settings panel
  await page.evaluate(() => vox.input.unlock()); await page.keyboard.press('KeyO').catch(() => {});
  await page.evaluate(() => { document.querySelector('.hud-nav [data-a=settings]').click(); });
  await sleep(300);
  check('2. Settings panel shows the quality choice', await page.isVisible('#set-quality'));
  await page.selectOption('#set-quality', 'high'); await sleep(2500);
  const d1 = await page.evaluate(() => ({ rd: vox.streamer.renderDistance, chunks: vox.streamer.loadedChunkCount, clouds: vox.sky.cloudLayers.filter((l) => l.mesh.visible).length, saved: JSON.parse(localStorage.getItem('medieval-portfolio.settings.v1')).quality }));
  check('2. High: render distance 7, two cloud sheets, more chunks loaded, choice saved', d1.rd === 7 && d1.clouds === 2 && d1.chunks > 120 && d1.saved === 'high', JSON.stringify(d1));
  await page.selectOption('#set-quality', 'low'); await sleep(1500);
  const d2 = await page.evaluate(() => ({ rd: vox.streamer.renderDistance, chunks: vox.streamer.loadedChunkCount }));
  check('2. Back to Low: render distance 5 and distant chunks unloaded', d2.rd === 5 && d2.chunks < 125 && d2.chunks < d1.chunks, JSON.stringify(d2));

  // 3. Ambient sound is opt-in
  await page.check('#set-sound'); await sleep(300);
  check('3. Ambient sound starts only after the visitor ticks the box', await page.evaluate(() => vox.ambience.enabled));
  await page.uncheck('#set-sound'); await sleep(200);
  check('3. Unticking stops it', !(await page.evaluate(() => vox.ambience.enabled)));
  await page.click('#panel-close'); await sleep(300);
  await page.evaluate(() => vox.input.requestLock()); await sleep(300);

  // 4. Shrine: look at it, prompt, E switches to night with no panel, E again back to day
  const cells = await page.evaluate(() => vox.interaction.cellsOf('shrine.sun_moon'));
  check('4. The Sun and Moon Shrine hotspot exists in the world', cells.length >= 6, `${cells.length} cells`);
  const sun = cells.find((c) => true);
  const [cx, cy, cz] = cells.reduce((a, c) => [a[0] + c[0] / cells.length, a[1] + c[1] / cells.length, a[2] + c[2] / cells.length], [0, 0, 0]);
  await place(cx + 0.5, 64, cz + 4.5, 0, 0);
  await aimAt(cx + 0.5, cy + 0.5, cz + 0.5); await sleep(400);
  const tgt = await page.evaluate(() => vox.interaction.target && vox.interaction.target.id);
  const pr = await page.evaluate(() => { const e = document.getElementById('prompt'); return getComputedStyle(e).display !== 'none' ? e.textContent : null; });
  check('4. Looking at the shrine shows the prompt', tgt === 'shrine.sun_moon' && /night/i.test(pr || ''), `${tgt} / ${pr}`);
  await page.keyboard.press('KeyE'); await sleep(300);
  const mid = await theme();
  check('4. E starts a smooth transition (no panel opens, sun is moving)', mid.moving && !(await panelOpen()), JSON.stringify(mid));
  await sleep(4200);
  const night = await theme();
  check('4. After the transition it is night: moonlit, windows lit', night.t === 'night' && night.day < 0.05 && night.glow > 0.95 && !night.moving, JSON.stringify(night));
  await sleep(600);
  const pr2 = await page.evaluate(() => document.getElementById('prompt').textContent);
  check('4. The prompt now offers day', /day/i.test(pr2), pr2);
  await page.keyboard.press('KeyE'); await sleep(4500);
  const day = await theme();
  check('4. E again returns to day (warm light, windows dark)', day.t === 'day' && day.day > 0.95 && day.glow === 0, JSON.stringify(day));

  // 5. Reduced motion: instant switch. Theme persists across a reload.
  await page.evaluate(() => vox.settings.set('reducedMotion', true));
  await page.keyboard.press('KeyE'); await sleep(250);
  const inst = await theme();
  check('5. With "Reduce motion" the switch is instant', inst.t === 'night' && !inst.moving && inst.day < 0.05, JSON.stringify(inst));
  await page.reload(); await ready();
  const after = await page.evaluate(() => ({ th: vox.settings.data.theme, snd: vox.ambience.enabled, day: vox.dayNight.daylight }));
  check('5. Night theme is remembered after reload; sound is still off', after.th === 'night' && !after.snd, JSON.stringify(after));
  await page.click('#m-play'); await sleep(400);
  await page.evaluate(() => { vox.settings.set('theme', 'day'); vox.settings.set('reducedMotion', false); });

  // 6. Place names near a destination
  const gh = await page.evaluate(() => vox.destinations.find((d) => d.id === 'guild_hall'));
  await page.evaluate((d) => vox.teleportTo(d.id), gh); await sleep(1500);
  await place(gh.landing[0], gh.landing[1], gh.landing[2] + 12, 0, 0.12); await sleep(700);
  const lab = await page.evaluate(() => [...document.querySelectorAll('.place-label')].filter((e) => e.style.display !== 'none').map((e) => e.textContent));
  check('6. A place name is shown near the Guild Hall', lab.includes('Guild Hall'), JSON.stringify(lab));
  await page.evaluate(() => vox.settings.set('labels', false)); await sleep(400);
  const lab2 = await page.evaluate(() => [...document.querySelectorAll('.place-label')].filter((e) => e.style.display !== 'none').length);
  check('6. Place names can be switched off in Settings', lab2 === 0);
  await page.evaluate(() => vox.settings.set('labels', true));

  // 7. Opening a panel still works and Esc closes it (regression guard for the pointer-lock flow)
  await aimAt(...(await page.evaluate(() => { const c = vox.interaction.cellsOf('sign.guild_hall')[0]; return [c[0] + 0.5, c[1] + 0.5, c[2] + 0.5]; })));
  await sleep(300);
  await page.keyboard.press('KeyE'); await sleep(300);
  check('7. A sign still opens its panel', await panelOpen());
  await page.keyboard.press('Escape'); await sleep(300);
  check('7. Esc closes the panel', !(await panelOpen()));

  check('8. No console or page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
  await browser.close();
  console.log(failed ? `${failed} check(s) FAILED` : 'all polish checks passed');
  process.exit(failed ? 1 : 0);
})();
