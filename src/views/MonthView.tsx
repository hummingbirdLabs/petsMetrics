import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cities, currentMonth, getCity, getMonth, MONTHS, nearbyMonths } from '@/lib/data';
import {
  cityName,
  fmt,
  getDict,
  languageAlternates,
  localePath,
  monthName,
  parkText,
  speciesName,
  type Locale,
} from '@/lib/i18n';
import { SpeciesCard } from '@/components/site/SpeciesCard';
import { BreadcrumbJsonLd } from '@/components/site/BreadcrumbJsonLd';
import { FaqSection } from '@/components/site/FaqSection';
import { SITE_NAME } from '@/constants';

export function monthMetadata(citySlug: string, monthSlug: string, locale: Locale): Metadata {
  const city = getCity(citySlug);
  const month = city ? getMonth(city, monthSlug) : undefined;
  if (!city || !month) return {};

  const name = cityName(city, locale);
  const monthText = monthName(month.slug, locale);
  const title =
    locale === 'zh'
      ? `${name}${monthText}能看到什么`
      : `What to see in ${city.name} in ${month.name}`;
  const description =
    locale === 'zh'
      ? `${monthText}的${name}：${month.topSpecies.length} 个最可能活跃的物种、去哪里找，以及接下来会有什么。`
      : `${month.name} in ${city.name}: the ${month.topSpecies.length} species most likely to be active now, where to look, and what is coming next.`;
  const path = `/${city.slug}/${month.slug}/`;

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

export function MonthView({
  citySlug,
  monthSlug,
  locale,
}: {
  citySlug: string;
  monthSlug: string;
  locale: Locale;
}) {
  const city = getCity(citySlug);
  const month = city ? getMonth(city, monthSlug) : undefined;
  if (!city || !month) notFound();

  const dict = getDict(locale);
  const name = cityName(city, locale);
  const monthText = monthName(month.slug, locale);

  const species = month.topSpecies
    .map((slug) => city.species.find((item) => item.slug === slug))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const parks = [...city.parks]
    .sort((a, b) => b.species.length - a.species.length)
    .slice(0, 3);

  const isCurrent = month.slug === currentMonth().slug;
  const neighbours = nearbyMonths(month.slug);

  const faqs = [
    {
      question: fmt(dict.species.faqWhenQ, {
        name: monthText,
        city: name,
      }),
      answer:
        locale === 'zh'
          ? `${monthText}最常被记录到的物种包括${species
              .slice(0, 5)
              .map((item) => speciesName(item, locale))
              .join('、')}。名单按近期观测活跃度排序，与稀有程度无关。`
          : `The species most often recorded at this time of year are ${species
              .slice(0, 5)
              .map((item) => speciesName(item, locale))
              .join(', ')}. The list is ranked by recent observation activity, not rarity.`,
    },
    {
      question:
        locale === 'zh'
          ? `${name}${monthText}去哪里看野生动物？`
          : `Where should I go wildlife-watching in ${city.name} in ${month.name}?`,
      answer:
        locale === 'zh'
          ? `近期记录最密集的公园是${parks.map((park) => parkText(park, locale).name).join('、')}。出发前请确认开放时间。`
          : `The parks with the densest recent records are ${parks
              .map((park) => park.name)
              .join(', ')}. Check opening hours before you travel.`,
    },
  ];

  const bestMonth = city.bestMonths.includes(month.name);

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: dict.common.home, path: localePath(locale, '/') },
          { name: dict.common.cities, path: localePath(locale, '/cities/') },
          { name, path: localePath(locale, `/${city.slug}/`) },
          { name: monthText, path: localePath(locale, `/${city.slug}/${month.slug}/`) },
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
        <span>{monthText}</span>
      </div>

      <section className="wrap pb-12 pt-8">
        <p className="eyebrow">
          {name} · {monthText}
          {isCurrent ? ` · ${dict.common.currentMonth}` : ''}
        </p>
        <h1 className="mt-3 max-w-3xl font-display text-[42px] leading-[1.05] tracking-tight sm:text-5xl">
          {fmt(dict.month.title, { city: name, month: monthText })}
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-muted">
          {fmt(dict.month.outdoors, {
            city: name,
            month: monthText,
            which: bestMonth ? dict.month.best : dict.month.quieter,
          })}{' '}
          {dict.month.tail}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href={localePath(locale, `/${city.slug}/${month.slug}/print/`)}
            className="btn-quiet"
          >
            {dict.month.print}
          </Link>
        </div>
      </section>

      <section className="wrap pb-16">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {species.map((item) => (
            <SpeciesCard key={item.slug} citySlug={city.slug} species={item} locale={locale} />
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-sand/40 py-12">
        <div className="wrap grid gap-10 md:grid-cols-[1fr_1.2fr]">
          <div>
            <p className="eyebrow">{dict.month.whereThisMonth}</p>
            <h2 className="mt-2 font-display text-3xl tracking-tight">{dict.month.threePlaces}</h2>
            <p className="mt-3 text-sm leading-7 text-muted">{dict.month.parksBody}</p>
          </div>
          <div className="space-y-3">
            {parks.map((park) => {
              const copy = parkText(park, locale);
              return (
                <Link
                  key={park.slug}
                  href={localePath(locale, `/${city.slug}/parks/${park.slug}/`)}
                  className="flex items-center justify-between gap-4 rounded-xl border border-line bg-white/60 px-4 py-3 transition hover:border-forest"
                >
                  <div>
                    <p className="font-display text-lg">{copy.name}</p>
                    <p className="text-xs text-muted">{copy.habitat}</p>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                    {fmt(dict.month.speciesCount, { count: park.species.length })}
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <div className="wrap">
        <FaqSection
          items={faqs}
          eyebrow={dict.species.faqEyebrow}
          title={`${monthText} · ${name}`}
        />
      </div>

      <section className="wrap py-14">
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
          <div className="flex flex-wrap gap-2">
            {neighbours.map((item) => (
              <Link
                key={item.slug}
                href={localePath(locale, `/${city.slug}/${item.slug}/`)}
                className="btn-quiet"
              >
                {monthName(item.slug, locale)}
              </Link>
            ))}
          </div>
          <Link
            href={localePath(locale, `/${city.slug}/`)}
            className="text-sm text-forest hover:underline"
          >
            {fmt(dict.month.seeAll, { city: name })}
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {MONTHS.map((item) => (
            <Link
              key={item.slug}
              href={localePath(locale, `/${city.slug}/${item.slug}/`)}
              className={`rounded-xl border px-3 py-2.5 text-sm transition ${
                item.slug === month.slug
                  ? 'border-forest bg-forest text-paper'
                  : 'border-line text-muted hover:border-forest hover:text-forest'
              }`}
            >
              {monthName(item.slug, locale)}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
