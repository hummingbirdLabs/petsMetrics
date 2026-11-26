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
  const count = city.species.filter((species) => species.group === 'Other wildlife').length;

  return {
    title: `Other wildlife of ${city.name}: amphibians, reptiles and more`,
    description: `A field guide to ${count} other species recorded in ${city.name} — amphibians, reptiles, molluscs and everything that is not a bird, plant, insect or mammal.`,
    alternates: { canonical: `/${city.slug}/other-wildlife/` },
    openGraph: {
      title: `Other wildlife of ${city.name} · ${SITE_NAME}`,
      url: `${SITE_URL}/${city.slug}/other-wildlife/`,
    },
  };
}

export default function OtherWildlifePage({ params }: { params: { city: string } }) {
  const city = getCity(params.city);
  if (!city) notFound();
  return <GroupView city={city} group="Other wildlife" />;
}
