import type { Metadata } from 'next';
import { CitiesView } from '@/views/CitiesView';
import { languageAlternates } from '@/lib/i18n';
import { SITE_NAME } from '@/constants';

export const metadata: Metadata = {
  title: 'All cities',
  description:
    'Browse every city in the handbook: species lists, seasonal guides and the best parks to visit.',
  alternates: { canonical: '/cities/', languages: languageAlternates('/cities/') },
  openGraph: {
    title: `All cities · ${SITE_NAME}`,
    description: 'Species lists, seasonal guides and the best parks to visit.',
    url: '/cities/',
  },
};

export default function CitiesPage() {
  return <CitiesView locale="en" />;
}
