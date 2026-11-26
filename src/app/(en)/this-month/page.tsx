import type { Metadata } from 'next';
import { ThisMonthView } from '@/views/ThisMonthView';
import { languageAlternates } from '@/lib/i18n';
import { SITE_NAME } from '@/constants';

export const metadata: Metadata = {
  title: 'What’s in season this month',
  description:
    'The species most likely to be active right now across the handbook, ranked by recent observation records.',
  alternates: { canonical: '/this-month/', languages: languageAlternates('/this-month/') },
  openGraph: {
    title: `What’s in season this month · ${SITE_NAME}`,
    description: 'Species to look for right now across the handbook.',
    url: '/this-month/',
  },
};

export default function ThisMonthPage() {
  return <ThisMonthView locale="en" />;
}
