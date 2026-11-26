import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  cities,
  citiesForSpecies,
  currentMonth,
  displayName,
  formatNumber,
  getCity,
  getSpecies,
  MONTHS,
  seasonLabel,
} from '@/lib/data';
import { SeasonBar } from '@/components/site/SeasonBar';
import { SpeciesCard } from '@/components/site/SpeciesCard';
import { SpeciesImage } from '@/components/site/SpeciesImage';
import { JsonLd } from '@/components/site/JsonLd';
import { BreadcrumbJsonLd } from '@/components/site/BreadcrumbJsonLd';
import { FaqSection } from '@/components/site/FaqSection';
import { SITE_NAME, SITE_URL } from '@/constants';

export function generateStaticParams() {
  return cities.flatMap((city) =>
    city.species.map((species) => ({ city: city.slug, slug: species.slug }))
  );
}

export function generateMetadata({
  params,
}: {
  params: { city: string; slug: string };
}): Metadata {
  const city = getCity(params.city);
  const species = city ? getSpecies(city, params.slug) : undefined;
  if (!city || !species) return {};

  const title = `${displayName(species.commonName)} in ${city.name}`;
  const description = species.summary
    ? `${species.summary.slice(0, 150)}… Where and when to see it in ${city.name}.`
    : `Where and when to see ${displayName(species.commonName)} in ${city.name}.`;

  return {
    title,
    description,
    alternates: { canonical: `/${city.slug}/species/${species.slug}/` },
    openGraph: {
      title: `${title} · ${SITE_NAME}`,
      description,
      url: `${SITE_URL}/${city.slug}/species/${species.slug}/`,
      images: [{ url: species.photo.large }],
    },
  };
}

