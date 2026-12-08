import { FILES, validateContent } from './validate.mjs';
import type { Content } from './types';

export class ContentError extends Error {
  constructor(public problems: string[]) { super(problems.join('\n')); }
}

/** Fetches the editable files in public/content/ and checks them. Throws ContentError with plain-language problems. */
export async function loadContent(): Promise<Content> {
  const raw: Record<string, unknown> = {};
  const problems: string[] = [];
  await Promise.all(FILES.map(async (f) => {
    try {
      const r = await fetch(`content/${f}.json`, { cache: 'no-cache' });
      if (!r.ok) { problems.push(`${f}.json could not be loaded (the browser said ${r.status}).`); return; }
      raw[f] = await r.json();
    } catch {
      problems.push(`${f}.json is not valid. Most often a missing comma, a missing quote or an extra comma at the end of a list.`);
    }
  }));
  if (problems.length) throw new ContentError(problems);
  const { errors } = validateContent(raw);
  if (errors.length) throw new ContentError(errors);
  return {
    profile: raw.profile, projects: (raw.projects as { projects: unknown }).projects, experience: (raw.experience as { items: unknown }).items,
    education: (raw.education as { items: unknown }).items, resume: raw.resume, contact: raw.contact, experiments: (raw.experiments as { items: unknown }).items,
  } as Content;
}
