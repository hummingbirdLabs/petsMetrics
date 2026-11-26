import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  cities,
  citiesForSpecies,
  currentMonth,
  getCity,
  getSpecies,
  MONTHS,
} from '@/lib/data';
import {
  cityName,
  countryName,
  establishmentLabel,
  fmt,
  formatNumber,
  getDict,
  groupLabel,
  languageAlternates,
  localePath,
  monthName,
  monthShort,
  parkText,
  seasonLabel,
  speciesFieldNotes,
  speciesName,
  speciesSummary,
  type Locale,
} from '@/lib/i18n';
import { SeasonBar } from '@/components/site/SeasonBar';
import { SpeciesCard } from '@/components/site/SpeciesCard';
import { SpeciesImage } from '@/components/site/SpeciesImage';
import { JsonLd } from '@/components/site/JsonLd';
import { BreadcrumbJsonLd } from '@/components/site/BreadcrumbJsonLd';
import { FaqSection } from '@/components/site/FaqSection';
import { SITE_NAME, SITE_URL } from '@/constants';

function topMonths(values: number[], count = 3): string[] {
  return values
    .map((value, index) => ({ value, index }))
    .sort((a, b) => b.value - a.value)
    .slice(0, count)
    .map((entry) => MONTHS[entry.index].slug);
}

export function speciesMetadata(
  citySlug: string,
  speciesSlug: string,
  locale: Locale
): Metadata {
  const city = getCity(citySlug);
  const species = city ? getSpecies(city, speciesSlug) : undefined;
  if (!city || !species) return {};

  const name = speciesName(species, locale);
  const place = cityName(city, locale);
  const notes = speciesFieldNotes(species, locale);
  const summary = speciesSummary(species, locale);
  const title =
    locale === 'zh' ? `${name}：在${place}哪里、何时能看到` : `${name} in ${city.name}`;
  const description =
    locale === 'zh'
      ? `${(notes ? notes.identify : summary.text).slice(0, 150)}…`
      : species.summary
        ? `${species.summary.slice(0, 150)}… Where and when to see it in ${city.name}.`
        : `Where and when to see ${name} in ${city.name}.`;
  const path = `/${city.slug}/species/${species.slug}/`;

  return {
    title,
    description,
    alternates: { canonical: localePath(locale, path), languages: languageAlternates(path) },
    openGraph: {
      title: `${title} · ${locale === 'zh' ? '城市自然图鉴' : SITE_NAME}`,
      description,
      url: localePath(locale, path),
      images: [{ url: species.photo.large }],
    },
  };
}

