/**
 * Warns when the committed dataset is getting stale.
 * The site is fully static, so "what is in season now" is only correct while
 * the build is reasonably recent. This check is deliberately non-fatal.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const INDEX = path.join(process.cwd(), 'src', 'data', 'cities', 'index.json');
const MAX_AGE_DAYS = 45;

try {
  const meta = JSON.parse(await fs.readFile(INDEX, 'utf8'));
  const generated = new Date(meta.generatedAt);
  const ageDays = Math.floor((Date.now() - generated.getTime()) / 86_400_000);
  const label = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(generated);

  console.log(`dataset: ${label} (${ageDays} days old)`);

  if (!Number.isFinite(ageDays) || ageDays > MAX_AGE_DAYS) {
    console.warn(
      `WARNING: dataset is ${ageDays} days old. Run "pnpm data" so the season pages match the real month.`
    );
  }
} catch {
  console.warn('WARNING: src/data/cities/index.json is missing or unreadable. Run "pnpm data".');
}
