import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  currentMonth,
  getCity,
  GROUPS,
  groupSlug,
  speciesByGroup,
} from '@/lib/data';
import {
  cityIntro,
  cityName,
  compactNumber as compact,
  countryName,
  fmt,
  getDict,
  groupLabel,
  languageAlternates,
  localePath,
  monthLabel,
  monthName,
  parkText,
  speciesName,
  type Locale,
} from '@/lib/i18n';
import { SpeciesCard } from '@/components/site/SpeciesCard';
import { JsonLd } from '@/components/site/JsonLd';
import { BreadcrumbJsonLd } from '@/components/site/BreadcrumbJsonLd';
import { SITE_NAME, SITE_URL } from '@/constants';

export function cityMetadata(slug: string, locale: Locale): Metadata {
  const city = getCity(slug);
  if (!city) return {};

  const name = cityName(city, locale);
  const title =
    locale === 'zh'
      ? `${name}的野生动物：逐月观察指南`
      : `Wildlife in ${city.name}: a month-by-month field guide`;
  const description =
    locale === 'zh'
      ? `${name}值得认识的 ${city.stats.species} 个物种——当季有哪些、去哪里找、怎么认。基于 ${compact(city.stats.records, 'zh')} 条公开观测记录。`
      : `${city.stats.species} species to know in ${city.name} — what is in season, where to look, and how to recognise it. Built from ${compact(city.stats.records, 'en')} public observation records.`;
  const path = `/${city.slug}/`;

  return {
    title,
    description,
    alternates: { canonical: localePath(locale, path), languages: languageAlternates(path) },
    openGraph: {
      title: `${title} · ${locale === 'zh' ? '城市自然图鉴' : SITE_NAME}`,
      description,
      url: localePath(locale, path),
      images: [{ url: city.species[0].photo.large }],
    },
  };
}

