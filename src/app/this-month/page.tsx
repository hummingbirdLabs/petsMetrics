import type { Metadata } from 'next';
import Link from 'next/link';
import { cities, currentMonth } from '@/lib/data';
import { SpeciesCard } from '@/components/site/SpeciesCard';
import { SITE_NAME } from '@/constants';

export const metadata: Metadata = {
  title: 'What’s in season this month',
  description:
    'The species most likely to be active right now across the handbook, ranked by recent observation records.',
  alternates: { canonical: '/this-month/' },
  openGraph: {
    title: `What’s in season this month · ${SITE_NAME}`,
    description:
      'Species to look for right now across the handbook.',
  },
};

export default function ThisMonthPage() {
  const month = currentMonth();

  return (
    <>
      <section className="wrap pb-10 pt-14">
        <p className="eyebrow">Right now</p>
        <h1 className="mt-3 max-w-3xl font-display text-[42px] leading-[1.05] tracking-tight sm:text-5xl">
          What’s in season in {month.name}.
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-8 text-muted">
          A cross-city shortlist, ranked by how often each species is recorded in{' '}
          {month.name}. Pick your city for the full monthly guide.
        </p>
      </section>

      {cities.map((city) => {
        const guide = city.months.find((item) => item.slug === month.slug);
        const species = (guide?.topSpecies || [])
          .map((slug) => city.species.find((item) => item.slug === slug))
          .filter((item): item is NonNullable<typeof item> => Boolean(item))
          .slice(0, 3);

        return (
          <section key={city.slug} className="border-t border-line py-12">
            <div className="wrap">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="eyebrow">{city.country}</p>
                  <h2 className="mt-1 font-display text-3xl tracking-tight">
                    {city.name} in {month.name}
                  </h2>
                </div>
                <Link href={`/${city.slug}/${month.slug}/`} className="btn-quiet">
                  Full guide
                </Link>
              </div>

              <div className="mt-7 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {species.map((item) => (
                  <SpeciesCard key={item.slug} citySlug={city.slug} species={item} />
                ))}
              </div>
            </div>
          </section>
        );
      })}

      <section className="wrap py-14">
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6">
          <p className="text-sm text-muted">
            Month pages are built from real observation records, not a calendar.
          </p>
          <Link href="/cities/" className="text-sm text-forest hover:underline">
            Browse all cities
          </Link>
        </div>
      </section>
    </>
  );
}
