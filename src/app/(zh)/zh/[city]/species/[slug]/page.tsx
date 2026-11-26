import { cities } from '@/lib/data';
import { SpeciesView, speciesMetadata } from '@/views/SpeciesView';

export function generateStaticParams() {
  return cities.flatMap((city) =>
    city.species.map((species) => ({ city: city.slug, slug: species.slug }))
  );
}

export function generateMetadata({ params }: { params: { city: string; slug: string } }) {
  return speciesMetadata(params.city, params.slug, 'zh');
}

export default function ChineseSpeciesPage({ params }: { params: { city: string; slug: string } }) {
  return <SpeciesView citySlug={params.city} speciesSlug={params.slug} locale="zh" />;
}
