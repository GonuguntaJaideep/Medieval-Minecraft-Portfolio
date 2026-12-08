/**
 * Entry point. Small on purpose: it loads the content files, picks a mode, and only then loads the heavy code.
 * Browse mode never loads the 3D engine.
 */
import { loadContent, ContentError } from './content/load';
import { setContent } from './content/store';

function webglAvailable(): boolean {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}
/** Phones and tablets cannot capture the mouse for first-person walking, so they get Browse mode by default. */
const touchOnly = (): boolean => window.matchMedia('(hover: none) and (pointer: coarse)').matches;

function showProblems(problems: string[]): void {
  const app = document.getElementById('app')!;
  document.getElementById('crosshair')?.remove();
  document.documentElement.style.overflow = 'auto';
  document.body.style.overflow = 'auto';
  app.innerHTML = `<div style="position:fixed;inset:0;overflow:auto;background:#efe3c2;color:#2a2118;font:18px/1.5 Georgia,serif;padding:24px">
    <h1>The portfolio content has a problem</h1>
    <p>Something in the content files (the <code>public/content</code> folder) could not be read. Fix the lines below, save the file, then reload this page.</p>
    <ul>${problems.map((p) => `<li>${p.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`)}</li>`).join('')}</ul></div>`;
}

async function boot(): Promise<void> {
  let content;
  try {
    content = await loadContent();
  } catch (e) {
    showProblems(e instanceof ContentError ? e.problems : [String(e)]);
    return;
  }
  setContent(content);
  const wantsBrowse = /^#\/browse/.test(location.hash);
  const noWebgl = !webglAvailable();
  if (wantsBrowse || noWebgl || touchOnly()) {
    if (!wantsBrowse) history.replaceState(null, '', '#/browse');
    const notice = !wantsBrowse && noWebgl ? 'The 3D village needs WebGL 2, which this browser does not offer, so you are seeing the normal website. The content is the same.' : undefined;
    const { mountBrowse } = await import('./browse/browse');
    mountBrowse(content, { notice });
  } else {
    await import('./main');
  }
}
void boot();
