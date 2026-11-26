import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  cities,
  currentMonth,
  displayName,
  getCity,
  getMonth,
  MONTHS,
  nearbyMonths,
} from '@/lib/data';
import { SpeciesCard } from '@/components/site/SpeciesCard';
import { BreadcrumbJsonLd } from '@/components/site/BreadcrumbJsonLd';
import { FaqSection } from '@/components/site/FaqSection';
import { SITE_NAME, SITE_URL } from '@/constants';

export function generateStaticParams() {
  return cities.flatMap((city) =>
    city.months.map((month) => ({ city: city.slug, month: month.slug }))
  );
}

export function generateMetadata({
  params,
}: {
  params: { city: string; month: string };
}): Metadata {
  const city = getCity(params.city);
  const month = city ? getMonth(city, params.month) : undefined;
  if (!city || !month) return {};

  const title = `What to see in ${city.name} in ${month.name}`;
  const description = `${month.name} in ${city.name}: the ${month.topSpecies.length} species most likely to be active now, where to look, and what is coming next.`;

  return {
    title,
    description,
    alternates: { canonical: `/${city.slug}/${month.slug}/` },
    openGraph: {
      title: `${title} · ${SITE_NAME}`,
      description,
      url: `${SITE_URL}/${city.slug}/${month.slug}/`,
    },
  };
}

export default function MonthPage({
  params,
}: {
  params: { city: string; month: string };
}) {
  const city = getCity(params.city);
  const month = city ? getMonth(city, params.month) : undefined;
  if (!city || !month) notFound();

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
      question: `What can I see in ${city.name} in ${month.name}?`,
      answer: `The species most often recorded at this time of year are ${species
        .slice(0, 5)
        .map((item) => displayName(item.commonName))
        .join(', ')}. The list is ranked by recent observation activity, not rarity.`,
    },
    {
      question: `Where should I go wildlife-watching in ${city.name} in ${month.name}?`,
      answer: `The parks with the densest recent records are ${parks
        .map((park) => park.name)
        .join(', ')}. Check opening hours before you travel.`,
    },
  ];

  return (
    <>
      <BreadcrumbJsonLd
        items={[
          { name: 'Home', path: '/' },
          { name: 'Cities', path: '/cities/' },
          { name: city.name, path: `/${city.slug}/` },
          { name: month.name, path: `/${city.slug}/${month.slug}/` },
        ]}
      />
      <div className="wrap pt-6 text-sm text-muted">
        <Link href="/cities/" className="hover:text-forest">Cities</Link>
        <span className="mx-2 text-line">/</span>
        <Link href={`/${city.slug}/`} className="hover:text-forest">{city.name}</Link>
        <span className="mx-2 text-line">/</span>
        <span>{month.name}</span>
      </div>

      <section className="wrap pb-12 pt-8">
        <p className="eyebrow">
          {city.name} · {month.name}
          {isCurrent ? ' · current month' : ''}
        </p>
        <h1 className="mt-3 max-w-3xl font-display text-[42px] leading-[1.05] tracking-tight sm:text-5xl">
          What to see in {city.name} in {month.name}
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-muted">
          {month.name} is {city.bestMonths.includes(month.name) ? 'one of the best months' : 'a quieter month'} to be outside in {city.name}.
          These are the species most often recorded at this time of year, ranked by
          recent observation activity.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={`/${city.slug}/${month.slug}/print/`} className="btn-quiet">
            Print this checklist
          </Link>
        </div>
      </section>

      <section className="wrap pb-16">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {species.map((item) => (
            <SpeciesCard key={item.slug} citySlug={city.slug} species={item} />
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-sand/40 py-12">
        <div className="wrap grid gap-10 md:grid-cols-[1fr_1.2fr]">
          <div>
            <p className="eyebrow">Where to go this month</p>
            <h2 className="mt-2 font-display text-3xl tracking-tight">
              Three places worth the walk.
            </h2>
            <p className="mt-3 text-sm leading-7 text-muted">
              These parks and reserves hold the densest recent records for the
              species above. Check opening hours before you travel.
            </p>
          </div>
          <div className="space-y-3">
            {parks.map((park) => (
              <Link
                key={park.slug}
                href={`/${city.slug}/parks/${park.slug}/`}
                className="flex items-center justify-between gap-4 rounded-xl border border-line bg-white/60 px-4 py-3 transition hover:border-forest"
              >
                <div>
                  <p className="font-display text-lg">{park.name}</p>
                  <p className="text-xs text-muted">{park.habitat}</p>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                  {park.species.length} species
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <div className="wrap">
        <FaqSection
          items={faqs}
          eyebrow="Questions"
          title={`${month.name} in ${city.name}`}
        />
      </div>

      <section className="wrap py-14">
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
          <div className="flex flex-wrap gap-2">
            {neighbours.map((item) => (
              <Link
                key={item.slug}
                href={`/${city.slug}/${item.slug}/`}
                className="btn-quiet"
              >
                {item.name}
              </Link>
            ))}
          </div>
          <Link href={`/${city.slug}/`} className="text-sm text-forest hover:underline">
            See all {city.name} species
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {MONTHS.map((item) => (
            <Link
              key={item.slug}
              href={`/${city.slug}/${item.slug}/`}
              className={`rounded-xl border px-3 py-2.5 text-sm transition ${
                item.slug === month.slug
                  ? 'border-forest bg-forest text-paper'
                  : 'border-line text-muted hover:border-forest hover:text-forest'
              }`}
            >
              {item.name}
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
