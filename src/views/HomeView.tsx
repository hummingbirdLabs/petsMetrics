import Link from 'next/link';
import { cities, currentMonth } from '@/lib/data';
import {
  cityIntro,
  cityName,
  compactNumber,
  fmt,
  formatNumber,
  getDict,
  localePath,
  monthLabel,
  monthName,
  speciesName,
  type Locale,
} from '@/lib/i18n';
import { JsonLd } from '@/components/site/JsonLd';
import { SITE_NAME, SITE_URL } from '@/constants';

function pickPhoto(citySlug: string, speciesSlug: string) {
  const city = cities.find((item) => item.slug === citySlug);
  return city?.species.find((item) => item.slug === speciesSlug) || city?.species[0];
}

export function HomeView({ locale }: { locale: Locale }) {
  const dict = getDict(locale);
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

  const steps = [
    { n: '01', title: dict.home.step1Title, body: dict.home.step1Body },
    {
      n: '02',
      title: fmt(dict.home.step2Title, { month: monthName(month.slug, locale) }),
      body: dict.home.step2Body,
    },
    { n: '03', title: dict.home.step3Title, body: dict.home.step3Body },
  ];

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: locale === 'zh' ? '城市自然图鉴' : SITE_NAME,
          url: localePath(locale, '/'),
          description:
            locale === 'zh'
              ? '基于公开观测数据的城市野生动物指南。'
              : 'City-level field guides to urban wildlife, built from open observation data.',
        }}
      />

      <section className="wrap grid items-center gap-12 pb-20 pt-14 lg:grid-cols-[1.05fr_0.95fr] lg:pt-20">
        <div className="animate-rise">
          <p className="eyebrow">{fmt(dict.home.eyebrow, { count: cities.length })}</p>
          <h1 className="mt-4 font-display text-[46px] leading-[1.02] tracking-tight text-ink sm:text-6xl">
            {dict.home.title1}
            <em className="text-forest">{dict.home.titleEm}</em>
            {dict.home.title2}
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-muted">{dict.home.body}</p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={localePath(locale, '/cities/')} className="btn">
              {dict.home.ctaCities}
            </Link>
            <Link href={localePath(locale, '/this-month/')} className="btn-quiet">
              {dict.home.ctaSeason}
            </Link>
          </div>

          <dl className="mt-12 grid max-w-lg grid-cols-3 gap-4 border-t border-line pt-6">
            <div>
              <dt className="eyebrow">{dict.home.statSpecies}</dt>
              <dd className="mt-1 font-display text-2xl">{totalSpecies}</dd>
            </div>
            <div>
              <dt className="eyebrow">{dict.home.statRecords}</dt>
              <dd className="mt-1 font-display text-2xl">{compactNumber(totalRecords, locale)}</dd>
            </div>
            <div>
              <dt className="eyebrow">{dict.home.statGreen}</dt>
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
                alt={`${speciesName(species, locale)} — ${species.scientificName}`}
                width={640}
                height={760}
                className="aspect-[4/5] w-full object-cover"
                loading={index < 2 ? 'eager' : 'lazy'}
              />
              <figcaption className="px-3 py-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                {speciesName(species, locale)}
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-sand/40 py-16">
        <div className="wrap">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">{dict.home.chooseCity}</p>
              <h2 className="mt-2 font-display text-3xl tracking-tight sm:text-4xl">
                {dict.home.citiesTitle}
              </h2>
            </div>
            <Link href={localePath(locale, '/cities/')} className="btn-quiet">
              {dict.home.allCities}
            </Link>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {cities.map((city) => {
              const cover = city.species[0];
              const name = cityName(city, locale);
              return (
                <Link
                  key={city.slug}
                  href={localePath(locale, `/${city.slug}/`)}
                  className="card group"
                >
                  <div className="aspect-[16/10] overflow-hidden bg-sand">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={cover.photo.url}
                      alt={`${speciesName(cover, locale)} — ${name}`}
                      width={800}
                      height={500}
                      loading="lazy"
                      className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]"
                    />
                  </div>
                  <div className="p-5">
                    <p className="eyebrow">{dict.common.city}</p>
                    <h3 className="mt-1 font-display text-2xl">{name}</h3>
                    <p className="mt-3 line-clamp-2 text-sm leading-6 text-muted">
                      {cityIntro(city, locale)}
                    </p>
                    <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.12em] text-muted">
                      {fmt(dict.home.cityMeta, {
                        species: city.stats.species,
                        months: city.bestMonths
                          .slice(0, 2)
                          .map((item) => monthLabel(item, locale))
                          .join(locale === 'zh' ? ' 和 ' : ' & '),
                      })}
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
            <p className="eyebrow">{dict.home.howItWorks}</p>
            <h2 className="mt-2 font-display text-3xl tracking-tight">{dict.home.howTitle}</h2>
          </div>
          <div className="space-y-8 md:col-span-2 md:grid md:grid-cols-3 md:space-y-0 md:gap-8">
            {steps.map((step) => (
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
              {dict.home.openDataEyebrow}
            </p>
            <h2 className="mt-3 max-w-2xl font-display text-3xl leading-tight sm:text-4xl">
              {fmt(dict.home.openDataTitle, { records: formatNumber(totalRecords, locale) })}
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-7 text-paper/75">
              {dict.home.openDataBody}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 md:justify-end">
            <Link
              href={localePath(locale, '/about/')}
              className="rounded-full border border-paper/30 px-5 py-2.5 text-sm transition hover:bg-paper hover:text-forest"
            >
              {dict.home.readMethod}
            </Link>
            <Link
              href={localePath(locale, '/cities/')}
              className="rounded-full bg-paper px-5 py-2.5 text-sm text-forest transition hover:bg-sand"
            >
              {dict.home.startExploring}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
