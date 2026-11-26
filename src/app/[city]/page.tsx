import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  cities,
  compactNumber,
  currentMonth,
  displayName,
  getCity,
  GROUPS,
  groupSlug,
  speciesByGroup,
} from '@/lib/data';
import { SpeciesCard } from '@/components/site/SpeciesCard';
import { JsonLd } from '@/components/site/JsonLd';
import { BreadcrumbJsonLd } from '@/components/site/BreadcrumbJsonLd';
import { SITE_NAME, SITE_URL } from '@/constants';

export function generateStaticParams() {
  return cities.map((city) => ({ city: city.slug }));
}

export function generateMetadata({ params }: { params: { city: string } }): Metadata {
  const city = getCity(params.city);
  if (!city) return {};

  const title = `Wildlife in ${city.name}: a month-by-month field guide`;
  const description = `${city.stats.species} species to know in ${city.name} — what is in season, where to look, and how to recognise it. Built from ${compactNumber(city.stats.records)} public observation records.`;

  return {
    title,
    description,
    alternates: { canonical: `/${city.slug}/` },
    openGraph: {
      title: `${title} · ${SITE_NAME}`,
      description,
      url: `${SITE_URL}/${city.slug}/`,
      images: [{ url: city.species[0].photo.large }],
    },
  };
}

export default function CityPage({ params }: { params: { city: string } }) {
  const city = getCity(params.city);
  if (!city) notFound();

  const month = currentMonth();
  const monthGuide = city.months.find((item) => item.slug === month.slug);
  const inSeason = (monthGuide?.topSpecies || [])
    .map((slug) => city.species.find((species) => species.slug === slug))
    .filter((species): species is NonNullable<typeof species> => Boolean(species))
    .slice(0, 6);

  const activeGroups = GROUPS.map((group) => ({
    group,
    species: speciesByGroup(city, group),
  })).filter((entry) => entry.species.length > 0);

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', path: '/' },
          { name: 'Cities', path: '/cities/' },
          { name: city.name, path: `/${city.slug}/` },
        ]}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Place',
          name: city.name,
          address: {
            '@type': 'PostalAddress',
            addressCountry: city.countryCode,
          },
          geo: {
            '@type': 'GeoCoordinates',
            latitude: city.lat,
            longitude: city.lon,
          },
          url: `${SITE_URL}/${city.slug}/`,
          description: city.intro,
        }}
      />

      <div className="wrap pt-6 text-sm text-muted">
        <Link href="/cities/" className="hover:text-forest">
          Cities
        </Link>
        <span className="mx-2 text-line">/</span>
        <span>{city.name}</span>
      </div>

      <section className="wrap grid items-start gap-10 pb-14 pt-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="eyebrow">{city.country}</p>
          <h1 className="mt-3 font-display text-5xl leading-none tracking-tight sm:text-6xl">
            {city.name}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-muted">{city.intro}</p>

          <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-line pt-5">
            <div>
              <dt className="eyebrow">Species</dt>
              <dd className="mt-1 font-display text-2xl">{city.stats.species}</dd>
            </div>
            <div>
              <dt className="eyebrow">Records</dt>
              <dd className="mt-1 font-display text-2xl">{compactNumber(city.stats.records)}</dd>
            </div>
            <div>
              <dt className="eyebrow">Best months</dt>
              <dd className="mt-1 text-sm leading-6">
                {city.bestMonths.map((item) => item.slice(0, 3)).join(' · ')}
              </dd>
            </div>
          </dl>
        </div>

        <figure className="overflow-hidden rounded-[24px] bg-sand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={city.species[0].photo.large}
            alt={`${displayName(city.species[0].commonName)} in ${city.name}`}
            width={900}
            height={1100}
            className="aspect-[4/5] w-full object-cover"
          />
          <figcaption className="px-4 py-2 text-[11px] text-muted">
            {displayName(city.species[0].commonName)} · {city.species[0].photo.attribution}
          </figcaption>
        </figure>
      </section>

      <section className="border-y border-line bg-sand/40 py-12">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">In season now</p>
              <h2 className="mt-2 font-display text-3xl tracking-tight">
                What to look for in {month.name}
              </h2>
            </div>
            <Link href={`/${city.slug}/${month.slug}/`} className="btn-quiet">
              Full {month.name} guide
            </Link>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {inSeason.map((species) => (
              <SpeciesCard key={species.slug} citySlug={city.slug} species={species} />
            ))}
          </div>
        </div>
      </section>

      <section className="wrap py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">The handbook</p>
            <h2 className="mt-2 font-display text-3xl tracking-tight">
              Everything else you can meet here
            </h2>
          </div>
          <nav aria-label="Species groups" className="flex flex-wrap gap-2">
            {activeGroups.map(({ group, species }) => (
              <a
                key={group}
                href={`#${groupSlug(group)}`}
                className="rounded-full border border-line px-3 py-1.5 text-xs text-muted transition hover:border-forest hover:text-forest"
              >
                {group} <span className="ml-1 text-muted/70">{species.length}</span>
              </a>
            ))}
          </nav>
        </div>

        <div className="mt-10 space-y-14">
          {activeGroups.map(({ group, species }) => (
            <section key={group} id={groupSlug(group)} className="scroll-mt-24">
              <div className="flex flex-wrap items-baseline justify-between gap-3 border-t border-line pt-6">
                <h3 className="font-display text-2xl">{group}</h3>
                <div className="flex items-baseline gap-4">
                  <span className="eyebrow">{species.length} species</span>
                  <Link
                    href={`/${city.slug}/${groupSlug(group)}/`}
                    className="text-sm text-forest hover:underline"
                  >
                    All {group.toLowerCase()} →
                  </Link>
                </div>
              </div>
              <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {species.map((item) => (
                  <SpeciesCard key={item.slug} citySlug={city.slug} species={item} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>

      <section className="wrap pb-14">
        <div className="flex items-end justify-between gap-4 border-t border-line pt-6">
          <h2 className="font-display text-2xl">Where to go</h2>
          <span className="eyebrow">{city.parks.length} green spaces</span>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {city.parks.map((park) => (
            <Link
              key={park.slug}
              href={`/${city.slug}/parks/${park.slug}/`}
              className="card group p-5"
            >
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-clay">
                {park.habitat}
              </p>
              <h3 className="mt-2 font-display text-xl group-hover:text-forest">{park.name}</h3>
              <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted">{park.blurb}</p>
              <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
                {park.species.length} species recorded nearby
              </p>
            </Link>
          ))}
        </div>
      </section>

      <section className="wrap pb-20">
        <div className="border-t border-line pt-6">
          <h2 className="font-display text-2xl">Month by month</h2>
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {city.months.map((item) => (
              <Link
                key={item.slug}
                href={`/${city.slug}/${item.slug}/`}
                className={`rounded-xl border px-3 py-3 text-sm transition ${
                  item.slug === month.slug
                    ? 'border-forest bg-forest text-paper'
                    : 'border-line text-muted hover:border-forest hover:text-forest'
                }`}
              >
                {item.name}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
