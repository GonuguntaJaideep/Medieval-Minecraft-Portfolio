import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { validateContent, FILES, okPath, okUrl, okEmail, isPlaceholder } from '../../src/content/validate.mjs';

const load = () => Object.fromEntries(FILES.map((f) => [f, JSON.parse(readFileSync(`public/content/${f}.json`, 'utf8'))]));

test('shipped placeholder content is valid and every referenced file exists', () => {
  const r = validateContent(load());
  assert.deepEqual(r.errors, []);
  assert.ok(r.placeholders > 20, 'placeholders are counted');
  for (const p of r.mediaPaths) assert.ok(existsSync(`public/content/${p}`), p);
});

test('a missing alt text, a bad id and an unsafe path are reported in plain language', () => {
  const c = load();
  c.projects.projects[0].id = 'Bad Id';
  c.projects.projects[1].cover = { src: '../secret.png', alt: 'x' };
  c.projects.projects[2].cover = { src: 'media/placeholder.svg', alt: '' };
  const e = validateContent(c).errors.join('\n');
  assert.match(e, /lowercase letters/);
  assert.match(e, /\.\./);
  assert.match(e, /no "alt" text/);
});

test('contact form endpoint and social links must be https', () => {
  const c = load();
  c.contact.contactForm.endpoint = 'http://example.com/x';
  c.contact.socials[0].url = 'javascript:alert(1)';
  const e = validateContent(c).errors.join('\n');
  assert.match(e, /endpoint/);
  assert.match(e, /social link 1/);
});

test('a missing file or section is reported rather than crashing', () => {
  const c = load();
  delete c.education;
  delete c.projects.projects[0].caseStudy.research;
  const r1 = validateContent(c);
  assert.match(r1.errors.join('\n'), /education\.json/);
  const c2 = load();
  delete c2.projects.projects[0].caseStudy.research;
  assert.match(validateContent(c2).errors.join('\n'), /research/);
});

test('helpers', () => {
  assert.ok(isPlaceholder('[Your name]') && !isPlaceholder('Real name'));
  assert.ok(okPath('media/a b.jpg') && !okPath('/etc/passwd') && !okPath('javascript:x') && !okPath('a/../b'));
  assert.ok(okUrl('https://a.com/x') && !okUrl('http://a.com') && !okUrl('https://a.com/"><'));
  assert.ok(okEmail('a@b.co') && !okEmail('not an email'));
});