function capitalise(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function topMonths(values: number[], count = 3): string[] {
  return values
    .map((value, index) => ({ value, index }))
    .sort((a, b) => b.value - a.value)
    .slice(0, count)
    .map((entry) => MONTHS[entry.index].name);
}

export default function SpeciesPage({
  params,
}: {
  params: { city: string; slug: string };
}) {
  const city = getCity(params.city);
  const species = city ? getSpecies(city, params.slug) : undefined;
  if (!city || !species) notFound();

  const month = currentMonth();
  const monthIndex = MONTHS.findIndex((item) => item.slug === month.slug);
  const peakMonths = topMonths(species.seasonality);

  const parks = species.parks
    .map((slug) => city.parks.find((park) => park.slug === slug))
    .filter((park): park is NonNullable<typeof park> => Boolean(park));

  const similar = species.similar
    .map((slug) => getSpecies(city, slug))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const otherCities = citiesForSpecies(species.scientificName).filter(
    (entry) => entry.slug !== city.slug
  );

  const notes = species.fieldNotes;
  const photos = species.photos?.length ? species.photos : [species.photo];
  const establishment = species.establishment
    ? `${capitalise(species.establishment.means)} in ${species.establishment.place}`
    : null;

  const glance = [
    { label: 'Family', value: species.family || '—' },
    { label: 'Order', value: species.order || '—' },
    ...(notes ? [{ label: 'Size', value: notes.size }] : []),
    ...(establishment ? [{ label: 'Status', value: establishment }] : []),
    { label: 'Records', value: formatNumber(species.records) },
    { label: 'Peak', value: peakMonths.map((item) => item.slice(0, 3)).join(' · ') },
  ];

  const faqs = [
    {
      question: `Where can I see ${displayName(species.commonName)} in ${city.name}?`,
      answer:
        parks.length > 0
          ? `${displayName(species.commonName)} has recent records at ${parks
              .slice(0, 3)
              .map((park) => park.name)
              .join(', ')}. Check each park page for habitat notes and access.`
          : `${displayName(species.commonName)} is recorded across ${city.name}, but not consistently inside the parks tracked here. Try a green space with similar habitat.`,
    },
    {
      question: `When is the best time to see ${displayName(species.commonName)} in ${city.name}?`,
      answer: `Records peak in ${peakMonths.join(', ')}. In ${month.name}, activity is rated “${seasonLabel(
        species.seasonality[monthIndex]
      ).toLowerCase()}”.`,
    },
  ];

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', path: '/' },
          { name: 'Cities', path: '/cities/' },
          { name: city.name, path: `/${city.slug}/` },
          { name: displayName(species.commonName), path: `/${city.slug}/species/${species.slug}/` },
        ]}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: `${displayName(species.commonName)} in ${city.name}`,
          description: notes ? notes.identify : species.summary,
          image: species.photo.large,
          about: {
            '@type': 'Taxon',
            name: species.scientificName,
            sameAs: species.wikipediaUrl,
          },
          isPartOf: {
            '@type': 'WebSite',
            name: SITE_NAME,
            url: SITE_URL,
          },
        }}
      />

      <div className="wrap pt-6 text-sm text-muted">
        <Link href="/cities/" className="hover:text-forest">Cities</Link>
        <span className="mx-2 text-line">/</span>
        <Link href={`/${city.slug}/`} className="hover:text-forest">{city.name}</Link>
        <span className="mx-2 text-line">/</span>
        <span>{displayName(species.commonName)}</span>
      </div>

      <article className="wrap pb-20 pt-8">
        <div className="grid items-start gap-10 lg:grid-cols-[1fr_1fr]">
          <div>
            <span className="inline-flex rounded-full bg-forest/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-forest">
              {species.group}
            </span>
            <h1 className="mt-4 font-display text-[42px] leading-[1.03] tracking-tight sm:text-5xl">
              {displayName(species.commonName)}
            </h1>
            <p className="mt-2 text-lg italic text-muted">{species.scientificName}</p>

            <p className="mt-6 max-w-xl text-[15px] leading-7 text-ink/85">
              {notes ? notes.identify : species.summary}
            </p>

            <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5 text-sm sm:grid-cols-3">
              {glance.map((item) => (
                <div key={item.label}>
                  <dt className="eyebrow">{item.label}</dt>
                  <dd className="mt-1">{item.value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={`/${city.slug}/`} className="btn">
                More {city.name} wildlife
              </Link>
              {species.wikipediaUrl && (
                <a
                  href={species.wikipediaUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-quiet"
                >
                  Read on Wikipedia
                </a>
              )}
            </div>
          </div>

          <div>
            <figure className="overflow-hidden rounded-[24px] bg-sand">
              <SpeciesImage
                src={photos[0].large}
                alt={`${displayName(species.commonName)} (${species.scientificName})`}
                width={1024}
                height={768}
                priority
                className="aspect-[4/3] w-full object-cover"
              />
              <figcaption className="px-4 py-2 text-[11px] leading-5 text-muted">
                {photos[0].attribution} · {photos[0].license.toUpperCase()} · via iNaturalist
              </figcaption>
            </figure>

            {photos.length > 1 && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                {photos.slice(1, 3).map((photo) => (
                  <figure key={photo.url} className="overflow-hidden rounded-xl bg-sand">
                    <SpeciesImage
                      src={photo.url}
                      alt={`${displayName(species.commonName)} — additional photo`}
                      width={480}
                      height={360}
                      className="aspect-[4/3] w-full object-cover"
                    />
                    <figcaption className="px-2 py-1.5 text-[10px] leading-4 text-muted">
                      {photo.attribution} · {photo.license.toUpperCase()}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}
          </div>
        </div>

        {notes && (
          <>
            <section className="mt-14 border-t border-line pt-8">
              <p className="eyebrow">How to recognise</p>
              <h2 className="mt-1 font-display text-2xl">What you are looking at</h2>
              <p className="mt-4 max-w-3xl text-[15px] leading-7 text-ink/85">{notes.identify}</p>
              <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                Typical size: {notes.size}
              </p>
            </section>

            <section className="mt-14 border-t border-line pt-8">
              <p className="eyebrow">Habitat & behaviour</p>
              <div className="mt-4 grid gap-6 md:grid-cols-2">
                <div>
                  <h3 className="font-display text-lg">Where it lives</h3>
                  <p className="mt-2 text-sm leading-7 text-muted">{notes.habitat}</p>
                </div>
                <div>
                  <h3 className="font-display text-lg">How it behaves</h3>
                  <p className="mt-2 text-sm leading-7 text-muted">{notes.behaviour}</p>
                </div>
              </div>
            </section>

            <section className="mt-14 border-t border-line pt-8">
              <p className="eyebrow">Diet & timing</p>
              <div className="mt-4 grid gap-6 md:grid-cols-2">
                <div>
                  <h3 className="font-display text-lg">What it eats</h3>
                  <p className="mt-2 text-sm leading-7 text-muted">{notes.diet}</p>
                </div>
                <div>
                  <h3 className="font-display text-lg">When to look</h3>
                  <p className="mt-2 text-sm leading-7 text-muted">{notes.bestTime}</p>
                </div>
              </div>
            </section>

            <section className="mt-10 rounded-2xl border border-line bg-sand/50 p-6">
              <p className="eyebrow">Field tip</p>
              <p className="mt-2 max-w-3xl text-sm leading-7 text-ink/85">{notes.tip}</p>
            </section>
          </>
        )}

        <section className="mt-14 border-t border-line pt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Seasonality</p>
              <h2 className="mt-1 font-display text-2xl">When it shows up</h2>
            </div>
            <p className="text-sm text-muted">
              {month.name}: {seasonLabel(species.seasonality[monthIndex]).toLowerCase()}
            </p>
          </div>

          <div className="mt-6 max-w-2xl">
            <SeasonBar values={species.seasonality} />
            <div className="mt-2 flex justify-between font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
              <span>Jan</span>
              <span>Dec</span>
            </div>
          </div>
        </section>

        <section className="mt-14 border-t border-line pt-8">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Where to look</p>
              <h2 className="mt-1 font-display text-2xl">Places with recent records</h2>
            </div>
            <span className="eyebrow">{parks.length} sites</span>
          </div>

          {parks.length > 0 ? (
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {parks.map((park) => (
                <Link
                  key={park.slug}
                  href={`/${city.slug}/parks/${park.slug}/`}
                  className="card p-5"
                >
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-clay">
                    {park.habitat}
                  </p>
                  <h3 className="mt-2 font-display text-lg">{park.name}</h3>
                  <p className="mt-2 line-clamp-2 text-sm text-muted">{park.blurb}</p>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted">
              This species is recorded across {city.name}, but not consistently
              inside the parks we track. Try the nearest green space with similar
              habitat.
            </p>
          )}
        </section>

        {similar.length > 0 && (
          <section className="mt-14 border-t border-line pt-8">
            <p className="eyebrow">Easy to confuse with</p>
            <h2 className="mt-1 font-display text-2xl">Similar species in {city.name}</h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {similar.map((item) => (
                <SpeciesCard key={item.slug} citySlug={city.slug} species={item} />
              ))}
            </div>
          </section>
        )}

        {otherCities.length > 0 && (
          <section className="mt-14 border-t border-line pt-8">
            <p className="eyebrow">Also recorded in</p>
            <h2 className="mt-1 font-display text-2xl">The same species elsewhere</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {otherCities.map((other) => {
                const otherSpecies = getSpecies(other, species.slug);
                if (!otherSpecies) return null;
                return (
                  <Link
                    key={other.slug}
                    href={`/${other.slug}/species/${otherSpecies.slug}/`}
                    className="card p-5"
                  >
                    <p className="eyebrow">{other.country}</p>
                    <h3 className="mt-1 font-display text-lg">{other.name}</h3>
                    <p className="mt-2 text-sm text-muted">
                      {formatNumber(otherSpecies.records)} records · peak{' '}
                      {topMonths(otherSpecies.seasonality)
                        .map((item) => item.slice(0, 3))
                        .join(' · ')}
                    </p>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        <FaqSection
          items={faqs}
          eyebrow="Questions"
          title={`${displayName(species.commonName)} in ${city.name}`}
        />

        <section className="mt-14 rounded-2xl border border-line bg-sand/50 p-6">
          <p className="eyebrow">Sources</p>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
            Occurrence counts and seasonality are derived from GBIF records
            (2018–2026). Description adapted from Wikipedia via iNaturalist,
            licensed CC BY-SA. Photo credits appear under each image. Native or
            introduced status comes from iNaturalist regional checklists. Species
            pages are for observation only — never disturb wildlife.
          </p>
        </section>
      </article>
    </>
  );
}
