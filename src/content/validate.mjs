// Checks the files in public/content/ and explains problems in plain language.
// Used by the site at start-up and by `npm run content:check` (tools/check-content.mjs).
// No engine imports: Browse mode uses it too.

export const SECTIONS = ['brief', 'research', 'insights', 'exploration', 'development', 'outcome'];
export const MEDIA_TYPES = ['image', 'diagram', 'video', 'prototype', 'link'];
export const EXHIBITIONS = ['exhibit_1', 'exhibit_2', 'exhibit_3'];
export const EXPERIMENT_KINDS = ['illustration', 'sketch', 'experiment', 'small-project'];
export const FILES = ['profile', 'projects', 'experience', 'education', 'resume', 'contact', 'experiments'];

export const isPlaceholder = (s) => typeof s === 'string' && /^\[[^\]]*\]$/.test(s.trim());
const str = (v) => typeof v === 'string' && v.trim() !== '';
/** A path inside public/content/ (no .., no leading slash, no scheme) or an https address. */
export const okPath = (p) => typeof p === 'string' && (/^https:\/\/[^\s"<>]+$/i.test(p) || (!/^[a-z][a-z0-9+.-]*:/i.test(p) && !p.startsWith('/') && !p.includes('..') && !p.includes('\\')));
export const okUrl = (u) => typeof u === 'string' && /^https:\/\/[^\s"<>]+$/i.test(u);
export const okEmail = (e) => typeof e === 'string' && !isPlaceholder(e) && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(e);

/** Returns { errors: string[], placeholders: number, mediaPaths: string[] } */
export function validateContent(c) {
  const errors = [];
  const mediaPaths = [];
  let placeholders = 0;
  const err = (file, where, msg) => errors.push(`${file}.json, ${where}: ${msg}`);

  const countPh = (v) => {
    if (typeof v === 'string') { if (isPlaceholder(v)) placeholders++; }
    else if (Array.isArray(v)) v.forEach(countPh);
    else if (v && typeof v === 'object') Object.values(v).forEach(countPh);
  };
  for (const f of FILES) countPh(c?.[f]);

  const textList = (file, where, v, { required = false } = {}) => {
    if (!Array.isArray(v)) { err(file, where, 'must be a list of text lines, written like ["first", "second"].'); return; }
    if (required && v.length === 0) err(file, where, 'must contain at least one line of text.');
    v.forEach((s, i) => { if (!str(s)) err(file, `${where} item ${i + 1}`, 'must be non-empty text in quotes.'); });
  };
  const image = (file, where, im, { needAlt = true } = {}) => {
    if (!im || typeof im !== 'object') { err(file, where, 'must be an image entry like { "src": "media/photo.jpg", "alt": "what the picture shows" }.'); return; }
    if (typeof im.src !== 'string') { err(file, where, '"src" is missing. Use "" if the picture is not ready yet.'); return; }
    if (im.src !== '') {
      if (!okPath(im.src)) err(file, where, `"src" (${im.src}) must be a file path inside the content folder such as "media/photo.jpg" (no .. and no leading slash), or an https:// address.`);
      else mediaPaths.push(im.src);
      if (needAlt && !str(im.alt)) err(file, where, 'has a picture but no "alt" text. Alt text describes the picture for people who cannot see it. Please add a short description.');
    }
  };

  for (const f of FILES) if (!c || typeof c[f] !== 'object' || c[f] === null) err(f, 'whole file', 'is missing or is not valid. Check commas, quotes and brackets.');
  if (errors.length) return { errors, placeholders, mediaPaths };

  // profile
  const p = c.profile;
  for (const k of ['name', 'title', 'tagline']) if (!str(p[k])) err('profile', `"${k}"`, 'must be text.');
  textList('profile', '"welcome"', p.welcome, { required: true });
  if (!p.about || typeof p.about !== 'object') err('profile', '"about"', 'is missing.');
  else {
    textList('profile', '"about" > "intro"', p.about.intro, { required: true });
    textList('profile', '"about" > "philosophy"', p.about.philosophy);
    textList('profile', '"about" > "interests"', p.about.interests);
  }
  image('profile', '"portrait"', p.portrait);
  if (!Array.isArray(p.sketches)) err('profile', '"sketches"', 'must be a list.');
  else p.sketches.forEach((s, i) => image('profile', `sketch ${i + 1}`, s));

  // projects
  if (!Array.isArray(c.projects.projects)) err('projects', '"projects"', 'must be a list of projects.');
  else {
    const ids = new Set();
    c.projects.projects.forEach((pr, i) => {
      const w = `project ${i + 1}${str(pr?.title) ? ` (${pr.title})` : ''}`;
      if (!pr || typeof pr !== 'object') { err('projects', w, 'is not a project entry.'); return; }
      if (!str(pr.id) || !/^[a-z0-9-]+$/.test(pr.id)) err('projects', w, '"id" must be lowercase letters, numbers and hyphens only, like "chair-redesign". It becomes part of the web address.');
      else if (ids.has(pr.id)) err('projects', w, `"id" ${pr.id} is used by another project. Each id must be unique.`);
      else ids.add(pr.id);
      for (const k of ['title', 'summary']) if (!str(pr[k])) err('projects', w, `"${k}" must be text.`);
      if (pr.exhibition !== '' && !EXHIBITIONS.includes(pr.exhibition)) err('projects', w, `"exhibition" must be one of ${EXHIBITIONS.join(', ')} or "" (empty, for no building).`);
      if (!Array.isArray(pr.tags)) err('projects', w, '"tags" must be a list.');
      image('projects', `${w} cover`, pr.cover);
      if (!pr.caseStudy || typeof pr.caseStudy !== 'object') { err('projects', w, '"caseStudy" is missing.'); return; }
      for (const s of SECTIONS) {
        const sec = pr.caseStudy[s];
        const sw = `${w} > ${s}`;
        if (!sec || typeof sec !== 'object') { err('projects', sw, 'section is missing. Use { "text": [], "media": [] } if you want it empty.'); continue; }
        textList('projects', `${sw} "text"`, sec.text);
        if (!Array.isArray(sec.media)) { err('projects', `${sw} "media"`, 'must be a list.'); continue; }
        sec.media.forEach((m, j) => {
          const mw = `${sw} media ${j + 1}`;
          if (!m || !MEDIA_TYPES.includes(m.type)) { err('projects', mw, `"type" must be one of ${MEDIA_TYPES.join(', ')}.`); return; }
          if (m.type === 'image' || m.type === 'diagram') image('projects', mw, m);
          else if (m.type === 'video') {
            if (typeof m.src !== 'string') err('projects', mw, '"src" is missing. Use "" if the video is not ready yet.');
            else if (m.src !== '') { if (!okPath(m.src)) err('projects', mw, `"src" (${m.src}) must be a file in the content folder or an https:// address.`); else mediaPaths.push(m.src); if (!str(m.alt)) err('projects', mw, 'video needs "alt": a short description of what it shows.'); }
          } else {
            if (typeof m.url !== 'string') err('projects', mw, '"url" is missing. Use "" if the link is not ready yet.');
            else if (m.url !== '' && !okUrl(m.url)) err('projects', mw, `"url" (${m.url}) must start with https://`);
          }
        });
      }
    });
  }

  // experience / education
  const list = (file, items, fields, lists) => {
    if (!Array.isArray(items)) { err(file, '"items"', 'must be a list.'); return; }
    items.forEach((it, i) => {
      const w = `entry ${i + 1}`;
      for (const k of fields) if (!str(it?.[k])) err(file, w, `"${k}" must be text.`);
      for (const k of lists) textList(file, `${w} "${k}"`, it?.[k]);
    });
  };
  list('experience', c.experience.items, ['role', 'organisation', 'period', 'summary'], ['responsibilities', 'achievements']);
  list('education', c.education.items, ['institution', 'qualification', 'period'], ['details']);

  // resume
  if (!okPath(c.resume.file) || /^https:/i.test(c.resume.file)) err('resume', '"file"', 'must be a file inside the content folder, e.g. "files/resume.pdf".');
  else mediaPaths.push(c.resume.file);
  if (!str(c.resume.fileLabel)) err('resume', '"fileLabel"', 'must be text.');
  if (!str(c.resume.updated)) err('resume', '"updated"', 'must be text.');
  textList('resume', '"summary"', c.resume.summary);

  // contact
  const ct = c.contact;
  if (!str(ct.email)) err('contact', '"email"', 'must be text.');
  else if (!isPlaceholder(ct.email) && !okEmail(ct.email)) err('contact', '"email"', `(${ct.email}) does not look like an email address.`);
  if (typeof ct.availability !== 'string') err('contact', '"availability"', 'must be text (it can be "").');
  if (!Array.isArray(ct.socials)) err('contact', '"socials"', 'must be a list.');
  else ct.socials.forEach((s, i) => {
    if (!str(s?.label)) err('contact', `social link ${i + 1}`, '"label" must be text.');
    if (typeof s?.url !== 'string' || (s.url !== '' && !okUrl(s.url))) err('contact', `social link ${i + 1} (${s?.label})`, '"url" must start with https:// (or be "" until you have it).');
  });
  if (!ct.contactForm || typeof ct.contactForm.endpoint !== 'string' || (ct.contactForm.endpoint !== '' && !okUrl(ct.contactForm.endpoint))) err('contact', '"contactForm" > "endpoint"', 'must be "" (no form) or a full https:// address from a form service.');

  // experiments
  if (!Array.isArray(c.experiments.items)) err('experiments', '"items"', 'must be a list.');
  else c.experiments.items.forEach((it, i) => {
    const w = `item ${i + 1}`;
    if (!EXPERIMENT_KINDS.includes(it?.kind)) err('experiments', w, `"kind" must be one of ${EXPERIMENT_KINDS.join(', ')}.`);
    if (!str(it?.title)) err('experiments', w, '"title" must be text.');
    if (typeof it?.description !== 'string') err('experiments', w, '"description" must be text.');
    image('experiments', w, it?.image);
    if (typeof it?.url !== 'string' || (it.url !== '' && !okUrl(it.url))) err('experiments', w, '"url" must start with https:// or be "".');
  });

  return { errors, placeholders, mediaPaths };
}
