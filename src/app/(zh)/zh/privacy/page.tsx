import type { Metadata } from 'next';
import { languageAlternates } from '@/lib/i18n';

export const metadata: Metadata = {
  title: '隐私',
  description: '城市自然图鉴的隐私政策。',
  alternates: { canonical: '/zh/privacy/', languages: languageAlternates('/privacy/') },
};

export default function ChinesePrivacyPage() {
  return (
    <article className="wrap max-w-prose pb-20 pt-14">
      <p className="eyebrow">隐私</p>
      <h1 className="mt-3 font-display text-4xl tracking-tight">隐私政策</h1>
      <p className="mt-4 text-sm text-muted">最后更新：2026 年 11 月</p>

      <div className="mt-8 space-y-5 text-[15px] leading-7 text-ink/85">
        <p>
          本站是一个静态出版物。它没有用户账号，不要求你登录，也不运行自己的分析或广告追踪器。
        </p>
        <p>
          <strong>托管。</strong>本站由 Cloudflare 提供服务。Cloudflare 可能出于安全和分发目的处理标准的请求元数据（IP
          地址、User-Agent、请求 URL）。详情请参阅 Cloudflare 的隐私政策。
        </p>
        <p>
          <strong>第三方。</strong>页面可能从 Google Fonts 加载字体，并嵌入 OpenStreetMap
          地图。这些服务在资源加载时会收到你的 IP 地址。物种照片由 iNaturalist 的图片基础设施提供。
        </p>
        <p>
          <strong>不收集个人数据。</strong>我们不收集姓名、邮箱或精确位置。如果这一点发生变化——例如增加订阅邮件——本页面会在功能上线前更新。
        </p>
        <p>
          <strong>联系方式。</strong>关于本政策的问题，可通过关于页面列出的方式联系。
        </p>
      </div>
    </article>
  );
}
