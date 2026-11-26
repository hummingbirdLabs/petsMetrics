/**
 * Builds a static search index for the site.
 * Runs before `next build`; output is served from /search-index.json.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const DIR = path.join(process.cwd(), 'src', 'data', 'cities');
const OUT = path.join(process.cwd(), 'public', 'search-index.json');

const files = (await fs.readdir(DIR)).filter(
  (file) => file.endsWith('.json') && file !== 'index.json'
);

const entries = [];

for (const file of files) {
  const city = JSON.parse(await fs.readFile(path.join(DIR, file), 'utf8'));

  entries.push({
    type: 'city',
    title: city.name,
    subtitle: `${city.stats.species} species · ${city.country}`,
    url: `/${city.slug}/`,
    keywords: [city.name, city.country, city.slug],
  });

  for (const month of city.months) {
    entries.push({
      type: 'month',
      title: `${month.name} in ${city.name}`,
      subtitle: `${month.topSpecies.length} species to look for`,
      url: `/${city.slug}/${month.slug}/`,
      keywords: [month.name, month.short, city.name, 'season', 'month'],
    });
  }

  for (const species of city.species) {
    entries.push({
      type: 'species',
      title: species.commonName,
      subtitle: `${species.scientificName} · ${species.group} · ${city.name}`,
      url: `/${city.slug}/species/${species.slug}/`,
      keywords: [
        species.commonName,
        species.scientificName,
        species.group,
        species.family,
        species.order,
        city.name,
      ],
    });
  }

  for (const park of city.parks) {
    entries.push({
      type: 'park',
      title: park.name,
      subtitle: `${park.habitat} · ${city.name}`,
      url: `/${city.slug}/parks/${park.slug}/`,
      keywords: [park.name, park.habitat, city.name, 'park', 'where to look'],
    });
  }
}

for (const entry of entries) {
  entry.haystack = [entry.title, entry.subtitle, ...entry.keywords]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

const payload = {
  generatedAt: new Date().toISOString(),
  entries,
};

await fs.mkdir(path.dirname(OUT), { recursive: true });
await fs.writeFile(OUT, `${JSON.stringify(payload)}\n`);

console.log(`search index: ${entries.length} entries → public/search-index.json`);
