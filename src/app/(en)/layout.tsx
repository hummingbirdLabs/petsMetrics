import type { Metadata } from 'next';
import '../globals.css';
import { SiteShell } from '@/components/site/SiteShell';
import { BRAND_TAGLINE, SITE_NAME, SITE_URL } from '@/constants';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — ${BRAND_TAGLINE}`,
    template: `%s · ${SITE_NAME}`,
  },
  description:
    'City-level field guides to birds, plants, insects and mammals. See what is in season near you, where to look, and how to recognise it.',
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    locale: 'en_US',
    title: `${SITE_NAME} — ${BRAND_TAGLINE}`,
    description:
      'Field guides to urban wildlife in six cities across Europe, North America and Australia, built from open observation data.',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SITE_NAME} — ${BRAND_TAGLINE}`,
    description:
      'Field guides to urban wildlife in six cities across Europe, North America and Australia, built from open observation data.',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function EnglishLayout({ children }: { children: React.ReactNode }) {
  return <SiteShell locale="en">{children}</SiteShell>;
}
