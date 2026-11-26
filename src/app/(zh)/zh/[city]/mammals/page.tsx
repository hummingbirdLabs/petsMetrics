import { cities } from '@/lib/data';
import { GroupPage, groupMetadata } from '@/views/GroupPage';

export function generateStaticParams() {
  return cities.map((city) => ({ city: city.slug }));
}

export function generateMetadata({ params }: { params: { city: string } }) {
  return groupMetadata(params.city, 'Mammals', 'zh');
}

export default function Page({ params }: { params: { city: string } }) {
  return <GroupPage citySlug={params.city} group="Mammals" locale="zh" />;
}
