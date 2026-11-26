import type { Metadata } from 'next';
import { SearchView } from '@/views/SearchView';
import { languageAlternates } from '@/lib/i18n';

export const metadata: Metadata = {
  title: '搜索',
  description: '搜索城市自然图鉴里的每一座城市、每个物种、月份和公园。',
  alternates: { canonical: '/zh/search/', languages: languageAlternates('/search/') },
  openGraph: {
    title: '搜索 · 城市自然图鉴',
    description: '找到物种、公园，或最适合出门的月份。',
    url: '/zh/search/',
    locale: 'zh_CN',
  },
  robots: { index: false, follow: true },
};

export default function ChineseSearchPage() {
  return <SearchView locale="zh" />;
}
