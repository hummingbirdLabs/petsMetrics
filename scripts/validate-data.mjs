/**
 * Lightweight integrity checks for the generated city dataset.
 * Run after `pnpm data` and before deploying.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const DIR = path.join(process.cwd(), 'src', 'data', 'cities');
const files = (await fs.readdir(DIR)).filter((file) => file.endsWith('.json') && file !== 'index.json');
const checkImages = process.argv.includes('--check-images');

let errors = 0;
let warnings = 0;
const imageUrls = new Set();

for (const file of files) {
  const city = JSON.parse(await fs.readFile(path.join(DIR, file), 'utf8'));
  const slugs = new Set(city.species.map((species) => species.slug));
  const photoLicences = new Set(['cc0', 'cc-by']);

  if (!city.species.length) {
    console.error(`${file}: no species`);
    errors += 1;
  }

  if (slugs.size !== city.species.length) {
    console.error(`${file}: duplicate species slugs`);
    errors += 1;
  }

  for (const species of city.species) {
    const photos = species.photos?.length ? species.photos : [species.photo];
    for (const photo of photos) {
      if (!photo?.url || !photo?.large) {
        console.error(`${file}: ${species.slug} missing photo`);
        errors += 1;
        continue;
      }
      if (!photoLicences.has(photo.license)) {
        console.error(`${file}: ${species.slug} has unsafe licence ${photo.license}`);
        errors += 1;
      }
      imageUrls.add(photo.large);
    }
    if (!species.summary || species.summary.length < 40) {
      console.warn(`${file}: ${species.slug} has a short summary`);
      warnings += 1;
    }
    if (species.seasonality.length !== 12) {
      console.error(`${file}: ${species.slug} seasonality is not 12 months`);
      errors += 1;
    }
    for (const slug of species.similar) {
      if (!slugs.has(slug)) {
        console.error(`${file}: ${species.slug} references unknown similar species ${slug}`);
        errors += 1;
      }
    }
    for (const slug of species.parks) {
      if (!city.parks.some((park) => park.slug === slug)) {
        console.error(`${file}: ${species.slug} references unknown park ${slug}`);
        errors += 1;
      }
    }
    if (species.similar.length < 2) {
      console.warn(`${file}: ${species.slug} has fewer than 2 similar species`);
      warnings += 1;
    }
  }

  for (const month of city.months) {
    for (const slug of month.topSpecies) {
      if (!slugs.has(slug)) {
        console.error(`${file}: month ${month.slug} references unknown species ${slug}`);
        errors += 1;
      }
    }
  }

  for (const park of city.parks) {
    for (const entry of park.species) {
      if (!slugs.has(entry.slug)) {
        console.error(`${file}: park ${park.slug} references unknown species ${entry.slug}`);
        errors += 1;
      }
    }
  }

  console.log(
    `${city.slug}: ${city.species.length} species, ${city.parks.length} parks — ` +
      `${city.months.reduce((sum, month) => sum + month.topSpecies.length, 0)} month links`
  );
}

if (checkImages) {
  const urls = [...imageUrls];
  console.log(`\nchecking ${urls.length} images…`);
  let cursor = 0;
  let broken = 0;

  async function worker() {
    while (cursor < urls.length) {
      const url = urls[cursor];
      cursor += 1;
      try {
        const response = await fetch(url, {
          method: 'HEAD',
          headers: { 'User-Agent': 'CityNatureHandbook/1.0 (image check)' },
        });
        if (!response.ok) {
          console.error(`broken image (${response.status}): ${url}`);
          broken += 1;
        }
      } catch (error) {
        console.error(`image request failed: ${url} — ${error.message}`);
        broken += 1;
      }
    }
  }

  await Promise.all(Array.from({ length: 8 }, worker));

  if (broken > 0) {
    errors += broken;
  } else {
    console.log('all images reachable');
  }
}

console.log(`\n${errors} errors, ${warnings} warnings`);
if (errors > 0) process.exit(1);
