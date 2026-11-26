import Link from 'next/link';
import { formatDataMonth, getDict, localePath, type Locale } from '@/lib/i18n';
import { datasetMeta } from '@/lib/data';

export function Footer({ locale }: { locale: Locale }) {
  const dict = getDict(locale);
  const siteName = locale === 'zh' ? '城市自然图鉴' : 'City Nature Handbook';

  return (
    <footer className="mt-24 border-t border-line bg-sand/40">
      <div className="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-display text-xl tracking-tight">{siteName}</p>
          <p className="mt-3 max-w-sm text-sm leading-6 text-muted">{dict.footer.description}</p>
          <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.16em] text-muted">
            {dict.footer.dataRefreshed.replace(
              '{date}',
              formatDataMonth(datasetMeta.generatedAt, locale)
            )}
          </p>
        </div>

        <div className="text-sm">
          <p className="eyebrow mb-3">{dict.footer.explore}</p>
          <ul className="space-y-2 text-muted">
            <li>
              <Link className="hover:text-forest" href={localePath(locale, '/cities/')}>
                {dict.footer.allCities}
              </Link>
            </li>
            <li>
              <Link className="hover:text-forest" href={localePath(locale, '/this-month/')}>
                {dict.footer.whatsInSeason}
              </Link>
            </li>
            <li>
              <Link className="hover:text-forest" href={localePath(locale, '/about/')}>
                {dict.footer.aboutProject}
              </Link>
            </li>
          </ul>
        </div>

        <div className="text-sm">
          <p className="eyebrow mb-3">{dict.footer.dataCredits}</p>
          <ul className="space-y-2 text-muted">
            <li>
              <a className="hover:text-forest" href="https://www.gbif.org" target="_blank" rel="noreferrer">
                {dict.footer.gbif}
              </a>
            </li>
            <li>
              <a className="hover:text-forest" href="https://www.inaturalist.org" target="_blank" rel="noreferrer">
                {dict.footer.inat}
              </a>
            </li>
            <li>
              <a className="hover:text-forest" href="https://www.openstreetmap.org" target="_blank" rel="noreferrer">
                {dict.footer.osm}
              </a>
            </li>
            <li>
              <Link className="hover:text-forest" href={localePath(locale, '/privacy/')}>
                {dict.footer.privacy}
              </Link>
            </li>
            <li>
              <Link className="hover:text-forest" href={localePath(locale, '/terms/')}>
                {dict.footer.terms}
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="wrap border-t border-line/70 py-6">
        <p className="text-xs leading-5 text-muted">{dict.footer.disclaimer}</p>
      </div>
    </footer>
  );
}
