import type { Metadata } from 'next';
import { HomeView } from '@/views/HomeView';
import { languageAlternates } from '@/lib/i18n';
import { BRAND_TAGLINE, SITE_NAME } from '@/constants';

export const metadata: Metadata = {
  alternates: { canonical: '/', languages: languageAlternates('/') },
  openGraph: {
    title: `${SITE_NAME} — ${BRAND_TAGLINE}`,
    url: '/',
    locale: 'en_US',
  },
};

export default function HomePage() {
  return <HomeView locale="en" />;
}
