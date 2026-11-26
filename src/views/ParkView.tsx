import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cities, getCity, getPark } from '@/lib/data';
import {
  cityName,
  fmt,
  getDict,
  languageAlternates,
  localePath,
  parkText,
  type Locale,
} from '@/lib/i18n';
import { SpeciesCard } from '@/components/site/SpeciesCard';
import { BreadcrumbJsonLd } from '@/components/site/BreadcrumbJsonLd';
import { SITE_NAME } from '@/constants';

export function parkMetadata(citySlug: string, parkSlug: string, locale: Locale): Metadata {
  const city = getCity(citySlug);
  const park = city ? getPark(city, parkSlug) : undefined;
  if (!city || !park) return {};

  const copy = parkText(park, locale);
  const name = cityName(city, locale);
  const title =
    locale === 'zh'
      ? `${copy.name}：野生动物、生境与看点`
      : `${park.name}: wildlife, habitat and what to see`;
  const description =
    locale === 'zh'
      ? `${name}的${copy.name}——${copy.habitat}。近期物种记录、最佳季节与到达方式。`
      : `${park.name} in ${city.name} — ${park.habitat}. Recent species records, best season, and how to get there.`;
  const path = `/${city.slug}/parks/${park.slug}/`;

  return {
    title,
    description,
    alternates: { canonical: localePath(locale, path), languages: languageAlternates(path) },
    openGraph: {
      title: `${title} · ${locale === 'zh' ? '城市自然图鉴' : SITE_NAME}`,
      description,
      url: localePath(locale, path),
    },
  };
}

export function ParkView({
  citySlug,
  parkSlug,
  locale,
}: {
  citySlug: string;
  parkSlug: string;
  locale: Locale;
}) {
  const city = getCity(citySlug);
  const park = city ? getPark(city, parkSlug) : undefined;
  if (!city || !park) notFound();

  const dict = getDict(locale);
  const name = cityName(city, locale);
  const copy = parkText(park, locale);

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
          { name: dict.common.home, path: localePath(locale, '/') },
          { name: dict.common.cities, path: localePath(locale, '/cities/') },
          { name, path: localePath(locale, `/${city.slug}/`) },
          { name: copy.name, path: localePath(locale, `/${city.slug}/parks/${park.slug}/`) },
        ]}
      />
      <div className="wrap pt-6 text-sm text-muted">
        <Link href={localePath(locale, '/cities/')} className="hover:text-forest">
          {dict.common.cities}
        </Link>
        <span className="mx-2 text-line">/</span>
        <Link href={localePath(locale, `/${city.slug}/`)} className="hover:text-forest">
          {name}
        </Link>
        <span className="mx-2 text-line">/</span>
        <span>{copy.name}</span>
      </div>

      <section className="wrap grid items-start gap-10 pb-12 pt-8 lg:grid-cols-[1fr_0.9fr]">
        <div>
          <p className="eyebrow">
            {name} · {copy.habitat}
          </p>
          <h1 className="mt-3 font-display text-[42px] leading-[1.04] tracking-tight sm:text-5xl">
            {copy.name}
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-muted">{copy.blurb}</p>

          <div className="mt-7 flex flex-wrap gap-3">
            <a
              href={`https://www.openstreetmap.org/?mlat=${park.lat}&mlon=${park.lon}#map=15/${park.lat}/${park.lon}`}
              target="_blank"
              rel="noreferrer"
              className="btn"
            >
              {dict.park.openOsm}
            </a>
            <Link href={localePath(locale, `/${city.slug}/`)} className="btn-quiet">
              {fmt(dict.park.backTo, { city: name })}
            </Link>
          </div>

          <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-line pt-5 text-sm">
            <div>
              <dt className="eyebrow">{dict.common.species}</dt>
              <dd className="mt-1 font-display text-2xl">{species.length}</dd>
            </div>
            <div>
              <dt className="eyebrow">{dict.park.latitude}</dt>
              <dd className="mt-1 font-mono text-xs">{park.lat.toFixed(4)}</dd>
            </div>
            <div>
              <dt className="eyebrow">{dict.park.longitude}</dt>
              <dd className="mt-1 font-mono text-xs">{park.lon.toFixed(4)}</dd>
            </div>
          </dl>
        </div>

        <div className="overflow-hidden rounded-[24px] border border-line bg-sand">
          <iframe
            title={fmt(dict.park.mapOf, { name: copy.name })}
            src={mapSrc}
            className="h-[340px] w-full"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
          <p className="px-4 py-2 text-[11px] text-muted">{dict.park.mapCredit}</p>
        </div>
      </section>

      <section className="border-t border-line bg-sand/40 py-12">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">{dict.park.recordedHere}</p>
              <h2 className="mt-1 font-display text-3xl tracking-tight">{dict.park.nearbyTitle}</h2>
            </div>
            <p className="max-w-md text-sm text-muted">
              {fmt(dict.park.nearbyBody, { radius: dict.park.radius })}
            </p>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {species.map((item) => (
              <SpeciesCard key={item.slug} citySlug={city.slug} species={item} locale={locale} />
            ))}
          </div>
        </div>
      </section>

      <section className="wrap py-12">
        <div className="flex items-end justify-between gap-3 border-t border-line pt-6">
          <h2 className="font-display text-2xl">{fmt(dict.park.otherPlaces, { city: name })}</h2>
          <Link
            href={localePath(locale, `/${city.slug}/`)}
            className="text-sm text-forest hover:underline"
          >
            {dict.park.allParks}
          </Link>
        </div>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {city.parks
            .filter((item) => item.slug !== park.slug)
            .slice(0, 3)
            .map((item) => {
              const other = parkText(item, locale);
              return (
                <Link
                  key={item.slug}
                  href={localePath(locale, `/${city.slug}/parks/${item.slug}/`)}
                  className="card p-5"
                >
                  <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-clay">
                    {other.habitat}
                  </p>
                  <h3 className="mt-2 font-display text-lg">{other.name}</h3>
                  <p className="mt-2 line-clamp-2 text-sm text-muted">{other.blurb}</p>
                </Link>
              );
            })}
        </div>
      </section>
    </>
  );
}
