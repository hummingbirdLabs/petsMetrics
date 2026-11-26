import Link from 'next/link';
import type { City, SpeciesGroup } from '@/lib/types';
import {
  currentMonth,
  displayName,
  GROUPS,
  groupSlug,
  MONTHS,
} from '@/lib/data';
import { SpeciesCard } from './SpeciesCard';
import { SpeciesImage } from './SpeciesImage';
import { BreadcrumbJsonLd } from './BreadcrumbJsonLd';

interface Props {
  city: City;
  group: SpeciesGroup;
}

export function GroupView({ city, group }: Props) {
  const slug = groupSlug(group);
  const month = currentMonth();
  const monthIndex = MONTHS.findIndex((item) => item.slug === month.slug);

  const groupSpecies = city.species
    .filter((species) => species.group === group)
    .sort((a, b) => b.records - a.records);

  if (!groupSpecies.length) {
    return (
      <section className="wrap pb-20 pt-14">
        <p className="eyebrow">{city.name}</p>
        <h1 className="mt-3 font-display text-4xl">No {group.toLowerCase()} recorded yet</h1>
        <p className="mt-4 max-w-xl text-muted">
          This group has not been added for {city.name}. The full city guide covers
          everything recorded so far.
        </p>
        <Link href={`/${city.slug}/`} className="btn mt-8">
          Back to {city.name}
        </Link>
      </section>
    );
  }

  const inSeason = [...groupSpecies]
    .filter((species) => species.seasonality[monthIndex] > 0)
    .sort(
      (a, b) => b.seasonality[monthIndex] - a.seasonality[monthIndex]
    )
    .slice(0, 6);

  const monthTotals = MONTHS.map((_, index) =>
    groupSpecies.reduce((sum, species) => sum + species.seasonality[index], 0)
  );
  const bestMonths = MONTHS.map((_, index) => index)
    .sort((a, b) => monthTotals[b] - monthTotals[a])
    .slice(0, 3)
    .map((index) => MONTHS[index].name);

  const heroPhotos = groupSpecies.slice(0, 2);
  const otherGroups = GROUPS.filter((item) => item !== group)
    .map((item) => ({
      group: item,
      slug: groupSlug(item),
      count: city.species.filter((species) => species.group === item).length,
    }))
    .filter((item) => item.count > 0);

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', path: '/' },
          { name: 'Cities', path: '/cities/' },
          { name: city.name, path: `/${city.slug}/` },
          { name: group, path: `/${city.slug}/${slug}/` },
        ]}
      />
      <div className="wrap pt-6 text-sm text-muted">
        <Link href="/cities/" className="hover:text-forest">Cities</Link>
        <span className="mx-2 text-line">/</span>
        <Link href={`/${city.slug}/`} className="hover:text-forest">{city.name}</Link>
        <span className="mx-2 text-line">/</span>
        <span>{group}</span>
      </div>

      <section className="wrap grid items-center gap-10 pb-14 pt-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="eyebrow">{city.name} · {groupSpecies.length} species</p>
          <h1 className="mt-3 font-display text-[42px] leading-[1.03] tracking-tight sm:text-6xl">
            {group} of {city.name}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-muted">
            Every species in this group, built from public observation records —
            ranked by how often they are seen, with the months that give you the
            best chance.
          </p>

          <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-line pt-5">
            <div>
              <dt className="eyebrow">Species</dt>
              <dd className="mt-1 font-display text-2xl">{groupSpecies.length}</dd>
            </div>
            <div>
              <dt className="eyebrow">In {month.name}</dt>
              <dd className="mt-1 font-display text-2xl">{inSeason.length}</dd>
            </div>
            <div>
              <dt className="eyebrow">Best months</dt>
              <dd className="mt-1 text-sm leading-6">
                {bestMonths.map((item) => item.slice(0, 3)).join(' · ')}
              </dd>
            </div>
          </dl>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={`/${city.slug}/${month.slug}/`} className="btn">
              {month.name} in {city.name}
            </Link>
            <Link href={`/${city.slug}/`} className="btn-quiet">
              Full city guide
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {heroPhotos.map((species, index) => (
            <figure
              key={species.slug}
              className={`overflow-hidden rounded-[22px] bg-sand ${index % 2 === 1 ? 'mt-10' : ''}`}
            >
              <SpeciesImage
                src={species.photo.url}
                alt={`${displayName(species.commonName)} in ${city.name}`}
                width={640}
                height={760}
                priority={index === 0}
                className="aspect-[4/5] w-full object-cover"
              />
              <figcaption className="px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                {displayName(species.commonName)}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-sand/40 py-12">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">In season now</p>
              <h2 className="mt-2 font-display text-3xl tracking-tight">
                {group} to look for in {month.name}
              </h2>
            </div>
            <p className="max-w-md text-sm text-muted">
              Ranked by observed activity this month, not by rarity.
            </p>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {inSeason.map((species) => (
              <SpeciesCard key={species.slug} citySlug={city.slug} species={species} />
            ))}
          </div>

          {inSeason.length === 0 && (
            <p className="mt-6 text-sm text-muted">
              A quiet month for this group. The list below covers the whole year.
            </p>
          )}
        </div>
      </section>

      <section className="wrap py-14">
        <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-6">
          <div>
            <p className="eyebrow">The full list</p>
            <h2 className="mt-2 font-display text-3xl tracking-tight">
              All {group.toLowerCase()} in {city.name}
            </h2>
          </div>
          <span className="eyebrow">{groupSpecies.length} species</span>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {groupSpecies.map((species) => (
            <SpeciesCard key={species.slug} citySlug={city.slug} species={species} />
          ))}
        </div>
      </section>

      <section className="wrap pb-20">
        <div className="border-t border-line pt-6">
          <p className="eyebrow">Other groups</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {otherGroups.map((item) => (
              <Link
                key={item.group}
                href={`/${city.slug}/${item.slug}/`}
                className="rounded-full border border-line px-4 py-2 text-sm text-muted transition hover:border-forest hover:text-forest"
              >
                {item.group} <span className="ml-1 text-muted/70">{item.count}</span>
              </Link>
            ))}
          </div>

          <p className="mt-6 text-sm text-muted">
            Current month: {month.name}. {groupSpecies.length} species indexed for {city.name}.
          </p>
        </div>
      </section>
    </>
  );
}
