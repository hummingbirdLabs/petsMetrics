import type { Metadata } from 'next';
import Link from 'next/link';
import { languageAlternates } from '@/lib/i18n';

export const metadata: Metadata = {
  title: '关于项目',
  description:
    '城市自然图鉴如何把公开生物多样性记录变成城市级野外指南——数据来源、方法与许可。',
  alternates: { canonical: '/zh/about/', languages: languageAlternates('/about/') },
  openGraph: {
    title: '关于项目 · 城市自然图鉴',
    url: '/zh/about/',
    locale: 'zh_CN',
  },
};

export default function ChineseAboutPage() {
  return (
    <article className="wrap max-w-prose pb-20 pt-14">
      <p className="eyebrow">关于</p>
      <h1 className="mt-3 font-display text-[42px] leading-[1.05] tracking-tight sm:text-5xl">
        一份建立在证据上、而不是猜测上的野外指南。
      </h1>

      <p className="mt-6 text-lg leading-8 text-muted">
        大多数城市野生动物内容要么凭记忆写成，要么从全国性图鉴里抄来，要么在生成时根本没有核对当地真实生活着什么。这个项目从相反的方向开始：数以百万计的公开观测记录，筛选出你最可能遇见的物种。
      </p>

      <h2 className="mt-12 font-display text-2xl">每份指南包含什么</h2>
      <ul className="mt-4 space-y-3 text-[15px] leading-7 text-ink/85">
        <li>
          <strong>物种名单</strong>：按城市边界内的近期观测数量排序——鸟类、植物、昆虫、哺乳动物和其他野生动物。
        </li>
        <li>
          <strong>逐月活动曲线</strong>：显示每个物种最常被记录的时间，让“当季”有具体的含义。
        </li>
        <li>
          <strong>地点级名单</strong>：主要公园和保护区，基于每个地点附近一定范围内的记录。
        </li>
        <li>
          <strong>识别要点与图片</strong>：每张照片都附带拍摄者的许可协议与署名。
        </li>
      </ul>

      <h2 className="mt-12 font-display text-2xl">数据来自哪里</h2>
      <div className="mt-4 space-y-4 text-[15px] leading-7 text-ink/85">
        <p>
          <a className="text-forest underline-offset-4 hover:underline" href="https://www.gbif.org" target="_blank" rel="noreferrer">
            GBIF
          </a>{' '}
          ——全球生物多样性信息网络，提供观测记录：物种、坐标、日期和分类。我们使用 2018 年以来的
          人工观测记录，按数量排序并按月汇总。
        </p>
        <p>
          <a className="text-forest underline-offset-4 hover:underline" href="https://www.inaturalist.org" target="_blank" rel="noreferrer">
            iNaturalist
          </a>{' '}
          提供俗名、简短描述（来自维基百科）和照片。我们只发布 CC0 或 CC BY 许可的照片，并附上拍摄者署名。
        </p>
        <p>
          <a className="text-forest underline-offset-4 hover:underline" href="https://www.openstreetmap.org" target="_blank" rel="noreferrer">
            OpenStreetMap
          </a>{' '}
          提供公园位置和地图嵌入。
        </p>
      </div>

      <h2 className="mt-12 font-display text-2xl">这不是什么</h2>
      <p className="mt-4 text-[15px] leading-7 text-ink/85">
        这是一个发现工具，不是调查。记录分布并不均匀，偏向热门公园和上镜的物种，也永远不能替代当地专家或正规的生物调查。如果你要做的任何事情依赖于受保护物种，请委托专业调查。
      </p>

      <h2 className="mt-12 font-display text-2xl">负责任地观察</h2>
      <p className="mt-4 text-[15px] leading-7 text-ink/85">
        保持距离，需要时留在步道上，不要投喂野生动物，也不要在保护地采摘植物或采集昆虫。重点是注意到更多，而不是带走更多。
      </p>

      <div className="mt-12 flex flex-wrap gap-3 border-t border-line pt-6">
        <Link href="/zh/cities/" className="btn">浏览城市</Link>
        <Link href="/zh/this-month/" className="btn-quiet">当季看点</Link>
      </div>

      <p className="mt-10 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
        城市自然图鉴 · 每月由开放数据更新
      </p>
    </article>
  );
}
