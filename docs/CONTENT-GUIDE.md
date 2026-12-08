# How to put your own content into the portfolio

This guide assumes you have never edited a website before. Everything you can change lives in **one folder**:

```
public/content/
```

You never need to open anything under `src/` for content. The 3D village and the normal website (Browse mode) both read the same files, so you write each thing once and it appears in both.

## The golden rules

1. **Square brackets mean "still a placeholder".** Anything written like `[Your name]` is a stand-in. The site shows it with a yellow highlight so you can see what is left. Replace the whole thing, brackets included: `"[Your name]"` becomes `"Aisha Rahman"` (use your real name, of course).
2. **Keep the quotation marks.** Text in these files always sits between straight double quotes: `"like this"`.
3. **Keep the commas.** Every item in a list needs a comma after it, **except the last one**. A missing or extra comma is the number one cause of problems.
4. **Never invent things.** Only write achievements, jobs, dates, project results and links that are real.
5. **Save, then check.** After editing, run the check (see "Check your work" below). It tells you in plain language what is wrong and where.

## Which program to edit with

Use **Notepad** (already on Windows) or, better, **Visual Studio Code** (free, code.visualstudio.com). Open the file with right-click, then *Open with*. These are plain text files; do not use Word.

## The files, one by one

| File | What it controls | Where it appears in the village |
|---|---|---|
| `profile.json` | Your name, title, one-line tagline, welcome text, about text, design philosophy, interests, portrait, sketches | Name and title at the top of the screen; **Airship Dock** (welcome), **Home & Workshop** (about), **Portrait Platform** |
| `projects.json` | Your projects and their case studies | **Exhibition 1, 2, 3** buildings |
| `experience.json` | Jobs, roles, responsibilities, achievements | **Guild Hall** |
| `education.json` | Schools and courses | **Guild Hall** |
| `resume.json` + `files/resume.pdf` | Resume summary and the PDF people can download | **Records Tower** |
| `contact.json` | Email, social links, optional contact form | **Raven Post** |
| `experiments.json` | Illustrations, sketches, visual experiments, small projects | **Artist's Courtyard** |

In Browse mode (the normal website) the same files appear as the pages Home, Projects, About, Experience, Education, Resume, Contact and Sketches & experiments.

### profile.json
```json
{
  "name": "Your real name",
  "title": "Your real title",
  "tagline": "One sentence about you.",
  "welcome": [ "First welcome paragraph.", "Optional second paragraph." ],
  "about": {
    "intro": [ "Paragraph 1.", "Paragraph 2." ],
    "philosophy": [ "Your design philosophy." ],
    "interests": [ "Interest 1", "Interest 2" ]
  },
  "portrait": { "src": "media/portrait.jpg", "alt": "Photo of me smiling in my studio", "caption": "Me in the studio" },
  "sketches": [ { "src": "media/sketch-1.jpg", "alt": "Pencil sketch of a folding chair", "caption": "Folding chair, 2025" } ]
}
```
A list of text lines (`welcome`, `intro`, ...) is written `[ "line one", "line two" ]`. Each line becomes a paragraph. To add another paragraph, add a comma after the last one and write a new line in quotes.

### projects.json (and the case studies)
Each project looks like this (copy a whole project block `{ ... }` to add another, and put a comma between blocks):

```json
{
  "id": "folding-chair",
  "title": "Folding chair for small flats",
  "summary": "One or two sentences.",
  "year": "2025",
  "role": "Designer and maker",
  "tags": ["Furniture", "Prototyping"],
  "exhibition": "exhibit_1",
  "cover": { "src": "media/chair-cover.jpg", "alt": "The chair folded flat against a wall" },
  "caseStudy": {
    "brief":       { "text": ["..."], "media": [] },
    "research":    { "text": ["..."], "media": [] },
    "insights":    { "text": ["..."], "media": [] },
    "exploration": { "text": ["..."], "media": [] },
    "development": { "text": ["..."], "media": [] },
    "outcome":     { "text": ["..."], "media": [] }
  }
}
```
- **id**: a short web-address-friendly name. Lowercase letters, numbers and hyphens only (`folding-chair`). Never change it after you share a link.
- **exhibition**: which building shows this project: `"exhibit_1"`, `"exhibit_2"` or `"exhibit_3"` (the village has three). Use `""` for a project that should appear only in Browse mode.
- **The six sections** are Brief, Research, Insights, Exploration, Development and Outcome. A section with empty `"text": []` and `"media": []` is simply left out.
- **media** is a list of things to show in that section. Each one has a `"type"`:

