import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cities, datasetMeta, getCity, getMonth, MONTHS } from '@/lib/data';
import {
  cityName,
  fmt,
  formatDataMonth,
  getDict,
  languageAlternates,
  localePath,
  monthName,
  parkText,
  seasonLabel,
  speciesName,
  type Locale,
} from '@/lib/i18n';
import { PrintButton } from '@/components/site/PrintButton';

export function printMetadata(citySlug: string, monthSlug: string, locale: Locale): Metadata {
  const city = getCity(citySlug);
  const month = city ? getMonth(city, monthSlug) : undefined;
  if (!city || !month) return {};

  const name = cityName(city, locale);
  const monthText = monthName(month.slug, locale);
  const title =
    locale === 'zh'
      ? `可打印清单：${name}${monthText}`
      : `Printable checklist: ${city.name} in ${month.name}`;
  const description =
    locale === 'zh'
      ? `${name}${monthText}最常被记录到的物种清单，可打印。`
      : `A printable field checklist of the species most often recorded in ${city.name} in ${month.name}.`;
  const path = `/${city.slug}/${month.slug}/`;

  return {
    title,
    description,
    robots: { index: false, follow: false },
    alternates: { canonical: localePath(locale, path), languages: languageAlternates(path) },
  };
}

export function PrintView({
  citySlug,
  monthSlug,
  locale,
}: {
  citySlug: string;
  monthSlug: string;
  locale: Locale;
}) {
  const city = getCity(citySlug);
  const month = city ? getMonth(city, monthSlug) : undefined;
  if (!city || !month) notFound();

  const dict = getDict(locale);
  const name = cityName(city, locale);
  const monthText = monthName(month.slug, locale);
  const monthIndex = MONTHS.findIndex((item) => item.slug === month.slug);

  const species = month.topSpecies
    .map((slug) => city.species.find((item) => item.slug === slug))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const parks = [...city.parks]
    .sort((a, b) => b.species.length - a.species.length)
    .slice(0, 4);

  const siteName = locale === 'zh' ? '城市自然图鉴' : 'City Nature Handbook';

  return (
    <div className="wrap max-w-3xl pb-16 pt-10">
      <div className="no-print mb-8 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <Link
          href={localePath(locale, `/${city.slug}/${month.slug}/`)}
          className="hover:text-forest"
        >
          {fmt(dict.print.back, { month: monthText })}
        </Link>
        <PrintButton label={dict.print.print} />
      </div>

      <header className="border-b-2 border-ink pb-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
          {locale === 'zh' ? dict.print.header.replace('City Nature Handbook', siteName) : dict.print.header}
        </p>
        <h1 className="mt-2 font-display text-4xl leading-tight">
          {name} · {monthText}
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">{dict.print.subtitle}</p>
        <p className="mt-1 text-[11px] text-muted">
          {fmt(dict.print.dataUpdated, {
            date: formatDataMonth(datasetMeta.generatedAt, locale),
            count: species.length,
          })}
        </p>
      </header>

      <ol className="mt-6">
        {species.map((item) => (
          <li
            key={item.slug}
            className="print-row flex items-start gap-3 border-b border-line py-3"
          >
            <span
              aria-hidden
              className="mt-1 inline-block h-4 w-4 flex-none border border-ink"
            />
            <div className="min-w-0 flex-1">
              <p className="font-display text-base leading-tight">{speciesName(item, locale)}</p>
              <p className="mt-0.5 text-xs italic text-muted">
                {item.scientificName} · {dict.groups[item.group]}
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
              {seasonLabel(item.seasonality[monthIndex], locale)}
            </span>
          </li>
        ))}
      </ol>

      <section className="mt-8">
        <h2 className="font-display text-lg">{dict.print.whereToGo}</h2>
        <ul className="mt-2 space-y-1 text-sm text-muted">
          {parks.map((park) => {
            const copy = parkText(park, locale);
            return (
              <li key={park.slug}>
                <span className="text-ink">{copy.name}</span> — {copy.habitat}
              </li>
            );
          })}
        </ul>
      </section>

      <footer className="mt-10 border-t border-line pt-3 text-[10px] leading-4 text-muted">
        {dict.print.footer}
      </footer>
    </div>
  );
}
