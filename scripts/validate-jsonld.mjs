/**
 * Extracts and validates JSON-LD blocks from the exported site.
 * Run after `pnpm build`.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const OUT = path.join(process.cwd(), 'out');

async function collect(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collect(full)));
    } else if (entry.name === 'index.html') {
      files.push(full);
    }
  }
  return files;
}

let files = [];
try {
  files = await collect(OUT);
} catch {
  console.error('out/ not found. Run "pnpm build" first.');
  process.exit(1);
}

let errors = 0;
let blocks = 0;
const types = new Map();

for (const file of files) {
  const html = await fs.readFile(file, 'utf8');
  const regex = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
  let match;

  while ((match = regex.exec(html)) !== null) {
    blocks += 1;
    const where = path.relative(OUT, file);

    let data;
    try {
      data = JSON.parse(match[1]);
    } catch (error) {
      console.error(`${where}: invalid JSON-LD — ${error.message}`);
      errors += 1;
      continue;
    }

    if (data['@context'] !== 'https://schema.org') {
      console.error(`${where}: missing schema.org @context`);
      errors += 1;
    }

    const type = data['@type'];
    types.set(type, (types.get(type) || 0) + 1);

    if (type === 'BreadcrumbList') {
      const items = data.itemListElement || [];
      if (!Array.isArray(items) || items.length < 2) {
        console.error(`${where}: BreadcrumbList needs at least 2 items`);
        errors += 1;
      }
      items.forEach((item, index) => {
        if (item.position !== index + 1 || !item.name || !item.item) {
          console.error(`${where}: malformed breadcrumb item ${index + 1}`);
          errors += 1;
        }
      });
    }

    if (type === 'FAQPage') {
      const questions = data.mainEntity || [];
      if (!Array.isArray(questions) || questions.length === 0) {
        console.error(`${where}: FAQPage has no questions`);
        errors += 1;
      }
      for (const question of questions) {
        if (!question.name || !question.acceptedAnswer?.text) {
          console.error(`${where}: malformed FAQ question`);
          errors += 1;
        }
      }
    }

    if (type === 'Article' && !data.headline) {
      console.error(`${where}: Article is missing a headline`);
      errors += 1;
    }

    if (type === 'Place' && !data.name) {
      console.error(`${where}: Place is missing a name`);
      errors += 1;
    }
  }
}

console.log(
  `JSON-LD: ${blocks} blocks across ${files.length} pages — ` +
    [...types.entries()].map(([type, count]) => `${type} ${count}`).join(', ')
);
console.log(`${errors} errors`);
if (errors > 0) process.exit(1);
