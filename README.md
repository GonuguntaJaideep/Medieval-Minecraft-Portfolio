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
Spawn, walk north to the house, look at the wooden sign on the post right of the path (a prompt appears), press **E**, read the panel, press **Close** (or **Esc**), then press **H** or use **Return to spawn**.

## How the village is made
```
structures/*.schem  --(npm run world)-->  src/world/generated/*.json  --> chunk arrays at run time
        ^ made by tools/make-test-house.mjs        palette/palette.json + palette/mc-map.json decide block ids
world/layout.json   where each structure sits and how it is rotated
src/world/interactions.json   registered interaction ids (build fails if a hotspot uses an unregistered id)
src/content/panels.ts         panel text (placeholder); separate from world and engine code
```
Commands: `npm run world` (convert), `npm test` (tool tests), `npm run build`, `npm run test:e2e` (needs Playwright and a running server; see header of `tests/e2e/slice.cjs`).

See `docs/SLICE-REPORT.md` for measurements, tests and known issues, and `ASSETS/LEDGER.csv` for asset provenance.
