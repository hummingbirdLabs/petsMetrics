import Link from 'next/link';
import type { Species } from '@/lib/types';
import { displayName } from '@/lib/data';
import { SeasonBar } from './SeasonBar';
import { SpeciesImage } from './SpeciesImage';

interface Props {
  citySlug: string;
  species: Species;
  priority?: boolean;
}

const groupTone: Record<string, string> = {
  Birds: 'bg-forest/10 text-forest',
  Plants: 'bg-moss/20 text-forest-deep',
  Insects: 'bg-clay/10 text-clay',
  Mammals: 'bg-ink/10 text-ink',
  'Other wildlife': 'bg-sand text-muted',
};

export function SpeciesCard({ citySlug, species, priority = false }: Props) {
  return (
    <Link
      href={`/${citySlug}/species/${species.slug}/`}
      className="card group flex flex-col"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-sand">
        <SpeciesImage
          src={species.photo.url}
          alt={`${displayName(species.commonName)} (${species.scientificName})`}
          width={640}
          height={480}
          priority={priority}
          className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]"
        />
        <span className={`absolute left-3 top-3 rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] ${groupTone[species.group] || 'bg-sand text-muted'}`}>
          {species.group}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h3 className="font-display text-[19px] leading-tight text-ink">
            {displayName(species.commonName)}
          </h3>
          <p className="mt-1 text-[13px] italic text-muted">{species.scientificName}</p>
        </div>

        <div className="mt-auto">
          <SeasonBar values={species.seasonality} compact />
        </div>
      </div>
    </Link>
  );
}
