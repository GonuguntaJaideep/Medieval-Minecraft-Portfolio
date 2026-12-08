# Content stage report

## What was built
- **One editable folder, `public/content/`**: profile, projects (with case studies), experience, education, resume (+PDF), contact (+socials, optional form), experiments. All text is clearly marked `[placeholder]`; nothing invented.
- **`src/content/`**: `validate.mjs` (plain-language checker, shared by the site and `npm run content:check`), `load.ts`, `types.ts`, `render.ts` (one set of HTML builders used by both modes; all text escaped, links must be https), `panels.ts` (building -> panel mapping, no text inside), `content.css`.
- **Browse mode** (`src/browse/`): Home, Projects, case study pages, About, Experience, Education, Resume, Contact, Sketches & experiments. Hash routes `#/browse/...`. Never loads the 3D engine (the 628 kB engine chunk is a separate lazy download).
- **`src/entry.ts`**: loads content, picks the mode. Touch-only devices and browsers without WebGL 2 get Browse automatically. A broken content file shows a plain-language message naming the file.
- **3D**: every building shows its content in an HTML panel; exhibitions open full case studies inside the panel; persistent HUD (name and title, current location, Map / Resume / Contact / Settings / Browse buttons, movement hints); keys M, R, P, O; Settings panel (mouse speed, hints, larger text, reduce motion; saved in the browser).
- Esc / pointer-lock code untouched; Panel gained Tab-focus trapping and in-panel navigation only.

## Technical decisions
- Content is fetched at run time from `public/content/*.json` (not bundled): editing a file and pressing F5 is enough; no rebuild needed to preview.
- Mode switch between 3D and Browse reloads the page on purpose, so the 3D engine's memory is freed.
- Optional contact form: not rendered and never sends anything unless `contactForm.endpoint` is an https address; then it posts name, email, message only on submit.
- Contrast: dark brown on parchment about 11:1; links about 7:1; focus ring 3 px blue; Browse respects `prefers-reduced-motion`.
- No new dependencies.

## Conflicts / notes
- The architecture proposed deep links `#/projects/slug` opening panels in 3D. Not built (not in the brief); Browse deep links `#/browse/projects/<id>` work.
- Resume "preview" is an HTML summary of the same data plus the PDF download, not an embedded PDF viewer (cheaper on old computers).

## Tests
- `npm test`: 21 pass (adds 5 content-validation tests).
- `npm run build`: passes (includes the content check).
- `tests/e2e/content.cjs`: Browse routes, keyboard use, phone width, escaping of injected HTML, broken-file message, contact-form safety, every destination's panel in 3D, HUD, settings persistence, mode switching, no-WebGL fallback. Passes on the dev server and the production build.
- `tests/e2e/village.cjs`: 90/90 on the dev server and the production build (no regressions).
- Real-browser checks use headless Chromium with software rendering and a pointer-lock shim, not Jai's hardware.

## Known issues
- All content is placeholder; no real images, so image layout is only verified with the stand-in files.
- No screen-reader testing with real assistive software; semantics (landmarks, headings, labels, focus order) were checked by script only.
- Settings reduce-motion freezes clouds and removes UI fades; the world has no other animation yet.
- Quality presets for slow computers belong to the polish stage.

## Performance
- Browse: about 22 kB of JavaScript (entry + render + browse), no WebGL. 3D load and frame cost unchanged apart from a small DOM HUD (location check 4 times a second).

## Next recommended task
Fill in your real content using `docs/CONTENT-GUIDE.md`, play the village and send F3 numbers, then the polish / performance stage.
