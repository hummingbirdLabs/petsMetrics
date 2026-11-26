/**
 * Builds static search indexes for both languages.
 * Runs before `next build`; output is served from /search-index.json and
 * /search-index.zh.json.
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const DIR = path.join(ROOT, 'src', 'data', 'cities');
const OUT_EN = path.join(ROOT, 'public', 'search-index.json');
const OUT_ZH = path.join(ROOT, 'public', 'search-index.zh.json');

const zhContent = JSON.parse(
  await fs.readFile(path.join(ROOT, 'src', 'data', 'zh', 'content.json'), 'utf8')
);
const zhNames = JSON.parse(
  await fs.readFile(path.join(ROOT, 'src', 'data', 'zh', 'species-names.json'), 'utf8')
);

const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTHS_ZH = [
  '一月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '十一月', '十二月',
];

const GROUPS_ZH = {
  Birds: '鸟类',
  Plants: '植物',
  Insects: '昆虫',
  Mammals: '哺乳动物',
  'Other wildlife': '其他野生动物',
};

const files = (await fs.readdir(DIR)).filter(
  (file) => file.endsWith('.json') && file !== 'index.json'
);

const en = [];
const zh = [];

for (const file of files) {
  const city = JSON.parse(await fs.readFile(path.join(DIR, file), 'utf8'));
  const cityZh = zhContent.cities[city.slug] || { name: city.name, intro: city.intro };
  const countryZh = zhContent.countries[city.country] || city.country;

  en.push({
    type: 'city',
    title: city.name,
    subtitle: `${city.stats.species} species · ${city.country}`,
    url: `/${city.slug}/`,
    keywords: [city.name, city.country, city.slug],
  });
  zh.push({
    type: 'city',
    title: cityZh.name,
    subtitle: `${city.stats.species} 个物种 · ${countryZh}`,
    url: `/zh/${city.slug}/`,
    keywords: [cityZh.name, countryZh, city.name, city.country, city.slug, '城市'],
  });

  for (const month of city.months) {
    const index = MONTHS_EN.indexOf(month.name);
    const monthZh = index >= 0 ? MONTHS_ZH[index] : month.name;
    en.push({
      type: 'month',
      title: `${month.name} in ${city.name}`,
      subtitle: `${month.topSpecies.length} species to look for`,
      url: `/${city.slug}/${month.slug}/`,
      keywords: [month.name, month.short, city.name, 'season', 'month'],
    });
    zh.push({
      type: 'month',
      title: `${cityZh.name} · ${monthZh}`,
      subtitle: `${month.topSpecies.length} 个物种值得留意`,
      url: `/zh/${city.slug}/${month.slug}/`,
      keywords: [monthZh, cityZh.name, city.name, month.name, '月份', '季节'],
    });
  }

  for (const species of city.species) {
    const nameZh = zhNames[species.scientificName]?.chinese || species.commonName;
    const groupZh = GROUPS_ZH[species.group] || species.group;
    en.push({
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
    zh.push({
      type: 'species',
      title: nameZh,
      subtitle: `${species.scientificName} · ${groupZh} · ${cityZh.name}`,
      url: `/zh/${city.slug}/species/${species.slug}/`,
      keywords: [
        nameZh,
        species.commonName,
        species.scientificName,
        groupZh,
        species.family,
        species.order,
        cityZh.name,
        city.name,
        '物种',
      ],
    });
  }

  for (const park of city.parks) {
    const parkZh = zhContent.parks[park.slug] || {
      name: park.name,
      habitat: park.habitat,
      blurb: park.blurb,
    };
    en.push({
      type: 'park',
      title: park.name,
      subtitle: `${park.habitat} · ${city.name}`,
      url: `/${city.slug}/parks/${park.slug}/`,
      keywords: [park.name, park.habitat, city.name, 'park', 'where to look'],
    });
    zh.push({
      type: 'park',
      title: parkZh.name,
      subtitle: `${parkZh.habitat} · ${cityZh.name}`,
      url: `/zh/${city.slug}/parks/${park.slug}/`,
      keywords: [parkZh.name, parkZh.habitat, cityZh.name, park.name, park.habitat, '公园', '地点'],
    });
  }
}

function normalise(entries) {
  for (const entry of entries) {
    entry.haystack = [entry.title, entry.subtitle, ...entry.keywords]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
  }
  return entries;
}

const payloadEn = { generatedAt: new Date().toISOString(), entries: normalise(en) };
const payloadZh = { generatedAt: new Date().toISOString(), entries: normalise(zh) };

await fs.mkdir(path.dirname(OUT_EN), { recursive: true });
await fs.writeFile(OUT_EN, `${JSON.stringify(payloadEn)}\n`);
await fs.writeFile(OUT_ZH, `${JSON.stringify(payloadZh)}\n`);

console.log(
  `search indexes: ${payloadEn.entries.length} en / ${payloadZh.entries.length} zh entries`
);
