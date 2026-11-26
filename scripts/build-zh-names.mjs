/**
 * Fetch Simplified-Chinese common names for every species in the dataset from
 * iNaturalist and write them to src/data/zh/species-names.json.
 *
 * Run manually when the dataset changes:
 *   node scripts/build-zh-names.mjs
 *
 * The output is committed, so the static build never needs network access.
 * Names that iNaturalist does not have in Chinese are omitted; the UI falls
 * back to the English common name.
 */
import fs from 'node:fs';
import path from 'node:path';

const CITY_DIR = 'src/data/cities';
const OUT_FILE = 'src/data/zh/species-names.json';
const CACHE_DIR = 'scripts/.cache/zh-names';
const USER_AGENT = 'city-nature-handbook/1.0 (static site build)';
const DELAY_MS = 1100;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readSpecies() {
  const files = fs
    .readdirSync(CITY_DIR)
    .filter((file) => file.endsWith('.json') && file !== 'index.json');
  const map = new Map();
  for (const file of files) {
    const city = JSON.parse(fs.readFileSync(path.join(CITY_DIR, file), 'utf8'));
    for (const species of city.species) {
      if (!map.has(species.scientificName)) {
        map.set(species.scientificName, species.commonName);
      }
    }
  }
  return map;
}

async function fetchChineseName(scientificName) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const cacheFile = path.join(CACHE_DIR, `${scientificName.replace(/[^\w-]+/g, '_')}.json`);
  if (fs.existsSync(cacheFile)) {
    return JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
  }

  const url = `https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(
    scientificName
  )}&rank=species&locale=zh-CN&per_page=5`;

  const response = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${scientificName}`);
  const data = await response.json();
  const match = (data.results || []).find(
    (item) => String(item.name).toLowerCase() === scientificName.toLowerCase()
  );

  const zhNames = (match?.names || [])
    .filter((entry) => /^zh/i.test(entry.locale || ''))
    .map((entry) => entry.name);
  const chinese =
    match && /[\u4e00-\u9fff]/.test(match.preferred_common_name || '')
      ? match.preferred_common_name
      : zhNames.find((name) => /[\u4e00-\u9fff]/.test(name)) || null;

  const result = { scientificName, chinese, english: match?.preferred_common_name || null };
  fs.writeFileSync(cacheFile, JSON.stringify(result, null, 2));
  return result;
}

const species = readSpecies();
const existing = fs.existsSync(OUT_FILE)
  ? JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'))
  : {};

const output = {};
let found = 0;
let missing = 0;
let index = 0;

for (const scientificName of species.keys()) {
  index += 1;
  if (existing[scientificName]?.chinese) {
    output[scientificName] = existing[scientificName];
    found += 1;
    continue;
  }
  try {
    const result = await fetchChineseName(scientificName);
    if (result.chinese) {
      output[scientificName] = { chinese: result.chinese, source: 'iNaturalist' };
      found += 1;
    } else {
      missing += 1;
    }
  } catch (error) {
    missing += 1;
    console.warn(`[${index}/${species.size}] ${scientificName}: ${error.message}`);
  }
  if (index % 10 === 0) {
    console.log(`[${index}/${species.size}] ${found} named, ${missing} missing`);
    fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
    fs.writeFileSync(OUT_FILE, `${JSON.stringify(output, null, 2)}\n`);
  }
  await sleep(DELAY_MS);
}

fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
fs.writeFileSync(OUT_FILE, `${JSON.stringify(output, null, 2)}\n`);
console.log(`Done: ${found} Chinese names, ${missing} missing, ${species.size} species total.`);
