import type { Metadata } from 'next';
import { HomeView } from '@/views/HomeView';
import { languageAlternates } from '@/lib/i18n';

export const metadata: Metadata = {
  title: { absolute: '城市自然图鉴 — 城市野生动物观察指南' },
  description:
    '这个月能看到什么、去哪里找、怎么认。基于 GBIF 与 iNaturalist 公开观测数据的六座城市野生动物指南。',
  alternates: { canonical: '/zh/', languages: languageAlternates('/') },
  openGraph: {
    title: '城市自然图鉴 — 城市野生动物观察指南',
    url: '/zh/',
    locale: 'zh_CN',
  },
};

export default function ChineseHomePage() {
  return <HomeView locale="zh" />;
}
