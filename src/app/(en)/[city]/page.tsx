import { cities } from '@/lib/data';
import { CityView, cityMetadata } from '@/views/CityView';

export function generateStaticParams() {
  return cities.map((city) => ({ city: city.slug }));
}

export function generateMetadata({ params }: { params: { city: string } }) {
  return cityMetadata(params.city, 'en');
}

export default function CityPage({ params }: { params: { city: string } }) {
  return <CityView slug={params.city} locale="en" />;
}
