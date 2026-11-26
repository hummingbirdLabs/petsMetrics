export type SpeciesGroup = 'Birds' | 'Plants' | 'Insects' | 'Mammals' | 'Other wildlife';

export interface Photo {
  url: string;
  large: string;
  attribution: string;
  license: string;
}

export interface Establishment {
  /** iNaturalist establishment means, e.g. "native" or "introduced". */
  means: string;
  place: string;
}

export interface FieldNotes {
  size: string;
  identify: string;
  habitat: string;
  behaviour: string;
  diet: string;
  bestTime: string;
  tip: string;
}

export interface Species {
  slug: string;
  scientificName: string;
  commonName: string;
  group: SpeciesGroup;
  rank: string;
  kingdom: string;
  className: string;
  order: string;
  family: string;
  genus: string;
  summary: string;
  wikipediaUrl: string;
  photo: Photo;
  /** Extra CC0 / CC BY photos, primary photo first. */
  photos?: Photo[];
  establishment?: Establishment | null;
  /** Curated field notes, merged from src/data/editorial/species.json. */
  fieldNotes?: FieldNotes;
  /** Normalised 0-100 activity index for Jan..Dec. */
  seasonality: number[];
  /** Raw observation records used to rank this species in the city. */
  records: number;
  parks: string[];
  similar: string[];
}

export interface ParkSpecies {
  slug: string;
  count: number;
}

export interface Park {
  slug: string;
  name: string;
  lat: number;
  lon: number;
  habitat: string;
  blurb: string;
  species: ParkSpecies[];
}

export interface MonthGuide {
  slug: string;
  name: string;
  short: string;
  topSpecies: string[];
}

export interface CityStats {
  species: number;
  records: number;
  parks: number;
}

export interface City {
  slug: string;
  name: string;
  country: string;
  countryCode: string;
  lat: number;
  lon: number;
  intro: string;
  stats: CityStats;
  bestMonths: string[];
  months: MonthGuide[];
  species: Species[];
  parks: Park[];
}
