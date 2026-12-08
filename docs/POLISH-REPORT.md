# Polish, atmosphere and performance report

## What was built
- **Day and night themes** using the existing sky, sun and moon, and fog. Day: blue sky, warm sunlight, bright stone and timber. Night: dark blue sky with stars, cool moonlight, warm lanterns, glowing windows. The change is the sun or moon travelling along its normal path for about 3 seconds (instant if "Reduce motion" is on).
- **Sun and Moon Shrine**, a physical landmark west of the spawn road: a brick spire between a gold sun stone and a blue moon stone (the stones glow a little at night). Look at it, press **E**; no panel opens, the world changes; **E** again switches back. The same switch is in Settings. The choice is remembered in the browser.
- **Atmosphere**: horizon silhouettes of far islands (one draw call), cooler blue night clouds, lit windows at night, a warm lantern colour with a soft flicker, gentle water shimmer, and optional **ambient sound** (wind, birds by day, crickets at night, a two-note chime at the shrine). Sound is generated in the browser, uses no audio files, and is always off when the site opens.
- **Quality settings** (Settings > Quality): **Low** (default), Medium, High. See the table below for what each does.
- **Polish**: place names floating above doors (the signs still show pictures; the names are plain HTML, hidden by walls, switchable in Settings), short fades when panels, prompts and the day/night message appear (all off with "Reduce motion"), the interaction prompt names the shrine action ("switch to night").
- Esc / pointer-lock code was not changed (a regression test covers it).

## Quality levels
| | Low (default) | Medium | High |
|---|---|---|---|
| Pixel ratio limit | 1 | 1.5 | 2 |
| Chunks around you | 5 | 6 | 7 |
| Cloud sheets (texture) | 1 (128 px) | 2 (256 px) | 2 (256 px) |
| Stars / far islands | 250 / 3 | 500 / 5 | 700 / 7 |
| Water shimmer and lantern flicker | off | on | on |

Day/night, lit windows, shrine and place names work on every level.

## Performance: before and after
Raw files: `docs/perf/*.json`. Script: `tests/perf/measure.cjs` (`npm run perf -- <url> <label> <out.json>`, set `QUALITY=low|medium|high`). Five fixed viewpoints, 4 seconds each.

| Run | Load (s) | Chunks loaded | Geometry memory (MB) | Draw calls (spawn / square) | Triangles (spawn / square) | Avg FPS over 5 views (software rendering) |
|---|---|---|---|---|---|---|
| Before (baseline, run 1) | 2.0 | 169 | 10.16 | 58 / 47 | 99,376 / 72,950 | 38.1 |
| Before (baseline, run 2) | 1.5 | 169 | 10.16 | 58 / 47 | 99,376 / 72,950 | 40.2 |
| After: Low (new default) | 1.1 | 95 | 5.38 | 44 / 41 | 85,556 / 71,146 | 47.2 |
| After: Low, 2nd run | 1.2 | 95 | 5.38 | 44 / 41 | 85,556 / 71,146 | 46.0 |
| After: Medium | 1.5 | 129 | 5.63 | 54 / 48 | 98,492 / 73,200 | 36.3 |
| After: High | 1.7 | 169 | 5.97 | 59 / 48 | 100,520 / 73,300 | 37.2 |

**These are SOFTWARE-rendering numbers from the cloud (no graphics chip), only good for before/after comparison, run to run noise is about 5 FPS. They are not how fast it runs on a real computer.**

Reading it honestly:
- **Memory for the 3D shapes halved** (10.2 MB to 6.0 MB at the same distance) by dropping an unused data channel and storing light as 1 byte instead of 4. This is measured and real, and applies at every level.
- **Low** loads fewer chunks (169 to 95), makes fewer draw calls (58 to 44) and loaded about 1.4 times faster here; software-rendered FPS rose about 20 percent.
- **Medium and High did not get faster** in this test (within noise of the old version, High maybe slightly slower): they now include the far islands and extra shader work (tint, water shimmer, flicker, glowing windows). The old build had no such effects. Whether that matters is only knowable on real hardware.
- **Triangles barely changed (about 100,000 at the spawn).** The big remaining lever is merging neighbouring flat faces into larger ones ("greedy meshing"). Not done: it changes how every block is drawn and how light is baked, which is a larger and riskier change than this stage's brief. It is the recommended next performance task if the real-machine numbers are still too low.
- Real-machine baseline from Jai's F3 (village build, before this stage): 48 FPS average, 24 minimum, p95 frame 21.2 ms, 46 draw calls, 75,650 triangles, 33 MB JS heap, 0.9 s load. **An after-reading from the same computer is still needed**; steps below.
- Other changes with no measurable effect in the cloud: the chunk streaming scan now stops when nothing around you has changed (it used to walk about 200 chunk lookups and copy a list every frame).

