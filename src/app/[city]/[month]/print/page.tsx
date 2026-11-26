import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  cities,
  datasetMeta,
  displayName,
  formatDataMonth,
  getCity,
  getMonth,
  MONTHS,
  seasonLabel,
} from '@/lib/data';
import { PrintButton } from '@/components/site/PrintButton';

export function generateStaticParams() {
  return cities.flatMap((city) =>
    city.months.map((month) => ({ city: city.slug, month: month.slug }))
  );
}

export function generateMetadata({
  params,
}: {
  params: { city: string; month: string };
}): Metadata {
  const city = getCity(params.city);
  const month = city ? getMonth(city, params.month) : undefined;
  if (!city || !month) return {};

  return {
    title: `Printable checklist: ${city.name} in ${month.name}`,
    description: `A printable field checklist of the species most often recorded in ${city.name} in ${month.name}.`,
    robots: { index: false, follow: false },
    alternates: { canonical: `/${city.slug}/${month.slug}/` },
  };
}

export default function PrintPage({
  params,
}: {
  params: { city: string; month: string };
}) {
  const city = getCity(params.city);
  const month = city ? getMonth(city, params.month) : undefined;
  if (!city || !month) notFound();

  const monthIndex = MONTHS.findIndex((item) => item.slug === month.slug);
  const species = month.topSpecies
    .map((slug) => city.species.find((item) => item.slug === slug))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  const parks = [...city.parks]
    .sort((a, b) => b.species.length - a.species.length)
    .slice(0, 4);

  return (
    <div className="wrap max-w-3xl pb-16 pt-10">
      <div className="no-print mb-8 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <Link href={`/${city.slug}/${month.slug}/`} className="hover:text-forest">
          ← Back to the {month.name} guide
        </Link>
        <PrintButton />
      </div>

      <header className="border-b-2 border-ink pb-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted">
          City Nature Handbook · Field checklist
        </p>
        <h1 className="mt-2 font-display text-4xl leading-tight">
          {city.name} in {month.name}
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted">
          Species most often recorded at this time of year. Tick what you see.
        </p>
        <p className="mt-1 text-[11px] text-muted">
          Data updated {formatDataMonth(datasetMeta.generatedAt)} · {species.length} species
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
              <p className="font-display text-base leading-tight">
                {displayName(item.commonName)}
              </p>
              <p className="mt-0.5 text-xs italic text-muted">
                {item.scientificName} · {item.group}
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
              {seasonLabel(item.seasonality[monthIndex])}
            </span>
          </li>
        ))}
      </ol>

      <section className="mt-8">
        <h2 className="font-display text-lg">Where to go</h2>
        <ul className="mt-2 space-y-1 text-sm text-muted">
          {parks.map((park) => (
            <li key={park.slug}>
              <span className="text-ink">{park.name}</span> — {park.habitat}
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-10 border-t border-line pt-3 text-[10px] leading-4 text-muted">
        Occurrence data: GBIF (2018–2026). Species information and photos:
        iNaturalist contributors (CC BY-SA / CC0 / CC BY). For observation only —
        never disturb wildlife or pick plants.
      </footer>
    </div>
  );
}
