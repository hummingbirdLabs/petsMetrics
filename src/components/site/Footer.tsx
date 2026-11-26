import Link from 'next/link';
import { SITE_NAME } from '@/constants';
import { datasetMeta, formatDataMonth } from '@/lib/data';

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line bg-sand/40">
      <div className="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-display text-xl tracking-tight">{SITE_NAME}</p>
          <p className="mt-3 max-w-sm text-sm leading-6 text-muted">
            Field guides to the wildlife of the world’s cities. Built from open
            observation data, so you can see what is living on your street.
          </p>
          <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
            Data refreshed {formatDataMonth(datasetMeta.generatedAt)}
          </p>
        </div>

        <div className="text-sm">
          <p className="eyebrow mb-3">Explore</p>
          <ul className="space-y-2 text-muted">
            <li><Link className="hover:text-forest" href="/cities/">All cities</Link></li>
            <li><Link className="hover:text-forest" href="/this-month/">What’s in season</Link></li>
            <li><Link className="hover:text-forest" href="/about/">About the project</Link></li>
          </ul>
        </div>

        <div className="text-sm">
          <p className="eyebrow mb-3">Data & credits</p>
          <ul className="space-y-2 text-muted">
            <li>
              <a className="hover:text-forest" href="https://www.gbif.org" target="_blank" rel="noreferrer">
                GBIF occurrence records
              </a>
            </li>
            <li>
              <a className="hover:text-forest" href="https://www.inaturalist.org" target="_blank" rel="noreferrer">
                iNaturalist photos & summaries
              </a>
            </li>
            <li>
              <a className="hover:text-forest" href="https://www.openstreetmap.org" target="_blank" rel="noreferrer">
                OpenStreetMap
              </a>
            </li>
            <li><Link className="hover:text-forest" href="/privacy/">Privacy</Link></li>
            <li><Link className="hover:text-forest" href="/terms/">Terms</Link></li>
          </ul>
        </div>
      </div>

      <div className="wrap border-t border-line/70 py-6">
        <p className="text-xs leading-5 text-muted">
          Species names and descriptions are adapted from Wikipedia and iNaturalist
          contributors (CC BY-SA). Photos are used under the licence shown on each
          image. Occurrence records are provided by GBIF contributors. This guide is
          for observation only — never disturb wildlife or pick plants.
        </p>
      </div>
    </footer>
  );
}
