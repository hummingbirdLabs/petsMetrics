import type { Metadata } from 'next';
import { ThisMonthView } from '@/views/ThisMonthView';
import { languageAlternates } from '@/lib/i18n';

export const metadata: Metadata = {
  title: '本月当季物种',
  description: '按近期观测记录排序，看看这个月最可能活跃的物种。',
  alternates: { canonical: '/zh/this-month/', languages: languageAlternates('/this-month/') },
  openGraph: {
    title: '本月当季物种 · 城市自然图鉴',
    description: '现在就可以去找的物种。',
    url: '/zh/this-month/',
    locale: 'zh_CN',
  },
};

export default function ChineseThisMonthPage() {
  return <ThisMonthView locale="zh" />;
}
