import Link from 'next/link';
import type { Species } from '@/lib/types';
import { groupLabel, localePath, speciesName, type Locale } from '@/lib/i18n';
import { SeasonBar } from './SeasonBar';
import { SpeciesImage } from './SpeciesImage';

interface Props {
  citySlug: string;
  species: Species;
  locale: Locale;
  priority?: boolean;
}

const groupTone: Record<string, string> = {
  Birds: 'bg-forest/10 text-forest',
  Plants: 'bg-moss/20 text-forest-deep',
  Insects: 'bg-clay/10 text-clay',
  Mammals: 'bg-ink/10 text-ink',
  'Other wildlife': 'bg-sand text-muted',
};

export function SpeciesCard({ citySlug, species, locale, priority = false }: Props) {
  const name = speciesName(species, locale);

  return (
    <Link
      href={localePath(locale, `/${citySlug}/species/${species.slug}/`)}
      className="card group flex flex-col"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-sand">
        <SpeciesImage
          src={species.photo.url}
          alt={`${name} (${species.scientificName})`}
          width={640}
          height={480}
          priority={priority}
          className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]"
        />
        <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] ${groupTone[species.group] || 'bg-sand text-muted'}`}>
          {groupLabel(species.group, locale)}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h3 className="font-display text-[19px] leading-tight text-ink">{name}</h3>
          <p className="mt-1 text-[13px] italic text-muted">{species.scientificName}</p>
        </div>

        <div className="mt-auto">
          <SeasonBar values={species.seasonality} locale={locale} compact />
        </div>
      </div>
    </Link>
  );
}
