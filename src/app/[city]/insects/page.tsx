import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cities, getCity } from '@/lib/data';
import { GroupView } from '@/components/site/GroupView';
import { SITE_NAME, SITE_URL } from '@/constants';

export function generateStaticParams() {
  return cities.map((city) => ({ city: city.slug }));
}

export function generateMetadata({ params }: { params: { city: string } }): Metadata {
  const city = getCity(params.city);
  if (!city) return {};
  const count = city.species.filter((species) => species.group === 'Insects').length;

  return {
    title: `Insects of ${city.name}: species, seasons and where to look`,
    description: `A field guide to ${count} insects recorded in ${city.name} — what is in season, where to find them, and how to recognise them.`,
    alternates: { canonical: `/${city.slug}/insects/` },
    openGraph: {
      title: `Insects of ${city.name} · ${SITE_NAME}`,
      url: `${SITE_URL}/${city.slug}/insects/`,
    },
  };
}

export default function InsectsPage({ params }: { params: { city: string } }) {
  const city = getCity(params.city);
  if (!city) notFound();
  return <GroupView city={city} group="Insects" />;
}
