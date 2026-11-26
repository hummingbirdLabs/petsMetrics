import type { Metadata } from 'next';
import Link from 'next/link';
import { SITE_NAME } from '@/constants';
import { languageAlternates } from '@/lib/i18n';

export const metadata: Metadata = {
  title: 'About the project',
  description:
    'How the City Nature Handbook turns public biodiversity records into city-level field guides — sources, method and licensing.',
  alternates: { canonical: '/about/', languages: languageAlternates('/about/') },
};

export default function AboutPage() {
  return (
    <article className="wrap max-w-prose pb-20 pt-14">
      <p className="eyebrow">About</p>
      <h1 className="mt-3 font-display text-[42px] leading-[1.05] tracking-tight sm:text-5xl">
        A field guide built from evidence, not guesswork.
      </h1>

      <p className="mt-6 text-lg leading-8 text-muted">
        Most city wildlife content is written from memory, copied from a national
        field guide, or generated without checking what actually lives there. This
        project starts from the opposite direction: millions of public observation
        records, filtered down to the species you are most likely to meet.
      </p>

      <h2 className="mt-12 font-display text-2xl">What each guide contains</h2>
      <ul className="mt-4 space-y-3 text-[15px] leading-7 text-ink/85">
        <li>
          <strong>Species lists</strong> ranked by recent observation volume inside a
          city boundary — birds, plants, insects, mammals and other wildlife.
        </li>
        <li>
          <strong>Monthly activity curves</strong> showing when each species is most
          often recorded, so “in season” means something concrete.
        </li>
        <li>
          <strong>Place-level lists</strong> for major parks and reserves, using
          records within a short radius of each site.
        </li>
        <li>
          <strong>Recognition notes and images</strong> with the photographer’s
          licence and credit attached to every photo.
        </li>
      </ul>

      <h2 className="mt-12 font-display text-2xl">Where the data comes from</h2>
      <div className="mt-4 space-y-4 text-[15px] leading-7 text-ink/85">
        <p>
          <a className="text-forest underline-offset-4 hover:underline" href="https://www.gbif.org" target="_blank" rel="noreferrer">
            GBIF
          </a>{' '}
          — the Global Biodiversity Information Facility — supplies occurrence
          records: species, coordinates, dates and taxonomy. We use human
          observations from 2018 onward, ranked by volume and aggregated by month.
        </p>
        <p>
          <a className="text-forest underline-offset-4 hover:underline" href="https://www.inaturalist.org" target="_blank" rel="noreferrer">
            iNaturalist
          </a>{' '}
          supplies common names, short descriptions (drawn from Wikipedia) and
          photographs. We only publish photos licensed CC0 or CC BY, with the
          photographer’s attribution.
        </p>
        <p>
          <a className="text-forest underline-offset-4 hover:underline" href="https://www.openstreetmap.org" target="_blank" rel="noreferrer">
            OpenStreetMap
          </a>{' '}
          provides park locations and map embeds.
        </p>
      </div>

      <h2 className="mt-12 font-display text-2xl">What this is not</h2>
      <p className="mt-4 text-[15px] leading-7 text-ink/85">
        This is a discovery tool, not a survey. Records are unevenly distributed,
        biased toward popular parks and photogenic species, and never a substitute
        for a local expert or a proper biological survey. If you are planning
        anything that depends on a protected species, commission a survey.
      </p>

      <h2 className="mt-12 font-display text-2xl">Observe responsibly</h2>
      <p className="mt-4 text-[15px] leading-7 text-ink/85">
        Keep your distance, stay on paths where required, never feed wildlife, and
        never pick plants or collect insects from protected sites. The point is to
        notice more, not to take more.
      </p>

      <div className="mt-12 flex flex-wrap gap-3 border-t border-line pt-6">
        <Link href="/cities/" className="btn">Explore the cities</Link>
        <Link href="/this-month/" className="btn-quiet">What’s in season</Link>
      </div>

      <p className="mt-10 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
        {SITE_NAME} · Updated monthly from open data
      </p>
    </article>
  );
}
