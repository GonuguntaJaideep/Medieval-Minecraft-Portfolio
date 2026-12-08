/**
 * Portfolio panel content, keyed by the `panel` name in src/world/interactions.json.
 * Content only: no coordinates, block ids or engine imports live here.
 * PLACEHOLDER TEXT for the vertical slice; real portfolio content comes later.
 */
export interface PanelContent {
  title: string;
  /** Trusted, hand-written HTML (never built from user input). */
  html: string;
}

export const PANELS: Record<string, PanelContent> = {
  welcome: {
    title: 'Welcome to the village',
    html: `
      <p>This is a placeholder panel from the first vertical slice of the portfolio.</p>
      <p>The real introduction, projects and contact details will replace this text. It is plain HTML, so it can hold images, links and case-study text.</p>
      <ul>
        <li>Press <kbd>Esc</kbd> or use the Close button to go back to the island.</li>
        <li>Use <q>Return to spawn</q> to go back to where you started.</li>
      </ul>`,
  },
};
