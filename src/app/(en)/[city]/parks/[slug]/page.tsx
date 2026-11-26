import { cities } from '@/lib/data';
import { ParkView, parkMetadata } from '@/views/ParkView';

export function generateStaticParams() {
  return cities.flatMap((city) =>
    city.parks.map((park) => ({ city: city.slug, slug: park.slug }))
  );
}

export function generateMetadata({ params }: { params: { city: string; slug: string } }) {
  return parkMetadata(params.city, params.slug, 'en');
}

export default function ParkPage({ params }: { params: { city: string; slug: string } }) {
  return <ParkView citySlug={params.city} parkSlug={params.slug} locale="en" />;
}
