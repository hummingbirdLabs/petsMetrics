import londonData from '@/data/cities/london.json';
import newYorkData from '@/data/cities/new-york.json';
import sanFranciscoData from '@/data/cities/san-francisco.json';
import berlinData from '@/data/cities/berlin.json';
import parisData from '@/data/cities/paris.json';
import sydneyData from '@/data/cities/sydney.json';
import indexData from '@/data/cities/index.json';
import editorialData from '@/data/editorial/species.json';
import type { City, FieldNotes, MonthGuide, Park, Species } from './types';

const editorial = editorialData as Record<string, FieldNotes>;

export const cities: City[] = ([
  londonData,
  newYorkData,
  sanFranciscoData,
  berlinData,
  parisData,
  sydneyData,
] as unknown as City[]).map(
  (city) => ({
    ...city,
    species: city.species.map((species) => ({
      ...species,
      fieldNotes: editorial[species.scientificName],
    })),
  })
);

export const datasetMeta = indexData as unknown as {
  generatedAt: string;
  cities: { slug: string; name: string; country: string; species: number; records: number; bestMonths: string[] }[];
};

export const MONTHS: MonthGuide[] = [
  { slug: 'january', name: 'January', short: 'Jan', topSpecies: [] },
  { slug: 'february', name: 'February', short: 'Feb', topSpecies: [] },
  { slug: 'march', name: 'March', short: 'Mar', topSpecies: [] },
  { slug: 'april', name: 'April', short: 'Apr', topSpecies: [] },
  { slug: 'may', name: 'May', short: 'May', topSpecies: [] },
  { slug: 'june', name: 'June', short: 'Jun', topSpecies: [] },
  { slug: 'july', name: 'July', short: 'Jul', topSpecies: [] },
  { slug: 'august', name: 'August', short: 'Aug', topSpecies: [] },
  { slug: 'september', name: 'September', short: 'Sep', topSpecies: [] },
  { slug: 'october', name: 'October', short: 'Oct', topSpecies: [] },
  { slug: 'november', name: 'November', short: 'Nov', topSpecies: [] },
  { slug: 'december', name: 'December', short: 'Dec', topSpecies: [] },
];

export const GROUPS = ['Birds', 'Plants', 'Insects', 'Mammals', 'Other wildlife'] as const;

export function getCity(slug: string): City | undefined {
  return cities.find((city) => city.slug === slug);
}

export function getSpecies(city: City, slug: string): Species | undefined {
  return city.species.find((species) => species.slug === slug);
}

export function getPark(city: City, slug: string): Park | undefined {
  return city.parks.find((park) => park.slug === slug);
}

export function getMonth(city: City, slug: string): MonthGuide | undefined {
  return city.months.find((month) => month.slug === slug);
}

export function getMonthIndex(slug: string): number {
  return MONTHS.findIndex((month) => month.slug === slug);
}

export function currentMonth(): MonthGuide {
  return MONTHS[new Date().getMonth()];
}

export function speciesByGroup(city: City, group: string): Species[] {
  return city.species.filter((species) => species.group === group);
}

export function citiesForSpecies(scientificName: string): City[] {
  return cities.filter((city) =>
    city.species.some((species) => species.scientificName === scientificName)
  );
}

export function groupSlug(group: string): string {
  return group.toLowerCase().replace(/\s+/g, '-');
}

export function displayName(name: string): string {
  if (!name) return name;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function formatDataMonth(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

export function compactNumber(value: number): string {
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function seasonLabel(index: number): string {
  if (index >= 70) return 'Peak season';
  if (index >= 40) return 'Good chance';
  if (index >= 15) return 'Possible';
  return 'Quiet';
}

export function nearbyMonths(monthSlug: string): MonthGuide[] {
  const index = getMonthIndex(monthSlug);
  if (index < 0) return [];
  return [
    MONTHS[(index + 11) % 12],
    MONTHS[(index + 1) % 12],
  ];
}