export function SpeciesView({
  citySlug,
  speciesSlug,
  locale,
}: {
  citySlug: string;
  speciesSlug: string;
  locale: Locale;
}) {
  const city = getCity(citySlug);
  const species = city ? getSpecies(city, speciesSlug) : undefined;
  if (!city || !species) notFound();

  const dict = getDict(locale);
  const name = speciesName(species, locale);
  const place = cityName(city, locale);

  const month = currentMonth();
  const monthText = monthName(month.slug, locale);
  const monthIndex = MONTHS.findIndex((item) => item.slug === month.slug);
  const peakSlugs = topMonths(species.seasonality);
  const peakNames = peakSlugs.map((slug) => monthName(slug, locale));

  const parks = species.parks
    .map((slug) => city.parks.find((park) => park.slug === slug))
    .filter((park): park is NonNullable<typeof park> => Boolean(park));

  const similar = species.similar
    .map((slug) => getSpecies(city, slug))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const otherCities = citiesForSpecies(species.scientificName).filter(
    (entry) => entry.slug !== city.slug
  );

  const notes = speciesFieldNotes(species, locale);
  const summary = speciesSummary(species, locale);
  const photos = species.photos?.length ? species.photos : [species.photo];
  const status = establishmentLabel(species, locale);

  const glance = [
    { label: dict.species.family, value: species.family || '—' },
    { label: dict.species.order, value: species.order || '—' },
    ...(notes ? [{ label: dict.species.size, value: notes.size }] : []),
    ...(status ? [{ label: dict.species.status, value: status }] : []),
    { label: dict.species.records, value: formatNumber(species.records, locale) },
    {
      label: dict.species.peak,
      value: peakSlugs.map((slug) => monthShort(slug, locale)).join(' · '),
    },
  ];

  const faqs = [
    {
      question: fmt(dict.species.faqWhereQ, { name, city: place }),
      answer:
        parks.length > 0
          ? fmt(dict.species.faqWhereA, {
              name,
              city: place,
              parks: parks.slice(0, 3).map((park) => parkText(park, locale).name).join(locale === 'zh' ? '、' : ', '),
            })
          : fmt(dict.species.faqWhereNoParkA, { name, city: place }),
    },
    {
      question: fmt(dict.species.faqWhenQ, { name, city: place }),
      answer: fmt(dict.species.faqWhenA, {
        months: peakNames.join(locale === 'zh' ? '、' : ', '),
        month: monthText,
        label: seasonLabel(species.seasonality[monthIndex], locale),
      }),
    },
  ];

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: dict.common.home, path: localePath(locale, '/') },
          { name: dict.common.cities, path: localePath(locale, '/cities/') },
          { name: place, path: localePath(locale, `/${city.slug}/`) },
          { name, path: localePath(locale, `/${city.slug}/species/${species.slug}/`) },
        ]}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: `${name} · ${place}`,
          description: notes ? notes.identify : summary.text,
          image: species.photo.large,
          about: {
            '@type': 'Taxon',
            name: species.scientificName,
            sameAs: species.wikipediaUrl,
          },
          isPartOf: {
            '@type': 'WebSite',
            name: locale === 'zh' ? '城市自然图鉴' : SITE_NAME,
            url: SITE_URL,
          },
        }}
      />

      <div className="wrap pt-6 text-sm text-muted">
        <Link href={localePath(locale, '/cities/')} className="hover:text-forest">
          {dict.common.cities}
        </Link>
        <span className="mx-2 text-line">/</span>
        <Link href={localePath(locale, `/${city.slug}/`)} className="hover:text-forest">
          {place}
        </Link>
        <span className="mx-2 text-line">/</span>
        <span>{name}</span>
      </div>

      <article className="wrap pb-20 pt-8">
        <div className="grid items-start gap-10 lg:grid-cols-[1fr_1fr]">
          <div>
            <span className="inline-flex rounded-full bg-forest/10 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-forest">
              {groupLabel(species.group, locale)}
            </span>
            <h1 className="mt-4 font-display text-[42px] leading-[1.03] tracking-tight sm:text-5xl">
              {name}
            </h1>
            <p className="mt-2 text-lg italic text-muted">{species.scientificName}</p>

            <p className="mt-6 max-w-xl text-[15px] leading-7 text-ink/85">
              {notes ? notes.identify : summary.text}
            </p>
            {locale === 'zh' && !notes && !summary.translated && (
              <p className="mt-2 text-xs text-muted">{dict.species.summaryNote}</p>
            )}

            <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5 text-sm sm:grid-cols-3">
              {glance.map((item) => (
                <div key={item.label}>
                  <dt className="eyebrow">{item.label}</dt>
                  <dd className="mt-1">{item.value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link href={localePath(locale, `/${city.slug}/`)} className="btn">
                {fmt(dict.species.moreCity, { city: place })}
              </Link>
              {species.wikipediaUrl && (
                <a href={species.wikipediaUrl} target="_blank" rel="noreferrer" className="btn-quiet">
                  {dict.species.wikipedia}
                </a>
              )}
              {locale === 'zh' && (
                <a
                  href={`https://zh.wikipedia.org/w/index.php?search=${encodeURIComponent(
                    species.scientificName
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-quiet"
                >
                  {dict.species.zhWiki}
                </a>
              )}
            </div>
          </div>

          <div>
            <figure className="overflow-hidden rounded-[24px] bg-sand">
              <SpeciesImage
                src={photos[0].large}
                alt={`${name} (${species.scientificName})`}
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
                      alt={`${name} — ${species.scientificName}`}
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
              <p className="eyebrow">{dict.species.recogniseEyebrow}</p>
              <h2 className="mt-1 font-display text-2xl">{dict.species.recogniseTitle}</h2>
              <p className="mt-4 max-w-3xl text-[15px] leading-7 text-ink/85">{notes.identify}</p>
              <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
                {fmt(dict.species.typicalSize, { size: notes.size })}
              </p>
            </section>

            <section className="mt-14 border-t border-line pt-8">
              <p className="eyebrow">{dict.species.habitatEyebrow}</p>
              <div className="mt-4 grid gap-6 md:grid-cols-2">
                <div>
                  <h3 className="font-display text-lg">{dict.species.habitatTitle}</h3>
                  <p className="mt-2 text-sm leading-7 text-muted">{notes.habitat}</p>
                </div>
                <div>
                  <h3 className="font-display text-lg">{dict.species.behaviourTitle}</h3>
                  <p className="mt-2 text-sm leading-7 text-muted">{notes.behaviour}</p>
                </div>
              </div>
            </section>

            <section className="mt-14 border-t border-line pt-8">
              <p className="eyebrow">{dict.species.dietEyebrow}</p>
              <div className="mt-4 grid gap-6 md:grid-cols-2">
                <div>
                  <h3 className="font-display text-lg">{dict.species.dietTitle}</h3>
                  <p className="mt-2 text-sm leading-7 text-muted">{notes.diet}</p>
                </div>
                <div>
                  <h3 className="font-display text-lg">{dict.species.timeTitle}</h3>
                  <p className="mt-2 text-sm leading-7 text-muted">{notes.bestTime}</p>
                </div>
              </div>
            </section>

            <section className="mt-10 rounded-2xl border border-line bg-sand/50 p-6">
              <p className="eyebrow">{dict.species.tipEyebrow}</p>
              <p className="mt-2 max-w-3xl text-sm leading-7 text-ink/85">{notes.tip}</p>
            </section>
          </>
        )}

        <section className="mt-14 border-t border-line pt-8">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">{dict.species.seasonEyebrow}</p>
              <h2 className="mt-1 font-display text-2xl">{dict.species.seasonTitle}</h2>
            </div>
            <p className="text-sm text-muted">
              {fmt(dict.species.seasonNow, {
                month: monthText,
                label: seasonLabel(species.seasonality[monthIndex], locale),
              })}
            </p>
          </div>

          <div className="mt-6 max-w-2xl">
            <SeasonBar values={species.seasonality} locale={locale} />
            <div className="mt-2 flex justify-between font-mono text-[9px] uppercase tracking-[0.12em] text-muted">
              <span>{dict.species.axisStart}</span>
              <span>{dict.species.axisEnd}</span>
            </div>
          </div>
        </section>

        <section className="mt-14 border-t border-line pt-8">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="eyebrow">{dict.species.whereEyebrow}</p>
              <h2 className="mt-1 font-display text-2xl">{dict.species.whereTitle}</h2>
            </div>
            <span className="eyebrow">{fmt(dict.species.sites, { count: parks.length })}</span>
          </div>

          {parks.length > 0 ? (
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {parks.map((park) => {
                const copy = parkText(park, locale);
                return (
                  <Link
                    key={park.slug}
                    href={localePath(locale, `/${city.slug}/parks/${park.slug}/`)}
                    className="card p-5"
                  >
                    <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-clay">
                      {copy.habitat}
                    </p>
                    <h3 className="mt-2 font-display text-lg">{copy.name}</h3>
                    <p className="mt-2 line-clamp-2 text-sm text-muted">{copy.blurb}</p>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted">
              {fmt(dict.species.noParks, { city: place })}
            </p>
          )}
        </section>

        {similar.length > 0 && (
          <section className="mt-14 border-t border-line pt-8">
            <p className="eyebrow">{dict.species.confuseEyebrow}</p>
            <h2 className="mt-1 font-display text-2xl">
              {fmt(dict.species.confuseTitle, { city: place })}
            </h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {similar.map((item) => (
                <SpeciesCard
                  key={item.slug}
                  citySlug={city.slug}
                  species={item}
                  locale={locale}
                />
              ))}
            </div>
          </section>
        )}

        {otherCities.length > 0 && (
          <section className="mt-14 border-t border-line pt-8">
            <p className="eyebrow">{dict.species.alsoEyebrow}</p>
            <h2 className="mt-1 font-display text-2xl">{dict.species.alsoTitle}</h2>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {otherCities.map((other) => {
                const otherSpecies = getSpecies(other, species.slug);
                if (!otherSpecies) return null;
                return (
                  <Link
                    key={other.slug}
                    href={localePath(locale, `/${other.slug}/species/${otherSpecies.slug}/`)}
                    className="card p-5"
                  >
                    <p className="eyebrow">{countryName(other.country, locale)}</p>
                    <h3 className="mt-1 font-display text-lg">{cityName(other, locale)}</h3>
                    <p className="mt-2 text-sm text-muted">
                      {fmt(dict.species.recordsPeak, {
                        records: formatNumber(otherSpecies.records, locale),
                        months: topMonths(otherSpecies.seasonality)
                          .map((slug) => monthShort(slug, locale))
                          .join(' · '),
                      })}
                    </p>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        <FaqSection items={faqs} eyebrow={dict.species.faqEyebrow} title={`${name} · ${place}`} />

        <section className="mt-14 rounded-2xl border border-line bg-sand/50 p-6">
          <p className="eyebrow">{dict.species.sourcesEyebrow}</p>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">{dict.species.sourcesBody}</p>
        </section>
      </article>
    </>
  );
}
