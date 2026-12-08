// `npm run content:check` - checks every file in public/content/ and says in plain language what is wrong.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { FILES, validateContent } from '../src/content/validate.mjs';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'content');
const raw = {};
const problems = [];
for (const f of FILES) {
  const path = join(dir, `${f}.json`);
  if (!existsSync(path)) { problems.push(`${f}.json is missing from public/content.`); continue; }
  try { raw[f] = JSON.parse(readFileSync(path, 'utf8')); }
  catch (e) { problems.push(`${f}.json is not valid: ${e.message}. Look for a missing comma or quote, or an extra comma after the last item in a list.`); }
}
let placeholders = 0;
if (!problems.length) {
  const r = validateContent(raw);
  problems.push(...r.errors);
  placeholders = r.placeholders;
  for (const p of new Set(r.mediaPaths)) if (!/^https:/i.test(p) && !existsSync(join(dir, p))) problems.push(`A file is mentioned but not found: public/content/${p}. Check the spelling (capital letters matter) and that you copied the file into that folder.`);
}
if (problems.length) {
  console.log(`\nFOUND ${problems.length} PROBLEM${problems.length > 1 ? 'S' : ''} in public/content:\n`);
  problems.forEach((p, i) => console.log(`  ${i + 1}. ${p}`));
  console.log('\nFix these, save the files, then run this check again.');
  process.exit(1);
}
console.log('\nContent check passed: every file is readable and every picture/file it mentions exists.');
console.log(placeholders ? `There are still ${placeholders} placeholder texts in [square brackets] to replace with your real content.` : 'No [placeholder] texts are left.');
