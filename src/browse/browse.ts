/**
 * Browse mode: a conventional, keyboard- and screen-reader-friendly website built from the same content data as the 3D
 * village. It never imports the 3D engine, so it loads fast and works on any device.
 */
import './browse.css';
import type { Content } from '../content/types';
import { esc, t, renderAbout, renderCaseStudy, renderContact, renderEducation, renderExperience, renderExperiments, renderProjectList, renderResume, renderWelcome, wireContent } from '../content/render';

interface Page { path: string; label: string; title: string; body: (c: Content) => string }
const plain = (s: string): string => s.replace(/^\[|\]$/g, '');

const PAGES: Page[] = [
  { path: '', label: 'Home', title: 'Home', body: (c) => `<p class="lead">${t(c.profile.tagline)}</p>${renderWelcome(c, 'browse')}<h2>Projects</h2>${renderProjectList(c, 'browse', 3)}` },
  { path: 'projects', label: 'Projects', title: 'Projects', body: (c) => renderProjectList(c, 'browse', 2) },
  { path: 'about', label: 'About', title: 'About', body: (c) => renderAbout(c, 2) },
  { path: 'experience', label: 'Experience', title: 'Experience', body: (c) => renderExperience(c, 2) },
  { path: 'education', label: 'Education', title: 'Education', body: (c) => renderEducation(c, 2) },
  { path: 'resume', label: 'Resume', title: 'Resume', body: (c) => renderResume(c, 2) },
  { path: 'contact', label: 'Contact', title: 'Contact', body: (c) => renderContact(c, 2) },
  { path: 'experiments', label: 'Sketches & experiments', title: 'Sketches & experiments', body: (c) => renderExperiments(c, 2) },
];

/** `#/browse/projects/some-id` -> ['projects','some-id'] */
export function browseSegments(hash: string): string[] {
  return hash.replace(/^#\/?browse\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
}

export function mountBrowse(c: Content, opts: { notice?: string } = {}): void {
  document.documentElement.classList.add('browse-mode');
  document.getElementById('crosshair')?.remove();
  const app = document.getElementById('app')!;
  app.innerHTML = `
    <div id="browse">
      <a class="skip" href="#/browse" id="skip">Skip to content</a>
      <header class="b-header">
        <div class="b-id"><a href="#/browse" class="b-name">${t(c.profile.name)}</a><span class="b-title">${t(c.profile.title)}</span></div>
        <nav aria-label="Main">
          <ul>${PAGES.map((p) => `<li><a href="#/browse${p.path ? '/' + p.path : ''}" data-path="${p.path}">${esc(p.label)}</a></li>`).join('')}</ul>
        </nav>
        <button type="button" class="b-3d" id="to3d">Explore the village in 3D</button>
      </header>
      ${opts.notice ? `<p class="b-notice" role="status">${esc(opts.notice)}</p>` : ''}
      <main id="browse-main" tabindex="-1"></main>
      <footer class="b-footer"><p>${t(c.profile.name)} &middot; <a href="#/browse/contact">Contact</a> &middot; <a href="#/browse/resume">Resume</a></p></footer>
    </div>`;
  const main = app.querySelector<HTMLElement>('#browse-main')!;
  const scroller = app.querySelector<HTMLElement>('#browse')!;
  app.querySelector('#to3d')!.addEventListener('click', () => { history.replaceState(null, '', location.pathname + location.search); location.reload(); });
  app.querySelector('#skip')!.addEventListener('click', (e) => { e.preventDefault(); main.focus(); });

  let first = true;
  function render(): void {
    const seg = browseSegments(location.hash);
    let title: string, body: string, current = seg[0] ?? '';
    const project = seg[0] === 'projects' && seg[1] ? c.projects.find((p) => p.id === seg[1]) : undefined;
    if (project) {
      title = plain(project.title);
      body = `<p><a href="#/browse/projects">&larr; All projects</a></p>${renderCaseStudy(project, 2)}`;
      current = 'projects';
    } else {
      const page = PAGES.find((p) => p.path === (seg[0] ?? '')) ?? null;
      if (!page) { title = 'Page not found'; body = '<p>That page does not exist. Use the menu above, or <a href="#/browse">go to the home page</a>.</p>'; current = '__none'; }
      else { title = page.path ? page.title : plain(c.profile.name); body = page.body(c); }
    }
    main.innerHTML = `<h1>${esc(title)}</h1>${body}`;
    wireContent(main);
    document.title = `${title} | ${plain(c.profile.name)}`;
    app.querySelectorAll<HTMLAnchorElement>('nav a').forEach((a) => (a.dataset.path === current ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    scroller.scrollTop = 0;
    if (!first) main.focus({ preventScroll: true }); // tell keyboard / screen-reader users the page changed
    first = false;
  }
  // "Browse" buttons rendered in the shared HTML (data-goto) are only used in 3D mode, but handle the same-mode ones anyway.
  main.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-goto]');
    if (b) location.hash = b.dataset.goto!;
  });
  window.addEventListener('hashchange', render);
  render();
}
