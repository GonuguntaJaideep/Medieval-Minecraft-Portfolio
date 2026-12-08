/**
 * Maps a building's panel name (src/world/interactions.json) to HTML built from the content files.
 * The text itself lives in public/content/*.json; nothing is written here. No coordinates, block ids or engine imports.
 */
import type { Content } from './types';
import { esc, t, renderAbout, renderCaseStudy, renderContact, renderEducation, renderExperience, renderIntro, renderExperiments, renderExhibition, renderResume, renderWelcome, wireContent } from './render';

export interface PanelContent {
  title: string;
  /** Trusted HTML produced by render.ts (all text escaped). */
  html: string;
  /** Called after the HTML is in the panel (the map draws its canvas here, forms get wired). */
  onOpen?: (body: HTMLElement) => void;
}

const wired = (title: string, html: string): PanelContent => ({ title, html, onOpen: wireContent });

/** Panel for a building/menu name, or undefined when the name is unknown. `map` and `settings` are built elsewhere. */
export function panelFor(name: string, c: Content): PanelContent | undefined {
  if (name.startsWith('project:')) {
    const p = c.projects.find((x) => x.id === name.slice(8));
    if (!p) return undefined;
    const browse = `<p><button type="button" class="pc-btn pc-secondary" data-goto="#/browse/projects/${esc(p.id)}">Read this in Browse mode</button></p>`;
    return wired(p.title.replace(/^\[|\]$/g, ''), renderCaseStudy(p, 3) + browse);
  }
  switch (name) {
    case 'welcome':
    case 'airship_dock':
      return wired(name === 'welcome' ? 'Welcome to the village' : 'Airship Dock', `<p class="pc-lead">${t(c.profile.name)}, ${t(c.profile.title)}</p>${renderWelcome(c, 'explore')}`);
    case 'home_workshop': return wired('Home & Workshop', renderAbout(c));
    case 'guild_hall': return wired('Guild Hall', `<h3>Experience</h3>${renderExperience(c, 4)}<h3>Education</h3>${renderEducation(c, 4)}`);
    case 'records_tower': return wired('Records Tower', renderResume(c));
    case 'raven_post': return wired('Raven Post', renderContact(c));
    case 'artists_courtyard': return wired("Artist's Courtyard", renderExperiments(c));
    case 'portrait_platform': return wired('Portrait Platform', `<p class="pc-lead">${t(c.profile.name)}, ${t(c.profile.title)}</p><p>${t(c.profile.tagline)}</p>${renderIntro(c)}`);
    case 'exhibit_1': case 'exhibit_2': case 'exhibit_3':
      return wired(`Exhibition ${name.slice(-1)}`, renderExhibition(c, name));
    default: return undefined;
  }
}
