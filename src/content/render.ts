/**
 * Turns content data into HTML. The 3D panels and Browse mode both use these functions, so the two modes can never
 * disagree. No engine imports. Every piece of text is escaped; links are checked before use.
 */
import './content.css';
import { isPlaceholder, okEmail, okUrl, SECTIONS } from './validate.mjs';
import type { Content, Img, Media, Project, Section } from './types';

export type Mode = 'explore' | 'browse';

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ESC[c]);
/** Text; unfilled [placeholders] are highlighted so they are easy to spot. */
export const t = (s: string): string => (isPlaceholder(s) ? `<span class="ph">${esc(s)}</span>` : esc(s));
const paras = (a: string[]): string => a.map((s) => `<p>${t(s)}</p>`).join('');
const list = (a: string[]): string => (a.length ? `<ul>${a.map((s) => `<li>${t(s)}</li>`).join('')}</ul>` : '');
/** File inside public/content/ (relative, works under any hosting sub-folder) or an https address. */
const assetUrl = (p: string): string => (/^https:\/\//i.test(p) ? p : `content/${p.split('/').map(encodeURIComponent).join('/')}`);
const SECTION_TITLE: Record<string, string> = { brief: 'Brief', research: 'Research', insights: 'Insights', exploration: 'Exploration', development: 'Development', outcome: 'Outcome' };

/** In 3D a "page" link is a button that swaps the panel; in Browse it is a normal link. */
function pageLink(mode: Mode, target: { panel: string; hash: string }, label: string, cls = 'pc-btn'): string {
  return mode === 'browse'
    ? `<a class="${cls}" href="${esc(target.hash)}">${esc(label)}</a>`
    : `<button type="button" class="${cls}" data-open-panel="${esc(target.panel)}">${esc(label)}</button>`;
}
/** Leaves 3D for Browse mode (the page reloads so the 3D engine's memory is freed). */
const browseButton = (hash: string, label: string, cls = 'pc-btn pc-secondary'): string =>
  `<button type="button" class="${cls}" data-goto="${esc(hash)}">${esc(label)}</button>`;

function figure(im: Img, cls = ''): string {
  const cap = im.caption ? `<figcaption>${t(im.caption)}</figcaption>` : '';
  if (!im.src) {
    return `<figure class="pc-fig pc-empty ${cls}"><div class="pc-frame" role="img" aria-label="${esc(im.caption ? 'Image to be added: ' + im.caption.replace(/^\[|\]$/g, '') : 'Image to be added')}">Image to be added</div>${cap}</figure>`;
  }
  return `<figure class="pc-fig ${cls}"><img src="${esc(assetUrl(im.src))}" alt="${esc(im.alt)}" loading="lazy" decoding="async">${cap}</figure>`;
}

function media(m: Media): string {
  if (m.type === 'image' || m.type === 'diagram') return figure(m, m.type === 'diagram' ? 'pc-diagram' : '');
  const cap = m.caption ? `<figcaption>${t(m.caption)}</figcaption>` : '';
  if (m.type === 'video') {
    if (!m.src) return `<figure class="pc-fig pc-empty"><div class="pc-frame" role="img" aria-label="Video to be added">Video to be added</div>${cap}</figure>`;
    return `<figure class="pc-fig"><video controls preload="none" src="${esc(assetUrl(m.src))}" aria-label="${esc(m.alt)}"></video>${cap}</figure>`;
  }
  const label = m.title || (m.type === 'prototype' ? 'Open prototype' : 'Open link');
  if (!m.url || !okUrl(m.url)) return `<p class="pc-extlink pc-empty-link">${t(label)} <span class="pc-note">(link to be added)</span>${m.caption ? ` &middot; ${t(m.caption)}` : ''}</p>`;
  return `<p class="pc-extlink"><a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${t(label)}<span class="sr-only"> (opens in a new tab)</span></a>${m.caption ? ` <span class="pc-note">${t(m.caption)}</span>` : ''}</p>`;
}

function section(s: Section, title: string, h: number): string {
  if (!s.text.length && !s.media.length) return '';
  return `<section class="pc-section"><h${h}>${esc(title)}</h${h}>${paras(s.text)}${s.media.map(media).join('')}</section>`;
}

// ---------- projects ----------
export function renderProjectCard(p: Project, mode: Mode, h = 3): string {
  const meta = [p.year, p.role].filter(Boolean).map(t).join(' &middot; ');
  return `<article class="pc-card">${figure(p.cover, 'pc-cover')}<h${h}>${t(p.title)}</h${h}><p class="pc-meta">${meta}</p><p>${t(p.summary)}</p>
    ${p.tags.length ? `<ul class="pc-tags">${p.tags.map((x) => `<li>${t(x)}</li>`).join('')}</ul>` : ''}
    <p>${pageLink(mode, { panel: `project:${p.id}`, hash: `#/browse/projects/${p.id}` }, 'Read the case study')}</p></article>`;
}
export function renderProjectList(c: Content, mode: Mode, h = 3): string {
  return c.projects.length ? `<div class="pc-cards">${c.projects.map((p) => renderProjectCard(p, mode, h)).join('')}</div>` : '<p>No projects have been added yet.</p>';
}
/** Case study body: Brief, Research, Insights, Exploration, Development, Outcome. `h` is the heading level of the section titles. */
export function renderCaseStudy(p: Project, h = 3): string {
  const meta = [p.year, p.role].filter(Boolean).map(t).join(' &middot; ');
  return `<p class="pc-meta">${meta}</p><p class="pc-lead">${t(p.summary)}</p>${figure(p.cover, 'pc-cover')}
    ${SECTIONS.map((k: string) => section(p.caseStudy[k as keyof Project['caseStudy']], SECTION_TITLE[k], h)).join('')}`;
}
/** The exhibition building: the project(s) assigned to it in projects.json. */
export function renderExhibition(c: Content, exhibitionId: string): string {
  const ps = c.projects.filter((p) => p.exhibition === exhibitionId);
  if (!ps.length) return '<p><span class="ph">[No project is assigned to this exhibition yet. In projects.json set "exhibition" to this building&#39;s name.]</span></p>';
  return ps.map((p) => renderProjectCard(p, 'explore')).join('');
}

// ---------- the other content ----------
export function renderIntro(c: Content): string {
  return `${figure(c.profile.portrait, 'pc-portrait')}${paras(c.profile.about.intro)}`;
}
export function renderAbout(c: Content, h = 3): string {
  const a = c.profile.about;
  return `${renderIntro(c)}
    ${a.philosophy.length ? `<h${h}>Design philosophy</h${h}>${paras(a.philosophy)}` : ''}
    ${a.interests.length ? `<h${h}>Interests</h${h}>${list(a.interests)}` : ''}
    ${c.profile.sketches.length ? `<h${h}>Sketches</h${h}><div class="pc-gallery">${c.profile.sketches.map((s) => figure(s)).join('')}</div>` : ''}`;
}
export function renderExperience(c: Content, h = 3): string {
  return c.experience.map((e) => `<article class="pc-entry"><h${h}>${t(e.role)}</h${h}><p class="pc-meta">${t(e.organisation)} &middot; ${t(e.period)}</p><p>${t(e.summary)}</p>
    ${e.responsibilities.length ? `<h${h + 1}>Responsibilities</h${h + 1}>${list(e.responsibilities)}` : ''}
    ${e.achievements.length ? `<h${h + 1}>Achievements</h${h + 1}>${list(e.achievements)}` : ''}</article>`).join('');
}
export function renderEducation(c: Content, h = 3): string {
  return c.education.map((e) => `<article class="pc-entry"><h${h}>${t(e.qualification)}</h${h}><p class="pc-meta">${t(e.institution)} &middot; ${t(e.period)}</p>${list(e.details)}</article>`).join('');
}
export function renderResume(c: Content, h = 3): string {
  const r = c.resume;
  const href = esc(assetUrl(r.file));
  return `<p class="pc-meta">Last updated: ${t(r.updated)}</p>${paras(r.summary)}
    <h${h}>Experience</h${h}><ul>${c.experience.map((e) => `<li>${t(e.role)}, ${t(e.organisation)} (${t(e.period)})</li>`).join('')}</ul>
    <h${h}>Education</h${h}><ul>${c.education.map((e) => `<li>${t(e.qualification)}, ${t(e.institution)} (${t(e.period)})</li>`).join('')}</ul>
    <p class="pc-actions"><a class="pc-btn" href="${href}" download>Download ${esc(c.resume.fileLabel)}</a> <a class="pc-btn pc-secondary" href="${href}" target="_blank" rel="noopener">Open in a new tab<span class="sr-only"> (opens in a new tab)</span></a></p>`;
}
export function renderContact(c: Content, h = 3): string {
  const k = c.contact;
  const email = okEmail(k.email) && !isPlaceholder(k.email) ? `<a href="mailto:${esc(k.email)}">${esc(k.email)}</a>` : t(k.email);
  const socials = k.socials.map((s) => (okUrl(s.url)
    ? `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)}<span class="sr-only"> (opens in a new tab)</span></a></li>`
    : `<li>${esc(s.label)} <span class="pc-note">(link to be added)</span></li>`)).join('');
  const form = okUrl(k.contactForm.endpoint) ? `<h${h}>Send a message</h${h}>
    <form class="pc-form" data-endpoint="${esc(k.contactForm.endpoint)}">
      <p class="pc-note">Your message is sent to the contact form service this site is set up with, and nowhere else.</p>
      <label>Your name <input name="name" required autocomplete="name"></label>
      <label>Your email <input name="email" type="email" required autocomplete="email"></label>
      <label>Message <textarea name="message" rows="5" required></textarea></label>
      <button type="submit" class="pc-btn">Send message</button>
      <p class="pc-form-status" role="status" aria-live="polite"></p>
    </form>` : '';
  return `${k.availability ? `<p>${t(k.availability)}</p>` : ''}<p>Email: ${email}</p>${socials ? `<h${h}>Elsewhere</h${h}><ul>${socials}</ul>` : ''}${form}`;
}
const KIND_LABEL: Record<string, string> = { illustration: 'Illustration', sketch: 'Sketch', experiment: 'Visual experiment', 'small-project': 'Small project' };
export function renderExperiments(c: Content, h = 3): string {
  return `<div class="pc-cards">${c.experiments.map((e) => `<article class="pc-card">${figure(e.image)}<p class="pc-kind">${KIND_LABEL[e.kind]}</p><h${h}>${t(e.title)}</h${h}><p>${t(e.description)}</p>
    ${okUrl(e.url) ? `<p><a href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">View more<span class="sr-only"> (opens in a new tab)</span></a></p>` : ''}</article>`).join('')}</div>`;
}
/** The welcome text, used on the Airship Dock and the Browse home page. */
export function renderWelcome(c: Content, mode: Mode): string {
  return `${paras(c.profile.welcome)}${mode === 'explore' ? `
    <h3>How to move</h3>
    <ul class="pc-keys">
      <li><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> walk, move the mouse to look around</li>
      <li><kbd>Space</kbd> jump; tap it twice quickly to fly, then <kbd>Space</kbd> goes up and <kbd>C</kbd> goes down; <kbd>Shift</kbd> runs</li>
      <li><kbd>E</kbd> read a sign or use what the crosshair points at</li>
      <li><kbd>M</kbd> village map and travel list; <kbd>H</kbd> return to the start; <kbd>R</kbd> resume; <kbd>P</kbd> contact; <kbd>O</kbd> settings</li>
      <li><kbd>Esc</kbd> pause, or close a panel</li>
    </ul>
    <p>${browseButton('#/browse', 'Prefer a normal website? Browse mode')}</p>` : ''}`;
}

/** Adds behaviour that HTML alone cannot do (the optional contact form). Call after inserting rendered HTML. */
export function wireContent(root: HTMLElement): void {
  root.querySelectorAll<HTMLFormElement>('form.pc-form').forEach((form) => {
    const status = form.querySelector<HTMLElement>('.pc-form-status')!;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const endpoint = form.dataset.endpoint ?? '';
      if (!okUrl(endpoint)) return; // never send anywhere that was not configured
      const data = Object.fromEntries(new FormData(form).entries());
      status.textContent = 'Sending...';
      try {
        const r = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
        if (!r.ok) throw new Error(String(r.status));
        status.textContent = 'Thank you. Your message was sent.';
        form.reset();
      } catch {
        status.textContent = 'Sorry, the message could not be sent. Please use the email address instead.';
      }
    });
  });
}
