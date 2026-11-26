import type { Metadata } from 'next';
import { SearchClient } from '@/components/site/SearchClient';
import { SITE_NAME } from '@/constants';

export const metadata: Metadata = {
  title: 'Search',
  description:
    'Search every city, species, month and park in the City Nature Handbook.',
  alternates: { canonical: '/search/' },
  openGraph: {
    title: `Search · ${SITE_NAME}`,
    description: 'Find a species, a park or the best month to go outside.',
  },
  robots: { index: false, follow: true },
};

export default function SearchPage() {
  return (
    <section className="wrap max-w-3xl pb-20 pt-14">
      <p className="eyebrow">Search</p>
      <h1 className="mt-3 font-display text-[42px] leading-[1.05] tracking-tight sm:text-5xl">
        Find what you are looking for.
      </h1>
      <p className="mt-5 max-w-2xl text-lg leading-8 text-muted">
        Every species, park and monthly guide is indexed. Search by common name,
        scientific name, place or month.
      </p>

      <div className="mt-10">
        <SearchClient />
      </div>
    </section>
  );
}
