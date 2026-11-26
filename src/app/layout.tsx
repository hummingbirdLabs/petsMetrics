import type { Metadata } from 'next';
import './globals.css';
import { Header } from '@/components/site/Header';
import { Footer } from '@/components/site/Footer';
import { BRAND_TAGLINE, SITE_NAME, SITE_URL } from '@/constants';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — ${BRAND_TAGLINE}`,
    template: `%s · ${SITE_NAME}`,
  },
  description:
    'City-level field guides to birds, plants, insects and mammals. See what is in season near you, where to look, and how to recognise it.',
  alternates: {
    canonical: '/',
  },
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,400&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen font-body antialiased">
        <Header />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
