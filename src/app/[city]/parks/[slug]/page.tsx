import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cities, getCity, getPark } from '@/lib/data';
import { SpeciesCard } from '@/components/site/SpeciesCard';
import { BreadcrumbJsonLd } from '@/components/site/BreadcrumbJsonLd';
import { SITE_NAME, SITE_URL } from '@/constants';

export function generateStaticParams() {
  return cities.flatMap((city) =>
    city.parks.map((park) => ({ city: city.slug, slug: park.slug }))
  );
}

export function generateMetadata({
  params,
}: {
  params: { city: string; slug: string };
}): Metadata {
  const city = getCity(params.city);
  const park = city ? getPark(city, params.slug) : undefined;
  if (!city || !park) return {};

  const title = `${park.name}: wildlife, habitat and what to see`;
  const description = `${park.name} in ${city.name} — ${park.habitat}. Recent species records, best season, and how to get there.`;

  return {
    title,
    description,
    alternates: { canonical: `/${city.slug}/parks/${park.slug}/` },
    openGraph: {
      title: `${title} · ${SITE_NAME}`,
      description,
      url: `${SITE_URL}/${city.slug}/parks/${park.slug}/`,
    },
  };
}

export default function ParkPage({
  params,
}: {
  params: { city: string; slug: string };
}) {
  const city = getCity(params.city);
  const park = city ? getPark(city, params.slug) : undefined;
  if (!city || !park) notFound();

  const species = park.species
    .map((entry) => city.species.find((item) => item.slug === entry.slug))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const dLon = 0.012;
  const dLat = 0.008;
  const bbox = [park.lon - dLon, park.lat - dLat, park.lon + dLon, park.lat + dLat]
    .map((value) => value.toFixed(4))
    .join('%2C');
  const mapSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${park.lat}%2C${park.lon}`;

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', path: '/' },
          { name: 'Cities', path: '/cities/' },
          { name: city.name, path: `/${city.slug}/` },
          { name: park.name, path: `/${city.slug}/parks/${park.slug}/` },
        ]}
      />
      <div className="wrap pt-6 text-sm text-muted">
        <Link href="/cities/" className="hover:text-forest">Cities</Link>
        <span className="mx-2 text-line">/</span>
        <Link href={`/${city.slug}/`} className="hover:text-forest">{city.name}</Link>
        <span className="mx-2 text-line">/</span>
        <span>{park.name}</span>
      </div>

      <section className="wrap grid items-start gap-10 pb-12 pt-8 lg:grid-cols-[1fr_0.9fr]">
        <div>
          <p className="eyebrow">{city.name} · {park.habitat}</p>
          <h1 className="mt-3 font-display text-[42px] leading-[1.04] tracking-tight sm:text-5xl">
            {park.name}
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-muted">{park.blurb}</p>

          <div className="mt-7 flex flex-wrap gap-3">
            <a
              href={`https://www.openstreetmap.org/?mlat=${park.lat}&mlon=${park.lon}#map=15/${park.lat}/${park.lon}`}
              target="_blank"
              rel="noreferrer"
              className="btn"
            >
              Open in OpenStreetMap
            </a>
            <Link href={`/${city.slug}/`} className="btn-quiet">
              Back to {city.name}
            </Link>
          </div>

          <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-line pt-5 text-sm">
            <div>
              <dt className="eyebrow">Species</dt>
              <dd className="mt-1 font-display text-2xl">{species.length}</dd>
            </div>
            <div>
              <dt className="eyebrow">Latitude</dt>
              <dd className="mt-1 font-mono text-xs">{park.lat.toFixed(4)}</dd>
            </div>
            <div>
              <dt className="eyebrow">Longitude</dt>
              <dd className="mt-1 font-mono text-xs">{park.lon.toFixed(4)}</dd>
            </div>
          </dl>
        </div>

        <div className="overflow-hidden rounded-[24px] border border-line bg-sand">
          <iframe
            title={`Map of ${park.name}`}
            src={mapSrc}
            className="h-[340px] w-full"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
          <p className="px-4 py-2 text-[11px] text-muted">
            Map data © OpenStreetMap contributors.
          </p>
        </div>
      </section>

      <section className="border-t border-line bg-sand/40 py-12">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Recorded here</p>
              <h2 className="mt-1 font-display text-3xl tracking-tight">
                What people have seen nearby
              </h2>
            </div>
            <p className="max-w-md text-sm text-muted">
              Based on recent public observations within roughly{' '}
              {park.species.length > 0 ? '1–3 km' : 'the surrounding area'}. Use it
              as a starting point, not a checklist.
            </p>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {species.map((item) => (
              <SpeciesCard key={item.slug} citySlug={city.slug} species={item} />
            ))}
          </div>
        </div>
      </section>

      <section className="wrap py-12">
        <div className="flex items-end justify-between gap-3 border-t border-line pt-6">
          <h2 className="font-display text-2xl">Other places in {city.name}</h2>
          <Link href={`/${city.slug}/`} className="text-sm text-forest hover:underline">
            All parks
          </Link>
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {city.parks
            .filter((item) => item.slug !== park.slug)
            .slice(0, 3)
            .map((item) => (
              <Link
                key={item.slug}
                href={`/${city.slug}/parks/${item.slug}/`}
                className="card p-5"
              >
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-clay">
                  {item.habitat}
                </p>
                <h3 className="mt-2 font-display text-lg">{item.name}</h3>
                <p className="mt-2 line-clamp-2 text-sm text-muted">{item.blurb}</p>
              </Link>
            ))}
        </div>
      </section>
    </>
  );
}
