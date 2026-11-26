/**
 * Builds the static nature dataset for every launch city.
 *
 * Sources
 *  - GBIF occurrence search: species ranking, seasonality, taxonomy
 *  - iNaturalist: common names, Wikipedia summaries, CC0 / CC BY photos
 *
 * Every request is cached under scripts/.cache so re-runs are cheap and the
 * published JSON is reproducible. Output is committed to src/data/cities.
 *
 * Usage: node scripts/build-nature-data.mjs
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const CACHE_DIR = path.join(ROOT, 'scripts', '.cache');
const OUT_DIR = path.join(ROOT, 'src', 'data', 'cities');
const USER_AGENT = 'CityNatureHandbook/1.0 (open-data field guide; +https://www.petsmetrics.com)';

const MONTHS = [
  { name: 'January', short: 'Jan', slug: 'january' },
  { name: 'February', short: 'Feb', slug: 'february' },
  { name: 'March', short: 'Mar', slug: 'march' },
  { name: 'April', short: 'Apr', slug: 'april' },
  { name: 'May', short: 'May', slug: 'may' },
  { name: 'June', short: 'Jun', slug: 'june' },
  { name: 'July', short: 'Jul', slug: 'july' },
  { name: 'August', short: 'Aug', slug: 'august' },
  { name: 'September', short: 'Sep', slug: 'september' },
  { name: 'October', short: 'Oct', slug: 'october' },
  { name: 'November', short: 'Nov', slug: 'november' },
  { name: 'December', short: 'Dec', slug: 'december' },
];

const QUOTAS = {
  Birds: 18,
  Plants: 8,
  Insects: 6,
  Mammals: 2,
  'Other wildlife': 2,
};

/** Taxa that are pets, people or farm animals rather than urban wildlife. */
const BLOCKLIST = new Set([
  'Homo sapiens',
  'Canis lupus familiaris',
  'Felis catus',
  'Bos taurus',
  'Equus caballus',
  'Ovis aries',
  'Capra hircus',
  'Sus scrofa domesticus',
  'Gallus gallus',
  'Meleagris gallopavo',
]);

