import { cities } from '@/lib/data';
import { PrintView, printMetadata } from '@/views/PrintView';

export function generateStaticParams() {
  return cities.flatMap((city) =>
    city.months.map((month) => ({ city: city.slug, month: month.slug }))
  );
}

export function generateMetadata({ params }: { params: { city: string; month: string } }) {
  return printMetadata(params.city, params.month, 'zh');
}

export default function ChinesePrintPage({ params }: { params: { city: string; month: string } }) {
  return <PrintView citySlug={params.city} monthSlug={params.month} locale="zh" />;
}