## Files changed
New: `src/core/Quality.ts`, `src/core/Ambience.ts`, `src/ui/Labels.ts`, `tests/e2e/polish.cjs`, `tests/perf/measure.cjs`, `docs/perf/*`, `docs/POLISH-REPORT.md`, screenshots `docs/evidence/polish-*.png`, shrine structure `structures/sun-moon-shrine.*`.
Changed: `src/main.ts`, `src/core/Game.ts`, `src/rendering/{ChunkMaterial,ChunkMesher,ChunkRenderer,DayNightCycle,Sky,TextureAtlas}.ts`, `src/world/{BlockRegistry,ChunkStreamer}.ts`, `src/ui/Settings.ts`, `index.html` (styles), `tools/design/buildings.mjs`, `tools/village-design.mjs`, `tools/gen-palette.mjs` (two new blocks appended, ids unchanged), generated world data and `world/layout.json`, `package.json` (two scripts), `ASSETS/LEDGER.csv`, `docs/WINDOWS-GUIDE.md`.

## Technical decisions
- Night and day are done in the existing chunk shader with three colour numbers and one "window glow" number. Nothing is re-meshed when the theme changes, no extra lights, no post-processing.
- The sun/moon moves forward only, so day to night passes the sunset and night to day passes the sunrise.
- Low is the default for everyone: the browser cannot reliably tell how weak a computer is.
- No new dependencies (one helper from the already-installed `three` package is used to merge the far islands).
- Audio is generated, so there is nothing to license. Fonts: the site still loads the VT323 font from Google Fonts (from the earlier stages); bundling it locally would remove that outside request and is an easy follow-up if wanted.

## Tests performed
- `npm test`: 21 pass. `npm run build`: passes.
- `tests/e2e/village.cjs`: 90/90 on the production build, also with a real Pointer Lock (headed Chromium).
- `tests/e2e/content.cjs`: all pass.
- `tests/e2e/polish.cjs` (new): defaults, quality switching through the real Settings panel, sound opt-in, shrine prompt, E switches to night and back, reduced-motion instant switch, theme remembered after reload while sound stays off, place names near the Guild Hall and switching them off, sign panel and Esc still work, no console errors. All pass.

## Known issues / limits
- Not tested on real hardware, a real screen reader, or with real audio output (the cloud has no speakers); the sound code is only checked for switching on and off.
- Interiors are still empty; windows glow at night but there is nothing inside to see.
- Place names can appear through thin gaps in a wall (only a single ray is tested).
- The Browse (normal website) mode has no night theme.
- Stair corners and signs showing pictures instead of words are unchanged (words are the floating names).

## Next recommended task
Send the real-computer F3 reading (steps below). If the average FPS is still under 45 on Low, do greedy meshing.

## How to update and test on Windows (written for a complete beginner)
You need the folder from the earlier guide. If you never made it, open `docs/WINDOWS-GUIDE.md` first, parts A and B.

1. **Stop the old site if it is running.** Find the PowerShell window where it runs and press `Ctrl` and `C` together. If it asks, type `Y` and press Enter.
2. **Open PowerShell.** Press the Windows key, type `PowerShell`, press Enter.
3. **Go into the project folder.** Type this (change the path to where your folder is; in File Explorer right-click the folder, choose *Copy as path*, paste it between the quotes) and press Enter:
   `cd "C:\path\to\Medieval-Minecraft-Portfolio"`
   *What it does:* moves PowerShell into the folder. *Success:* the line now ends with `Medieval-Minecraft-Portfolio>`.
4. `git fetch origin`
   *What it does:* asks GitHub what is new. *Success:* it prints nothing, or a few lines, and no red error.
5. `git checkout claude/project-thread-u3xm4y`
   *What it does:* switches your folder to the newest version. *Success:* `Switched to a new branch` or `Switched to branch`. If it says your local changes would be overwritten, type `git stash`, press Enter, then repeat this step.
6. `git pull origin claude/project-thread-u3xm4y`
   *What it does:* downloads the newest files. *Success:* a list of files, or `Already up to date.`
7. `npm install`
   *What it does:* makes sure the libraries are present (nothing new was added). *Success:* it ends without red `ERR!` lines.
8. `npm run dev`
   *What it does:* starts the site. *Success:* it prints `Local: http://localhost:5173/`. Leave this window open.
9. Open **Chrome or Edge**, go to **http://localhost:5173/**, press **Ctrl + F5** (forces a fresh load), click **Play**.

**What to try:**
- Walk to the Sun and Moon Shrine (a tall brick spire between a gold sun stone and a blue moon stone, west of the road near where you start). Look at it, press **E**. The sun should travel across and night should fall in about 3 seconds, with glowing windows and lanterns. Press **E** again for day.
- Press **O** (Settings). Under **Graphics**, see Quality (starts on Low), Night theme, place names and Ambient sound. Tick Ambient sound to hear wind and birds (turn your volume up a little).
- **Measure for me (after-reading):** the Settings quality is on **Low**. Click Play, stand at the spawn point (press **H** to return there), look straight down the road at the village, press **F3** and wait 20 seconds without moving. Take a screenshot (Windows key + Shift + S) and send it. Then repeat after choosing **Medium**, and again with **High**, pressing **H** each time. *What I need from each screenshot:* the FPS line, draw calls, triangles and load time.
- If it feels slow even on Low, tell me; that decides whether greedy meshing is next.

**If something fails:** red text mentioning `EADDRINUSE` or "port in use" means an old copy is still running; close all PowerShell windows and start again from step 2. A black screen: press **F12**, click *Console*, screenshot it and send it to me.
