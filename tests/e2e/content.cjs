// Browser acceptance run for the content stage: Browse mode, the 3D panels, HUD, settings, and safety checks.
//   node tests/e2e/content.cjs [url]         (needs playwright: NODE_PATH=$(npm root -g))
const { chromium } = require('playwright');
const URL = (process.argv[2] || 'http://localhost:5173/').replace(/\/$/, '') + '/';
const SHOTS = process.env.SHOT_DIR || '';
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
function check(name, pass, detail = '') { if (!pass) fails++; console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); }

(async () => {
  const browser = await chromium.launch({ args: ARGS });
  const newPage = async (opts = {}, shim = false) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, ...opts });
    if (shim) await ctx.addInitScript({ path: __dirname + '/fakelock.js' });
    const page = await ctx.newPage();
    page.errors = [];
    page.reqs = [];
    page.on('pageerror', (e) => page.errors.push(e.message));
    page.on('console', (m) => { const u = m.location().url || ''; if (m.type() === 'error' && !u.endsWith('/favicon.ico') && !u.includes('fonts.g')) page.errors.push(m.text()); });
    page.on('request', (r) => page.reqs.push({ url: r.url(), method: r.method() }));
    return page;
  };

  // ================= BROWSE MODE =================
  {
    const page = await newPage();
    await page.goto(URL + '#/browse');
    await page.waitForSelector('#browse-main h1');
    check('Browse: home page renders name as heading and has 8 menu links', (await page.locator('.b-header nav a').count()) === 8 && (await page.textContent('#browse-main h1')).includes('Your name'));
    check('Browse: the 3D engine is never requested', !page.reqs.some((r) => /three|\/src\/main|Game\.ts|ChunkMesher|TextureAtlas/i.test(r.url)), page.reqs.filter((r) => /\.(ts|js)(\?|$)/.test(r.url)).map((r) => r.url.split('/').pop()).join(', '));
    const routes = ['projects', 'projects/project-one', 'about', 'experience', 'education', 'resume', 'contact', 'experiments'];
    for (const r of routes) {
      await page.goto(URL + '#/browse/' + r);
      await page.waitForFunction((r) => document.title.length > 0 && location.hash.endsWith(r), r);
      const h1 = await page.textContent('#browse-main h1');
      const body = await page.textContent('#browse-main');
      const bad = /undefined|\[object|null/.test(body);
      const imgsNoAlt = await page.$$eval('#browse-main img', (els) => els.filter((i) => !i.getAttribute('alt')).length);
      check(`Browse: /${r} renders (h1 "${h1.slice(0, 30)}"), no broken text, every image has alt`, h1.length > 0 && !bad && imgsNoAlt === 0);
    }
    await page.goto(URL + '#/browse/projects/project-one');
    await page.waitForSelector('#browse-main h2');
    const heads = await page.$$eval('#browse-main h2', (e) => e.map((x) => x.textContent));
    check('Browse: case study has the six sections in order', JSON.stringify(heads) === JSON.stringify(['Brief', 'Research', 'Insights', 'Exploration', 'Development', 'Outcome']), heads.join(','));
    check('Browse: case study shows image, diagram, video, prototype and link entries', (await page.locator('#browse-main figure').count()) >= 5 && (await page.locator('.pc-extlink').count()) === 2);
    check('Browse: unfilled [placeholders] are highlighted', (await page.locator('.ph').count()) > 5);
    await page.goto(URL + '#/browse/resume');
    await page.waitForSelector('a[download]');
    check('Browse: resume offers a PDF download that exists', await page.evaluate(async () => { const a = document.querySelector('a[download]'); const r = await fetch(a.href); return r.ok && (await r.arrayBuffer()).byteLength > 100 && a.getAttribute('href') === 'content/files/resume.pdf'; }));
    await page.goto(URL + '#/browse/contact');
    await page.waitForSelector('#browse-main h1');
    check('Browse: contact shows no form when no endpoint is configured, and email is plain text while it is a placeholder', (await page.locator('form').count()) === 0 && (await page.locator('a[href^="mailto:"]').count()) === 0);
    await page.goto(URL + '#/browse/nope');
    await page.waitForSelector('#browse-main h1');
    check('Browse: unknown address shows a friendly not-found page', (await page.textContent('#browse-main')).includes('does not exist'));
    // keyboard
    await page.goto(URL + '#/browse');
    await page.waitForSelector('#browse-main h1');
    await page.reload(); await page.waitForSelector('#browse-main h1');
    await page.keyboard.press('Tab');
    check('Browse keyboard: first Tab stop is the skip link', await page.evaluate(() => document.activeElement.id === 'skip'));
    await page.keyboard.press('Enter');
    check('Browse keyboard: skip link moves focus to the main content', await page.evaluate(() => document.activeElement.id === 'browse-main'));
    await page.focus('.b-header nav a[data-path="about"]');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => location.hash === '#/browse/about' && document.title.startsWith('About') && document.activeElement.id === 'browse-main');
    check('Browse keyboard: Enter on a menu link navigates, focus moves to the new page, menu marks the current page', await page.evaluate(() => document.activeElement.id === 'browse-main' && document.querySelector('nav a[aria-current="page"]').dataset.path === 'about' && document.title.startsWith('About')));
    check('Browse: no console errors', page.errors.length === 0, page.errors.join(' | '));
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/browse-home.png` });
    await page.goto(URL + '#/browse/projects/project-one');
    await page.waitForSelector('#browse-main h2');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/browse-case-study.png`, fullPage: false });
    // go to 3D from browse
    await page.context().close();
  }
  // responsive
  {
    const page = await newPage({ viewport: { width: 375, height: 700 }, hasTouch: true, isMobile: true });
    await page.goto(URL);
    await page.waitForSelector('#browse-main h1');
    check('Phone: touch-only devices land in Browse mode and the address becomes #/browse', page.url().endsWith('#/browse'));
    await page.goto(URL + '#/browse/projects/project-one'); await page.waitForSelector('#browse-main h2');
    const over = await page.evaluate(() => { const b = document.getElementById('browse'); return b.scrollWidth - b.clientWidth; });
    check('Phone 375px: no sideways scrolling in the case study', over <= 1, `overflow ${over}px`);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/browse-phone.png` });
    await page.context().close();
  }
  // safety: injected markup is shown as text, never run
  {
    const page = await newPage();
    await page.route('**/content/profile.json', async (route) => {
      const r = await route.fetch(); const j = await r.json();
      j.name = '<img src=x onerror="window.__xss=1">Mallory'; j.about.intro[0] = '<script>window.__xss=2</script>hello';
      await route.fulfill({ response: r, json: j });
    });
    await page.goto(URL + '#/browse'); await page.waitForSelector('#browse-main h1'); await sleep(300);
    check('Safety: HTML typed into a content file is shown as text and never runs', (await page.evaluate(() => window.__xss)) === undefined && (await page.textContent('.b-name')).includes('<img'));
    await page.context().close();
  }
  // broken content file => friendly message
  {
    const page = await newPage();
    await page.route('**/content/projects.json', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{ "projects": [ { "id": "x", } ] }' }));
    await page.goto(URL + '#/browse'); await page.waitForSelector('h1');
    const txt = await page.textContent('body');
    check('Broken content file: a plain-language message names projects.json instead of a blank page', txt.includes('projects.json') && txt.includes('missing comma'));
    await page.context().close();
  }
  // optional contact form: only sends when an endpoint is configured
  {
    const page = await newPage();
    await page.route('**/content/contact.json', async (route) => {
      const r = await route.fetch(); const j = await r.json();
      j.contactForm.endpoint = 'https://forms.example.test/submit'; j.email = 'hello@example.com';
      await route.fulfill({ response: r, json: j });
    });
    let posted = null;
    await page.route('https://forms.example.test/submit', async (route) => { posted = route.request().postData(); await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); });
    await page.goto(URL + '#/browse/contact'); await page.waitForSelector('form.pc-form');
    check('Contact form: appears only when an endpoint is configured; real email becomes a mailto link', (await page.locator('a[href="mailto:hello@example.com"]').count()) === 1);
    check('Contact form: nothing is sent before the visitor submits', posted === null && !page.reqs.some((r) => r.method === 'POST'));
    await page.fill('input[name=name]', 'Test'); await page.fill('input[name=email]', 't@example.com'); await page.fill('textarea', 'Hi');
    await page.click('button[type=submit]'); await page.waitForFunction(() => document.querySelector('.pc-form-status').textContent.includes('Thank you'));
    check('Contact form: submit posts the three fields only to the configured address', posted && JSON.parse(posted).message === 'Hi' && Object.keys(JSON.parse(posted)).length === 3);
    await page.context().close();
  }

  // ================= EXPLORE (3D) MODE =================
  {
    const page = await newPage({}, true);
    await page.goto(URL);
    await page.waitForFunction(() => window.vox && vox.metrics().loadMs !== null, null, { timeout: 90000 });
    check('3D: HUD shows name and title from the content file', (await page.textContent('#hud .hud-id')).includes('Your name'));
    check('3D: start screen offers Play; HUD has Map, Resume, Contact, Settings and Browse buttons', (await page.isVisible('#m-play')) && (await page.locator('#hud .hud-nav button').count()) === 5);
    await page.click('#m-play'); await sleep(800);
    const title = () => page.evaluate(() => document.getElementById('panel-title').textContent);
    const open = () => page.evaluate(() => getComputedStyle(document.getElementById('panel')).display !== 'none');
    const where = () => page.evaluate(() => document.getElementById('hud-where').textContent);
    for (const [key, expect] of [['KeyM', 'Village map'], ['KeyR', 'Records Tower'], ['KeyP', 'Raven Post'], ['KeyO', 'Settings']]) {
      await page.keyboard.press(key); await sleep(250);
      check(`3D: key ${key.slice(3)} opens "${expect}"`, (await open()) && (await title()).includes(expect), await title());
      await page.keyboard.press('Escape'); await sleep(250);
      check(`3D: Esc closes it`, !(await open()));
      await page.click('body', { position: { x: 640, y: 400 } }).catch(() => {}); await sleep(250);
      if (!(await page.evaluate(() => !!document.pointerLockElement))) await page.evaluate(() => vox.input.requestLock());
      await sleep(250);
    }
    // visit every destination, read its sign
    const expectTitle = { village_square: 'Village map', home_workshop: 'Home & Workshop', guild_hall: 'Guild Hall', records_tower: 'Records Tower', raven_post: 'Raven Post', artists_courtyard: "Artist's Courtyard", airship_dock: 'Airship Dock', exhibit_1: 'Exhibition 1', exhibit_2: 'Exhibition 2', exhibit_3: 'Exhibition 3', portrait_platform: 'Portrait Platform' };
    const ids = await page.evaluate(() => vox.destinations.map((d) => d.id));
    for (const id of ids) {
      await page.evaluate((id) => vox.teleportTo(id), id); await sleep(700);
      if (!(await page.evaluate(() => !!document.pointerLockElement))) await page.evaluate(() => vox.input.requestLock());
      await sleep(250);
      const lbl = await where();
      await page.evaluate((id) => {
        const d = vox.destinations.find((x) => x.id === id);
        const cells = vox.interaction.cellsOf(d.hotspot);
        const c = cells.slice().sort((a, b) => Math.hypot(a[0] - d.landing[0], a[2] - d.landing[2]) - Math.hypot(b[0] - d.landing[0], b[2] - d.landing[2]))[0];
        const p = vox.player, e = p.eyePosition, dx = c[0] + 0.5 - e.x, dy = c[1] + 0.5 - e.y, dz = c[2] + 0.5 - e.z;
        p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz));
      }, id); await sleep(250);
      await page.keyboard.press('KeyE'); await sleep(350);
      const ok = (await open()) && (await title()).includes(expectTitle[id]);
      const body = await page.textContent('#panel-body');
      check(`3D: ${id}: location "${lbl}", E opens "${await title()}" with real content`, ok && body.trim().length > 20 && !/undefined|\[object/.test(body));
      if (id === 'exhibit_1') {
        await page.click('[data-open-panel^="project:"]'); await sleep(300);
        check('3D: exhibition -> "Read the case study" shows the six sections inside the panel', (await page.locator('#panel-body h3').count()) === 6 && (await page.locator('#panel-body [data-goto]').count()) === 1);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/3d-case-study.png` });
      }
      if (id === 'raven_post' && SHOTS) await page.screenshot({ path: `${SHOTS}/3d-raven-post.png` });
      if (id === 'home_workshop' && SHOTS) await page.screenshot({ path: `${SHOTS}/3d-home.png` });
      await page.click('#panel-close'); await sleep(300);
      if (!(await page.evaluate(() => !!document.pointerLockElement))) await page.evaluate(() => vox.input.requestLock());
    }
    // settings
    await page.keyboard.press('KeyO'); await sleep(250);
    await page.fill('#set-sens', '2'); await page.dispatchEvent('#set-sens', 'input');
    await page.uncheck('#set-hints'); await page.check('#set-large');
    check('3D settings: sensitivity, hints and text size apply immediately', await page.evaluate(() => vox.player.sensitivity === 2 && getComputedStyle(document.getElementById('hud-hints')).display === 'none' && document.documentElement.classList.contains('large-text')));
    await page.click('#panel-close'); await sleep(200);
    await page.reload(); await page.waitForFunction(() => window.vox);
    check('3D settings: remembered after reload', await page.evaluate(() => vox.player.sensitivity === 2));
    await page.evaluate(() => localStorage.clear());
    check('3D: no console errors', page.errors.length === 0, page.errors.join(' | '));
    await page.reload(); await page.waitForFunction(() => window.vox);
    // HUD Browse button -> Browse mode, engine gone
    await page.click('#hud [data-a="browse"]');
    await page.waitForSelector('#browse-main h1');
    check('3D -> Browse: the HUD button switches to the normal website', page.url().endsWith('#/browse') && !(await page.evaluate(() => !!window.vox)));
    await page.click('#to3d'); await page.waitForFunction(() => window.vox, null, { timeout: 90000 });
    check('Browse -> 3D: the button returns to the village', !page.url().includes('browse'));
    await page.context().close();
  }
  // no WebGL2 -> Browse with a notice
  {
    const page = await newPage();
    await page.addInitScript(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return t === 'webgl2' ? null : o.call(this, t, ...a); }; });
    await page.goto(URL); await page.waitForSelector('#browse-main h1');
    check('No WebGL2: falls back to Browse with an explanation', (await page.textContent('.b-notice')).includes('WebGL'));
    await page.context().close();
  }

  await browser.close();
  console.log(fails ? `\n${fails} CHECK(S) FAILED` : '\nALL CHECKS PASSED');
  process.exit(fails ? 1 : 0);
})();
