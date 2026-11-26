import type { Metadata } from 'next';
import { languageAlternates } from '@/lib/i18n';

export const metadata: Metadata = {
  title: 'Terms of use',
  description: 'Terms of use for the City Nature Handbook.',
  alternates: { canonical: '/terms/', languages: languageAlternates('/terms/') },
};

export default function TermsPage() {
  return (
    <article className="wrap max-w-prose pb-20 pt-14">
      <p className="eyebrow">Terms</p>
      <h1 className="mt-3 font-display text-4xl tracking-tight">Terms of use</h1>
      <p className="mt-4 text-sm text-muted">Last updated: November 2026</p>

      <div className="mt-8 space-y-5 text-[15px] leading-7 text-ink/85">
        <p>
          The City Nature Handbook is an informational guide to urban wildlife. It is
          provided as-is, without warranty of any kind. Species lists and seasonal
          patterns are statistical summaries of public observation records, not a
          guarantee that you will see a given species at a given place or time.
        </p>
        <p>
          <strong>Not professional advice.</strong> Nothing here is ecological,
          medical, veterinary or legal advice. Do not rely on this site for
          environmental assessments, planning decisions or safety-critical work.
        </p>
        <p>
          <strong>Wildlife and access.</strong> You are responsible for your own
          safety, for respecting access restrictions and protected areas, and for
          following local wildlife law. Never disturb, handle or feed wild animals,
          and never pick protected plants.
        </p>
        <p>
          <strong>Third-party content.</strong> Photos, descriptions and map data
          remain the property of their contributors and are used under the licences
          stated on each page. If you believe content is misattributed, contact us and
          we will correct or remove it.
        </p>
        <p>
          <strong>Changes.</strong> These terms may be updated as the project evolves.
          Continued use of the site means you accept the current version.
        </p>
      </div>
    </article>
  );
}
