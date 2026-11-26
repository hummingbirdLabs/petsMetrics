import { cities } from '@/lib/data';
import { MonthView, monthMetadata } from '@/views/MonthView';

export function generateStaticParams() {
  return cities.flatMap((city) =>
    city.months.map((month) => ({ city: city.slug, month: month.slug }))
  );
}

export function generateMetadata({ params }: { params: { city: string; month: string } }) {
  return monthMetadata(params.city, params.month, 'zh');
}

export default function ChineseMonthPage({ params }: { params: { city: string; month: string } }) {
  return <MonthView citySlug={params.city} monthSlug={params.month} locale="zh" />;
}
