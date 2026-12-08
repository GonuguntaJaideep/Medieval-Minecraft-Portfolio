# Vertical slice report

One floating island, one small medieval house converted from a `.schem` into native chunks, one interactive sign.

## What it is
- **Island**: ~34 blocks across, grass over dirt over a tapering stone underside, generated in code (`src/terrain/IslandGenerator.ts`).
- **House**: `structures/test-house.schem` (Sponge v2, 13x12x15, 506 blocks) made by `tools/make-test-house.mjs`. `npm run world` converts it
  (`tools/world-build.mjs`) into `src/world/generated/slice.json`: plain block ids. At run time the generator stamps those ids into the same chunk arrays as the terrain.
  No per-block Three.js objects, no GLB. Collision, lighting and raycasting treat the house like any other blocks.
- **Pipeline handles**: positions, palette mapping (`palette/mc-map.json`), axis orientation for logs, 90-degree rotation of whole structures (axis blocks swap), transparent glass, texture mapping through the palette, and unsupported blocks.
- **Unsupported blocks**: an unknown block name fails the build with its name. Known blocks in a shape the engine cannot draw yet (stairs, slabs, doors, panes) are mapped to a full cube **with a warning** (see below).
- **Interaction**: `sign.welcome` is registered in `src/world/interactions.json`. The hotspot cell comes from `structures/test-house.meta.json`, transformed into world coordinates by the builder. At run time the existing voxel raycast looks up the hit cell in that table, so ordinary blocks never trigger. Break/place are removed (read-only village).
- **Controls**: WASD, mouse look, Space jump, Shift sprint, double-tap Space or F for flight (Space up, C down), E to use, H return to spawn, Esc pause, F3 debug and performance numbers.

## Measurements
All numbers are from a **cloud container with no GPU** (Chromium on SwiftShader software rendering, 4 CPU cores, 1280x720). They show the pipeline works and the geometry is small. They say **nothing** about FPS on an old computer; that still has to be measured on real hardware (press F3 in the game to see the same numbers).

| Metric | Value | Where it comes from |
|---|---|---|
| Load time to first fully meshed frame | 1.0-1.9 s (dev shim run 1.2 s; production, headed, real pointer lock 1.9 s) | `Metrics.markReady`, from navigation start; includes start-up of the page |
| Schematic conversion time | 2.8 ms (parse, map palette, rotate, place: 506 blocks, Node 22) | `src/world/generated/report.json`, offline build step |
| Whole `npm run world` | about 4 ms | same report |
| Draw calls | 17 | `renderer.info.render.calls` (island chunks plus sky, clouds, sun) |
| Triangles | 8,008 | `renderer.info.render.triangles` |
| Geometries / textures | 15 / 3 | `renderer.info.memory` |
| JS heap | 12-16 MB | `performance.memory` (Chromium) |
| Frame rate | 35-38 FPS average (dev shim); 21 FPS average, p95 frame 83 ms (production, headed, software rendering under Xvfb) | **software rendering, not a GPU**: ignore as a hardware figure |
| Production bundle | 565 kB JS (146 kB gzip), plus a 7 kB worker; 576 kB dist | `npm run build` |

Raw runs: `docs/evidence/metrics-*.json`. Screenshots: `docs/evidence/`.

## Tests run
- `npm test`: 10 tool tests (NBT, `.schem` v2 and v3 incl. multi-byte varints, bad version, truncated data, palette mapping incl. unknown-block failure, rotation, the real world build and that the hotspot sits on the sign block). 10/10.
- `npm run build` (world freshness check, `tsc --noEmit`, Vite production build): passes. Only Vite's bundle-size warning (Three.js).
- `npm run test:e2e` (`tests/e2e/slice.cjs`, 46 checks covering Jai's 10 acceptance steps plus walking, jumping, wall and glass collision, flight, 7 negative "ordinary block" checks, panel focus, Esc, void respawn): **46/46** on the dev server (headless, pointer-lock shim) and **46/46** on the production build (headed Chromium, real Pointer Lock).
- The earlier sandbox acceptance suite tested break/place, hotbar and saves, which this project removes on purpose. Its movement and collision checks were carried into `slice.cjs`.

## Known issues and limits
1. Stairs, slabs, doors and glass panes are rendered as **full cubes** (warnings printed by the build). The roof is therefore stepped cubes, and the door is a closed block. Real shapes are architecture task T7; not needed for the slice.
2. Not tested by hand: a physical Esc key press (the test emulates what the browser does), Firefox/Edge/Brave, and any real GPU.
3. Block light does not cross chunk borders (upstream design); no seams were visible in the screenshots.
4. Interiors, village layout, satellite islands, content system, Browse mode: not started (out of scope for the slice).
5. Sky/clouds are the upstream ones and may be a large share of frame cost on weak GPUs (see the architecture risk register); not tuned in this slice.
6. Window glass shows the dark interior; there are no interior walls or floors lit differently.

## Next recommended task
Jai runs it and checks the feel. Then: real block shapes (stairs/slab/door) in the mesher with collision (T7), and a measurement on the real machine (T10) before building more houses.
