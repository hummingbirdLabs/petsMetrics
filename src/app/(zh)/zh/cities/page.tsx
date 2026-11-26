import type { Metadata } from 'next';
import { CitiesView } from '@/views/CitiesView';
import { languageAlternates } from '@/lib/i18n';

export const metadata: Metadata = {
  title: '全部城市',
  description: '浏览图鉴收录的每一座城市：物种名单、季节性指南和值得一去的公园。',
  alternates: { canonical: '/zh/cities/', languages: languageAlternates('/cities/') },
  openGraph: {
    title: '全部城市 · 城市自然图鉴',
    description: '物种名单、季节性指南和值得一去的公园。',
    url: '/zh/cities/',
    locale: 'zh_CN',
  },
};

export default function ChineseCitiesPage() {
  return <CitiesView locale="zh" />;
}
