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
  const count = city.species.filter((species) => species.group === 'Plants').length;

  return {
    title: `Plants of ${city.name}: species, seasons and where to look`,
    description: `A field guide to ${count} plants recorded in ${city.name} — what is in season, where to find them, and how to recognise them.`,
    alternates: { canonical: `/${city.slug}/plants/` },
    openGraph: {
      title: `Plants of ${city.name} · ${SITE_NAME}`,
      url: `${SITE_URL}/${city.slug}/plants/`,
    },
  };
}

export default function PlantsPage({ params }: { params: { city: string } }) {
  const city = getCity(params.city);
  if (!city) notFound();
  return <GroupView city={city} group="Plants" />;
}