```json
{ "type": "image",     "src": "media/sketches.jpg", "alt": "Six concept sketches of the chair", "caption": "Early concepts" }
{ "type": "diagram",   "src": "media/journey.png",  "alt": "Diagram showing the user's steps from unfolding to sitting" }
{ "type": "video",     "src": "media/test.mp4",     "alt": "Video of a user unfolding the chair" }
{ "type": "prototype", "url": "https://example.com/my-prototype", "title": "Open the interactive prototype" }
{ "type": "link",      "url": "https://example.com/article",      "title": "Read the article" }
```
Leave `"src": ""` or `"url": ""` when the picture or link is not ready; the site shows a neat "to be added" box instead.

### experience.json, education.json
Copy the block between `{ }` to add entries. Only real roles and real achievements. If a role has no notable achievements, use an empty list: `"achievements": []`.

### resume.json and the PDF
Replace `public/content/files/resume.pdf` with your real resume (keep the file name `resume.pdf`, or change `"file"` in `resume.json` to match your new name). The **Records Tower** shows the summary plus your experience and education, and offers the PDF as a download.

### contact.json
- `"email"`: your real address. It becomes a clickable link.
- `"socials"`: each needs a `"label"` and a full `"url"` starting with `https://`. Leave `"url": ""` until you have it; the site shows the name without a link. Delete a whole line to remove a network.
- `"contactForm": { "endpoint": "" }`: **leave this empty** unless you set up a form service (for example Formspree). While it is empty there is **no form at all** and nothing is ever sent anywhere. If you later paste the https address your form service gives you, a form appears and sends messages **only** to that address, **only** when a visitor presses Send.

### experiments.json
Each item has a `"kind"` of `illustration`, `sketch`, `experiment` or `small-project`, a title, a description and an image. They fill the **Artist's Courtyard**.

## Adding pictures, videos and files

1. Copy the file into `public/content/media/` (for example `chair-cover.jpg`).
2. In the JSON write the path **without** `public/content/`: `"src": "media/chair-cover.jpg"`.
3. Always write `"alt"`: one short sentence describing the picture for someone who cannot see it (for example "Pencil sketch of a folding chair"). The checker refuses a picture with no alt text; this is deliberate, for accessibility.
4. Spelling matters, including capital letters and the extension (`.jpg` is not `.JPG` on every computer). Avoid spaces in file names.
5. Keep pictures under about 500 KB each (resize them first) so the site stays fast on older computers.
6. Only use pictures and videos you made or have permission to publish. Record anything you did not make in `ASSETS/` notes with its source and licence.

## Check your work

Open a terminal in the project folder (see `docs/WINDOWS-GUIDE.md`) and run:

```
npm run content:check
```

- **Success** looks like: `Content check passed: every file is readable and every picture/file it mentions exists.` and a count of how many `[placeholders]` remain.
- **Problems** are listed as numbered sentences naming the file and the item, for example `projects.json, project 2 (Chair): "id" must be lowercase letters...`. Fix them, save, and run the check again.

Then look at it: with the site running (`npm run dev`), press **F5** in the browser to reload and your edits appear.

## If the page shows "The portfolio content has a problem"

That is the site telling you a content file could not be read, with the file name. It almost always means a missing comma, a missing closing quote, or an extra comma after the last item. Open the named file, look at the line you edited last, fix it, save, and press F5.