export function CityView({ slug, locale }: { slug: string; locale: Locale }) {
  const city = getCity(slug);
  if (!city) notFound();
  const dict = getDict(locale);
  const name = cityName(city, locale);
  const country = countryName(city.country, locale);

  const month = currentMonth();
  const monthText = monthName(month.slug, locale);
  const monthGuide = city.months.find((item) => item.slug === month.slug);
  const inSeason = (monthGuide?.topSpecies || [])
    .map((slugItem) => city.species.find((species) => species.slug === slugItem))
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
          { name: dict.common.home, path: localePath(locale, '/') },
          { name: dict.common.cities, path: localePath(locale, '/cities/') },
          { name, path: localePath(locale, `/${city.slug}/`) },
        ]}
      />
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'Place',
          name,
          address: {
            '@type': 'PostalAddress',
            addressCountry: city.countryCode,
          },
          geo: {
            '@type': 'GeoCoordinates',
            latitude: city.lat,
            longitude: city.lon,
          },
          url: `${SITE_URL}${localePath(locale, `/${city.slug}/`)}`,
          description: cityIntro(city, locale),
        }}
      />

      <div className="wrap pt-6 text-sm text-muted">
        <Link href={localePath(locale, '/cities/')} className="hover:text-forest">
          {dict.common.cities}
        </Link>
        <span className="mx-2 text-line">/</span>
        <span>{name}</span>
      </div>

      <section className="wrap grid items-start gap-10 pb-14 pt-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          <p className="eyebrow">{country}</p>
          <h1 className="mt-3 font-display text-5xl leading-none tracking-tight sm:text-6xl">
            {name}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-muted">{cityIntro(city, locale)}</p>

          <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-line pt-5">
            <div>
              <dt className="eyebrow">{dict.common.species}</dt>
              <dd className="mt-1 font-display text-2xl">{city.stats.species}</dd>
            </div>
            <div>
              <dt className="eyebrow">{dict.common.records}</dt>
              <dd className="mt-1 font-display text-2xl">{compact(city.stats.records, locale)}</dd>
            </div>
            <div>
              <dt className="eyebrow">{dict.common.bestMonths}</dt>
              <dd className="mt-1 text-sm leading-6">
                {city.bestMonths.map((item) => monthLabel(item, locale)).join(' · ')}
              </dd>
            </div>
          </dl>
        </div>

        <figure className="overflow-hidden rounded-[24px] bg-sand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={city.species[0].photo.large}
            alt={`${speciesName(city.species[0], locale)} — ${name}`}
            width={900}
            height={1100}
            className="aspect-[4/5] w-full object-cover"
          />
          <figcaption className="px-4 py-2 text-[11px] text-muted">
            {speciesName(city.species[0], locale)} · {city.species[0].photo.attribution}
          </figcaption>
        </figure>
      </section>

      <section className="border-y border-line bg-sand/40 py-12">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="eyebrow">{dict.common.inSeason}</p>
              <h2 className="mt-2 font-display text-3xl tracking-tight">
                {fmt(dict.city.seasonTitle, { month: monthText })}
              </h2>
            </div>
            <Link href={localePath(locale, `/${city.slug}/${month.slug}/`)} className="btn-quiet">
              {fmt(dict.city.fullMonth, { month: monthText })}
            </Link>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {inSeason.map((species) => (
              <SpeciesCard key={species.slug} citySlug={city.slug} species={species} locale={locale} />
            ))}
          </div>
        </div>
      </section>

      <section className="wrap py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">{dict.city.handbook}</p>
            <h2 className="mt-2 font-display text-3xl tracking-tight">{dict.city.everything}</h2>
          </div>
          <nav aria-label={dict.city.speciesGroupsAria} className="flex flex-wrap gap-2">
            {activeGroups.map(({ group, species }) => (
              <a
                key={group}
                href={`#${groupSlug(group)}`}
                className="rounded-full border border-line px-3 py-1.5 text-xs text-muted transition hover:border-forest hover:text-forest"
              >
                {groupLabel(group, locale)}{' '}
                <span className="ml-1 text-muted/70">{species.length}</span>
              </a>
            ))}
          </nav>
        </div>

        <div className="mt-10 space-y-14">
          {activeGroups.map(({ group, species }) => (
            <section key={group} id={groupSlug(group)} className="scroll-mt-24">
              <div className="flex flex-wrap items-baseline justify-between gap-3 border-t border-line pt-6">
                <h3 className="font-display text-2xl">{groupLabel(group, locale)}</h3>
                <div className="flex items-baseline gap-4">
                  <span className="eyebrow">
                    {fmt(dict.month.speciesCount, { count: species.length })}
                  </span>
                  <Link
                    href={localePath(locale, `/${city.slug}/${groupSlug(group)}/`)}
                    className="text-sm text-forest hover:underline"
                  >
                    {fmt(dict.city.allGroup, { group: groupLabel(group, locale) })}
                  </Link>
                </div>
              </div>
              <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {species.map((item) => (
                  <SpeciesCard key={item.slug} citySlug={city.slug} species={item} locale={locale} />
                ))}
              </div>
            </section>
          ))}
        </div>
      </section>

      <section className="wrap pb-14">
        <div className="flex items-end justify-between gap-4 border-t border-line pt-6">
          <h2 className="font-display text-2xl">{dict.city.whereToGo}</h2>
          <span className="eyebrow">
            {fmt(dict.city.greenSpaces, { count: city.parks.length })}
          </span>
        </div>

        <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {city.parks.map((park) => {
            const copy = parkText(park, locale);
            return (
              <Link
                key={park.slug}
                href={localePath(locale, `/${city.slug}/parks/${park.slug}/`)}
                className="card group p-5"
              >
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-clay">
                  {copy.habitat}
                </p>
                <h3 className="mt-2 font-display text-xl group-hover:text-forest">{copy.name}</h3>
                <p className="mt-2 line-clamp-3 text-sm leading-6 text-muted">{copy.blurb}</p>
                <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
                  {fmt(dict.city.speciesRecorded, { count: park.species.length })}
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="wrap pb-20">
        <div className="border-t border-line pt-6">
          <h2 className="font-display text-2xl">{dict.city.monthByMonth}</h2>
          <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {city.months.map((item) => (
              <Link
                key={item.slug}
                href={localePath(locale, `/${city.slug}/${item.slug}/`)}
                className={`rounded-xl border px-3 py-3 text-sm transition ${
                  item.slug === month.slug
                    ? 'border-forest bg-forest text-paper'
                    : 'border-line text-muted hover:border-forest hover:text-forest'
                }`}
              >
                {monthName(item.slug, locale)}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
