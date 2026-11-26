import type { Metadata } from 'next';
import '../globals.css';
import { SiteShell } from '@/components/site/SiteShell';
import { SITE_URL } from '@/constants';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: '城市自然图鉴 — 城市野生动物观察指南',
    template: '%s · 城市自然图鉴',
  },
  description:
    '基于 GBIF 与 iNaturalist 公开观测数据的城市野生动物指南：这个月能看到什么、去哪里找、怎么认。',
  openGraph: {
    type: 'website',
    siteName: '城市自然图鉴',
    locale: 'zh_CN',
    title: '城市自然图鉴 — 城市野生动物观察指南',
    description:
      '覆盖欧洲、北美和澳洲六座城市的城市野生动物指南，全部由公开观测数据生成。',
  },
  twitter: {
    card: 'summary_large_image',
    title: '城市自然图鉴 — 城市野生动物观察指南',
    description: '覆盖六座城市的城市野生动物指南，由公开观测数据生成。',
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function ChineseLayout({ children }: { children: React.ReactNode }) {
  return <SiteShell locale="zh">{children}</SiteShell>;
}
