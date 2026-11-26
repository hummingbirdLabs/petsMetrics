import type { Metadata } from 'next';
import { languageAlternates } from '@/lib/i18n';

export const metadata: Metadata = {
  title: '使用条款',
  description: '城市自然图鉴的使用条款。',
  alternates: { canonical: '/zh/terms/', languages: languageAlternates('/terms/') },
};

export default function ChineseTermsPage() {
  return (
    <article className="wrap max-w-prose pb-20 pt-14">
      <p className="eyebrow">条款</p>
      <h1 className="mt-3 font-display text-4xl tracking-tight">使用条款</h1>
      <p className="mt-4 text-sm text-muted">最后更新：2026 年 11 月</p>

      <div className="mt-8 space-y-5 text-[15px] leading-7 text-ink/85">
        <p>
          城市自然图鉴是一份关于城市野生动物的信息性指南。它按现状提供，不附带任何形式的保证。物种名单和季节规律是公开观测记录的统计汇总，并不保证你在特定地点、特定时间一定能看到某个物种。
        </p>
        <p>
          <strong>不是专业建议。</strong>这里的内容不构成生态、医疗、兽医或法律建议。不要依赖本站进行环境评估、规划决策或安全关键工作。
        </p>
        <p>
          <strong>野生动物与通行。</strong>你对自己的安全负责，也有责任遵守通行限制和保护地规定，并遵守当地的野生动物法律。请勿打扰、捕捉或投喂野生动物，也不要采摘受保护植物。
        </p>
        <p>
          <strong>第三方内容。</strong>照片、描述和地图数据归其贡献者所有，并按每页标注的许可使用。如果你认为内容署名有误，请联系我们，我们会更正或移除。
        </p>
        <p>
          <strong>变更。</strong>这些条款可能随项目发展而更新。继续使用本站即表示你接受当前版本。
        </p>
      </div>
    </article>
  );
}
