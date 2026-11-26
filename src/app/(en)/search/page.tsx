import type { Metadata } from 'next';
import { SearchView } from '@/views/SearchView';
import { languageAlternates } from '@/lib/i18n';
import { SITE_NAME } from '@/constants';

export const metadata: Metadata = {
  title: 'Search',
  description:
    'Search every city, species, month and park in the City Nature Handbook.',
  alternates: { canonical: '/search/', languages: languageAlternates('/search/') },
  openGraph: {
    title: `Search · ${SITE_NAME}`,
    description: 'Find a species, a park or the best month to go outside.',
    url: '/search/',
  },
  robots: { index: false, follow: true },
};

export default function SearchPage() {
  return <SearchView locale="en" />;
}
