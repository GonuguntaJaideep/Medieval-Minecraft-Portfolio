# Medieval Village Portfolio (first vertical slice)

A browser-based, Minecraft-style floating medieval village that will become an interactive design portfolio.
This slice has one floating island, one small house, and one sign you can read.

Engine adapted from [Mynecraft](https://github.com/zimkk/mynecraft) by Hassan Nazir (MIT). See `THIRD_PARTY.md`.

## Run it (Windows, macOS, Linux)
1. Install [Node.js](https://nodejs.org/) 20 or newer (LTS). Check with `node -v`.
2. In a terminal, in this folder:
   ```
   npm install
   npm run dev
   ```
3. Open **http://localhost:5173/** in Chrome or Edge. Click **Play**.

Production build: `npm run build`, then `npm run preview` and open the URL it prints.

## Controls
| Key | Action |
|---|---|
| W A S D / mouse | Move / look |
| Space, Shift | Jump, sprint |
| Double-tap Space, or F | Toggle creative flight (Space up, C down; touching the ground ends it) |
| E | Use what the crosshair is on (the sign) |
| H | Return to spawn |
| Esc | Close the panel (click to continue), or pause during play |
| F3 | Debug and performance numbers (FPS, draw calls, triangles, memory, load time) |

## Try this
Spawn on the road south of the square and walk north. Press **M** for the village map (a drawn plan of every island and bridge, with a travel button for each of the 11 destinations). Read any sign with **E**. Cross a bridge on foot, or fly (double-tap **Space**). **H** returns to the spawn point.

## How the village is made
```
tools/village-design.mjs + tools/design/*.mjs   the village as code: every building, prop and bridge, its place and rotation
      |  writes
      v
structures/*.schem (+ .meta.json)   world/layout.json   world/destinations.json   src/world/interactions.json
      |  npm run world  (palette/palette.json + palette/mc-map.json decide block ids)
      v
src/world/generated/*.json  -->  chunk arrays at run time (no per-block objects)
src/content/panels.ts       panel text (placeholder); separate from world and engine code
```
Commands: `npm run design` (regenerate structures and layout), `npm run world` (convert to engine data), `npm run palette` (regenerate block shapes), `npm test` (tool tests), `npm run build`, `npm run test:e2e` (needs Playwright and a running server; see the header of `tests/e2e/village.cjs`).

See `docs/VILLAGE-REPORT.md` for the village stage (measurements, tests, known issues, differences from the architecture), `docs/SLICE-REPORT.md` for the earlier slice, and `ASSETS/LEDGER.csv` for asset provenance.


## Your content
All portfolio text, pictures and the resume PDF live in `public/content/`. See `docs/CONTENT-GUIDE.md` (what to edit) and `docs/WINDOWS-GUIDE.md` (running it on Windows). `npm run content:check` explains problems in plain language.
