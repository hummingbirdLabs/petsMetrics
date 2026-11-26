import Link from 'next/link';
import { cities, compactNumber, currentMonth, displayName, formatNumber } from '@/lib/data';
import { JsonLd } from '@/components/site/JsonLd';
import { SITE_NAME, SITE_URL } from '@/constants';

function pickPhoto(citySlug: string, speciesSlug: string) {
  const city = cities.find((item) => item.slug === citySlug);
  return city?.species.find((item) => item.slug === speciesSlug) || city?.species[0];
}

export default function HomePage() {
  const month = currentMonth();
  const totalSpecies = cities.reduce((sum, city) => sum + city.stats.species, 0);
  const totalRecords = cities.reduce((sum, city) => sum + city.stats.records, 0);

  const heroPhoto = pickPhoto('london', 'erithacus-rubecula');
  const secondPhoto = pickPhoto('new-york', 'cardinalis-cardinalis');
  const thirdPhoto = pickPhoto('san-francisco', 'calypte-anna');
  const fourthPhoto = pickPhoto('london', 'vulpes-vulpes');

  const featured = [heroPhoto, secondPhoto, thirdPhoto, fourthPhoto].filter(
    (species): species is NonNullable<typeof species> => Boolean(species)
  );

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: SITE_NAME,
          url: SITE_URL,
          description:
            'City-level field guides to urban wildlife, built from open observation data.',
        }}
      />

      <section className="wrap grid items-center gap-12 pb-20 pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:pt-20">
        <div className="animate-rise">
          <p className="eyebrow">Urban field guides · {cities.length} cities</p>
          <h1 className="mt-4 font-display text-[46px] leading-[1.02] tracking-tight text-ink sm:text-6xl">
            Know what you’re{' '}
            <em className="text-forest">walking past</em>.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-muted">
            Every city has a wild side. These guides turn millions of public
            observations into something simple: what is in season this month, where
            to find it, and how to recognise it.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/cities/" className="btn">
              Explore the cities
            </Link>
            <Link href="/this-month/" className="btn-quiet">
              What’s in season
            </Link>
          </div>

          <dl className="mt-12 grid max-w-lg grid-cols-3 gap-4 border-t border-line pt-6">
            <div>
              <dt className="eyebrow">Species</dt>
              <dd className="mt-1 font-display text-2xl">{totalSpecies}</dd>
            </div>
            <div>
              <dt className="eyebrow">Records reviewed</dt>
              <dd className="mt-1 font-display text-2xl">{compactNumber(totalRecords)}</dd>
            </div>
            <div>
              <dt className="eyebrow">Green spaces</dt>
              <dd className="mt-1 font-display text-2xl">
                {cities.reduce((sum, city) => sum + city.stats.parks, 0)}
              </dd>
            </div>
          </dl>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {featured.map((species, index) => (
            <figure
              key={species.slug}
              className={`overflow-hidden rounded-[22px] bg-sand ${index % 2 === 1 ? 'mt-10' : ''}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={species.photo.url}
                alt={`${displayName(species.commonName)} — ${species.scientificName}`}
                width={640}
                height={760}
                className="aspect-[4/5] w-full object-cover"
                loading={index < 2 ? 'eager' : 'lazy'}
              />
              <figcaption className="px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                {displayName(species.commonName)}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-sand/40 py-16">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Choose a city</p>
              <h2 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">
                Every city has its own wild.
              </h2>
            </div>
            <Link href="/cities/" className="btn-quiet">
              All cities
            </Link>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {cities.map((city) => {
              const cover = city.species[0];
              return (
                <Link key={city.slug} href={`/${city.slug}/`} className="card group">
                  <div className="aspect-[16/10] overflow-hidden bg-sand">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={cover.photo.url}
                      alt={`${displayName(cover.commonName)} in ${city.name}`}
                      width={800}
                      height={500}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="p-5">
                    <p className="eyebrow">{city.country}</p>
                    <h3 className="mt-1 font-display text-2xl">{city.name}</h3>
                    <p className="mt-3 line-clamp-2 text-sm leading-6 text-muted">
                      {city.intro}
                    </p>
                    <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
                      {city.stats.species} species · best in {city.bestMonths.slice(0, 2).join(' & ')}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="wrap py-20">
        <div className="grid gap-10 md:grid-cols-3">
          <div>
            <p className="eyebrow">How it works</p>
            <h2 className="mt-2 font-display text-3xl tracking-tight">
              Pick a city. Check the month. Go outside.
            </h2>
          </div>
          <div className="space-y-8 md:col-span-2 md:grid md:grid-cols-3 md:space-y-0 md:gap-8">
            {[
              {
                n: '01',
                title: 'Choose where you are',
                body: 'Each guide covers a single city, so the species list reflects what actually lives around you — not a continent-sized field guide.',
              },
              {
                n: '02',
                title: `See what’s active in ${month.name}`,
                body: 'Every species carries a month-by-month activity curve built from real observation records. No guesswork about timing.',
              },
              {
                n: '03',
                title: 'Go and look',
                body: 'Each entry points to the parks and habitats where the species is most often recorded, plus what to look for.',
              },
            ].map((step) => (
              <div key={step.n} className="border-t border-line pt-5">
                <p className="font-mono text-[11px] tracking-[0.18em] text-clay">{step.n}</p>
                <h3 className="mt-3 font-display text-xl">{step.title}</h3>
                <p className="mt-2 text-sm leading-6 text-muted">{step.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-forest py-16 text-paper">
        <div className="wrap grid items-start gap-8 md:grid-cols-[1.2fr_0.8fr]">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-paper/60">
              Open data, real observations
            </p>
            <h2 className="mt-3 max-w-2xl font-display text-3xl leading-tight sm:text-4xl">
              Built on {formatNumber(totalRecords)} records from people who looked.
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-paper/75">
              Occurrence data comes from GBIF, the global biodiversity database.
              Photos and species summaries come from iNaturalist contributors.
              Every image carries the licence and credit of the person who made it.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 md:justify-end">
            <Link href="/about/" className="rounded-full border border-paper/30 px-5 py-2.5 text-sm transition hover:bg-paper hover:text-forest">
              Read the method
            </Link>
            <Link href="/cities/" className="rounded-full bg-paper px-5 py-2.5 text-sm text-forest transition hover:bg-sand">
              Start exploring
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