const CITIES = [
  {
    slug: 'london',
    name: 'London',
    country: 'United Kingdom',
    countryCode: 'GB',
    /** iNaturalist place names used to resolve native / introduced status. */
    inatPlaces: ['United Kingdom', 'Europe'],
    lat: 51.5074,
    lon: -0.1278,
    bbox: { minLat: 51.28, maxLat: 51.7, minLon: -0.51, maxLon: 0.33 },
    intro:
      'A capital built on marshes, chalk streams and ancient hunting forests. London records more wildlife than almost any city its size — and most of it is a short walk or a single Tube ride away.',
    parks: [
      {
        slug: 'richmond-park',
        name: 'Richmond Park',
        lat: 51.4425,
        lon: -0.2757,
        radiusKm: 2.6,
        habitat: 'Ancient woodland, acid grassland, deer',
        blurb:
          'The largest of London’s royal parks: 2,500 acres of open grassland, veteran oaks and free-roaming red and fallow deer.',
      },
      {
        slug: 'hampstead-heath',
        name: 'Hampstead Heath',
        lat: 51.5608,
        lon: -0.1632,
        radiusKm: 1.6,
        habitat: 'Woodland, ponds, rough grass',
        blurb:
          'A wild-feeling ridge of woods, ponds and meadows ten minutes from Zone 1, with one of the city’s richest bird lists.',
      },
      {
        slug: 'hyde-park',
        name: 'Hyde Park',
        lat: 51.5073,
        lon: -0.1657,
        radiusKm: 1.4,
        habitat: 'Lake, lawns, ancient trees',
        blurb:
          'The Serpentine and its margins are the classic introduction to London’s waterfowl, herons and winter gulls.',
      },
      {
        slug: 'walthamstow-wetlands',
        name: 'Walthamstow Wetlands',
        lat: 51.586,
        lon: -0.056,
        radiusKm: 1.8,
        habitat: 'Reservoirs, reedbed, scrub',
        blurb:
          'Europe’s largest urban wetland nature reserve — a working reservoir estate that doubles as a migration hotspot.',
      },
      {
        slug: 'kew-gardens',
        name: 'Kew Gardens',
        lat: 51.4787,
        lon: -0.2956,
        radiusKm: 1.5,
        habitat: 'Botanical collections, lake, woodland',
        blurb:
          'A living collection of more than 27,000 plant taxa, with mature trees, a lake and long-established woodland edges.',
      },
      {
        slug: 'st-jamess-park',
        name: 'St James’s Park',
        lat: 51.5024,
        lon: -0.134,
        radiusKm: 0.7,
        habitat: 'Lake, lawns, waterfowl',
        blurb:
          'The oldest of London’s royal parks, and the easiest place to meet pelicans, herons and a very confiding waterfowl flock.',
      },
    ],
  },
  {
    slug: 'new-york',
    name: 'New York City',
    country: 'United States',
    countryCode: 'US',
    inatPlaces: ['New York', 'United States', 'North America'],
    lat: 40.7128,
    lon: -74.006,
    bbox: { minLat: 40.49, maxLat: 40.92, minLon: -74.26, maxLon: -73.7 },
    intro:
      'From the salt marshes of Jamaica Bay to the old-growth woods of Inwood Hill, New York is a city of islands, estuaries and unexpected forest — one of the great migration crossroads of North America.',
    parks: [
      {
        slug: 'central-park',
        name: 'Central Park',
        lat: 40.7829,
        lon: -73.9654,
        radiusKm: 2.2,
        habitat: 'Woodland, meadows, lakes',
        blurb:
          'The most famous urban park in the world is also a serious migration trap: the Ramble and the Pond concentrate warblers every spring.',
      },
      {
        slug: 'prospect-park',
        name: 'Prospect Park',
        lat: 40.6602,
        lon: -73.969,
        radiusKm: 1.8,
        habitat: 'Woodland, lake, meadow',
        blurb:
          'Brooklyn’s 526-acre answer to Central Park, with a wilder woodland edge and a lake that pulls in herons, grebes and waterfowl.',
      },
      {
        slug: 'jamaica-bay',
        name: 'Jamaica Bay Wildlife Refuge',
        lat: 40.615,
        lon: -73.833,
        radiusKm: 3.2,
        habitat: 'Salt marsh, mudflat, open water',
        blurb:
          'A 9,000-acre estuary within the city limits — the best shorebird and waterbird habitat in New York, and a stopover for migrating horseshoe crabs.',
      },
      {
        slug: 'inwood-hill',
        name: 'Inwood Hill Park',
        lat: 40.872,
        lon: -73.925,
        radiusKm: 1.2,
        habitat: 'Old-growth forest, caves, shoreline',
        blurb:
          'Manhattan’s last remnant of old-growth forest, perched on schist above the Hudson and the Harlem River ship canal.',
      },
      {
        slug: 'pelham-bay',
        name: 'Pelham Bay Park',
        lat: 40.865,
        lon: -73.808,
        radiusKm: 3.4,
        habitat: 'Forest, salt marsh, beach',
        blurb:
          'The largest park in the city: oak forest, Orchard Beach, and a lagoon system that fills with wading birds in summer.',
      },
      {
        slug: 'brooklyn-bridge-park',
        name: 'Brooklyn Bridge Park',
        lat: 40.7,
        lon: -73.9967,
        radiusKm: 0.9,
        habitat: 'Waterfront, piers, planted gardens',
        blurb:
          'A reclaimed industrial waterfront where cormorants, terns and peregrines hunt between the bridge towers.',
      },
    ],
  },
  {
    slug: 'san-francisco',
    name: 'San Francisco',
    country: 'United States',
    countryCode: 'US',
    inatPlaces: ['California', 'United States', 'North America'],
    lat: 37.7749,
    lon: -122.4194,
    bbox: { minLat: 37.7, maxLat: 37.85, minLon: -122.53, maxLon: -122.35 },
    intro:
      'Fog, coastal scrub and a peninsula between two bays. San Francisco packs migration corridors, remnant dune habitat and dense urban gardens into seven square miles.',
    parks: [
      {
        slug: 'golden-gate-park',
        name: 'Golden Gate Park',
        lat: 37.7694,
        lon: -122.4862,
        radiusKm: 2.4,
        habitat: 'Woodland, lakes, gardens, dunes',
        blurb:
          'A thousand-acre strip of forest, lakes and gardens running from the city grid to the Pacific — the backbone of San Francisco birding.',
      },
      {
        slug: 'presidio',
        name: 'Presidio',
        lat: 37.7989,
        lon: -122.4662,
        radiusKm: 2.0,
        habitat: 'Forest, coastal scrub, shoreline',
        blurb:
          'A former military post turned national park site, with cypress groves, open grass and a shoreline that catches migrants.',
      },
      {
        slug: 'lands-end',
        name: 'Lands End',
        lat: 37.78,
        lon: -122.507,
        radiusKm: 1.2,
        habitat: 'Coastal cliff, scrub, cypress',
        blurb:
          'Wind-bent cypress and raw Pacific cliff at the city’s northwest corner — seabirds, raptors and spring wildflowers.',
      },
      {
        slug: 'crissy-field',
        name: 'Crissy Field',
        lat: 37.804,
        lon: -122.465,
        radiusKm: 1.0,
        habitat: 'Tidal marsh, beach, open water',
        blurb:
          'A restored tidal marsh on the bay with the Golden Gate as a backdrop, loved by shorebirds, terns and wintering ducks.',
      },
      {
        slug: 'mount-sutro',
        name: 'Mount Sutro',
        lat: 37.758,
        lon: -122.457,
        radiusKm: 0.9,
        habitat: 'Eucalyptus forest, understory',
        blurb:
          'A fog-fed eucalyptus forest in the middle of the city — dark, damp and full of hummingbirds, woodpeckers and owls.',
      },
      {
        slug: 'lake-merced',
        name: 'Lake Merced',
        lat: 37.718,
        lon: -122.492,
        radiusKm: 1.3,
        habitat: 'Freshwater lake, reedbed, willow',
        blurb:
          'The city’s largest freshwater body, ringed by reeds and willows — a reliable stop for grebes, coots and migrating warblers.',
      },
    ],
  },
  {
    slug: 'berlin',
    name: 'Berlin',
    country: 'Germany',
    countryCode: 'DE',
    inatPlaces: ['Berlin', 'Germany', 'Europe'],
    lat: 52.52,
    lon: 13.405,
    bbox: { minLat: 52.4, maxLat: 52.63, minLon: 13.15, maxLon: 13.65 },
    intro:
      'A low, green city stitched together by lakes, pine woods and abandoned rail land. Berlin holds more forest inside its boundary than most capitals hold park — and the Spree connects it all.',
    parks: [
      {
        slug: 'tiergarten',
        name: 'Tiergarten',
        lat: 52.5145,
        lon: 13.3501,
        radiusKm: 1.8,
        habitat: 'Parkland, lake, mature woodland',
        blurb:
          'The great central park of Berlin: broad avenues, a lake and dense old trees, with herons, woodpeckers and wintering goosander.',
      },
      {
        slug: 'tempelhofer-feld',
        name: 'Tempelhofer Feld',
        lat: 52.473,
        lon: 13.403,
        radiusKm: 1.8,
        habitat: 'Open grassland, pioneer habitat, old runways',
        blurb:
          'A former airport turned into a vast open field — skylarks, wheatears and a surprising suite of dry-grass specialists in the middle of the city.',
      },
      {
        slug: 'grunewald',
        name: 'Grunewald',
        lat: 52.468,
        lon: 13.225,
        radiusKm: 4.0,
        habitat: 'Pine forest, lakes, heath',
        blurb:
          'Berlin’s largest forest, with sandy paths, quiet lakes and a breeding population of middle spotted woodpeckers.',
      },
      {
        slug: 'treptower-park',
        name: 'Treptower Park',
        lat: 52.493,
        lon: 13.469,
        radiusKm: 0.9,
        habitat: 'Riverbank, mature trees, lawns',
        blurb:
          'A Spree-side park with old plane trees and a riverside promenade — easy access to waterfowl, grebes and riverside warblers.',
      },
      {
        slug: 'pfaueninsel',
        name: 'Pfaueninsel',
        lat: 52.434,
        lon: 13.13,
        radiusKm: 1.0,
        habitat: 'Island woodland, meadows, historic park',
        blurb:
          'A small island in the Havel with ancient oaks, free-roaming peacocks and a remarkably quiet bird list.',
      },
      {
        slug: 'mueggelsee',
        name: 'Müggelsee',
        lat: 52.43,
        lon: 13.65,
        radiusKm: 2.5,
        habitat: 'Lake, reedbed, forest edge',
        blurb:
          'Berlin’s largest lake, fringed by reedbeds and forest — a strong spot for grebes, terns and autumn migration.',
      },
    ],
  },
  {
    slug: 'paris',
    name: 'Paris',
    country: 'France',
    countryCode: 'FR',
    inatPlaces: ['Paris', 'France', 'Europe'],
    lat: 48.8566,
    lon: 2.3522,
    bbox: { minLat: 48.8, maxLat: 48.91, minLon: 2.22, maxLon: 2.47 },
    intro:
      'A dense stone city with two great woods on its edges and a river running through the middle. Paris rewards anyone who looks closely: falcons on towers, herons on the Seine, wildflowers in every crack.',
    parks: [
      {
        slug: 'jardin-des-tuileries',
        name: 'Jardin des Tuileries',
        lat: 48.8635,
        lon: 2.3275,
        radiusKm: 0.6,
        habitat: 'Formal garden, gravel, pond',
        blurb:
          'The long formal garden between the Louvre and Concorde — black redstarts, kestrels and a surprising number of passage migrants.',
      },
      {
        slug: 'jardin-du-luxembourg',
        name: 'Jardin du Luxembourg',
        lat: 48.8462,
        lon: 2.3372,
        radiusKm: 0.5,
        habitat: 'Formal garden, orchard, lawn',
        blurb:
          'Chestnut avenues, an orchard and a central basin — one of the easiest places in Paris to watch woodpeckers and tits at work.',
      },
      {
        slug: 'bois-de-boulogne',
        name: 'Bois de Boulogne',
        lat: 48.862,
        lon: 2.25,
        radiusKm: 3.5,
        habitat: 'Woodland, lakes, lawns',
        blurb:
          'The old hunting forest west of the city: broad rides, lakes and thickets that hold breeding woodpeckers and wintering waterbirds.',
      },
      {
        slug: 'bois-de-vincennes',
        name: 'Bois de Vincennes',
        lat: 48.83,
        lon: 2.44,
        radiusKm: 3.5,
        habitat: 'Woodland, lake, meadow',
        blurb:
          'The eastern counterpart to Boulogne, with a lake, a flower park and long woodland edges that are rich in insects.',
      },
      {
        slug: 'buttes-chaumont',
        name: 'Parc des Buttes-Chaumont',
        lat: 48.8809,
        lon: 2.3822,
        radiusKm: 0.8,
        habitat: 'Rocky parkland, cliffs, lake',
        blurb:
          'A dramatic park built on old quarries, with cliffs, a lake and a suspended bridge — urban wildlife with real topography.',
      },
      {
        slug: 'parc-de-la-villette',
        name: 'Parc de la Villette',
        lat: 48.8936,
        lon: 2.3903,
        radiusKm: 0.7,
        habitat: 'Canal-side park, meadows, planted gardens',
        blurb:
          'A modern park along the Canal de l’Ourcq, with rough grass, willow scrub and a good mix of waterside and open-country species.',
      },
    ],
  },
  {
    slug: 'sydney',
    name: 'Sydney',
    country: 'Australia',
    countryCode: 'AU',
    inatPlaces: ['New South Wales', 'Australia', 'Oceania'],
    lat: -33.8688,
    lon: 151.2093,
    bbox: { minLat: -34.05, maxLat: -33.75, minLon: 151.0, maxLon: 151.3 },
    intro:
      'A harbour city where sandstone headlands, eucalypt forest and subtropical wetlands meet salt water. Sydney’s seasons run the opposite way to the northern hemisphere — spring arrives in September.',
    parks: [
      {
        slug: 'royal-botanic-garden',
        name: 'Royal Botanic Garden',
        lat: -33.8642,
        lon: 151.2166,
        radiusKm: 0.7,
        habitat: 'Harbourside gardens, rainforest gully, lawns',
        blurb:
          'The harbour-edge garden beside the Opera House — ibis, cockatoos, water dragons and a steady stream of nectar-feeding birds.',
      },
      {
        slug: 'centennial-park',
        name: 'Centennial Park',
        lat: -33.8983,
        lon: 151.2333,
        radiusKm: 1.3,
        habitat: 'Lakes, avenues, grassland, paperbark swamp',
        blurb:
          'Grand avenues, chains of ponds and open grass in the eastern suburbs — eels, turtles, herons and a famous flying-fox camp nearby.',
      },
      {
        slug: 'sydney-park',
        name: 'Sydney Park',
        lat: -33.9105,
        lon: 151.184,
        radiusKm: 0.6,
        habitat: 'Wetlands, grassland, former quarry',
        blurb:
          'A reclaimed quarry and brickworks turned into wetlands and grassland, now one of the inner city’s best waterbird sites.',
      },
      {
        slug: 'lane-cove-national-park',
        name: 'Lane Cove National Park',
        lat: -33.7897,
        lon: 151.1497,
        radiusKm: 3.0,
        habitat: 'Eucalypt forest, river, sandstone',
        blurb:
          'A river valley of eucalypt forest and sandstone ledges ten kilometres from the city centre — parrots, lyrebirds and quiet bush tracks.',
      },
      {
        slug: 'bicentennial-park',
        name: 'Bicentennial Park',
        lat: -33.846,
        lon: 151.074,
        radiusKm: 1.2,
        habitat: 'Wetland, mangrove, parkland',
        blurb:
          'Part of Sydney Olympic Park, with boardwalks through mangrove and reedbed — a reliable place for spoonbills, egrets and crakes.',
      },
      {
        slug: 'kamay-botany-bay',
        name: 'Kamay Botany Bay National Park',
        lat: -34.005,
        lon: 151.225,
        radiusKm: 2.5,
        habitat: 'Coastal heath, cliffs, seagrass',
        blurb:
          'Sandstone cliffs and windswept heath at the mouth of Botany Bay, with seabirds, raptors and spring wildflower displays.',
      },
    ],
  },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function cachedJson(url, ttlDays = 30) {
  const key = crypto.createHash('sha1').update(url).digest('hex');
  const file = path.join(CACHE_DIR, `${key}.json`);

  try {
    const stat = await fs.stat(file);
    const ageDays = (Date.now() - stat.mtimeMs) / 86_400_000;
    if (ageDays < ttlDays) {
      return JSON.parse(await fs.readFile(file, 'utf8'));
    }
  } catch {
    // cache miss
  }

  const res = await fetch(url, {
    headers: {
      'User-Agent': USER_AGENT,
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText} — ${url}`);
  }

  const json = await res.json();
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.writeFile(file, JSON.stringify(json));
  return json;
}

function gbifOccurrenceUrl(params) {
  const search = new URLSearchParams({
    hasCoordinate: 'true',
    taxonRank: 'SPECIES',
    basisOfRecord: 'HUMAN_OBSERVATION',
    year: '2018,2026',
    limit: '0',
    facet: 'speciesKey',
    facetLimit: '500',
    ...params,
  });
  return `https://api.gbif.org/v1/occurrence/search?${search.toString()}`;
}

function classify(detail) {
  if (detail.class === 'Aves') return 'Birds';
  if (detail.kingdom === 'Plantae') return 'Plants';
  if (detail.class === 'Insecta') return 'Insects';
  if (detail.class === 'Mammalia') return 'Mammals';
  return 'Other wildlife';
}

function slugify(name) {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function stripHtml(value) {
  return (value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .trim();
}

function photoSize(url, size) {
  return url.replace(/\/(square|small|medium|large|original)\./, `/${size}.`);
}

function normaliseSeasonality(months, max) {
  return months.map((value) => (max > 0 ? Math.round((value / max) * 100) : 0));
}

async function resolveInaturalist(scientificName, placeHints = []) {
  const query = encodeURIComponent(scientificName);
  const url = `https://api.inaturalist.org/v1/taxa?q=${query}&rank=species&per_page=6`;
  const data = await cachedJson(url, 45);
  const results = (data.results || []).filter((item) => item.rank === 'species');
  if (!results.length) return null;

  const exact = results.find(
    (item) => (item.name || '').toLowerCase() === scientificName.toLowerCase()
  );
  const searchMatch = exact || results[0];

  // The search endpoint omits wikipedia_summary; the detail endpoint includes it.
  let taxon = searchMatch;
  try {
    const detail = await cachedJson(`https://api.inaturalist.org/v1/taxa/${searchMatch.id}`, 45);
    taxon = detail.results?.[0] || searchMatch;
  } catch {
    taxon = searchMatch;
  }

  let photo = null;
  const defaultPhoto = taxon.default_photo || searchMatch.default_photo;
  const safeLicenses = new Set(['cc0', 'cc-by']);

  if (defaultPhoto && safeLicenses.has(defaultPhoto.license_code)) {
    photo = {
      url: photoSize(defaultPhoto.url, 'medium'),
      large: photoSize(defaultPhoto.url, 'large'),
      attribution: defaultPhoto.attribution || '',
      license: defaultPhoto.license_code,
    };
  } else {
    const obsUrl =
      `https://api.inaturalist.org/v1/observations?taxon_id=${taxon.id}` +
      `&photo_license=cc0,cc-by&quality_grade=research&order_by=votes&per_page=1`;
    const obs = await cachedJson(obsUrl, 45);
    const candidate = obs.results?.[0]?.photos?.[0];
    if (candidate) {
      photo = {
        url: photoSize(candidate.url, 'medium'),
        large: photoSize(candidate.url, 'large'),
        attribution: candidate.attribution || '',
        license: candidate.license_code || 'cc-by',
      };
    }
  }

  if (!photo) return null;

  // Additional CC0 / CC BY photos for the species gallery.
  const photos = [photo];
  for (const entry of taxon.taxon_photos || []) {
    const candidate = entry.photo;
    if (!candidate || !safeLicenses.has(candidate.license_code)) continue;
    const medium = photoSize(candidate.url, 'medium');
    if (photos.some((item) => item.url === medium)) continue;
    photos.push({
      url: medium,
      large: photoSize(candidate.url, 'large'),
      attribution: candidate.attribution || '',
      license: candidate.license_code,
    });
    if (photos.length >= 3) break;
  }

  // Native / introduced status for the nearest matching place list.
  let establishment = null;
  for (const placeName of placeHints) {
    const hit = (taxon.listed_taxa || []).find(
      (entry) => entry.place?.name === placeName && entry.establishment_means
    );
    if (hit) {
      establishment = { means: hit.establishment_means, place: hit.place.name };
      break;
    }
  }

  return {
    taxonId: taxon.id,
    commonName: taxon.preferred_common_name || taxon.name,
    summary: stripHtml(taxon.wikipedia_summary),
    wikipediaUrl: taxon.wikipedia_url || '',
    photo,
    photos,
    establishment,
  };
}

async function buildCity(city) {
  console.log(`\n=== ${city.name} ===`);

  const aggregate = new Map();

  for (let month = 1; month <= 12; month += 1) {
    const url = gbifOccurrenceUrl({
      country: city.countryCode,
      decimalLatitude: `${city.bbox.minLat},${city.bbox.maxLat}`,
      decimalLongitude: `${city.bbox.minLon},${city.bbox.maxLon}`,
      month: String(month),
    });

    try {
      const data = await cachedJson(url, 7);
      const counts = data?.facets?.[0]?.counts || [];
      for (const entry of counts) {
        const key = Number(entry.name);
        if (!aggregate.has(key)) {
          aggregate.set(key, { key, total: 0, months: Array(12).fill(0) });
        }
        const record = aggregate.get(key);
        record.total += entry.count;
        record.months[month - 1] += entry.count;
      }
      console.log(`  month ${String(month).padStart(2, '0')}: ${counts.length} species`);
    } catch (error) {
      console.error(`  month ${month} failed: ${error.message}`);
    }

    await sleep(120);
  }

  const candidates = [...aggregate.values()]
    .sort((a, b) => b.total - a.total)
    .slice(0, 220);

  const perGroup = Object.fromEntries(Object.keys(QUOTAS).map((key) => [key, 0]));
  const selected = [];

  for (const candidate of candidates) {
    const filled = Object.entries(QUOTAS).every(
      ([group, quota]) => (perGroup[group] || 0) >= quota
    );
    if (filled) break;

    let detail;
    try {
      detail = await cachedJson(`https://api.gbif.org/v1/species/${candidate.key}`, 45);
    } catch {
      continue;
    }

    if (detail.rank !== 'SPECIES' || !detail.canonicalName) continue;
    if (BLOCKLIST.has(detail.canonicalName)) continue;

    const group = classify(detail);
    if (!(group in QUOTAS)) continue;
    if (perGroup[group] >= QUOTAS[group]) continue;

    let inat;
    try {
      inat = await resolveInaturalist(detail.canonicalName, city.inatPlaces || []);
    } catch (error) {
      console.error(`  iNat failed for ${detail.canonicalName}: ${error.message}`);
      inat = null;
    }

    await sleep(350);

    if (!inat) continue;

    const max = Math.max(...candidate.months, 1);
    const speciesRecord = {
      slug: slugify(detail.canonicalName),
      scientificName: detail.canonicalName,
      commonName: inat.commonName,
      group,
      rank: detail.rank,
      kingdom: detail.kingdom || '',
      className: detail.class || '',
      order: detail.order || '',
      family: detail.family || '',
      genus: detail.genus || '',
      summary:
        inat.summary ||
        `${detail.canonicalName} is a ${group.toLowerCase().replace(/s$/, '')} in the family ${detail.family || '—'}, recorded in ${city.name} throughout the year.`,
      wikipediaUrl: inat.wikipediaUrl,
      photo: inat.photo,
      photos: inat.photos,
      establishment: inat.establishment,
      seasonality: normaliseSeasonality(candidate.months, max),
      records: candidate.total,
      gbifKey: candidate.key,
      parks: [],
      similar: [],
    };

    selected.push(speciesRecord);
    perGroup[group] += 1;
    console.log(`  + [${group}] ${speciesRecord.commonName} (${speciesRecord.scientificName})`);
  }

  console.log(`  selected ${selected.length} species`);

  // Park-level species lists, using a bounding box around each park centre.
  const parks = [];

  for (const park of city.parks) {
    const dLat = park.radiusKm / 111;
    const dLon = park.radiusKm / (111 * Math.cos((park.lat * Math.PI) / 180));
    const url = gbifOccurrenceUrl({
      country: city.countryCode,
      decimalLatitude: `${(park.lat - dLat).toFixed(4)},${(park.lat + dLat).toFixed(4)}`,
      decimalLongitude: `${(park.lon - dLon).toFixed(4)},${(park.lon + dLon).toFixed(4)}`,
      facetLimit: '400',
    });

    let counts = [];
    try {
      const data = await cachedJson(url, 7);
      counts = data?.facets?.[0]?.counts || [];
    } catch (error) {
      console.error(`  park ${park.name} failed: ${error.message}`);
    }

    const byKey = new Map(selected.map((item) => [item.gbifKey, item]));
    const parkSpecies = counts
      .map((entry) => {
        const match = byKey.get(Number(entry.name));
        return match ? { slug: match.slug, count: entry.count } : null;
      })
      .filter(Boolean)
      .slice(0, 12);

    for (const item of parkSpecies) {
      const species = byKey.get(
        selected.find((entry) => entry.slug === item.slug)?.gbifKey
      );
      if (species && !species.parks.includes(park.slug)) {
        species.parks.push(park.slug);
      }
    }

    parks.push({
      slug: park.slug,
      name: park.name,
      lat: park.lat,
      lon: park.lon,
      habitat: park.habitat,
      blurb: park.blurb,
      species: parkSpecies,
    });

    console.log(`  park ${park.name}: ${parkSpecies.length} species`);
    await sleep(120);
  }

  // Similar species: same family first, then the same broad group as a fallback.
  for (const species of selected) {
    const others = selected.filter((other) => other.slug !== species.slug);
    const sameFamily = others
      .filter((other) => species.family && other.family === species.family)
      .sort((a, b) => b.records - a.records);
    const sameGroup = others
      .filter(
        (other) =>
          other.group === species.group &&
          !sameFamily.some((item) => item.slug === other.slug)
      )
      .sort((a, b) => b.records - a.records);

    species.similar = [...sameFamily, ...sameGroup]
      .slice(0, 3)
      .map((other) => other.slug);
  }

  // Month guides, ranked by that month's activity.
  const months = MONTHS.map((month, index) => {
    const ranked = selected
      .map((species) => ({
        slug: species.slug,
        weight: species.seasonality[index] * Math.log10(species.records + 10),
        raw: species.seasonality[index],
      }))
      .filter((entry) => entry.raw > 0)
      .sort((a, b) => b.weight - a.weight)
      .slice(0, 12)
      .map((entry) => entry.slug);

    return { ...month, topSpecies: ranked };
  });

  const monthTotals = MONTHS.map((_, index) =>
    selected.reduce((sum, species) => sum + species.seasonality[index], 0)
  );
  const bestMonths = [...MONTHS.keys()]
    .sort((a, b) => monthTotals[b] - monthTotals[a])
    .slice(0, 3)
    .map((index) => MONTHS[index].name);

  const totalRecords = selected.reduce((sum, species) => sum + species.records, 0);

  const output = {
    slug: city.slug,
    name: city.name,
    country: city.country,
    countryCode: city.countryCode,
    lat: city.lat,
    lon: city.lon,
    intro: city.intro,
    stats: {
      species: selected.length,
      records: totalRecords,
      parks: parks.length,
    },
    bestMonths,
    months,
    species: selected.map(({ gbifKey, ...rest }) => rest),
    parks,
  };

  await fs.mkdir(OUT_DIR, { recursive: true });
  await fs.writeFile(
    path.join(OUT_DIR, `${city.slug}.json`),
    `${JSON.stringify(output, null, 2)}\n`
  );

  console.log(`  wrote ${city.slug}.json`);
  return output;
}

async function main() {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.mkdir(OUT_DIR, { recursive: true });

  const summaries = [];

  for (const city of CITIES) {
    const output = await buildCity(city);
    summaries.push({
      slug: output.slug,
      name: output.name,
      country: output.country,
      species: output.stats.species,
      records: output.stats.records,
      bestMonths: output.bestMonths,
    });
  }

  await fs.writeFile(
    path.join(OUT_DIR, 'index.json'),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), cities: summaries }, null, 2)}\n`
  );

  console.log('\nDone.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
