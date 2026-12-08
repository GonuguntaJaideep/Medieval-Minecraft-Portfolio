# Running the portfolio on Windows, from scratch

Written for someone who has never used a terminal. Follow the steps in order. Anything in a grey box is typed (or pasted) exactly as shown, then you press **Enter**.

## What the words mean
- **Repository ("repo")**: the project folder, with its whole history, stored on GitHub.
- **Branch**: one version of the project. This project has several; each stage of the work lives on its own branch. **You need the branch `claude/project-thread-u3xm4y`**, which contains the village, all the content, Browse mode, and the polish stage (day and night, quality settings).
- **Terminal**: a window where you type commands instead of clicking. We use **PowerShell**, which is already on Windows.
- **Node.js / npm**: the tool that runs the site on your own computer. **Git**: the tool that downloads the project from GitHub.

## Part A. One-time setup (skip any step you have already done)

### A1. Install Git
1. Go to https://git-scm.com/download/win and download the installer. Run it and press **Next** on every screen (the defaults are fine).
2. Check it worked: press the **Windows key**, type `PowerShell`, press **Enter**. In the blue window type:
```
git --version
```
**Success:** it prints something like `git version 2.47.0.windows.1`. If it says "not recognized", close PowerShell, open it again and retry; if it still fails, restart the computer.

### A2. Install Node.js
1. Go to https://nodejs.org and click the big **LTS** button. Run the installer, accept the defaults.
2. Close PowerShell, open it again, and type:
```
node --version
```
**Success:** it prints `v22.` or higher (anything from v20.19 up works). Then:
```
npm --version
```
**Success:** it prints a number such as `10.9.2`.

*If PowerShell says "running scripts is disabled on this system" when you use `npm`:* type `npm.cmd` instead of `npm` everywhere in this guide, or open **Command Prompt** (Windows key, type `cmd`) and use `npm` there.

## Part B. Get the project onto your computer

### B1. If you do NOT have the folder yet (first time)
```
cd $HOME\Documents
git clone https://github.com/GonuguntaJaideep/Medieval-Minecraft-Portfolio.git
cd Medieval-Minecraft-Portfolio
```
- `cd` means "go into this folder". `git clone` downloads the project into a new folder called `Medieval-Minecraft-Portfolio` inside Documents.
- The repository is private, so a window may pop up asking you to **sign in to GitHub**. Sign in with your GitHub account (GonuguntaJaideep) and approve.
- **Success:** the last command leaves you at a prompt ending in `Medieval-Minecraft-Portfolio>`.

### B2. If you ALREADY have the folder
Open PowerShell and go into it. Replace the path with where your folder really is (right-click the folder in File Explorer, *Copy as path*, and paste it between the quotes):
```
cd "C:\path\to\Medieval-Minecraft-Portfolio"
```
Check you are in the right place:
```
git status
```
**Success:** it prints `On branch ...` and no error. If it prints `fatal: not a git repository`, you are in the wrong folder.

## Part C. Switch to the right branch and update it

```
git fetch origin
```
(Asks GitHub which branches and updates exist. Prints nothing, or a few lines, when done.)
```
git checkout claude/project-thread-u3xm4y
```
(Switches your folder to this version. **Success:** `Switched to branch 'claude/project-thread-u3xm4y'` or `Switched to a new branch ... set up to track 'origin/...'`.)
```
git pull origin claude/project-thread-u3xm4y
```
(Downloads the newest changes on that branch. **Success:** `Already up to date.` or a list of files changed.)

*If `git checkout` complains "Your local changes would be overwritten":* you edited files in the project. If that is your own content, save it first with:
```
git stash
```
then repeat the checkout and pull, and bring your edits back with `git stash pop`. If you are unsure, stop and ask.

## Part D. Install and start the site

```
npm install
```
(Downloads the libraries the site needs into a `node_modules` folder. Takes 1 to 3 minutes. **Success:** it ends with something like `added 60 packages` and no red `ERR!` lines. Warnings in yellow are fine.)

```
npm run dev
```
(Starts the site on your own computer. **Success:** it prints `Local: http://localhost:5173/`. **Leave this window open.** The site only works while it is running.)

Now open **Chrome or Edge** and go to **http://localhost:5173/**
- You see the **Medieval Village** start screen. Click **Play**. The mouse disappears into the game: that is normal.
- **Walk:** W A S D. **Look:** mouse. **Jump:** Space. **Fly:** tap Space twice quickly, then Space goes up and C goes down. **Read a sign:** look at it and press **E**. **Map:** M. **Resume:** R. **Contact:** P. **Settings:** O. **Back to the start:** H. **Pause / get your mouse back / close a panel:** Esc, then click to continue.
- Along the top: your name and title, where you are, and the buttons Map, Resume, Contact, Settings and **Browse mode**. The buttons are clicked when the mouse is free (press Esc first).
- **Browse mode** (the normal website): press Esc, click **Browse mode**; or open http://localhost:5173/#/browse directly. Click **Explore the village in 3D** to go back.
- The text everywhere is placeholder text in yellow `[brackets]` until you fill in your content (see `docs/CONTENT-GUIDE.md`).
- **Day and night:** walk to the **Sun and Moon Shrine** (west of the road just north of where you start: a tall brick spire between a gold sun stone and a blue moon stone), look at it and press **E**. Press **E** again to go back. The same switch is in Settings (O).
- **Quality:** Settings (O) > Quality. It starts on **Low** (fastest). If the picture is smooth, try Medium or High.
- **Sound:** Settings (O) > Ambient sound. It is always off when you open the site.
- Press **F3** in the 3D view for performance numbers (FPS and so on). Please send me those from your real computer.

### Stopping and starting again later
- To stop: click the PowerShell window and press **Ctrl + C** (if it asks, type `Y` and Enter).
- To start again another day: open PowerShell, `cd` into the folder (B2), then `npm run dev`. You do **not** need to repeat `npm install` unless the project changed.
- To get new updates from me: repeat Part C, then `npm install` again, then `npm run dev`.

## Part E. Editing your content and checking it
1. Edit files in `public/content/` (the guide `docs/CONTENT-GUIDE.md` explains each file).
2. In a **second** PowerShell window (so the first keeps the site running), go to the project folder (B2) and run:
```
npm run content:check
```
**Success:** `Content check passed...`. If it lists problems, fix them and run it again.
3. Click the browser and press **F5**. Your changes appear.

## Part F. Optional: make sure everything is healthy
```
npm test
```
**Success:** the last lines show `# fail 0`.
```
npm run build
```
**Success:** ends with `built in ...` and creates a `dist` folder (the finished site). You do not need this to use the site on your computer.

## Things that commonly go wrong
| What you see | What it means / what to do |
|---|---|
| `'git' is not recognized` or `'node' is not recognized` | The program is not installed or PowerShell was open during installation. Close and reopen PowerShell; restart the computer if needed. |
| `npm : File ... cannot be loaded because running scripts is disabled` | Use `npm.cmd` instead of `npm`, or use Command Prompt (`cmd`). |
| `Port 5173 is in use` | The site is already running in another window. Close that window, or just use the address it prints. |
| Browser shows a blank page | Press **Ctrl + F5**. Check the PowerShell window for red errors. |
| Page says "The portfolio content has a problem" | A file in `public/content` has a typo. Run `npm run content:check`. |
| The mouse does not come back after Esc | Press Esc once more, or click the page. |
| The game is slow | Close other browser tabs, use Chrome or Edge, and send me the F3 numbers. Quality options come in the polish stage. |
