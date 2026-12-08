/**
 * Portfolio panel content, keyed by the `panel` name in src/world/interactions.json.
 * Content only: no coordinates, block ids or engine imports live here.
 * PLACEHOLDER TEXT for the village stage; the real portfolio content comes in the next stage.
 */
export interface PanelContent {
  title: string;
  /** Trusted, hand-written HTML (never built from user input). */
  html: string;
  /** Called after the HTML is in the panel (the map draws its canvas here). */
  onOpen?: (body: HTMLElement) => void;
}

const placeholder = (what: string): string => `
  <p><b>Placeholder.</b> ${what}</p>
  <p>This panel is plain HTML, so it can hold text, images and links. The real content replaces this text in the content stage; nothing about the building depends on it.</p>
  <ul><li>Press <kbd>Esc</kbd> or Close to go back.</li><li><kbd>M</kbd> opens the village map from anywhere.</li></ul>`;

const SIMPLE: Record<string, [string, string]> = {
  village_square: ['Village Square', 'The square connects every part of the village.'],
  home_workshop: ['Home & Workshop', 'About me and how I work.'],
  guild_hall: ['Guild Hall', 'Experience, collaborations and affiliations.'],
  records_tower: ['Records Tower', 'Education, resume and documents.'],
  raven_post: ['Raven Post', 'Contact details and social links.'],
  artists_courtyard: ["Artist's Courtyard", 'Sketches, experiments and process work.'],
  airship_dock: ['Airship Dock', 'Travel between the islands and the browse-mode entry.'],
  exhibit_1: ['Exhibition 1', 'Project exhibition one.'],
  exhibit_2: ['Exhibition 2', 'Project exhibition two.'],
  exhibit_3: ['Exhibition 3', 'Project exhibition three.'],
  portrait_platform: ['Portrait Platform', 'A portrait and a short introduction.'],
};

export const PANELS: Record<string, PanelContent> = {
  welcome: {
    title: 'Welcome to the village',
    html: `
      <p>This is a placeholder panel. The real introduction will replace this text.</p>
      <ul>
        <li>Walk with <kbd>W A S D</kbd>, look with the mouse, <kbd>Space</kbd> jumps, double-tap <kbd>Space</kbd> flies.</li>
        <li>Press <kbd>M</kbd> for the village map. You can jump to any place from it.</li>
        <li>Press <kbd>E</kbd> on signs to read them. Press <kbd>Esc</kbd> or use the Close button to go back.</li>
      </ul>`,
  },
};
for (const [id, [title, what]] of Object.entries(SIMPLE)) PANELS[id] = { title, html: placeholder(what) };
