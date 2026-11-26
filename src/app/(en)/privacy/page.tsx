import type { Metadata } from 'next';
import { languageAlternates } from '@/lib/i18n';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'Privacy policy for the City Nature Handbook.',
  alternates: { canonical: '/privacy/', languages: languageAlternates('/privacy/') },
};

export default function PrivacyPage() {
  return (
    <article className="wrap max-w-prose pb-20 pt-14">
      <p className="eyebrow">Privacy</p>
      <h1 className="mt-3 font-display text-4xl tracking-tight">Privacy policy</h1>
      <p className="mt-4 text-sm text-muted">Last updated: November 2026</p>

      <div className="mt-8 space-y-5 text-[15px] leading-7 text-ink/85">
        <p>
          This site is a static publication. It does not have user accounts, does not
          ask you to log in, and does not run its own analytics or advertising
          trackers.
        </p>
        <p>
          <strong>Hosting.</strong> The site is served by Cloudflare. Cloudflare may
          process standard request metadata (IP address, user agent, requested URL)
          for security and delivery. See Cloudflare’s privacy policy for details.
        </p>
        <p>
          <strong>Third parties.</strong> Pages may load fonts from Google Fonts and
          map embeds from OpenStreetMap. Those services receive your IP address when
          the resource loads. Species photos are served from iNaturalist’s image
          infrastructure.
        </p>
        <p>
          <strong>No personal data collection.</strong> We do not collect names,
          emails or precise locations. If that changes — for example, if a newsletter
          is added — this page will be updated before the feature goes live.
        </p>
        <p>
          <strong>Contact.</strong> Questions about this policy can be sent to the
          address listed on the About page.
        </p>
      </div>
    </article>
  );
}
